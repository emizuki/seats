import { eq, sql } from "drizzle-orm";
import type { Db, Tx } from "../src/db/client";
import { events } from "../src/db/schema";

export async function futureEvent(db: Db, capacity = 1) {
  const [event] = await db.insert(events).values({
    title: "Guest list", startsAt: new Date(Date.now() + 86400000), capacity,
  }).returning({ id: events.id });
  return event.id;
}

export const guest = (name: string) => ({name, email: name.toLowerCase() + "@example.test"});

// Start the request while the other connection holds the event, not on a timer.
export async function whileLocked<T>(db: Db, eventId: string, request: () => Promise<T>, beforeRelease: (tx: Tx) => Promise<void>) {
  let waiting: Promise<T>;
  await db.transaction(async tx => {
    await tx.select().from(events).where(eq(events.id, eventId)).for("update");
    waiting = request();
    const deadline = Date.now() + 2000;
    while (Date.now() < deadline) {
      const rows = await tx.execute(sql`select 1 from pg_stat_activity
        where pg_backend_pid() = any(pg_blocking_pids(pid)) limit 1`);
      if (rows.length) return beforeRelease(tx);
      await Bun.sleep(0);
    }
    throw new Error("Request did not wait for the event lock");
  });
  return waiting!;
}

export async function closeNow(tx: Tx, id: string) {
  await tx.update(events).set({ startsAt: sql`clock_timestamp()` }).where(eq(events.id, id));
}
