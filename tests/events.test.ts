import { afterAll, beforeAll, expect, test } from "bun:test";
import { testDb, closeTestDb } from "./db";
import type { Db } from "../src/db/client";
import { createEvent, readEvent } from "../src/events/events";
import { registrations } from "../src/db/schema";

let db: Db;
beforeAll(async () => { db = await testDb(); });
afterAll(async () => { await closeTestDb(db); });
const input = { title: "  Open studio  ", startsAt: new Date(Date.now() + 86400000).toISOString(), capacity: 1 };

test("rejects invalid event details", async () => {
  for (const bad of [{title: "  "}, {startsAt: "never"}, {startsAt: "2001-01-01T00:00:00.000Z"}, {capacity: 0}, {capacity: 1.5}]) {
    expect(await createEvent(db, {...input, ...bad})).toEqual({error: "invalid"});
  }
  expect(await readEvent(db, "not-a-uuid")).toBeNull();
});

test("one seat, two guests: ordered, private, and never negative", async () => {
  const created = await createEvent(db, input);
  if ("error" in created) throw new Error(created.error);
  expect(await readEvent(db, created.id)).toMatchObject({title: "Open studio", startsAt: input.startsAt, seatsLeft: 1});
  await db.insert(registrations).values(["Ada", "Ben"].map(name => ({ name, eventId: created.id, email: name + "@example.test", ownerHash: name })));
  const view = await readEvent(db, created.id, "Ben");
  expect(view?.seatsLeft).toBe(0);
  expect(view?.confirmed).toEqual([{ id: expect.any(String), name: "Ada", mine: false }]);
  expect(view?.waiting).toEqual([{ id: expect.any(String), name: "Ben", mine: true }]);
});
