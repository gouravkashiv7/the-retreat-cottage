"use server";
import { redirect } from "next/navigation";
import { auth, signIn, signOut } from "./auth";
import { supabase, supabaseAdmin } from "./supabase";
import { revalidatePath } from "next/cache";
import {
  getBooking,
  getBookings,
  getCheckedInBooking,
  getMenu,
  getSettings,
} from "./data-service";

import { getRetreatType, sanitizeObservations } from "./booking-helpers";
import {
  BookingError,
  breakfastUpdate,
  canCancel,
  orderLines,
  toStayDay,
} from "./booking-rules";
import { createStayRequest } from "./stay-request";

export async function updateGuestPhone(phone) {
  const session = await auth();
  if (!session) throw new Error("You must be logged in");

  const cleaned = phone.toString().replace(/\D/g, "");
  if (cleaned.length !== 10) {
    throw new Error("Phone number must be exactly 10 digits");
  }

  const { error } = await supabaseAdmin
    .from("guests")
    .update({ phone: cleaned })
    .eq("id", session.user.guestId);

  if (error) throw new Error("Could not save phone number");
  return { success: true };
}

export async function createBooking(formData) {
  const retreatId = Number(formData.get("retreatId"));
  const type = getRetreatType(retreatId);

  const result = await createStayRequest({
    units: [{ id: retreatId, type }],
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    numGuests: Number(formData.get("numGuests")),
    observations: formData.get("observations"),
    packageName: `${type === "cabin" ? "Cabin" : "Room"} ${retreatId}`,
  });

  if (result.success) revalidatePath(`/retreats/${type}/${retreatId}`);
  return result;
}

export async function updateBooking(formData) {
  const session = await auth();
  if (!session) throw new Error("User must be Logged In!!");
  const bookingId = Number(formData.get("bookingId"));
  if (!bookingId) throw new Error("No Booking ID Specified!!");

  const guestBookings = await getBookings(session.user.guestId);
  const guestBookingIds = guestBookings.map((booking) => booking.id);

  if (!guestBookingIds.includes(bookingId))
    throw new Error("You are not allowed to update this booking");

  const [booking, { breakfastPrice }] = await Promise.all([
    getBooking(bookingId),
    getSettings(),
  ]);
  const updateData = {
    ...breakfastUpdate(
      booking,
      formData.get("hasBreakfast") === "true",
      breakfastPrice || 225,
    ),
    observations: sanitizeObservations(formData.get("observations")),
  };
  const { error } = await supabase
    .from("bookings")
    .update(updateData)
    .eq("id", bookingId)
    .select()
    .single();

  if (error) throw new Error("Booking could not be updated");

  revalidatePath(`/account/bookings/edit/${bookingId}`);
  revalidatePath("/account/bookings");
  return { success: true, redirect: "/account/bookings" };
}

export async function deleteReservation(bookingId) {
  const session = await auth();
  if (!session) throw new Error("User must be Logged In!!");

  if (!bookingId) throw new Error("No Booking ID Specified!!");

  const guestBookings = await getBookings(session.user.guestId);
  const guestBookingIds = guestBookings.map((booking) => booking.id);

  if (!guestBookingIds.includes(bookingId))
    throw new Error("You are not allowed to delete this booking");

  const booking = guestBookings.find((booking) => booking.id === bookingId);
  if (!canCancel(booking, toStayDay(new Date())))
    throw new Error("This booking can no longer be cancelled");
  // First delete related records from junction tables
  const { error: cabinsError } = await supabase
    .from("booking_cabins")
    .delete()
    .eq("bookingId", bookingId);

  if (cabinsError) throw new Error("Could not delete booking cabins");

  const { error: roomsError } = await supabase
    .from("booking_rooms")
    .delete()
    .eq("bookingId", bookingId);

  if (roomsError) throw new Error("Could not delete booking rooms");

  // Now delete the main booking
  const { error } = await supabase
    .from("bookings")
    .delete()
    .eq("id", bookingId);

  if (error) throw new Error("Booking could not be deleted");

  revalidatePath("/account/bookings");
}

