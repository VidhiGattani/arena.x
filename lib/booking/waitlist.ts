import { randomUUID } from "node:crypto";
import { database, lockMatch, reject, type Tx } from "./common";
import { activeHold, heldIds, release, reserve } from "@/lib/redis/holds";

export async function advanceOffers(tx: Tx, match: number) {
  await tx`update waitlist_entries set status='expired' where match_id=${match} and status='offered' and expires_at<=now()`;
  const open =
    await tx`select distinct b.seat_id,s.section_id from booking_seats b join seats s on s.id=b.seat_id
 join matches m on m.id=b.match_id join match_seats ms on ms.match_id=b.match_id and ms.seat_id=b.seat_id
 where b.match_id=${match} and b.cancelled_at is not null and m.starts_at>now() and ms.sellable
 and exists(select 1 from waitlist_entries w where w.match_id=b.match_id and w.section_id=s.section_id and w.status='waiting')
 and not exists(select 1 from booking_seats a where a.match_id=b.match_id and a.seat_id=b.seat_id and a.cancelled_at is null)
 and not exists(select 1 from waitlist_entries w where w.match_id=b.match_id and w.seat_id=b.seat_id and w.status='offered')
 order by b.seat_id`;
  if (!open.length) return;
  const held = new Set(await heldIds(match));
  for (const seat of open) {
    if (held.has(seat.seat_id)) continue;
    const [next] =
      await tx`select id from waitlist_entries where match_id=${match} and section_id=${seat.section_id} and status='waiting' order by created_at,id limit 1`;
    if (next)
      await tx`update waitlist_entries set status='offered', seat_id=${seat.seat_id}, offer_id=${randomUUID()}, expires_at=now()+interval '15 minutes' where id=${next.id}`;
  }
}

export async function joinWaitlist(
  user: string,
  match: number,
  section: number,
) {
  const db = await database();
  return db.begin(async (tx) => {
    await lockMatch(tx, match);
    const [valid] =
      await tx`select ms.seat_id from match_seats ms join matches m on m.id=ms.match_id join seats s on s.id=ms.seat_id join sections sc on sc.id=s.section_id and sc.stadium_id=m.stadium_id where m.id=${match} and s.section_id=${section} and ms.sellable and m.starts_at>now() limit 1`;
    if (!valid) reject(404, "NOT_FOUND", "Stand unavailable.");
    const [entry] =
      await tx`insert into waitlist_entries(user_id,match_id,section_id) values(${user},${match},${section}) on conflict (user_id,match_id,section_id) where status in ('waiting','offered') do update set user_id=excluded.user_id returning id`;
    await advanceOffers(tx, match);
    return { id: entry.id };
  });
}

export async function myWaitlist(user: string) {
  const db = await database();
  return db`select w.id,w.status,w.expires_at as "expiresAt",m.title,sc.name as section from waitlist_entries w join matches m on m.id=w.match_id join sections sc on sc.id=w.section_id
 where w.user_id=${user} and w.status in ('waiting','offered') and m.starts_at>now() order by w.created_at`;
}

export async function changeOffer(user: string, id: string, claim: boolean) {
  const db = await database();
  return db.begin(async (tx) => {
    const [entry] =
      await tx`select match_id from waitlist_entries where id=${id} and user_id=${user}`;
    if (!entry) reject(404, "NOT_FOUND", "Waitlist entry not found.");
    await lockMatch(tx, entry.match_id);
    await advanceOffers(tx, entry.match_id);
    const [w] =
      await tx`select w.*,ms.price_paise,m.starts_at>now() as upcoming from waitlist_entries w join matches m on m.id=w.match_id left join match_seats ms on ms.match_id=w.match_id and ms.seat_id=w.seat_id where w.id=${id}`;
    if (!claim) {
      if (!["waiting", "offered"].includes(w.status)) return { left: true };
      if (w.offer_id) {
        const [o] = await tx`select id from orders where id=${w.offer_id}`;
        if (o)
          reject(
            409,
            "CHECKOUT_STARTED",
            "Checkout has started for this offer.",
          );
        const h = await activeHold(user);
        if (h && h.holdId === w.offer_id) await release(h);
      }
      await tx`update waitlist_entries set status='left' where id=${id}`;
      await advanceOffers(tx, w.match_id);
      return { left: true };
    }
    if (
      w.status !== "offered" ||
      !w.upcoming ||
      new Date(w.expires_at).getTime() <= Date.now()
    )
      reject(409, "OFFER_ENDED", "This offer is unavailable or has expired.");
    const active = await activeHold(user);
    if (active && active.holdId === w.offer_id)
      return { holdId: active.holdId };
    const h = {
      holdId: w.offer_id,
      userId: user,
      matchId: w.match_id,
      seatIds: [w.seat_id],
      amountPaise: w.price_paise,
      expiresAt: new Date(w.expires_at).getTime(),
      waitlistOffer: true,
    };
    await reserve(h);
    return { holdId: h.holdId };
  });
}
