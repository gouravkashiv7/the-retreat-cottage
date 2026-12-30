// Dates and prices for stay requests. No imports, so `node --test` can run it.

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const GUESTS_PER_UNIT = 2;

// An error whose message is safe to show to the guest.
export class BookingError extends Error {}

// The calendar day in India as YYYY-MM-DD, or null. Older bookings were saved
// either at midnight UTC or at midnight in India; both give the intended day.
export function toStayDay(value) {
  if (!value) return null;
  const text = value instanceof Date ? value.toISOString() : String(value);

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const date = new Date(`${text}T00:00:00Z`);
    const isRealDay =
      !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
    return isRealDay ? text : null;
  }

  const hasZone = /(Z|[+-]\d{2}(:?\d{2})?)$/.test(text);
  const time = new Date(hasZone ? text : `${text}Z`).getTime();
  if (Number.isNaN(time)) return null;
  const day = new Date(time + IST_OFFSET_MS).toISOString().split("T")[0];
  return day.length === 10 ? day : null;
}

function nightsBetween(startDay, endDay) {
  return Math.round((Date.parse(endDay) - Date.parse(startDay)) / DAY_MS);
}

// A request that is still unconfirmed only blocks the guest who made it.
export function blocksGuest(booking, guestId) {
  return (
    ["confirmed", "checked-in", "blocked"].includes(booking.status) ||
    (booking.status === "unconfirmed" &&
      guestId != null &&
      String(booking.guestId) === String(guestId))
  );
}

export function hasStayConflict(bookings, startDate, endDate, guestId) {
  const start = toStayDay(startDate);
  const end = toStayDay(endDate);

  return bookings.some((booking) => {
    if (!blocksGuest(booking, guestId)) return false;

    const bookedStart = toStayDay(booking.startDate);
    const bookedEnd = toStayDay(booking.endDate);
    return start < bookedEnd && end > bookedStart;
  });
}

// Works out a stay from database rows. `units` are rooms and cabins with their
// `type`; a cabin can take one extra guest for a nightly charge.
export function quoteStay({
  units,
  startDate,
  endDate,
  numGuests,
  extraGuestPrice,
  fullCabinIds = [],
  today = "",
  minNights = 1,
  maxNights = Infinity,
}) {
  const start = toStayDay(startDate);
  const end = toStayDay(endDate);
  if (!start || !end || start >= end || start < today) {
    throw new BookingError("Please choose valid check-in and check-out dates.");
  }
  const numNights = nightsBetween(start, end);
  if (numNights < minNights || numNights > maxNights) {
    throw new BookingError(
      `Stays must be between ${minNights} and ${maxNights} nights.`,
    );
  }
  if (units.length === 0) {
    throw new BookingError("Please choose at least one room or cabin.");
  }
  if (!Number.isInteger(numGuests) || numGuests < 1) {
    throw new BookingError("Please choose the number of guests.");
  }

  const cabins = units.filter((unit) => unit.type === "cabin");
  const extraGuests = Math.max(0, numGuests - units.length * GUESTS_PER_UNIT);
  if (extraGuests > cabins.length) {
    throw new BookingError("That is too many guests for this stay.");
  }
  const fullCabins = [
    ...cabins.filter((cabin) => fullCabinIds.includes(cabin.id)),
    ...cabins.filter((cabin) => !fullCabinIds.includes(cabin.id)),
  ].slice(0, extraGuests);

  const pricedUnits = units.map((unit) => {
    const isFull = fullCabins.includes(unit);
    const discount = Math.round(
      (unit.regularPrice * (unit.discount || 0)) / 100,
    );
    return {
      id: unit.id,
      type: unit.type,
      pricePerNight:
        unit.regularPrice - discount + (isFull ? extraGuestPrice : 0),
      isFull,
    };
  });
  const nightlyTotal = pricedUnits.reduce(
    (sum, unit) => sum + unit.pricePerNight,
    0,
  );

  return {
    startDate: start,
    endDate: end,
    numNights,
    units: pricedUnits,
    totalPrice: nightlyTotal * numNights,
  };
}

function hasCheckedIn(booking) {
  return ["checked-in", "checked-out"].includes(booking.status);
}

// Same rule as the Cancel button: more than 7 days before check-in.
export function canCancel(booking, today) {
  if (hasCheckedIn(booking)) return false;
  const start = toStayDay(booking.startDate);
  return Boolean(start) && nightsBetween(today, start) > 7;
}

// The fields to save when a guest adds or removes breakfast.
export function breakfastUpdate(booking, wantsBreakfast, breakfastPrice) {
  if (Boolean(booking.hasBreakfast) === wantsBreakfast) return {};
  if (!wantsBreakfast && hasCheckedIn(booking)) {
    throw new BookingError(
      "Breakfast cannot be removed after check-in. Please ask our staff.",
    );
  }
  const extrasPrice = wantsBreakfast
    ? booking.numGuests * booking.numNights * breakfastPrice
    : 0;
  return {
    hasBreakfast: wantsBreakfast,
    extrasPrice,
    totalPrice: booking.totalPrice - (booking.extrasPrice || 0) + extrasPrice,
  };
}

// Prices a food order from the menu.
export function orderLines(menu, items) {
  const lines = items.map(({ menuItemId, quantity }) => {
    const menuItem = menu.find((entry) => entry.id === menuItemId);
    if (!menuItem || !Number.isInteger(quantity) || quantity < 1) {
      throw new BookingError("Please check your order and try again.");
    }
    return { menuItemId, quantity, unitPrice: menuItem.price };
  });
  if (lines.length === 0) throw new BookingError("Your order is empty.");
  return {
    lines,
    totalPrice: lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0),
  };
}