export async function updateGuest(formData) {
  const session = await auth();
  if (!session) throw new Error("You must be Logged In!!");

  const [country, countryFlag] = formData.get("country").split("%");
  const idType = formData.get("idType");
  const idNumber = formData.get("idNumber");
  const phone = formData.get("phone");
  const fullName = formData.get("fullName");
  const address = formData.get("address");

  const isValidPhone =
    !phone ||
    /^[\+]?[1-9][\d]{0,15}$/.test(phone.toString().replace(/\D/g, ""));
  if (phone && !isValidPhone) throw new Error("Invalid phone number format");

  // Validate ID based on country and type
  if (country === "India") {
    if (!idType) throw new Error("Please select an ID type for India");
    if (!idNumber) throw new Error("Please enter your ID number");

    const isValid = validateIndianId(idType, idNumber);
    if (!isValid)
      throw new Error(`Invalid ${getIndianIdTypeName(idType)} number`);
  } else {
    if (!idType) throw new Error("Please select an ID type");
    if (!idNumber)
      throw new Error(
         `Please enter your ${idType === "passport" ? "passport" : "ID"} number`,
      );

    if (idType === "passport") {
      const isValid = validatePassport(idNumber);
      if (!isValid) throw new Error("Invalid passport number");
    }
  }

  // Handle Secure ID Storage (Private Bucket)
  const idFrontFile = formData.get("idFrontImage");
  const idBackFile = formData.get("idBackImage");
  let guestIDCard = undefined;
  let guestIDCardBack = undefined;

  const sanitizeFilename = (name) =>
    name.replace(/[^a-z0-9.]/gi, "-").replace(/-+/g, "-");

  if (
    idFrontFile instanceof File &&
    idFrontFile.size > 0 &&
    idFrontFile.name !== "undefined"
  ) {
    const sanitized = sanitizeFilename(idFrontFile.name);
    const fileName = `guest-${session.user.guestId}/${Date.now()}-front-${sanitized}`;
    
    const { error: frontError } = await supabaseAdmin.storage
      .from("guest-ids")
      .upload(fileName, idFrontFile, { upsert: true });

    if (frontError) throw new Error(`Failed to upload ID Front Image: ${frontError.message}`);
    guestIDCard = fileName;
  }

  if (
    idBackFile instanceof File &&
    idBackFile.size > 0 &&
    idBackFile.name !== "undefined"
  ) {
    const sanitized = sanitizeFilename(idBackFile.name);
    const fileName = `guest-${session.user.guestId}/${Date.now()}-back-${sanitized}`;
    
    const { error: backError } = await supabaseAdmin.storage
      .from("guest-ids")
      .upload(fileName, idBackFile, { upsert: true });

    if (backError) throw new Error(`Failed to upload ID Back Image: ${backError.message}`);
    guestIDCardBack = fileName;
  }

  const updateData = {
    fullName,
    address,
    country,
    countryFlag,
    nationalId: country === "India" ? idNumber || null : null,
    passport: country !== "India" ? idNumber || null : null,
    idType,
    phone: phone || null,
  };

  // Save relative paths for secure storage columns
  if (guestIDCard !== undefined) updateData.guestIDCard = guestIDCard;
  if (guestIDCardBack !== undefined) updateData.guestIDCardBack = guestIDCardBack;

  try {
    const { error } = await supabaseAdmin
      .from("guests")
      .update(updateData)
      .eq("id", session.user.guestId);

    if (error) {
      console.error("Supabase error:", error.message);
      return {
        success: false,
        message: `Update failed: ${error.message}`,
      };
    }

    revalidatePath("/account/profile");
    return { success: true, message: "Profile updated securely!" };
  } catch (error) {
    return { success: false, message: error.message };
  }
}

export async function signInAction(redirectTo = "/account") {
  await signIn("google", { redirectTo });
}

export async function signOutAction() {
  await signOut({ redirect: false });
  redirect("/");
}

