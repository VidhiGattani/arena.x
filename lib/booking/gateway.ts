import { getSecrets, required } from "@/lib/config";
import { signature } from "@/lib/domain/signatures";

export function demoOrderId(orderId: string) {
  return "demo_" + orderId;
}

export function isDemoOrder(gatewayOrderId: string | null, orderId: string) {
  return gatewayOrderId === demoOrderId(orderId);
}

// Separate demo event signing from session signing without another secret to configure.
export async function demoWebhookSecret() {
  return signature(
    "arenax:demo-payment:v1",
    required((await getSecrets()).BETTER_AUTH_SECRET, "Auth secret"),
  );
}
