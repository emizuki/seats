import { randomUUID } from "node:crypto";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { connect, type Db } from "../src/db/client";

const host = "postgres://seats:seats@127.0.0.1:55432/";
const databases = new Map<Db, string>();

export async function testDb() {
  const name = "test_" + randomUUID().replaceAll("-", "");
  const admin = postgres(host + "postgres");
  try {
    await admin`create database ${admin(name)}`;
  } finally {
    await admin.end();
  }
  const db = connect(host + name);
  databases.set(db, name);
  try {
    await migrate(db, { migrationsFolder: "drizzle" });
    return db;
  } catch (error) {
    await closeTestDb(db);
    throw error;
  }
}

export async function closeTestDb(db: Db) {
  const name = databases.get(db);
  if (!name) throw new Error("Not an isolated test database");
  await db.$client.end();
  const admin = postgres(host + "postgres");
  try {
    await admin`drop database ${admin(name)}`;
    databases.delete(db);
  } finally {
    await admin.end();
  }
}
