import { afterAll, beforeAll, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import type { Db } from "../src/db/client";
import { readEvent } from "../src/events/events";
import { register, cancel } from "../src/events/registrations";
import { closeTestDb, testDb } from "./db";
import { futureEvent, guest } from "./fixtures";

let db: Db;
beforeAll(async () => { db = await testDb(); });
afterAll(async () => { await closeTestDb(db); });

async function join(event: string, name: string) {
  const result = await register(db, event, guest(name), name);
  if ("error" in result) throw new Error(result.error);
  return result.registrationId;
}

async function recipients(event: string, kind = "promotion") {
  const rows = await db.execute(sql`select r.name from registrations r
    join mail_outbox m on m.registration_id = r.id
    where r.event_id = ${event} and m.kind = ${kind} order by r.id`);
  return rows.map(r => r.name);
}

test("one receipt for duplicate attempts; no promotion on a denied or waiting cancellation", async () => {
  const e = await futureEvent(db);
  const a = await join(e, "Ada");
  await register(db, e, {name:"Other", email:" ADA@EXAMPLE.TEST "}, "other");
  expect(await recipients(e, "receipt")).toEqual(["Ada"]);
  const b = await join(e, "Ben");
  await join(e, "Cam");
  await cancel(db, e, a, {ownerHash:"Ben"});
  await cancel(db, e, b, {ownerHash:"Ben"});
  expect(await recipients(e)).toEqual([]);
  expect(await recipients(e, "receipt")).toEqual(["Ada", "Cam"]);
});

test("concurrent cancellations promote two different people, even with identity gaps", async () => {
  const e = await futureEvent(db, 2);
  const a = await join(e, "A");
  const b = await join(e, "B");
  await join(await futureEvent(db), "Gap");
  await join(e, "C");
  await join(e, "D");
  await Promise.all([cancel(db, e, a, {ownerHash:"A"}), cancel(db, e, b, {ownerHash:"B"})]);
  await cancel(db, e, b, {ownerHash:"B"});
  expect(await recipients(e)).toEqual(["C", "D"]);
});

test("a new registration never overtakes the old waitlist", async () => {
  const e = await futureEvent(db);
  const a = await join(e, "A");
  const c = await join(e, "C");
  await Promise.all([cancel(db, e, a, {ownerHash:"A"}), join(e, "D")]);
  expect(await recipients(e)).toEqual(["C"]);
  await cancel(db, e, c, {ownerHash:"C"});
  expect(await recipients(e)).toEqual(["D"]);
  expect(await recipients(e, "receipt")).toEqual(["D"]);
});

test("a failed mail intent rolls back the entire seat change", async () => {
  const e = await futureEvent(db);
  const a = await join(e, "Ada");
  await join(e, "Ben");
  await db.execute(sql`alter table mail_outbox add constraint reject_mail check (false) not valid`);
  try {
    await expect(join(e, "Cam")).rejects.toThrow("mail_outbox");
    await expect(cancel(db, e, a, {ownerHash:"Ada"})).rejects.toThrow("mail_outbox");
    const view = await readEvent(db, e);
    expect(view?.confirmed.map(g => g.name)).toEqual(["Ada"]);
    expect(view?.waiting.map(g => g.name)).toEqual(["Ben"]);
    expect(await recipients(e, "receipt")).toEqual(["Ada","Ben"]);
  } finally {
    await db.execute(sql`alter table mail_outbox drop constraint reject_mail`);
  }
});

test("adjacent IDs beyond Number precision still produce a promotion", async () => {
  await db.execute(sql`alter table registrations alter column id restart with 9007199254740992`);
  const e = await futureEvent(db);
  const a = await join(e, "A");
  expect(await join(e, "B")).toBe("9007199254740993");
  await cancel(db, e, a, {ownerHash:"A"});
  expect(await recipients(e)).toEqual(["B"]);
});
