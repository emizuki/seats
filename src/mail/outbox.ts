import { and, eq, lte, sql } from "drizzle-orm";
import type { Db, Tx } from "../db/client";
import { mailOutbox } from "../db/schema";

export type Kind = typeof mailOutbox.$inferSelect.kind;

export async function enqueue(tx: Tx, registrationId: bigint, kind: Kind, initialPosition: number | null) {
  await tx.insert(mailOutbox).values({ registrationId, kind, initialPosition });
}

export type Claim = { registrationId: bigint; kind: Kind; attempt: number };

function key(job: Pick<Claim, "registrationId" | "kind">) {
  return and(eq(mailOutbox.registrationId, job.registrationId), eq(mailOutbox.kind, job.kind));
}

export function activeAttempt(job: Claim) {
  return and(key(job), eq(mailOutbox.attempts, job.attempt));
}

export function claim(db: Db): Promise<Claim | null> {
  return db.transaction(async tx => {
    const [row] = await tx.select().from(mailOutbox)
      .where(lte(mailOutbox.nextAttemptAt, sql`now()`))
      .orderBy(mailOutbox.nextAttemptAt, mailOutbox.registrationId, mailOutbox.kind)
      .limit(1).for("update", { skipLocked: true });
    if (!row) return null;

    // Advancing the due time before SMTP makes this attempt recoverable on crash.
    const delay = Math.min(30 * 2 ** Math.min(row.attempts, 7), 3600);
    const attempt = row.attempts + 1;
    await tx.update(mailOutbox).set({
      attempts: attempt,
      nextAttemptAt: sql`clock_timestamp() + ${delay} * interval '1 second'`,
    }).where(key(row));
    return { registrationId: row.registrationId, kind: row.kind, attempt };
  });
}

export async function finish(db: Db, job: Claim, outcome: "accepted" | "rejected") {
  if (outcome === "rejected") {
    await db.update(mailOutbox).set({ nextAttemptAt: null }).where(activeAttempt(job));
  } else {
    await db.delete(mailOutbox).where(activeAttempt(job));
  }
}
