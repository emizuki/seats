import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { demoId } from "../events/events";
import { connect } from "./client";
import { events, registrations } from "./schema";

const keyPath = process.env.SIGNING_KEY_FILE!;
if (!existsSync(keyPath)) writeFileSync(keyPath, randomBytes(32), { flag: "wx", mode: 0o600 });

const db = connect(process.env.DATABASE_URL!);
try {
  await migrate(db, { migrationsFolder: "drizzle" });
  await db.transaction(async tx => {
    const startsAt = new Date();
    startsAt.setUTCDate(startsAt.getUTCDate() + 7);
    startsAt.setUTCHours(10, 0, 0, 0);
    const [created] = await tx.insert(events).values({
      id: demoId, title: "Open Studio: Printmaking", startsAt, capacity: 2,
    }).onConflictDoNothing().returning({ id: events.id });
    if (created) await tx.insert(registrations).values({
      eventId: demoId, name: "Alex Kim", email: "alex@example.test", ownerHash: "seed",
    });
  });
} finally {
  await db.$client.end();
}
