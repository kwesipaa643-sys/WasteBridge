import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { stripe } from "@/lib/stripe";

export async function POST(req: Request) {
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) return NextResponse.json({ error: "not configured" }, { status: 503 });
  const body = await req.text(); // raw body required for signature check
  let event;
  try { event = stripe.webhooks.constructEvent(body, req.headers.get("stripe-signature") ?? "", process.env.STRIPE_WEBHOOK_SECRET); }
  catch { return NextResponse.json({ error: "bad signature" }, { status: 400 }); }

  if (event.type === "checkout.session.completed") {
    const s = event.data.object as any;
    const invoiceId = s.metadata?.invoiceId as string | undefined;
    if (invoiceId) {
      const inv = await db.invoice.findUnique({ where: { id: invoiceId } });
      if (inv && inv.status !== "PAID") {
        await db.$transaction([
          db.invoice.update({ where: { id: invoiceId }, data: { status: "PAID", stripeId: s.id } }),
          db.payment.create({ data: { invoiceId, amountCents: s.amount_total ?? inv.amountCents, stripeId: s.payment_intent } }),
        ]);
      }
    }
  }
  return NextResponse.json({ received: true });
}
