import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Db } from "../src/db/client";
import { readEvent } from "../src/events/events";
import { cancel, register } from "../src/events/registrations";
import { closeTestDb, testDb } from "./db";
import { closeNow, futureEvent, guest, whileLocked } from "./fixtures";

let db: Db;
beforeAll(async () => { db = await testDb(); });
afterAll(async () => { await closeTestDb(db); });

async function queue() {
  const id = await futureEvent(db, 2);
  const ids: string[] = [];
  for (const name of ["A", "B", "C", "D"]) {
    const result = await register(db, id, guest(name), name);
    if ("error" in result) throw new Error(result.error);
    ids.push(result.registrationId);
  }
  return { id, ids };
}

async function lists(id: string) {
  const view = await readEvent(db, id);
  return [view?.confirmed, view?.waiting].map(list => list?.map(g => g.name));
}

test("a waitlist cancellation does not displace confirmed guests", async () => {
  const {id, ids} = await queue();
  expect(await cancel(db, id, ids[2], {ownerHash:"C"})).toEqual({cancelled:true});
  expect(await lists(id)).toEqual([["A","B"],["D"]]);
});

test("concurrent repeated cancellation frees one seat; rejoining goes to the tail", async () => {
  const {id, ids} = await queue();
  const attempt = () => cancel(db, id, ids[0], {ownerHash:"A"});
  const results = await Promise.all([attempt(), attempt()]);
  expect(results).toContainEqual({cancelled:true});
  expect(results).toContainEqual({error:"unavailable"});
  expect(await register(db, id, guest("A"), "A")).toMatchObject({position:2});
  expect(await lists(id)).toEqual([["B","C"],["D","A"]]);
});

test("a public ID, another owner's cookie or a different event cannot cancel", async () => {
  const {id, ids} = await queue();
  const denied = { error: "unavailable" } as const;
  expect(await cancel(db, id, ids[0], {ownerHash:"B"})).toEqual(denied);
  expect(await cancel(db, await futureEvent(db), ids[0], {ownerHash:"A"})).toEqual(denied);
  expect(await cancel(db, id, "9223372036854775808", {ownerHash:"A"})).toEqual(denied);
  expect(await lists(id)).toEqual([["A","B"],["C","D"]]);
});

test("a cancellation cannot cross the start instant during a lock wait", async () => {
  const {id, ids} = await queue();
  const result = await whileLocked(db, id, () => cancel(db, id, ids[0], {ownerHash:"A"}), tx => closeNow(tx, id));
  expect(result).toEqual({error:"closed"});
  expect((await readEvent(db, id))?.closed).toBe(true);
  expect(await lists(id)).toEqual([["A","B"],["C","D"]]);
});
