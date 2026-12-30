import { getSecrets, required } from "@/lib/config";
import { reject } from "./common";
async function gateway(
  path: string,
  body?: object,
  headers?: Record<string, string>,
) {
  const s = await getSecrets(),
    key = required(s.RAZORPAY_KEY_ID, "Razorpay key"),
    secret = required(s.RAZORPAY_KEY_SECRET, "Razorpay secret");
  const res = await fetch("https://api.razorpay.com/v1/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization:
        "Basic " + Buffer.from(key + ":" + secret).toString("base64"),
      "Content-Type": "application/json",
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });
  if (!res.ok)
    reject(
      503,
      "PAYMENT_UNAVAILABLE",
      "The payment provider is temporarily unavailable.",
    );
  return res.json();
}
export async function gatewayOrder(
  receipt: string,
  amount: number,
  known?: string,
) {
  const keyId = required((await getSecrets()).RAZORPAY_KEY_ID, "Razorpay key");
  if (known) return { gatewayOrderId: known, keyId };
  const list = await gateway("orders?receipt=" + encodeURIComponent(receipt));
  const order =
    list.items.find((o: { receipt: string }) => o.receipt === receipt) ??
    (await gateway("orders", { amount, currency: "INR", receipt }));
  if (
    order.receipt !== receipt ||
    order.amount !== amount ||
    order.currency !== "INR" ||
    typeof order.id !== "string"
  )
    reject(409, "ORDER_MISMATCH", "Payment order details do not match.");
  return { gatewayOrderId: order.id as string, keyId };
}
export async function refund(payment: string, receipt: string) {
  await gateway(
    "payments/" + encodeURIComponent(payment) + "/refund",
    { receipt },
    { "X-Refund-Idempotency": receipt },
  );
}
