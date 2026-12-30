import { auth } from "./auth";
import { sanitizeObservations } from "./booking-helpers";
import {
  BookingError,
  hasStayConflict,
  quoteStay,
  toStayDay,
} from "./booking-rules";
import { getSettings } from "./data-service";
import { getBookedDatesById } from "./dates";
import { sendBookingEmail } from "./email";
import { getFreshExternalBookings } from "./live-availability";
import { supabaseAdmin } from "./supabase";

const GENERIC_ERROR =
  "We could not save your request. Please try again or call us.";

// Saves a stay request for a room, cabin, package or combination. Dates are
// checked against our own bookings and the travel sites, and prices come from
// the database. Returns `{ error }` because Next.js hides thrown messages in
// production.
export async function createStayRequest({
  units: requestedUnits,
  startDate,
  endDate,
  numGuests,
  observations,
  packageName,
  fullCabinIds,
}) {
  try {
    const session = await auth();
    if (!session?.user) throw new BookingError("Please sign in first.");
    const { guestId, name: guestName, email: guestEmail } = session.user;

    const [units, settings] = await Promise.all([
      loadUnits(requestedUnits),
      getSettings(),
    ]);
    const quote = quoteStay({
      units,
      startDate,
      endDate,
      numGuests,
      extraGuestPrice: settings.extraGuestPrice,
      fullCabinIds,
      today: toStayDay(new Date()),
      minNights: settings.minBookingLength || 1,
      maxNights: settings.maxBookingLength || Infinity,
    });

    // If a travel site cannot be reached the request is still saved, because
    // staff confirm every stay, but the owner is told which units to check.
    const uncheckedUnits = [];
    const bookedDates = await Promise.all(
      units.map(async (unit) => {
        const [own, external] = await Promise.all([
          getBookedDatesById(unit.id, unit.type),
          getFreshExternalBookings(unit).catch((error) => {
            console.error(`Calendar check failed: ${unit.name}`, error);
            uncheckedUnits.push(unit);
            return [];
          }),
        ]);
        return [...own, ...external];
      }),
    );
    const isTaken = bookedDates.some((bookings) =>
      hasStayConflict(bookings, quote.startDate, quote.endDate, guestId),
    );
    if (isTaken) {
      throw new BookingError(
        "Those dates have just been taken. Please choose different dates.",
      );
    }

    await saveBooking(quote, {
      guestId,
      numGuests,
      observations: sanitizeObservations(observations),
    });

    // Logs its own failures, so an email problem never hides a saved request
    await sendBookingEmail({
      guestName,
      guestEmail,
      packageName,
      startDate: quote.startDate,
      endDate: quote.endDate,
      totalPrice: quote.totalPrice,
      numNights: quote.numNights,
      numGuests,
      guestId,
      bookedItems: quote.units,
      uncheckedUnits,
    });

    return { success: true, redirect: "/retreats/thankyou" };
  } catch (error) {
    if (error instanceof BookingError) return { error: error.message };
    console.error("Stay request failed:", error);
    return { error: GENERIC_ERROR };
  }
}

async function loadUnits(requestedUnits) {
  const load = async (type, table) => {
    const ids = requestedUnits.filter((u) => u.type === type).map((u) => u.id);
    if (ids.length === 0) return [];
    const { data, error } = await supabaseAdmin
      .from(table)
      .select("id, name, regularPrice, discount, icalUrl")
      .in("id", ids);
    if (error) throw error;
    return data.map((unit) => ({ ...unit, type }));
  };

  const units = (
    await Promise.all([load("cabin", "cabins"), load("room", "rooms")])
  ).flat();
  if (units.length !== requestedUnits.length) {
    throw new BookingError("That room or cabin is not available.");
  }
  return units;
}

async function saveBooking(quote, { guestId, numGuests, observations }) {
  const { data: booking, error } = await supabaseAdmin
    .from("bookings")
    .insert([
      {
        startDate: quote.startDate,
        endDate: quote.endDate,
        numNights: quote.numNights,
        numGuests,
        guestId,
        observations,
        extrasPrice: 0,
        accommodationPrice: quote.totalPrice,
        totalPrice: quote.totalPrice,
        status: "unconfirmed",
        hasBreakfast: false,
        isPaid: false,
      },
    ])
    .select()
    .single();
  if (error) throw error;

  const cabins = quote.units
    .filter((unit) => unit.type === "cabin")
    .map((unit) => ({
      bookingId: booking.id,
      cabinId: unit.id,
      bookingCabinPrice: unit.pricePerNight,
      isFull: unit.isFull,
    }));
  const rooms = quote.units
    .filter((unit) => unit.type === "room")
    .map((unit) => ({
      bookingId: booking.id,
      roomId: unit.id,
      bookingRoomPrice: unit.pricePerNight,
    }));

  try {
    for (const [table, rows] of [
      ["booking_cabins", cabins],
      ["booking_rooms", rooms],
    ]) {
      if (rows.length === 0) continue;
      const { error: linkError } = await supabaseAdmin.from(table).insert(rows);
      if (linkError) throw linkError;
    }
  } catch (linkError) {
    // Do not leave a booking without its rooms
    await supabaseAdmin
      .from("booking_cabins")
      .delete()
      .eq("bookingId", booking.id);
    await supabaseAdmin.from("bookings").delete().eq("id", booking.id);
    throw linkError;
  }
}
