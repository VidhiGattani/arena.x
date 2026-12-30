import { database, lockMatch } from "./common";
import { sendRefund } from "./cancellation";
import { advanceOffers } from "./waitlist";

export async function maintainBookings() {
  const db = await database();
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
  return {
    refundsFailed: refunds.filter((r) => r.status === "rejected").length,
    emailsFailed: 0,
  };
}
