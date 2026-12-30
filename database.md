# database.md

PostgreSQL (Neon) is the source of truth. Redis holds only temporary data.
Money is integer paise; times are timestamptz. Change the schema only through migrations.
If the auth library generates its own user table, map `users` to it.

## Relationships
```mermaid
erDiagram
  stadiums ||--o{ sections : has
  sections ||--o{ seats : has
  stadiums ||--o{ matches : hosts
  matches ||--o{ match_seats : sells
  seats ||--o{ match_seats : listed_as
  users ||--o{ orders : places
  orders ||--o{ booking_seats : contains
  booking_seats ||--|| tickets : issues
```

## Schema
```sql
CREATE TABLE users (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'fan' CHECK (role IN ('fan','staff','admin'))
);
CREATE TABLE stadiums (
  id serial PRIMARY KEY,
  name text NOT NULL,
  geometry jsonb NOT NULL
);
CREATE TABLE sections (
  id serial PRIMARY KEY,
  stadium_id int NOT NULL REFERENCES stadiums,
  name text NOT NULL,
  gate text NOT NULL,
  geometry jsonb NOT NULL,
  UNIQUE (stadium_id, name)
);
CREATE TABLE seats (
  id serial PRIMARY KEY,
  section_id int NOT NULL REFERENCES sections,
  row_label text NOT NULL,
  seat_number int NOT NULL,
  x real NOT NULL, y real NOT NULL, z real NOT NULL,
  distance_m real NOT NULL,
  angle_deg real NOT NULL,
  covered boolean NOT NULL DEFAULT false,
  accessible boolean NOT NULL DEFAULT false,
  UNIQUE (section_id, row_label, seat_number)
);
CREATE TABLE matches (
  id serial PRIMARY KEY,
  stadium_id int NOT NULL REFERENCES stadiums,
  title text NOT NULL,
  starts_at timestamptz NOT NULL,
  sales_open_at timestamptz NOT NULL
);
CREATE TABLE match_seats (
  match_id int NOT NULL REFERENCES matches,
  seat_id int NOT NULL REFERENCES seats,
  price_paise int NOT NULL CHECK (price_paise >= 0),
  sellable boolean NOT NULL DEFAULT true,
  PRIMARY KEY (match_id, seat_id)
);
CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES users,
  match_id int NOT NULL REFERENCES matches,
  seat_ids int[] NOT NULL,
  amount_paise int NOT NULL CHECK (amount_paise >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN
    ('pending','confirmed','failed','refund_pending','refunded','cancelled')),
  gateway_order_id text UNIQUE,
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);
CREATE TABLE booking_seats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders,
  match_id int NOT NULL,
  seat_id int NOT NULL,
  cancelled_at timestamptz,
  FOREIGN KEY (match_id, seat_id) REFERENCES match_seats
);
CREATE UNIQUE INDEX one_active_booking_per_seat
  ON booking_seats (match_id, seat_id) WHERE cancelled_at IS NULL;
CREATE TABLE tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_seat_id uuid NOT NULL UNIQUE REFERENCES booking_seats,
  secret text NOT NULL,
  used_at timestamptz
);
CREATE TABLE payment_events (
  event_id text PRIMARY KEY,
  payload jsonb NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE audit_log (
  id bigserial PRIMARY KEY,
  actor text NOT NULL,
  action text NOT NULL,
  target text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_by_user ON orders (user_id, created_at DESC);
```

Migration `0001_v2_refunds_waitlist` adds durable refund requests and
waitlist entries per user, match and section. An offered entry records its
seat, checkout ID, expiry and notification status. Venue gate directions
use the route graph in `stadiums.geometry.directions`.

## Redis keys
| Key | Value | Expiry |
|---|---|---|
| hold:{match}:{seat} | holdId | 8 minutes, extended at checkout |
| holdinfo:{holdId} | user, match, seats | same as the hold |
| holds:{match} | sorted set: seat scored by expiry | expired entries removed on read |
| rate:{user or ip}:{action} | counter | short window |
