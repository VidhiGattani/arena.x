import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { Resend } from "resend";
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
    emailAndPassword: { enabled: true, requireEmailVerification: true },
    emailVerification: {
      sendOnSignUp: true, sendOnSignIn: true,
      sendVerificationEmail: async ({ user: recipient, url }) => {
        const mailbox = process.env.ARENAX_LOCAL_MAILBOX;
        if(mailbox && !process.env.ARENA_SECRET_PARAMETER && ["localhost","127.0.0.1"].includes(new URL(baseURL).hostname)){
          const {appendFile}=await import("node:fs/promises");
          await appendFile(mailbox,JSON.stringify({to:recipient.email,url})+"\n",{mode:0o600});
          return;
        }
        const resend = new Resend(required(secrets.RESEND_API_KEY, "RESEND_API_KEY"));
        const result = await resend.emails.send({
          from: required(secrets.EMAIL_FROM, "EMAIL_FROM"), to: recipient.email,
          subject: "Verify your ArenaX email", text: "Verify your email by opening this link: " + url,
        });
        if (result.error) throw new Error("Verification email could not be sent");
      },
    },
    rateLimit: { enabled: true, storage: "database", window: 60, max: 20 },
  });
}
let auth: ReturnType<typeof createAuth> | undefined;
export function getAuth() {
  if (!auth) auth = createAuth().catch((error: unknown) => { auth = undefined; throw error; });
  return auth;
}
