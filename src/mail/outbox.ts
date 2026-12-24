import type { Tx } from "../db/client";
import { mailOutbox } from "../db/schema";

export type Kind = typeof mailOutbox.$inferSelect.kind;

export async function enqueue(tx: Tx, registrationId: bigint, kind: Kind, initialPosition: number | null) {
  await tx.insert(mailOutbox).values({ registrationId, kind, initialPosition });
}
