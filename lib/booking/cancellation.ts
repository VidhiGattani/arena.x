import { database, lockMatch, reject } from "./common";
import { isDemoOrder } from "./gateway";
import { advanceOffers } from "./waitlist";

export async function sendRefund(id: string) {
  const db = await database();
  await db.begin(async (tx) => {
    const [job] =
      await tx`select payment_id,submitted_at from booking_refunds where order_id=${id} for update`;
    if (!job || job.submitted_at) return;
    const [order] =
      await tx`select gateway_order_id from orders where id=${id}`;
    if (!order || !isDemoOrder(order.gateway_order_id, id))
      reject(
        409,
        "ORDER_MISMATCH",
        "A non-demo payment requires a provider refund.",
      );
    await tx`update orders set status='refunded' where id=${id} and status='refund_pending'`;
    await tx`update booking_refunds set submitted_at=now() where order_id=${id}`;
  });
}

export async function cancelBooking(user: string, id: string) {
  const db = await database();
  const status = await db.begin(async (tx) => {
    const [owner] =
      await tx`select match_id from orders where id=${id} and user_id=${user}`;
    if (!owner) reject(404, "NOT_FOUND", "Order not found.");
    await lockMatch(tx, owner.match_id);
    const [order] =
      await tx`select o.status,m.starts_at>now() as future,o.gateway_order_id from orders o join matches m on m.id=o.match_id where o.id=${id} for update of o`;
    const [queued] =
      await tx`select order_id from booking_refunds where order_id=${id}`;
    if (queued) return order.status;
    if (order.status !== "confirmed" || !order.future)
      reject(
        409,
        "CANNOT_CANCEL",
        "Only unused bookings for upcoming matches can be cancelled.",
      );
    const [used] =
      await tx`select t.id from tickets t join booking_seats b on b.id=t.booking_seat_id where b.order_id=${id} and t.used_at is not null`;
    if (used)
      reject(409, "ALREADY_USED", "This booking has an admitted ticket.");
    if (!isDemoOrder(order.gateway_order_id, id))
      reject(
        409,
        "ORDER_MISMATCH",
        "A non-demo payment requires a provider refund.",
      );
    const [payment] =
      await tx`select payload->>'payment' as id from payment_events where payload->>'order'=${order.gateway_order_id} and payload->>'event'='payment.captured' order by processed_at,event_id limit 1`;
    if (!payment?.id)
      reject(
        409,
        "PAYMENT_NOT_FOUND",
        "The captured payment could not be matched.",
      );
    await tx`insert into booking_refunds(order_id,payment_id) values(${id},${payment.id})`;
    await tx`update booking_seats set cancelled_at=now() where order_id=${id} and cancelled_at is null`;
    await tx`update orders set status='refund_pending' where id=${id}`;
    await tx`insert into audit_log(actor,action,target) values(${user},'cancel_booking',${id})`;
    await advanceOffers(tx, owner.match_id);
    return "refund_pending";
  });
  if (status === "refund_pending") {
    try {
      await sendRefund(id);
      return { status: "refunded" };
    } catch {
      /* A saved refund is retried by maintenance. */
    }
  }
  return { status };
}
