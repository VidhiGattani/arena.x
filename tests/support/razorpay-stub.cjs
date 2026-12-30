// Loaded only in the isolated HTTP integration server.
const originalFetch = globalThis.fetch;
const orders = new Map();
globalThis.fetch = async function (input, init) {
  const url = new URL(
    typeof input === "string" || input instanceof URL ? input : input.url,
  );
  if (url.hostname !== "api.razorpay.com") return originalFetch(input, init);
  if (url.pathname !== "/v1/orders") throw new Error("Unexpected gateway path");
  const req = new Request(input, init);
  if (req.method === "GET") {
    const order = orders.get(url.searchParams.get("receipt"));
    return Response.json({ items: order ? [order] : [] });
  }
  const body = await req.json();
  if (orders.has(body.receipt)) return Response.json({}, { status: 400 });
  const order = { ...body, id: "order_" + body.receipt };
  orders.set(body.receipt, order);
  return Response.json(order);
};
