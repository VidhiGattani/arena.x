import { ownedHold } from "@/lib/redis/holds";
import { signature } from "@/lib/domain/signatures";
import { database, reject } from "./common";
import { demoWebhookSecret, isDemoOrder } from "./gateway";
import { paymentEvent } from "./payments";

export async function completeDemoPayment(
  user: string,
  id: string,
  outcome: "success" | "failure",
) {
  const db = await database();
  const [order] =
    await db`select status,amount_paise,gateway_order_id from orders where id=${id} and user_id=${user}`;
  if (!order) reject(404, "NOT_FOUND", "Order not found.");
  if (!isDemoOrder(order.gateway_order_id, id))
    reject(409, "ORDER_MISMATCH", "This order cannot use demo payments.");
  if (order.status !== "pending") return { status: order.status };
  await ownedHold(id, user);
  const status = outcome === "success" ? "captured" : "failed";
  const raw = Buffer.from(
    JSON.stringify({
      event: "payment." + status,
      payload: {
        payment: {
          entity: {
            id: "demo_payment_" + id,
            order_id: order.gateway_order_id,
            amount: order.amount_paise,
            currency: "INR",
            status,
          },
        },
      },
    }),
  );
  // A single event ID makes repeated or conflicting submits settle only once.
  const eventId = "demo-payment:" + id;
  await paymentEvent(raw, signature(raw, await demoWebhookSecret()), eventId);
  const [settled] = await db`select status from orders where id=${id}`;
  return { status: settled.status };
}
