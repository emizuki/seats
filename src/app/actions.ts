"use server";

import { redirect } from "next/navigation";
import { createEvent, type Failure } from "@/events/events";
import { db } from "./db";

export async function createEventAction(_: Failure | null, form: FormData): Promise<Failure> {
  const result = await createEvent(db, {
    title: String(form.get("title") ?? ""),
    startsAt: String(form.get("startsAt") ?? ""),
    capacity: Number(form.get("capacity")),
  });
  if ("error" in result) return result;
  redirect(`/events/${result.id}`);
}
