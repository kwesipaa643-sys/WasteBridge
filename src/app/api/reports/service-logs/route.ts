import { auth } from "@/auth";
import { db } from "@/lib/db";

// CSV export of service verification logs. ADMIN and AGENCY only, scoped to the user's company.
const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`; // also blocks CSV formula injection

export async function GET() {
  const u = (await auth())?.user as any;
  if (!u || !["ADMIN", "AGENCY"].includes(u.role) || !u.companyId) return new Response("Forbidden", { status: 403 });
  const logs = await db.serviceLog.findMany({ where: { order: { companyId: u.companyId } }, include: { order: true }, orderBy: { createdAt: "desc" }, take: 5000 });
  const rows = [["Time", "Order", "Type", "Address", "Status", "Note", "Photo", "Lat", "Lng"],
    ...logs.map((l) => [l.createdAt.toISOString(), l.orderId, l.order.type, l.order.address, l.status, l.note, l.photoUrl, l.lat, l.lng])];
  return new Response(rows.map((r) => r.map(esc).join(",")).join("\n"), {
    headers: { "Content-Type": "text/csv", "Content-Disposition": 'attachment; filename="service-logs.csv"' },
  });
}
