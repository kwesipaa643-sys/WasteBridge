"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { saveImage } from "@/lib/storage";
import { publish } from "@/lib/realtime";

const orderIdSchema = z.string().cuid();
const coordsSchema = z.object({
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
});

/** Driver uploads a proof-of-service photo for an assigned job. */
export async function addProof(fd: FormData): Promise<{ ok?: boolean; error?: string }> {
  const user = await requireRole("DRIVER");
  const parsedId = orderIdSchema.safeParse(fd.get("orderId"));
  if (!parsedId.success) return { error: "Invalid job ID" };

  const photo = fd.get("photo");
  if (!(photo instanceof File) || photo.size === 0) {
    return { error: "Please attach a photo" };
  }

  const order = await db.order.findFirst({
    where: { id: parsedId.data, driver: { userId: user.id } },
  });
  if (!order) return { error: "Job not found" };

  let photoUrl: string;
  try {
    photoUrl = await saveImage(photo);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to save photo" };
  }

  await db.serviceLog.create({
    data: { orderId: order.id, status: order.status, photoUrl },
  });

  await publish(order.companyId, "orders-changed");
  revalidatePath("/driver");
  revalidatePath("/admin/reports");
  return { ok: true };
}

/** Driver streams live GPS coordinates for their assigned truck. */
export async function reportLocation(lat: number, lng: number) {
  const user = await requireRole("DRIVER");
  const coords = coordsSchema.parse({ lat, lng });

  const driver = await db.driver.findUnique({ where: { userId: user.id } });
  if (!driver?.truckId) return;

  await db.truck.update({
    where: { id: driver.truckId },
    data: { lat: coords.lat, lng: coords.lng },
  });

  if (user.companyId) {
    await publish(user.companyId, "fleet-moved");
  }
}
