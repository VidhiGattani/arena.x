import { Resend } from "resend";
import { getSecrets } from "@/lib/config";
import { database, lockMatch } from "./common";
import { sendRefund } from "./cancellation";
import { advanceOffers } from "./waitlist";

export async function maintainBookings() {
  const db = await database(),
    s = await getSecrets();
  const matches =
    await db`select distinct w.match_id from waitlist_entries w join matches m on m.id=w.match_id where m.starts_at>now() and (w.status='waiting' or (w.status='offered' and w.expires_at<=now()))`;
  for (const { match_id } of matches) {
    await db.begin(async (tx) => {
      await lockMatch(tx, match_id);
      await advanceOffers(tx, match_id);
    });
  }
  const jobs =
    await db`select order_id from booking_refunds where submitted_at is null limit 10`;
  const refunds = await Promise.allSettled(
    jobs.map((job) => sendRefund(job.order_id)),
  );
  let emailsFailed = 0;
  if (s.RESEND_API_KEY && s.EMAIL_FROM && process.env.BETTER_AUTH_URL) {
    const resend = new Resend(s.RESEND_API_KEY);
    const notices =
      await db`select w.id,w.offer_id,w.expires_at,u.email,m.title from waitlist_entries w join users u on u.id=w.user_id join matches m on m.id=w.match_id where w.status='offered' and w.expires_at>now() and m.starts_at>now() and w.notified_at is null order by w.expires_at limit 20`;
    for (const row of notices) {
      try {
        const url = new URL("/tickets", process.env.BETTER_AUTH_URL);
        const response = await resend.emails.send(
          {
            from: s.EMAIL_FROM,
            to: row.email,
            subject: "ArenaX seat offer",
            text: `A seat for ${row.title} is held until ${new Date(row.expires_at).toISOString()}. Open My tickets to claim it: ${url}`,
          },
          { idempotencyKey: "offer/" + row.offer_id },
        );
        if (response.error) {
          emailsFailed++;
          continue;
        }
        await db`update waitlist_entries set notified_at=now() where id=${row.id} and offer_id=${row.offer_id}`;
      } catch {
        emailsFailed++;
      }
    }
  }
  return {
    refundsFailed: refunds.filter((r) => r.status === "rejected").length,
    emailsFailed,
  };
}
