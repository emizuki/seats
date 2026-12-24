import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Db } from "../src/db/client";
import { registrations } from "../src/db/schema";
import { readEvent } from "../src/events/events";
import { register } from "../src/events/registrations";
import { closeTestDb, testDb } from "./db";
import { closeNow, futureEvent, guest, whileLocked } from "./fixtures";

let db: Db;
beforeAll(async () => { db = await testDb(); });
afterAll(async () => { await closeTestDb(db); });

test("last seat, numbered waitlist and ownership across multiple signups", async () => {
  const id = await futureEvent(db);
  for (const [name, position] of [["Ada", null], ["Ben", 1], ["Carla", 2]] as const) {
    expect(await register(db, id, guest(name), "one")).toMatchObject({ position });
  }
  const view = await readEvent(db, id, "one");
  expect(view?.waiting.map(g => [g.name,g.mine])).toEqual([["Ben",true],["Carla",true]]);
  expect((await readEvent(db, id))?.confirmed[0].mine).toBe(false);
});

test("case variants cannot steal a signup or prevent booking a different event", async () => {
  const id = await futureEvent(db);
  const results = await Promise.all([
    register(db, id, guest("Ada"), "first"),
    register(db, id, {name: "Eve", email: " ADA@EXAMPLE.TEST "}, "second"),
  ]);
  expect(results.filter(r => "error" in r)).toEqual([{ error: "duplicate" }]);
  const loser = "error" in results[0] ? "first" : "second";
  expect((await readEvent(db, id, loser))?.confirmed[0].mine).toBe(false);
  expect(await register(db, await futureEvent(db), guest("Ada"), loser)).toMatchObject({position:null});
});

test("apostrophes in an email are accepted and kept when checking duplicates", async () => {
  const id = await futureEvent(db);
  const guest = { name: "Rory O'Brien", email: "O'Brien@example.test" };
  expect(await register(db, id, guest, "first")).toMatchObject({ position: null });
  expect(await register(db, id, { ...guest, email: "o'brien@example.test" }, "second"))
    .toEqual({ error: "duplicate" });
  expect(await register(db, id, { ...guest, email: "obrien@example.test" }, "other"))
    .toMatchObject({ position: 1 });
});

test("a waiting signup sees a committed last seat", async () => {
  const id = await futureEvent(db);
  const result = await whileLocked(db, id, () => register(db, id, guest("Ben"), "b"), async tx => {
    await tx.insert(registrations).values({eventId:id, ...guest("Ada"), ownerHash:"a"});
  });
  expect(result).toMatchObject({position:1});
  expect((await readEvent(db, id))?.confirmed[0].name).toBe("Ada");
});

test("a signup checks the cutoff after waiting for a writer", async () => {
  const id = await futureEvent(db);
  const result = await whileLocked(db, id, () => register(db, id, guest("Ben"), "b"), tx => closeNow(tx, id));
  expect(result).toEqual({error:"closed"});
  expect((await readEvent(db, id))?.seatsLeft).toBe(1);
});

test("blank names and malformed email cannot take a seat", async () => {
  const id = await futureEvent(db);
  for (const input of [{...guest("Ada"),name:" "}, {name:"Ada",email:"a@b"}, {name:"Ada",email:"test@a.io\r\nBcc:test@b.io"}]) {
    expect(await register(db, id, input, "a")).toEqual({error:"invalid"});
  }
  expect((await readEvent(db, id))?.seatsLeft).toBe(1);
});
