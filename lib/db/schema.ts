import { isNull, sql } from "drizzle-orm";
import { pgTable, text, boolean, timestamp, integer, serial, real, jsonb, uuid,
  unique, uniqueIndex, index, primaryKey, foreignKey, check, bigint, bigserial } from "drizzle-orm/pg-core";

const time = (name: string) => timestamp(name, { withTimezone: true });
export const user = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role", { enum: ["fan", "staff", "admin"] }).notNull().default("fan"),
  createdAt: time("created_at").notNull().defaultNow(),
  updatedAt: time("updated_at").notNull().defaultNow(),
}, t => [check("users_role_check", sql`${t.role} in ('fan','staff','admin')`)]);
export const session = pgTable("sessions", {
  id: text("id").primaryKey(), token: text("token").notNull().unique(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  expiresAt: time("expires_at").notNull(), ipAddress: text("ip_address"), userAgent: text("user_agent"),
  createdAt: time("created_at").notNull().defaultNow(), updatedAt: time("updated_at").notNull().defaultNow(),
});
export const account = pgTable("accounts", {
  id: text("id").primaryKey(), accountId: text("account_id").notNull(), providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"), refreshToken: text("refresh_token"), idToken: text("id_token"),
  accessTokenExpiresAt: time("access_token_expires_at"), refreshTokenExpiresAt: time("refresh_token_expires_at"),
  scope: text("scope"), password: text("password"),
  createdAt: time("created_at").notNull().defaultNow(), updatedAt: time("updated_at").notNull().defaultNow(),
}, t => [unique("account_provider_unique").on(t.providerId, t.accountId)]);
export const verification = pgTable("verifications", {
  id: text("id").primaryKey(), identifier: text("identifier").notNull(), value: text("value").notNull(),
  expiresAt: time("expires_at").notNull(), createdAt: time("created_at").defaultNow(), updatedAt: time("updated_at").defaultNow(),
});
export const rateLimit = pgTable("rate_limits", {
  id: text("id").primaryKey(), key: text("key").notNull().unique(),
  count: integer("count").notNull(), lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});
export const stadiums = pgTable("stadiums", {
  id: serial("id").primaryKey(), name: text("name").notNull(),
  geometry: jsonb("geometry").$type<Record<string, unknown>>().notNull(),
});
export const sections = pgTable("sections", {
  id: serial("id").primaryKey(), stadiumId: integer("stadium_id").notNull().references(() => stadiums.id),
  name: text("name").notNull(), gate: text("gate").notNull(),
  geometry: jsonb("geometry").$type<Record<string, unknown>>().notNull(),
}, t => [unique("section_name_unique").on(t.stadiumId, t.name)]);
export const seats = pgTable("seats", {
  id: serial("id").primaryKey(), sectionId: integer("section_id").notNull().references(() => sections.id),
  rowLabel: text("row_label").notNull(), seatNumber: integer("seat_number").notNull(),
  x: real("x").notNull(), y: real("y").notNull(), z: real("z").notNull(),
  distanceM: real("distance_m").notNull(), angleDeg: real("angle_deg").notNull(),
  covered: boolean("covered").notNull().default(false), accessible: boolean("accessible").notNull().default(false),
}, t => [unique("seat_position_unique").on(t.sectionId, t.rowLabel, t.seatNumber)]);
export const matches = pgTable("matches", {
  id: serial("id").primaryKey(), stadiumId: integer("stadium_id").notNull().references(() => stadiums.id),
  title: text("title").notNull(), startsAt: time("starts_at").notNull(), salesOpenAt: time("sales_open_at").notNull(),
});
export const matchSeats = pgTable("match_seats", {
  matchId: integer("match_id").notNull().references(() => matches.id),
  seatId: integer("seat_id").notNull().references(() => seats.id),
  pricePaise: integer("price_paise").notNull(), sellable: boolean("sellable").notNull().default(true),
}, t => [primaryKey({ columns: [t.matchId, t.seatId] }), check("price_nonnegative", sql`${t.pricePaise} >= 0`)]);
export const orders = pgTable("orders", {
  id: uuid("id").primaryKey().defaultRandom(), userId: text("user_id").notNull().references(() => user.id),
  matchId: integer("match_id").notNull().references(() => matches.id), seatIds: integer("seat_ids").array().notNull(),
  amountPaise: integer("amount_paise").notNull(), status: text("status").notNull().default("pending"),
  gatewayOrderId: text("gateway_order_id").unique(), idempotencyKey: text("idempotency_key").notNull(),
  createdAt: time("created_at").notNull().defaultNow(),
}, t => [
  unique("order_idempotency_unique").on(t.userId, t.idempotencyKey),
  index("orders_by_user").on(t.userId, t.createdAt),
  check("amount_nonnegative", sql`${t.amountPaise} >= 0`),
  check("order_status_check", sql`${t.status} in ('pending','confirmed','failed','refund_pending','refunded','cancelled')`),
]);
export const bookingSeats = pgTable("booking_seats", {
  id: uuid("id").primaryKey().defaultRandom(), orderId: uuid("order_id").notNull().references(() => orders.id),
  matchId: integer("match_id").notNull(), seatId: integer("seat_id").notNull(), cancelledAt: time("cancelled_at"),
}, t => [
  foreignKey({ columns: [t.matchId, t.seatId], foreignColumns: [matchSeats.matchId, matchSeats.seatId] }),
  uniqueIndex("one_active_booking_per_seat").on(t.matchId, t.seatId).where(isNull(t.cancelledAt)),
]);
export const tickets = pgTable("tickets", {
  id: uuid("id").primaryKey().defaultRandom(), bookingSeatId: uuid("booking_seat_id").notNull().unique().references(() => bookingSeats.id),
  secret: text("secret").notNull(), usedAt: time("used_at"),
});
export const paymentEvents = pgTable("payment_events", {
  eventId: text("event_id").primaryKey(), payload: jsonb("payload").notNull(), processedAt: time("processed_at").notNull().defaultNow(),
});
export const auditLog = pgTable("audit_log", {
  id: bigserial("id", { mode: "number" }).primaryKey(), actor: text("actor").notNull(), action: text("action").notNull(),
  target: text("target").notNull(), at: time("at").notNull().defaultNow(),
});

export const bookingRefunds = pgTable("booking_refunds", {
  orderId: uuid("order_id").primaryKey().references(() => orders.id),
  paymentId: text("payment_id").notNull(),
  submittedAt: time("submitted_at"),
});

export const waitlistEntries = pgTable("waitlist_entries", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => user.id),
  matchId: integer("match_id").notNull().references(() => matches.id),
  sectionId: integer("section_id").notNull().references(() => sections.id),
  status: text("status").notNull().default("waiting"),
  seatId: integer("seat_id").references(() => seats.id),
  offerId: uuid("offer_id").unique(),
  expiresAt: time("expires_at"),
  notifiedAt: time("notified_at"),
  createdAt: time("created_at").notNull().defaultNow(),
}, t => [
  check("waitlist_status",sql`${t.status} in ('waiting','offered','booked','expired','left')`),
  uniqueIndex("one_active_waitlist_entry").on(t.userId,t.matchId,t.sectionId).where(sql`${t.status} in ('waiting','offered')`),
  uniqueIndex("one_offer_per_seat").on(t.matchId,t.seatId).where(sql`${t.status} = 'offered'`),
  index("waitlist_next").on(t.matchId,t.sectionId,t.createdAt).where(sql`${t.status} = 'waiting'`),
]);
