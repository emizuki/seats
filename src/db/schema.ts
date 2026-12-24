import { sql } from "drizzle-orm";
import { bigint, check, index, integer, pgEnum, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

export const events = pgTable("events", {
  id: uuid().defaultRandom().primaryKey(),
  title: text().notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  capacity: integer().notNull(),
}, t => [check("positive_capacity", sql`${t.capacity} > 0`)]);

export const registrations = pgTable("registrations", {
  id: bigint({ mode: "bigint" }).primaryKey().generatedAlwaysAsIdentity({ cache: 1 }),
  eventId: uuid("event_id").notNull().references(() => events.id),
  name: text().notNull(),
  email: text().notNull(),
  ownerHash: text("owner_hash").notNull(),
}, t => [
  unique().on(t.eventId, t.email),
  index("registration_order").on(t.eventId, t.id),
]);

export const mailKind = pgEnum("mail_kind", ["receipt", "promotion"]);

export const mailOutbox = pgTable("mail_outbox", {
  registrationId: bigint("registration_id", { mode: "bigint" }).notNull()
    .references(() => registrations.id, { onDelete: "cascade" }),
  kind: mailKind().notNull(),
  initialPosition: integer("initial_position"),
  attempts: integer().notNull().default(0),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).defaultNow(),
}, t => [
  primaryKey({ columns: [t.registrationId, t.kind] }),
  index("mail_due").on(t.nextAttemptAt),
]);
