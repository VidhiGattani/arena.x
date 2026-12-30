# backend.md

Next.js route handlers in TypeScript, Node.js runtime. Zod validates all input.
Business rules live in lib/domain.

## Main tables
Full schema: database.md.

| Table | Key fields |
|---|---|
| users | id, email, role (fan, staff, admin) |
| stadiums, sections | geometry parameters, gate |
| seats | id, section_id, row, number, x, y, z, distance_m, angle_deg, covered, accessible |
| matches | id, stadium_id, starts_at, sales_open_at |
| match_seats | match_id, seat_id, price_paise, sellable |
| orders | id, user_id, match_id, seat_ids, amount_paise, status, gateway_order_id, idempotency_key |
| booking_seats | order_id, match_id, seat_id, cancelled_at |
| tickets | id, order_id, seat_id, secret, used_at |
| payment_events | event_id (unique), payload, processed_at |
| waitlist_entries (V2) | match_id, user_id, category, status, created_at |
| audit_log | actor, action, target, at |

The guard against double booking:

```sql
CREATE UNIQUE INDEX one_active_booking_per_seat
  ON booking_seats (match_id, seat_id) WHERE cancelled_at IS NULL;
```

## Holds (Redis)
- hold:{match}:{seat} = holdId, with expiry (8 minutes)
- holds:{match} = sorted set of held seats by expiry, for the availability snapshot
- One Lua script checks all requested seats and sets all or none. Limit 6 per user.
- Hold time and seat limit are starting values to tune.

This is a pessimistic reservation (claim before paying). The unique index is the final,
optimistic-style check (conflicts are detected at insert).

## Confirming payment (one transaction)
1. Insert event_id; stop if it exists.
2. Lock the order row; continue if not already confirmed. Check amount.
3. Check no other hold owns the seats.
4. Insert booking_seats and tickets, mark order confirmed.
5. On conflict, mark refund_pending and refund with an idempotency key.
Release Redis keys after commit.

## Tickets
V1: signed token; scanning sets used_at only if empty.
V2: code changes every 30 seconds, derived from a per-ticket secret kept on the server.

## Waitlist (V2)
Cancellation locks the match, checks ownership and admission status, and
writes a durable refund request while invalidating the booking's tickets.
PostgreSQL stores FIFO offers by match and stand. A freed seat is reserved
for the first fan for 15 minutes. Claiming the offer creates the checkout
hold with the same deadline. The maintenance job advances expired offers
and retries pending refunds. Resend can notify fans when configured.

## Security
Rate limit sign-in, hold and checkout; bot challenge on sale pages; ownership checks on
every order and ticket; no card data stored; audit admin and gate actions; database backups
with a tested restore.
