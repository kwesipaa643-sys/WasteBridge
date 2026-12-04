import PDFDocument from "pdfkit";
import { auth } from "@/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const u = (await auth())?.user as any;
  if (!u || !["ADMIN", "AGENCY"].includes(u.role) || !u.companyId) return new Response("Forbidden", { status: 403 });
  const logs = await db.serviceLog.findMany({ where: { order: { companyId: u.companyId } }, include: { order: true }, orderBy: { createdAt: "desc" }, take: 500 });
  const doc = new PDFDocument({ margin: 40 });
  const chunks: Buffer[] = [];
  doc.on("data", (c) => chunks.push(c));
  const done = new Promise<void>((r) => doc.on("end", () => r()));
  doc.fontSize(18).text("Service verification report");
  doc.fontSize(9).fillColor("#555").text(`Generated ${new Date().toISOString()}`).moveDown();
  doc.fillColor("#000").fontSize(10);
  for (const l of logs) doc.text(`${l.createdAt.toISOString().slice(0, 16)}  ${l.status}  ${l.order.address}${l.photoUrl ? "  [photo]" : ""}`);
  doc.end(); await done;
  return new Response(Buffer.concat(chunks), { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="service-report.pdf"' } });
}
