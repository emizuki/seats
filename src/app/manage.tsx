"use client";

import { useActionState } from "react";
import type { Failure } from "@/events/events";
import { cancelAction } from "./actions";

export function Manage({eventId, registrationId}: {eventId: string; registrationId: string}) {
  const [result, submit, pending] = useActionState(async (previous: Failure | null, form: FormData) => {
    // Only a deliberate cancellation sends the private fragment to the server.
    form.set("signature", window.location.hash.slice(1));
    return cancelAction(previous, form);
  }, null);
  return <form action={submit}>
    <input type="hidden" name="eventId" value={eventId} />
    <input type="hidden" name="registrationId" value={registrationId} />
    <p>Cancelling removes this registration. Rejoining puts you at the end of the line.</p>
    {result && <p role="alert" className="error">This link is no longer valid. Check the original email or the event page.</p>}
    <button type="submit" className="primary" disabled={pending}>Confirm cancellation</button>
  </form>;
}
