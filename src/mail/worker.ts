import { eq, sql } from "drizzle-orm";
import { connect, type Db } from "../db/client";
import { events, mailOutbox, registrations } from "../db/schema";
import { activeAttempt, claim, finish } from "./outbox";
import { send } from "./smtp";

export async function deliverOne(db: Db): Promise<boolean> {
  const job = await claim(db);
  if (!job) return false;

  const [details] = await db.select({
    eventId: events.id, title: events.title, startsAt: events.startsAt,
    email: registrations.email, initialPosition: mailOutbox.initialPosition,
    expired: sql<boolean>`clock_timestamp() >= ${events.startsAt}`,
  }).from(mailOutbox)
    .innerJoin(registrations, eq(registrations.id, mailOutbox.registrationId))
    .innerJoin(events, eq(events.id, registrations.eventId))
    .where(activeAttempt(job));
  if (!details) return true;
  if (details.expired) {
    await db.delete(mailOutbox).where(activeAttempt(job));
    return true;
  }
  const result = await send(job, details);
  if (result !== "retry") await finish(db, job, result);
  return true;
}

if (import.meta.main) {
  const db = connect(process.env.DATABASE_URL!);
  while (true) {
    if (!await deliverOne(db)) await Bun.sleep(1000);
  }
}
