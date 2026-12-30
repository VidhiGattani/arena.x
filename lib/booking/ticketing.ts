import { z } from "zod";
import QRCode from "qrcode";
import { signature, verified } from "@/lib/domain/signatures";
import { database, lockMatch, reject } from "./common";
export async function myTickets(user: string, orderId?: string) {
  const db = await database();
  return db`select t.id,t.used_at as "usedAt",m.title,m.starts_at as "startsAt",sc.name as section,sc.gate,s.row_label as row,s.seat_number as number from tickets t join booking_seats b on b.id=t.booking_seat_id join orders o on o.id=b.order_id join seats s on s.id=b.seat_id join sections sc on sc.id=s.section_id join matches m on m.id=b.match_id where o.user_id=${user} and o.status='confirmed' and b.cancelled_at is null ${orderId ? db`and o.id=${orderId}` : db``} order by m.starts_at,s.row_label,s.seat_number`;
}
export async function ticketCode(user: string, id: string) {
  const db = await database(),
    [t] =
      await db`select t.secret from tickets t join booking_seats b on b.id=t.booking_seat_id join orders o on o.id=b.order_id where t.id=${id} and o.user_id=${user} and b.cancelled_at is null and o.status='confirmed'`;
  if (!t) reject(404, "NOT_FOUND", "Ticket not found.");
  const slot = Math.floor(Date.now() / 30000);
  const payload = id + "." + slot;
  const code = payload + "." + signature(payload, t.secret);
  return { code, qr: await QRCode.toDataURL(code, { width: 280, margin: 4 }) };
}
export async function admit(actor: string, code: string) {
  const [id, slot, sig, ...rest] = code.split(".");
  if (!z.uuid().safeParse(id).success || !sig || rest.length)
    reject(400, "INVALID_TICKET", "Invalid ticket.");
  const db = await database();
  return db.begin(async (tx) => {
    const [booking] =
      await tx`select b.match_id from tickets t join booking_seats b on b.id=t.booking_seat_id where t.id=${id}`;
    if (!booking) reject(400, "INVALID_TICKET", "Invalid ticket.");
    await lockMatch(tx, booking.match_id);
    const [t] =
      await tx`select t.secret,t.used_at from tickets t join booking_seats b on b.id=t.booking_seat_id join orders o on o.id=b.order_id where t.id=${id} and b.cancelled_at is null and o.status='confirmed' for update of t`;
    const current = Math.floor(Date.now() / 30000);
    if (
      !t ||
      ![String(current), String(current - 1)].includes(slot) ||
      !verified(id + "." + slot, sig, t.secret)
    )
      reject(400, "INVALID_TICKET", "Invalid ticket.");
    if (t.used_at)
      reject(
        409,
        "ALREADY_USED",
        "This ticket has already admitted a spectator.",
      );
    await tx`update tickets set used_at=now() where id=${id}`;
    await tx`insert into audit_log(actor,action,target) values(${actor},'admit',${id})`;
    return { admitted: true };
  });
}
