import { beforeAll, afterAll, expect, it, describe, vi } from "vitest";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import Redis from "ioredis";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import {
  holdSeats,
  checkout,
  releaseOwned,
  availability,
} from "@/lib/booking/sales";
import { paymentEvent } from "@/lib/booking/payments";
import { myTickets, ticketCode, admit } from "@/lib/booking/ticketing";
import { signature } from "@/lib/domain/signatures";
import { cancelBooking, sendRefund } from "@/lib/booking/cancellation";
import {
  advanceOffers,
  changeOffer,
  joinWaitlist,
  myWaitlist,
} from "@/lib/booking/waitlist";
import { database, lockMatch } from "@/lib/booking/common";

describe.skipIf(
  !process.env.ARENAX_TEST_POSTGRES || !process.env.ARENAX_TEST_REDIS,
)("real booking storage", () => {
  const name = "arenax_test_" + randomUUID().replaceAll("-", "");
  const actor = randomUUID(),
    other = randomUUID(),
    nextUser = randomUUID();
  let sql: postgres.Sql,
    admin: postgres.Sql,
    redis: Redis,
    match: number,
    seats: number[],
    section: number;
  let refunds = 0,
    creates = 0;
  let refundFailure = false;
  beforeAll(async () => {
    const url = new URL(process.env.ARENAX_TEST_POSTGRES!);
    admin = postgres(url.href, { max: 1 });
    await admin.unsafe('create database "' + name + '"');
    url.pathname = "/" + name;
    vi.stubEnv("DATABASE_URL", url.href);
    vi.stubEnv("REDIS_URL", process.env.ARENAX_TEST_REDIS!);
    vi.stubEnv("ARENA_SECRET_PARAMETER", "");
    vi.stubEnv("RAZORPAY_KEY_ID", "test");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "test");
    vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", "test-webhook");
    sql = postgres(url.href);
    redis = new Redis(process.env.ARENAX_TEST_REDIS!);
    await migrate(drizzle(sql), { migrationsFolder: "lib/db/migrations" });
    for (const u of [actor, other, nextUser])
      await sql`insert into users(id,name,email) values(${u},'Test',${u + "@example.test"})`;
    const [v] =
      await sql`insert into stadiums(name,geometry) values('Test','{}') returning id`;
    const [s] =
      await sql`insert into sections(stadium_id,name,gate,geometry) values(${v.id},'West','B','{}') returning id`;
    section = s.id;
    const [m] =
      await sql`insert into matches(id,stadium_id,title,starts_at,sales_open_at) values(${Math.floor(Math.random() * 2e9) + 1},${v.id},'Test',now()+interval '1 day',now()-interval '1 hour') returning id`;
    match = m.id;
    const created =
      await sql`insert into seats(section_id,row_label,seat_number,x,y,z,distance_m,angle_deg) select ${s.id},'A',n,0,0,70,70,0 from generate_series(1,6) n returning id`;
    seats = created.map((s) => s.id);
    await sql`insert into match_seats(match_id,seat_id,price_paise) select ${match},id,1055 from seats`;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, options: RequestInit) => {
        if (url.includes("/refund")) {
          if (refundFailure) return new Response(null, { status: 503 });
          refunds++;
          return Response.json({ id: "test-refund" });
        }
        if (options.method === "GET") return Response.json({ items: [] });
        const body = JSON.parse(String(options.body));
        creates++;
        return Response.json({ ...body, id: "order_" + body.receipt });
      }),
    );
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    if (redis) await redis.quit();
    if (sql) {
      await (await database()).end();
      await sql.end();
    }
    if (admin) {
      await admin.unsafe('drop database if exists "' + name + '"');
      await admin.end();
    }
    vi.unstubAllEnvs();
  });
  const event = (id: string, eventId: string, status = "captured") => {
    const raw = Buffer.from(
      JSON.stringify({
        event: "payment." + status,
        payload: {
          payment: {
            entity: {
              id: "pay_" + id,
              order_id: "order_" + id,
              currency: "INR",
              amount: 1055,
              status,
            },
          },
        },
      }),
    );
    return paymentEvent(raw, signature(raw, "test-webhook"), eventId);
  };
  it("gives exactly one hold among 500 contenders and no partial multi-seat hold", async () => {
    const attempts = await Promise.allSettled(
      Array.from({ length: 500 }, (_, n) =>
        holdSeats(actor + n, match, [seats[0]]),
      ),
    );
    const won = attempts.filter((r) => r.status === "fulfilled");
    expect(won).toHaveLength(1);
    const h = won[0].value;
    await expect(
      holdSeats(other, match, [seats[1], seats[0]]),
    ).rejects.toMatchObject({ code: "SEAT_TAKEN" });
    expect((await availability(match, section)).held).toEqual([seats[0]]);
    await releaseOwned(h.userId, h.holdId);
  }, 60000);
  it("deduplicates orders and verified events, enforces ownership and admits once", async () => {
    const h = await holdSeats(actor, match, [seats[0]]);
    const orders = await Promise.all([
      checkout(actor, h.holdId, h.holdId),
      checkout(actor, h.holdId, h.holdId),
    ]);
    expect(orders[0]).toEqual(orders[1]);
    expect(creates).toBe(1);
    await event(h.holdId, "failed", "failed");
    expect(await myTickets(actor)).toHaveLength(0);
    await Promise.all([
      event(h.holdId, "captured"),
      event(h.holdId, "captured"),
    ]);
    await event(h.holdId, "failed-late", "failed");
    const tickets = await myTickets(actor);
    expect(tickets).toHaveLength(1);
    await expect(
      sql`insert into booking_seats(order_id,match_id,seat_id) values(${h.holdId},${match},${seats[0]})`,
    ).rejects.toMatchObject({ code: "23505" });
    const id = tickets[0].id;
    await expect(ticketCode(other, id)).rejects.toMatchObject({ status: 404 });
    const { code } = await ticketCode(actor, id);
    await expect(admit(actor, code + "a")).rejects.toMatchObject({
      code: "INVALID_TICKET",
    });
    const [stored] = await sql`select secret from tickets where id=${id}`;
    const current = Math.floor(Date.now() / 30000);
    const expired = id + "." + (current - 2);
    await expect(
      admit(actor, expired + "." + signature(expired, stored.secret)),
    ).rejects.toMatchObject({ code: "INVALID_TICKET" });
    const previous = id + "." + (current - 1);
    const previousCode = previous + "." + signature(previous, stored.secret);
    const scans = await Promise.allSettled([
      admit(actor, previousCode),
      admit(actor, code),
    ]);
    expect(scans.filter((s) => s.status === "fulfilled")).toHaveLength(1);
  });
  it("handles expired holds, late captures and conflict refunds", async () => {
    for (const [i, conflict] of [false, true].entries()) {
      const seat = seats[i + 1];
      const h = await holdSeats(actor, match, [seat]);
      await checkout(actor, h.holdId, h.holdId);
      await redis.pexpire("hold:" + match + ":" + seat, 1);
      await redis.pexpire("userhold:" + actor, 1);
      await redis.pexpire("holdinfo:" + h.holdId, 1);
      await new Promise((resolve) => setTimeout(resolve, 20));
      const replacement = conflict
        ? await holdSeats(other, match, [seat])
        : null;
      await event(h.holdId, "late" + i);
      await event(h.holdId, "late" + i + "again");
      const [order] = await sql`select status from orders where id=${h.holdId}`;
      expect(order.status).toBe(conflict ? "refund_pending" : "confirmed");
      if (replacement) await releaseOwned(other, replacement.holdId);
    }
    expect(refunds).toBe(1);
  });
  it("refuses new holds and checkout when the hold store is down", async () => {
    const held = await holdSeats(actor, match, [seats[4]]);
    const outage = vi
      .spyOn(Redis.prototype, "eval")
      .mockRejectedValue(new Error("Test Redis outage"));
    try {
      await expect(holdSeats(other, match, [seats[5]])).rejects.toThrow(
        "Test Redis outage",
      );
      await expect(checkout(actor, held.holdId, held.holdId)).rejects.toThrow(
        "Test Redis outage",
      );
      expect(
        await sql`select id from orders where id=${held.holdId}`,
      ).toHaveLength(0);
    } finally {
      outage.mockRestore();
      await releaseOwned(actor, held.holdId);
    }
  });
  it("cancels an unused owner booking, retries its refund and passes an expired offer to the next fan", async () => {
    const used = (await myTickets(actor)).find((t) => t.usedAt);
    const [usedOrder] =
      await sql`select b.order_id from tickets t join booking_seats b on b.id=t.booking_seat_id where t.id=${used?.id}`;
    await expect(
      cancelBooking(actor, usedOrder.order_id),
    ).rejects.toMatchObject({ code: "ALREADY_USED" });
    const h = await holdSeats(actor, match, [seats[3]]);
    await checkout(actor, h.holdId, h.holdId);
    await event(h.holdId, "v2-capture");
    const tickets = await myTickets(actor, h.holdId);
    const { code } = await ticketCode(actor, tickets[0].id);
    await expect(cancelBooking(other, h.holdId)).rejects.toMatchObject({
      status: 404,
    });
    const first = await joinWaitlist(other, match, section);
    expect(await joinWaitlist(other, match, section)).toEqual(first);
    const second = await joinWaitlist(nextUser, match, section);
    const previousRefunds = refunds;
    refundFailure = true;
    try {
      expect(await cancelBooking(actor, h.holdId)).toEqual({
        status: "refund_pending",
      });
    } finally {
      refundFailure = false;
    }
    expect(await myTickets(actor, h.holdId)).toHaveLength(0);
    await expect(admit(actor, code)).rejects.toMatchObject({
      code: "INVALID_TICKET",
    });
    expect((await myWaitlist(other))[0].status).toBe("offered");
    expect(
      new Date((await myWaitlist(other))[0].expiresAt).getTime() - Date.now(),
    ).toBeGreaterThan(890000);
    await expect(holdSeats(actor, match, [seats[3]])).rejects.toMatchObject({
      code: "SEAT_TAKEN",
    });
    await Promise.all([sendRefund(h.holdId), sendRefund(h.holdId)]);
    expect(refunds).toBe(previousRefunds + 1);
    const raw = Buffer.from(
      JSON.stringify({
        event: "refund.processed",
        payload: {
          refund: {
            entity: {
              payment_id: "pay_" + h.holdId,
              receipt: h.holdId,
              status: "processed",
            },
          },
        },
      }),
    );
    await paymentEvent(raw, signature(raw, "test-webhook"), "v2-refunded");
    expect(await cancelBooking(actor, h.holdId)).toEqual({
      status: "refunded",
    });
    await sql`update waitlist_entries set expires_at=now()-interval '1 second' where id=${first.id}`;
    await sql.begin(async (tx) => {
      await lockMatch(tx, match);
      await advanceOffers(tx, match);
    });
    expect(await myWaitlist(other)).toHaveLength(0);
    expect((await myWaitlist(nextUser))[0].status).toBe("offered");
    await expect(changeOffer(other, second.id, true)).rejects.toMatchObject({
      status: 404,
    });
    const claim = await changeOffer(nextUser, second.id, true);
    if (!claim.holdId) throw new Error("Expected a claim hold");
    await checkout(nextUser, claim.holdId, claim.holdId);
    await event(claim.holdId, "v2-claim");
    expect(await myTickets(nextUser, claim.holdId)).toHaveLength(1);
    expect(await myWaitlist(nextUser)).toHaveLength(0);
  });
});
