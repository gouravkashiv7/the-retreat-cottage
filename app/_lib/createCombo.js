"use server";

import { revalidatePath } from "next/cache";
import { createStayRequest } from "./stay-request";

export async function createCombo(formData) {
  const comboId = formData.get("comboId");
  const retreats = JSON.parse(formData.get("bookedRetreats"));

  const result = await createStayRequest({
    units: retreats.map(({ id, type }) => ({ id, type })),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    numGuests: Number(formData.get("numGuests")),
    observations: formData.get("observations"),
    packageName: `Combo: ${comboId}`,
    fullCabinIds: retreats.filter((r) => r.isFull).map((r) => r.id),
  });

  if (result.success) revalidatePath(`/combo/${comboId}`);
  return result;
}
