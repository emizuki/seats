import { readFile } from "node:fs/promises";

async function signingKey() {
  const bytes = await readFile(process.env.SIGNING_KEY_FILE!);
  if (bytes.length !== 32) throw new Error("Invalid signing key length");
  return crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

function payload(eventId: string, registrationId: string) {
  return new TextEncoder().encode(`seats:v1:${eventId}:${registrationId}`);
}

export async function managementUrl(eventId: string, registrationId: string) {
  const url = new URL(`/events/${eventId}/manage/${registrationId}`, process.env.APP_ORIGIN!);
  const signature = await crypto.subtle.sign("HMAC", await signingKey(), payload(eventId, registrationId));
  url.hash = Buffer.from(signature).toString("base64url");
  return url.href;
}

export async function verifyLink(eventId: string, registrationId: string, signature: string) {
  if (signature.length !== 43) return false;
  const bytes = Buffer.from(signature, "base64url");
  if (bytes.toString("base64url") !== signature) return false;
  return crypto.subtle.verify("HMAC", await signingKey(), bytes, payload(eventId, registrationId));
}
