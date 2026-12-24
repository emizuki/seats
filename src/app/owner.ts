import { cookies } from "next/headers";
import { digestOwner } from "@/events/ownership";

export const ownerCookie = "seats_owner";

export async function currentOwner() {
  const value = (await cookies()).get(ownerCookie)?.value;
  return value && /^[a-f0-9]{64}$/.test(value) ? digestOwner(value) : undefined;
}
