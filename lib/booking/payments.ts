import { randomBytes } from "node:crypto";
import { z } from "zod";
import { verified } from "@/lib/domain/signatures";
import { getSecrets, required } from "@/lib/config";
import { owners, readHold, release } from "@/lib/redis/holds";
import { database, lockMatch, reject } from "./common";
import { advanceOffers } from "./waitlist";
import { refund } from "./gateway";
const paymentSchema = z.object({
  id: z.string().min(1),
  order_id: z.string().min(1),
  amount: z.number().int(),
  currency: z.string(),
  status: z.string(),
});
export async function paymentEvent(raw: Buffer, sig: string, eventId: string) {
  const secret = required(
    (await getSecrets()).RAZORPAY_WEBHOOK_SECRET,
    "Webhook secret",
  );
  if (!verified(raw, sig, secret))
    reject(401, "INVALID_SIGNATURE", "Signature verification failed.");
  const event = JSON.parse(raw.toString());
  if (event.event === "refund.processed") {
    const r = z
      .object({
        payment_id: z.string(),
        receipt: z.uuid(),
        status: z.literal("processed"),
      })
      .safeParse(event.payload?.refund?.entity);
    if (!r.success) return;
    const db = await database();
    await db`update orders set status='refunded' where id=${r.data.receipt} and status='refund_pending' and exists(select 1 from payment_events where payload->>'payment'=${r.data.payment_id} and payload->>'order'=orders.gateway_order_id and payload->>'event'='payment.captured')`;
    return;
  }
  if (!["payment.captured", "payment.failed"].includes(event.event)) return;
  const p = paymentSchema.parse(event.payload.payment.entity);
  if (!eventId || eventId.length > 200 || p.status !== event.event.slice(8))
    reject(400, "INVALID_EVENT", "Invalid payment event.");
  const db = await database();
  const completed = await db.begin(async (tx) => {
    const [record] =
      await tx`select match_id from orders where gateway_order_id=${p.order_id}`;
    if (!record)
      reject(503, "ORDER_UNKNOWN", "Payment order is not available yet.");
    await lockMatch(tx, record.match_id);
    const [o] =
      await tx`select * from orders where gateway_order_id=${p.order_id} for update`;
    if (!o) reject(503, "ORDER_UNKNOWN", "Payment order is not available yet.");

    const recorded =
      await tx`insert into payment_events(event_id,payload) values(${eventId},${tx.json({ event: event.event, payment: p.id, order: p.order_id })}) on conflict do nothing returning event_id`;
    if (!recorded.length) return;
    if (p.status === "failed") {
      await tx`update orders set status='failed' where id=${o.id} and status='pending'`;
      return;
    }
    if (["confirmed", "refunded", "refund_pending"].includes(o.status)) return;
    await advanceOffers(tx, o.match_id);
    const reserved =
      await tx`select id from waitlist_entries where match_id=${o.match_id} and seat_id in ${tx(o.seat_ids)} and status='offered' and expires_at>now() and offer_id<>${o.id}`;
    const taken =
      await tx`select id from booking_seats where match_id=${o.match_id} and seat_id in ${tx(o.seat_ids)} and cancelled_at is null`;
    const current = await owners(o.match_id, o.seat_ids);
    if (
      taken.length ||
      reserved.length ||
      current.some((owner) => owner && owner !== o.id) ||
      p.amount !== o.amount_paise ||
      p.currency !== "INR"
    ) {
      await refund(p.id, o.id);
      await tx`update orders set status='refund_pending' where id=${o.id}`;
    } else {
      for (const seat of o.seat_ids) {
        const [b] =
          await tx`insert into booking_seats(order_id,match_id,seat_id) values(${o.id},${o.match_id},${seat}) returning id`;
        await tx`insert into tickets(booking_seat_id,secret) values(${b.id},${randomBytes(32).toString("hex")})`;
      }
      await tx`update waitlist_entries set status='booked' where offer_id=${o.id}`;
      await tx`update orders set status='confirmed' where id=${o.id}`;
    }
    return o.id as string;
  });
  if (completed) {
    const h = await readHold(completed);
    if (h) await release(h);
  }
}
