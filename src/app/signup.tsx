"use client";

import { useActionState } from "react";
import { signupAction } from "./actions";

const messages = {
  invalid: "Enter a name and a valid email address.",
  closed: "This event has already started.",
  duplicate: "This email is already registered for this event.",
  unavailable: "This event is unavailable.",
};

type Props = { eventId: string; full: boolean; positions: Record<string, number | null> };

export function SignupForm({ eventId, full, positions }: Props) {
  const [result, submit, pending] = useActionState(signupAction, null);
  const position = result && "registrationId" in result ? positions[result.registrationId] : undefined;
  const failure = result && "error" in result ? result : null;
  return <form className="panel" action={submit}>
    <h2>{full ? "Join the waitlist" : "Reserve a seat"}</h2>
    {position !== undefined && <p className="success" role="status">
      {position === null ? "You're confirmed!" : `You're #${position} on the waitlist.`}
    </p>}
    <input type="hidden" name="eventId" value={eventId} />
    <label>Your name<input name="name" autoComplete="name" required maxLength={80} placeholder="Full name"
      defaultValue={failure?.submitted?.name ?? ""} disabled={pending} /></label>
    <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="you@example.com"
      defaultValue={failure?.submitted?.email ?? ""} disabled={pending} /></label>
    {failure && <p className="error" role="alert">{messages[failure.error]}</p>}
    <button className="primary" disabled={pending}>{pending ? "Joining…" : full ? "Join waitlist" : "Sign up"} <span aria-hidden="true">→</span></button>
    <p className="note">Your name will be public. We’ll email you a private management link{full && " and notify you if you get a seat"}.</p>
  </form>;
}
