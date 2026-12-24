"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createEvent, type Failure } from "@/events/events";
import { cancel, register, type Signup } from "@/events/registrations";
import { digestOwner } from "@/events/ownership";
import { currentOwner, ownerCookie } from "./owner";
import { db } from "./db";

export async function createEventAction(form: FormData): Promise<Failure> {
  const result = await createEvent(db, {
    title: String(form.get("title") ?? ""),
    startsAt: String(form.get("startsAt") ?? ""),
    capacity: Number(form.get("capacity")),
  });
  if ("error" in result) return result;
  redirect(`/events/${result.id}`);
}

type SignupResult = Signup | (Failure & { submitted?: { name: string; email: string } });

export async function signupAction(_: SignupResult | null, form: FormData): Promise<SignupResult> {
  const eventId = form.get("eventId");
  const name = form.get("name");
  const email = form.get("email");
  if (typeof eventId !== "string" || typeof name !== "string" || typeof email !== "string") {
    return { error: "invalid" };
  }

  const owner = await currentOwner();
  const secret = owner ? null : randomBytes(32).toString("hex");
  const result = await register(db, eventId, { name, email }, owner ?? await digestOwner(secret!));
  if ("error" in result) return { ...result, submitted: { name, email } };
  if (secret) {
    (await cookies()).set(ownerCookie, secret, {
      httpOnly: true, sameSite: "lax", path: "/", maxAge: 365 * 86400,
      secure: (await headers()).get("x-forwarded-proto") === "https",
    });
  }
  revalidatePath(`/events/${eventId}`);
  return result;
}

export async function cancelAction(_: Failure | null, form: FormData): Promise<Failure | null> {
  const eventId = form.get("eventId");
  const registrationId = form.get("registrationId");
  const signature = form.get("signature");
  if (typeof eventId !== "string" || typeof registrationId !== "string") return { error: "unavailable" };
  const ownerHash = signature === null ? await currentOwner() : undefined;
  const proof = ownerHash ? { ownerHash } : typeof signature === "string" ? { signature } : null;
  if (!proof) return { error: "unavailable" };
  const result = await cancel(db, eventId, registrationId, proof);
  if ("error" in result) return result;
  revalidatePath(`/events/${eventId}`);
  if ("signature" in proof) redirect(`/events/${eventId}`);
  return null;
}
