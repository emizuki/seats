import { and, count, eq, sql } from "drizzle-orm";
import type { Db, Tx } from "../db/client";
import { events, registrations } from "../db/schema";
import { enqueue } from "../mail/outbox";
import { verifyLink } from "./links";
import { eventIdPattern, type Failure } from "./events";

export type Signup = { registrationId: string; position: number | null };

async function withOpenEvent<T>(db: Db, eventId: string, write: (tx: Tx, capacity: number) => Promise<T>): Promise<T | Failure> {
  if (!eventIdPattern.test(eventId)) return { error: "unavailable" };
  return db.transaction(async tx => {
    const [event] = await tx.select().from(events).where(eq(events.id, eventId)).for("update");
    if (!event) return { error: "unavailable" } as const;
    // A lock wait can outlive the cutoff. A new statement sees the preceding writer's commit.
    const [time] = await tx.execute(sql`select clock_timestamp() >= ${event.startsAt.toISOString()}::timestamptz as closed`);
    if (time.closed) return { error: "closed" } as const;
    return write(tx, event.capacity);
  }, { isolationLevel: "read committed" });
}

export async function register(db: Db, eventId: string, input: { name: string; email: string }, ownerHash: string): Promise<Signup | Failure> {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!name || name.length > 80 || name.includes("\0") || email.length > 254 ||
      !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(email) ||
      email.startsWith(".") || email.includes("..") || email.includes(".@")) {
    return { error: "invalid" };
  }
  return withOpenEvent<Signup | Failure>(db, eventId, async (tx, capacity) => {
    const [entry] = await tx.insert(registrations).values({ eventId, name, email, ownerHash })
      .onConflictDoNothing({ target: [registrations.eventId, registrations.email] })
      .returning({ id: registrations.id });
    if (!entry) return { error: "duplicate" };
    const [queue] = await tx.select({ rank: count() }).from(registrations).where(eq(registrations.eventId, eventId));
    const position = queue.rank > capacity ? queue.rank - capacity : null;
    await enqueue(tx, entry.id, "receipt", position);
    return { registrationId: String(entry.id), position };
  });
}

export type Proof = { ownerHash: string } | { signature: string };

export async function cancel(db: Db, eventId: string, registrationId: string, proof: Proof): Promise<{ cancelled: true } | Failure> {
  if (!/^[1-9]\d{0,18}$/.test(registrationId) || BigInt(registrationId) > 9223372036854775807n) {
    return { error: "unavailable" };
  }

  if ("signature" in proof && !await verifyLink(eventId, registrationId, proof.signature)) {
    return { error: "unavailable" };
  }
  return withOpenEvent<{ cancelled: true } | Failure>(db, eventId, async (tx, capacity) => {
    const [removed] = await tx.delete(registrations).where(and(
      eq(registrations.eventId, eventId),
      eq(registrations.id, BigInt(registrationId)),
      "ownerHash" in proof ? eq(registrations.ownerHash, proof.ownerHash) : undefined,
    )).returning({ id: registrations.id });
    if (!removed) return { error: "unavailable" };

    // Only the new Nth guest can have crossed from position N+1 into a seat.
    const [lastSeated] = await tx.select({ id: registrations.id }).from(registrations)
      .where(eq(registrations.eventId, eventId)).orderBy(registrations.id).offset(capacity - 1).limit(1);
    if (lastSeated && removed.id < lastSeated.id) {
      await enqueue(tx, lastSeated.id, "promotion", null);
    }
    return { cancelled: true };
  });
}
