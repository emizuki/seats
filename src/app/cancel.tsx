"use client";

import { useActionState, useState } from "react";
import { cancelAction } from "./actions";

export function Cancel({ eventId, registrationId, name }: { eventId: string; registrationId: string; name: string }) {
  const [confirming, setConfirming] = useState(false);
  const [result, submit, pending] = useActionState(cancelAction, null);
  return <form className="cancel" action={submit}>
    <input type="hidden" name="eventId" value={eventId} />
    <input type="hidden" name="registrationId" value={registrationId} />
    {confirming ? <>
      <button type="button" disabled={pending} onClick={() => setConfirming(false)}>Keep</button>
      <button type="submit" disabled={pending} className="danger">Yes, cancel</button>
    </> : <button type="button" className="danger" aria-label={`Cancel registration for ${name}`} onClick={() => setConfirming(true)}>Cancel</button>}
    {result && <span role="alert">{result.error === "closed" ? "Event already started." : "Can't cancel this registration."}</span>}
  </form>;
}
