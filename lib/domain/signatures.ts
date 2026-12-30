import { createHmac, timingSafeEqual } from "node:crypto";
export function signature(data: string | Buffer, secret: string) {
  return createHmac("sha256", secret).update(data).digest("hex");
}
export function verified(
  data: string | Buffer,
  provided: string,
  secret: string,
) {
  return (
    /^[a-f0-9]{64}$/i.test(provided) &&
    timingSafeEqual(
      Buffer.from(provided, "hex"),
      Buffer.from(signature(data, secret), "hex"),
    )
  );
}
