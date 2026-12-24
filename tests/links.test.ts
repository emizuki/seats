import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../src/db/client";
import { managementUrl, verifyLink } from "../src/events/links";
import { cancel, register } from "../src/events/registrations";
import { readEvent } from "../src/events/events";
import { closeTestDb, testDb } from "./db";
import { futureEvent, guest } from "./fixtures";

let db: Db;
const dir = mkdtempSync(join(tmpdir(), "seats-key-"));
const env = { SIGNING_KEY_FILE: process.env.SIGNING_KEY_FILE, APP_ORIGIN: process.env.APP_ORIGIN };
beforeAll(async () => {
  db = await testDb();
  process.env.SIGNING_KEY_FILE = join(dir,"key");
  writeFileSync(process.env.SIGNING_KEY_FILE, randomBytes(32));
  process.env.APP_ORIGIN = "https://seats.example.test";
});
afterAll(async () => {
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(dir, {recursive: true});
  await closeTestDb(db);
});

test("one private link grants no access to another registration or event", async () => {
  const id = await futureEvent(db);
  const ada = await register(db, id, guest("Ada"), "same-browser");
  const ben = await register(db, id, guest("Ben"), "same-browser");
  if ("error" in ada || "error" in ben) throw new Error("Signups failed");
  const url = new URL(await managementUrl(id, ada.registrationId));
  expect(url.origin).toBe("https://seats.example.test");
  expect(url.pathname).toBe(`/events/${id}/manage/${ada.registrationId}`);
  expect(url.search).toBe("");
  const signature = url.hash.slice(1);
  expect(await verifyLink(await futureEvent(db), ada.registrationId, signature)).toBe(false);
  expect(await verifyLink(id, ada.registrationId, signature + "!")).toBe(false);
  expect(await cancel(db, id, ben.registrationId, {signature})).toEqual({error:"unavailable"});
  expect(await cancel(db, id, ada.registrationId, {signature})).toEqual({cancelled:true});
  expect((await readEvent(db, id))?.confirmed[0].name).toBe("Ben");
});

test("a cancelled guest's link cannot cancel their replacement", async () => {
  const id = await futureEvent(db);
  const signup = () => register(db, id, guest("Ada"), "first");
  const first = await signup();
  if ("error" in first) throw new Error(first.error);
  const signature = new URL(await managementUrl(id, first.registrationId)).hash.slice(1);
  await cancel(db, id, first.registrationId, {ownerHash:"first"});
  const next = await signup();
  if ("error" in next) throw new Error(next.error);
  expect(await cancel(db, id, next.registrationId, {signature})).toEqual({error:"unavailable"});
  expect((await readEvent(db, id))?.confirmed[0].id).toBe(next.registrationId);
});
