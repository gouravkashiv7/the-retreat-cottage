"use server";

import { revalidatePath } from "next/cache";
import { auth } from "./auth";
import { getRetreatType } from "./booking-helpers";
import { createStayRequest } from "./stay-request";
import { supabaseAdmin } from "./supabase";

const PACKAGE_PATHS = {
  "First Floor": "/booking/first",
  "Ground Floor": "/booking/ground",
  "Complete Villa": "/booking/villa",
};

export async function createPackageBooking(formData) {
  // Check if phone is provided in formData (from a new input field)
  const phone = formData.get("phone");
  if (phone) {
    const session = await auth();
    if (!session) return { error: "Please sign in first." };
    const { error: guestError } = await supabaseAdmin
      .from("guests")
      .update({ phone })
      .eq("id", session.user.guestId);

    if (guestError) console.error("Could not update guest phone:", guestError);
  }

  const packageName = formData.get("packageName");
  const retreatIds = JSON.parse(formData.get("retreatIds")).map(Number);

  const result = await createStayRequest({
    units: retreatIds.map((id) => ({ id, type: getRetreatType(id) })),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    numGuests: Number(formData.get("numGuests")),
    observations: formData.get("observations"),
    packageName,
  });

  if (result.success && PACKAGE_PATHS[packageName]) {
    revalidatePath(PACKAGE_PATHS[packageName]);
  }
  return result;
}
