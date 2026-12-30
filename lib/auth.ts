import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { getDb } from "@/lib/db";
import { user, session, account, verification, rateLimit } from "@/lib/db/schema";
import { getSecrets, required } from "@/lib/config";
async function createAuth() {
  const [db, secrets] = await Promise.all([getDb(), getSecrets()]);
  const secret = required(secrets.BETTER_AUTH_SECRET, "BETTER_AUTH_SECRET");
  if (secret.length < 32) throw new Error("BETTER_AUTH_SECRET must have at least 32 characters");
  const baseURL = required(process.env.BETTER_AUTH_URL, "BETTER_AUTH_URL");
  return betterAuth({
    baseURL, secret,
    database: drizzleAdapter(db, { provider: "pg", schema: { user, session, account, verification, rateLimit } }),
    user: { additionalFields: { role: { type: "string", defaultValue: "fan", input: false } } },
    emailAndPassword: { enabled: true, requireEmailVerification: false },
    rateLimit: { enabled: true, storage: "database", window: 60, max: 20 },
  });
}
let auth: ReturnType<typeof createAuth> | undefined;
export function getAuth() {
  if (!auth) auth = createAuth().catch((error: unknown) => { auth = undefined; throw error; });
  return auth;
}