// Validation functions
function validateIndianId(idType, idNumber) {
  const cleanedId = idNumber.replace(/\s/g, ""); // Remove spaces

  switch (idType) {
    case "aadhar":
      // Aadhar: 12 digits, no alphabet characters
      return /^\d{12}$/.test(cleanedId);

    case "pan":
      // PAN: 10 characters, 5 letters + 4 numbers + 1 letter
      return /^[A-Z]{5}\d{4}[A-Z]{1}$/.test(cleanedId);

    case "voter":
      // Voter ID: Alphanumeric, usually 10 characters (e.g. ABC1234567)
      return /^[A-Z0-9]{3,20}$/.test(cleanedId.toUpperCase());

    case "driver":
      // Driver's License: varies by state, basic length check
      return cleanedId.length >= 8 && cleanedId.length <= 20;

    case "passport":
      return validatePassport(cleanedId);

    case "other":
      // No strict format for other
      return cleanedId.length > 3;

    default:
      return false;
  }
}

function validatePassport(passportNumber) {
  // Passport: alphanumeric, 6-9 characters
  const cleaned = passportNumber.replace(/\s/g, "");
  return /^[A-Z0-9]{6,9}$/i.test(cleaned);
}

function getIndianIdTypeName(idType) {
  const typeMap = {
    aadhar: "Aadhar Card",
    pan: "PAN Card",
    voter: "Voter Card",
    driver: "Driver License",
    passport: "Passport",
    other: "Other Government ID",
  };
  return typeMap[idType] || "ID";
}

export async function extractIdDetailsAction(images) {
  const session = await auth();
  if (!session) throw new Error("You must be logged in!");

  const edgeFunctionUrl = `${process.env.SUPABASE_URL}/functions/v1/extract-id`;

  try {
    const response = await fetch(edgeFunctionUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // The function only accepts this site's server, not the public key
        Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      },
      body: JSON.stringify({ images }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("AI Service Error:", response.status, errText);
      // 400 means the document could not be read; anything else is our side
      throw new Error(
        response.status === 400
          ? "AI Service failed to read the document. Please try a clearer photo."
          : "ID scanning is unavailable right now. Please type in your details.",
      );
    }

    return await response.json();
  } catch (error) {
    console.error("Extraction error:", error);
    return { error: error.message || "Failed to extract details" };
  }
}

export async function placeOrderAction(bookingId, items) {
  const session = await auth();
  if (!session) throw new Error("You must be Logged In!!");

  const guestId = session.user.guestId;

  // Orders only go on the stay this guest is checked in to
  const checkedInBooking = await getCheckedInBooking(guestId);
  if (!checkedInBooking || checkedInBooking.id !== Number(bookingId)) {
    return {
      success: false,
      message: "You can order food once you have checked in.",
    };
  }
  bookingId = checkedInBooking.id;

  let pricedOrder;
  try {
    pricedOrder = orderLines(await getMenu(), items);
  } catch (error) {
    if (error instanceof BookingError) {
      return { success: false, message: error.message };
    }
    throw error;
  }
  const { lines, totalPrice } = pricedOrder;

  // Insert order header
  const { data: order, error: orderError } = await supabaseAdmin
    .from("orders")
    .insert([
      {
        bookingId,
        guestId,
        totalPrice,
        status: "ordered",
        isPaid: false,
        orderTime: new Date().toISOString(),
      },
    ])
    .select()
    .single();

  if (orderError) {
    console.error("Order insert error:", orderError);
    return {
      success: false,
      message: "Failed to place order. Please try again.",
    };
  }

  // Insert order items
  const orderItems = lines.map((line) => ({ ...line, orderId: order.id }));

  const { error: itemsError } = await supabaseAdmin
    .from("order_items")
    .insert(orderItems);

  if (itemsError) {
    // Rollback the order
    await supabaseAdmin.from("orders").delete().eq("id", order.id);
    console.error("Order items insert error:", itemsError);
    return {
      success: false,
      message: "Failed to save order items. Please try again.",
    };
  }

  revalidatePath("/account/menu");
  return {
    success: true,
    message: "Order placed successfully!",
    orderId: order.id,
  };
}
export async function checkBookingStatus() {
  const session = await auth();
  if (!session) return false;

  const booking = await getCheckedInBooking(session.user.guestId);
  return !!booking;
}
