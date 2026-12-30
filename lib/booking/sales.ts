import { randomUUID } from "node:crypto";
import { database, ids, lockMatch, reject } from "./common";
import {
  extend,
  heldIds,
  limit,
  ownedHold,
  release,
  reserve,
} from "@/lib/redis/holds";
import { totalPaise } from "@/lib/domain/pricing";
import { getSecrets, required } from "@/lib/config";
import { advanceOffers } from "./waitlist";
import { gatewayOrder } from "./gateway";
export async function holdSeats(user: string, match: number, input: unknown) {
  const seats = ids.parse(input);
  await limit(user, "hold");
  const db = await database();
  return db.begin(async (tx) => {
    await lockMatch(tx, match);
    await advanceOffers(tx, match);
    const prices =
      await tx`select ms.price_paise from match_seats ms join matches m on m.id=ms.match_id join seats s on s.id=ms.seat_id join sections sc on sc.id=s.section_id and sc.stadium_id=m.stadium_id
  where ms.match_id=${match} and ms.seat_id in ${tx(seats)} and ms.sellable and not exists(select 1 from waitlist_entries w where w.match_id=ms.match_id and w.seat_id=ms.seat_id and w.status='offered' and w.expires_at>now()) and m.sales_open_at<=now() and m.starts_at>now() and not exists(select 1 from booking_seats b where b.match_id=ms.match_id and b.seat_id=ms.seat_id and b.cancelled_at is null)`;
    if (prices.length !== seats.length)
      reject(409, "SEAT_TAKEN", "Seats are unavailable or sales are closed.");
    const h = {
      userId: user,
      matchId: match,
      seatIds: seats,
      holdId: randomUUID(),
      amountPaise: totalPaise(prices.map((p) => p.price_paise)),
      expiresAt: Date.now() + 480000,
    };
    await reserve(h);
    return h;
  });
}
export async function standAvailability(match: number, section?: number) {
  const db = await database();
  const listed =
    await db`select s.section_id, ms.seat_id, b.id is not null as sold, exists(select 1 from waitlist_entries w where w.match_id=ms.match_id and w.seat_id=ms.seat_id and w.status='offered' and w.expires_at>now()) as offered
    from match_seats ms join matches m on m.id=ms.match_id join seats s on s.id=ms.seat_id
    join sections sc on sc.id=s.section_id and sc.stadium_id=m.stadium_id
    left join booking_seats b on b.match_id=ms.match_id and b.seat_id=ms.seat_id and b.cancelled_at is null
    where ms.match_id=${match} and ms.sellable ${section === undefined ? db`` : db`and s.section_id=${section}`}`;
  const held = new Set(await heldIds(match));
  const stands: Record<
    number,
    { available: number; sold: number[]; held: number[] }
  > = {};
  for (const seat of listed) {
    const state = (stands[seat.section_id] ??= {
      available: 0,
      sold: [],
      held: [],
    });
    if (seat.sold) state.sold.push(seat.seat_id);
    else if (seat.offered || held.has(seat.seat_id))
      state.held.push(seat.seat_id);
    else state.available++;
  }
  return stands;
}
export async function availability(match: number, section: number) {
  const state = (await standAvailability(match, section))[section];
  return { sold: state?.sold ?? [], held: state?.held ?? [] };
}
export async function releaseOwned(user: string, id: string) {
  const h = await ownedHold(id, user),
    db = await database();
  await db.begin(async (tx) => {
    await lockMatch(tx, h.matchId);
    const [o] = await tx`select id from orders where id=${id}`;
    if (o) reject(409, "CHECKOUT_STARTED", "Payment has already started.");
    await release(h);
  });
}
export async function checkout(user: string, id: string, key: string) {
  await limit(user, "checkout");
  const db = await database();
  const config = await getSecrets();
  required(config.RAZORPAY_KEY_ID, "Razorpay key");
  required(config.RAZORPAY_KEY_SECRET, "Razorpay secret");
  required(config.RAZORPAY_WEBHOOK_SECRET, "Webhook secret");
  await db.begin(async (tx) => {
    const h = await ownedHold(id, user);
    await lockMatch(tx, h.matchId);
    await ownedHold(id, user);
    const [existing] =
      await tx`select * from orders where user_id=${user} and (id=${id} or idempotency_key=${key})`;
    if (existing && (existing.id !== id || existing.idempotency_key !== key))
      reject(
        409,
        "KEY_CONFLICT",
        "This checkout key belongs to another request.",
      );
    if (existing?.status && existing.status !== "pending")
      reject(409, "ORDER_CLOSED", "This order is closed.");
    if (!existing) {
      if (!h.waitlistOffer) await extend(h);
      await tx`insert into orders(id,user_id,match_id,seat_ids,amount_paise,idempotency_key) values(${id},${user},${h.matchId},${"{" + h.seatIds.join(",") + "}"}::int[],${h.amountPaise},${key})`;
    }
  });
  // Commit the stable receipt before contacting the gateway so retries can recover it.
  return db.begin(async (tx) => {
    const [orderRow] =
      await tx`select * from orders where id=${id} and user_id=${user} for update`;
    const h = await ownedHold(id, user);
    if (orderRow.status !== "pending")
      reject(409, "ORDER_CLOSED", "This order is closed.");
    const order = await gatewayOrder(
      id,
      orderRow.amount_paise,
      orderRow.gateway_order_id,
    );
    await tx`update orders set gateway_order_id=${order.gatewayOrderId} where id=${id}`;
    return { id, amountPaise: h.amountPaise, ...order };
  });
}
