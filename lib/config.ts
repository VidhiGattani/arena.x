import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { z } from "zod";
const secretSchema = z.object({
  ARENAX_MAINTENANCE_TOKEN:z.string().optional(),
  REDIS_URL:z.string().optional(), RAZORPAY_KEY_ID:z.string().optional(), RAZORPAY_KEY_SECRET:z.string().optional(), RAZORPAY_WEBHOOK_SECRET:z.string().optional(),
  DATABASE_URL: z.string().optional(), BETTER_AUTH_SECRET: z.string().optional(),
  RESEND_API_KEY: z.string().optional(), EMAIL_FROM: z.string().optional(),
  UPSTASH_REDIS_REST_URL: z.string().optional(), UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
});
type Secrets = z.infer<typeof secretSchema>;
let cached: Promise<Secrets> | undefined;
// Amplify compute reads an encrypted JSON parameter using its IAM role.
export function getSecrets(): Promise<Secrets> {
  if (!cached) {
    cached = (async () => {
      const local = secretSchema.parse(process.env);
      const parameter = process.env.ARENA_SECRET_PARAMETER;
      if (!parameter) return local;
      const result = await new SSMClient({}).send(new GetParameterCommand({ Name: parameter, WithDecryption: true }));
      if (!result.Parameter?.Value) throw new Error("Backend configuration is unavailable");
      return { ...local, ...secretSchema.parse(JSON.parse(result.Parameter.Value)) };
    })().catch((error: unknown) => { cached = undefined; throw error; });
  }
  return cached;
}
export function required(value: string | undefined, name: string): string {
  if (!value) throw new Error(name + " is not configured");
  return value;
}
