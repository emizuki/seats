import { afterEach, beforeEach, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../src/db/client";
import { events, mailOutbox } from "../src/db/schema";
import { register } from "../src/events/registrations";
import { claim, finish } from "../src/mail/outbox";
import { deliverOne } from "../src/mail/worker";
import { testDb, closeTestDb } from "./db";
import { guest, futureEvent } from "./fixtures";

let db: Db;
beforeEach(async () => {
  db = await testDb();
  await register(db, await futureEvent(db), guest("Ada"), "browser");
});
afterEach(async () => { await closeTestDb(db); });

test("concurrent workers cannot both claim the same receipt", async () => {
  const claims = await Promise.all([claim(db), claim(db)]);
  expect(claims.filter(Boolean)).toHaveLength(1);
  expect(await claim(db)).toBeNull();
});

test("a crashed worker loses its lease, and late acknowledgements cannot remove reclaimed work", async () => {
  const old = await claim(db);
  if (!old) throw new Error("Missing claim");
  await db.update(mailOutbox).set({nextAttemptAt: sql`now() - interval '1 minute'`});
  const current = await claim(db);
  if (!current) throw new Error("Expired claim was not recovered");
  await finish(db, old, "accepted");
  await finish(db, old, "rejected");
  const [row] = await db.select().from(mailOutbox);
  expect(row.attempts).toBe(current.attempt);
  expect(row.nextAttemptAt).not.toBeNull();
  await finish(db, current, "accepted");
  expect(await db.select().from(mailOutbox)).toEqual([]);
});

test("permanent recipient failure parks the job without spinning", async () => {
  const job = await claim(db);
  if (!job) throw new Error("Missing claim");
  await finish(db, job, "rejected");
  const [row] = await db.select().from(mailOutbox);
  expect(row.nextAttemptAt).toBeNull();
  expect(await claim(db)).toBeNull();
});

test("an expired event discards pending mail without reaching SMTP", async () => {
  await db.update(events).set({startsAt: sql`now() - interval '1 day'`});
  expect(await deliverOne(db)).toBe(true);
  expect(await deliverOne(db)).toBe(false);
  expect(await db.select().from(mailOutbox)).toEqual([]);
});
