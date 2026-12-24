import { sql } from "drizzle-orm";
import { bigint, check, index, integer, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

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
