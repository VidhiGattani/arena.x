import { timingSafeEqual } from "node:crypto";
import { cancelBooking } from "@/lib/booking/cancellation";
import { changeOffer, joinWaitlist, myWaitlist } from "@/lib/booking/waitlist";
import { ticketDirections } from "@/lib/booking/directions";
import { maintainBookings } from "@/lib/booking/maintenance";
import { z } from "zod";
import { errorResponse, idSchema } from "@/lib/api";
import { getAuth } from "@/lib/auth";
import { BookingError, database, reject } from "@/lib/booking/common";
import {
  availability,
  standAvailability,
  checkout,
  holdSeats,
  releaseOwned,
} from "@/lib/booking/sales";
import { getSecrets } from "@/lib/config";
import { activeHold, ownedHold } from "@/lib/redis/holds";
import { paymentEvent } from "@/lib/booking/payments";
import { myTickets, ticketCode, admit } from "@/lib/booking/ticketing";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function handle(
  req: Request,
  context: { params: Promise<{ booking: string[] }> },
) {
  try {
    const parts = (await context.params).booking,
      [resource, id, action] = parts;
    const verb = req.method;
    const reply = (body: unknown) =>
      Response.json(body, {
        headers: { "Cache-Control": "private, no-store" },
      });
    if (resource === "maintenance" && parts.length === 1 && verb === "POST") {
      const token = (await getSecrets()).ARENAX_MAINTENANCE_TOKEN;
      const supplied = Buffer.from(req.headers.get("authorization") ?? "");
      const expected = Buffer.from("Bearer " + (token ?? ""));
      if (
        !token ||
        supplied.length !== expected.length ||
        !timingSafeEqual(supplied, expected)
      )
        reject(403, "FORBIDDEN", "Maintenance access required.");
      return reply(await maintainBookings());
    }
    if (parts.join("/") === "webhooks/razorpay" && verb === "POST") {
      await paymentEvent(
        Buffer.from(await req.arrayBuffer()),
        req.headers.get("x-razorpay-signature") ?? "",
        req.headers.get("x-razorpay-event-id") ?? "",
      );
      return reply({ received: true });
    }
    if (
      resource === "matches" &&
      action === "availability" &&
      parts.length === 3 &&
      verb === "GET"
    ) {
      const matchId = idSchema.parse(id);
      const section = new URL(req.url).searchParams.get("section");
      return section === null
        ? reply({ stands: await standAvailability(matchId) })
        : reply(await availability(matchId, idSchema.parse(section)));
    }
    if (
      verb !== "GET" &&
      req.headers.get("origin") &&
      req.headers.get("origin") !==
        new URL(process.env.BETTER_AUTH_URL ?? req.url).origin
    )
      reject(403, "FORBIDDEN", "Invalid request origin.");
    const auth = await getAuth(),
      session = await auth.api.getSession({ headers: req.headers });
    if (!session) reject(401, "SIGN_IN", "Sign in to continue.");
    const uid = session.user.id;
    if (
      resource === "matches" &&
      action === "holds" &&
      parts.length === 3 &&
      verb === "POST"
    )
      return reply(
        await holdSeats(uid, idSchema.parse(id), (await req.json()).seatIds),
      );
    if (
      resource === "matches" &&
      parts.length === 3 &&
      action === "waitlist" &&
      verb === "POST"
    )
      return reply(
        await joinWaitlist(
          uid,
          idSchema.parse(id),
          z
            .number()
            .int()
            .positive()
            .max(2147483647)
            .parse((await req.json()).sectionId),
        ),
      );
    if (resource === "waitlist") {
      if (parts.length === 1 && verb === "GET")
        return reply({ entries: await myWaitlist(uid), serverNow: Date.now() });
      if (parts.length === 2 && verb === "DELETE")
        return reply(await changeOffer(uid, z.uuid().parse(id), false));
      if (parts.length === 3 && verb === "POST" && action === "claim")
        return reply(await changeOffer(uid, z.uuid().parse(id), true));
    }
    if (resource === "holds" && parts.length === 2) {
      if (id === "active" && verb === "GET")
        return reply({ hold: await activeHold(uid) });
      const hold = z.uuid().parse(id);
      if (verb === "GET") {
        const h = await ownedHold(hold, uid),
          config = await getSecrets();
        const db = await database();
        const seats =
          await db`select s.id, sc.name as section, s.row_label as "rowLabel", s.seat_number as "seatNumber", m.title
          from match_seats ms join matches m on m.id=ms.match_id
          join seats s on s.id=ms.seat_id join sections sc on sc.id=s.section_id
          where ms.match_id=${h.matchId} and ms.seat_id in ${db(h.seatIds)}`;
        return reply({
          ...h,
          matchTitle: seats[0]?.title,
          seats: h.seatIds.map((id) => {
            const seat = seats.find((row) => row.id === id);
            return {
              id,
              section: seat?.section,
              rowLabel: seat?.rowLabel,
              seatNumber: seat?.seatNumber,
            };
          }),
          serverNow: Date.now(),
          paymentsConfigured: !!(
            config.RAZORPAY_KEY_ID &&
            config.RAZORPAY_KEY_SECRET &&
            config.RAZORPAY_WEBHOOK_SECRET
          ),
        });
      }
      if (verb === "DELETE") {
        await releaseOwned(uid, hold);
        return reply({ released: true });
      }
    }
    if (resource === "orders") {
      if (parts.length === 3 && action === "cancel" && verb === "POST")
        return reply(await cancelBooking(uid, z.uuid().parse(id)));
      if (parts.length === 1 && verb === "GET") {
        const db = await database();
        return reply({
          orders:
            await db`select o.id,o.status,m.title,o.amount_paise as "amountPaise",r.order_id is not null as "cancelledByFan",r.submitted_at as "refundSubmittedAt" from orders o join matches m on m.id=o.match_id left join booking_refunds r on r.order_id=o.id
         where o.user_id=${uid} and o.status in ('confirmed','refund_pending','refunded') order by o.created_at desc`,
        });
      }
      if (parts.length === 1 && verb === "POST")
        return reply(
          await checkout(
            uid,
            z.uuid().parse((await req.json()).holdId),
            z
              .string()
              .min(1)
              .max(128)
              .parse(req.headers.get("idempotency-key")),
          ),
        );
      if (parts.length === 2 && verb === "GET") {
        const db = await database(),
          [o] =
            await db`select id,status,amount_paise as "amountPaise" from orders where id=${z.uuid().parse(id)} and user_id=${uid}`;
        if (!o) reject(404, "NOT_FOUND", "Order not found.");
        return reply(
          o.status === "confirmed"
            ? { ...o, tickets: await myTickets(uid, o.id) }
            : o,
        );
      }
    }
    if (resource === "tickets") {
      if (parts.length === 3 && action === "directions" && verb === "GET")
        return reply(
          await ticketDirections(
            uid,
            z.uuid().parse(id),
            new URL(req.url).searchParams.get("stepFree") === "true",
          ),
        );
      if (parts.length === 1 && verb === "GET")
        return reply({ tickets: await myTickets(uid) });
      if (parts.length === 3 && action === "qr" && verb === "GET")
        return reply(await ticketCode(uid, z.uuid().parse(id)));
      if (parts.length === 2 && id === "validate" && verb === "POST") {
        if (!["staff", "admin"].includes(session.user.role))
          reject(403, "FORBIDDEN", "Staff access required.");
        return reply(
          await admit(
            uid,
            z
              .string()
              .max(160)
              .parse((await req.json()).code),
          ),
        );
      }
    }
    return errorResponse(404, "NOT_FOUND", "Route not found.");
  } catch (e) {
    if (e instanceof BookingError)
      return errorResponse(e.status, e.code, e.message);
    if (e instanceof z.ZodError || e instanceof SyntaxError)
      return errorResponse(
        400,
        "INVALID_INPUT",
        "Check the request and try again.",
      );
    return errorResponse(
      503,
      "SERVICE_UNAVAILABLE",
      "The service is temporarily unavailable.",
    );
  }
}
export { handle as GET, handle as POST, handle as DELETE };
