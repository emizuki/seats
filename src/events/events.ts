import { eq, getTableColumns, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { events, registrations } from "../db/schema";

export const demoId = "d619d4f2-0eba-493e-9b2c-36db1db5f11b";
export const eventIdPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
export type EventInput = { title: string; startsAt: string; capacity: number };
export type Failure = { error: "invalid" | "closed" | "duplicate" | "unavailable" };
export type Guest = { id: string; name: string; mine: boolean };
export type View = EventInput & { id: string; closed: boolean; seatsLeft: number; confirmed: Guest[]; waiting: Guest[] };

export async function createEvent(db: Db, input: EventInput): Promise<{ id: string } | Failure> {
  const title = input.title.trim();
  const startsAt = new Date(input.startsAt);
  const { capacity } = input;
  if (!title || title.length > 120 || title.includes("\0") || !Number.isInteger(capacity) ||
      capacity < 1 || capacity > 2147483647 || !(startsAt.getTime() > Date.now()) ||
      startsAt.toISOString() !== input.startsAt) return { error: "invalid" };

  const [created] = await db.insert(events).values({ title, startsAt, capacity }).returning({ id: events.id });
  return created;
}

export async function readEvent(db: Db, id: string, ownerHash?: string): Promise<View | null> {
  if (!eventIdPattern.test(id)) return null;
  const [event] = await db.select({
    ...getTableColumns(events),
    closed: sql<boolean>`clock_timestamp() >= ${events.startsAt}`,
  }).from(events).where(eq(events.id, id));
  if (!event) return null;
  const guests = await db.select({
    id: sql<string>`${registrations.id}::text`,
    name: registrations.name,
    mine: ownerHash ? sql<boolean>`${registrations.ownerHash} = ${ownerHash}` : sql<boolean>`false`,
  }).from(registrations).where(eq(registrations.eventId, id)).orderBy(registrations.id);
  return {
    ...event, startsAt: event.startsAt.toISOString(),
    seatsLeft: Math.max(0, event.capacity - guests.length),
    confirmed: guests.slice(0, event.capacity), waiting: guests.slice(event.capacity),
  };
}
