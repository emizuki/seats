"use client";

import { useActionState, useState } from "react";
import { createEventAction } from "./actions";

export function CreateEvent() {
  const [result, submit, pending] = useActionState(async (previous: Parameters<typeof createEventAction>[0], form: FormData) => {
    const local = form.get("date") + "T" + form.get("time");
    const start = new Date(local);
    if (!Number.isNaN(start.getTime())) form.set("startsAt", start.toISOString());
    return createEventAction(previous, form);
  }, null);
  const [capacity, setCapacity] = useState("20");
  return <form className="panel" action={submit}>
    <h2>Create an event</h2>
    <label>Event title<input name="title" required maxLength={120} placeholder="e.g. Friday drawing club" /></label>
    <div className="row">
      <label>Date<input type="date" name="date" required /></label>
      <label>Start time<input type="time" name="time" required /></label>
    </div>
    <label htmlFor="capacity">Capacity</label>
    <div className="stepper">
      <button type="button" aria-label="Remove a seat" disabled={Number(capacity) <= 1} onClick={() => setCapacity(String(Number(capacity) - 1))}>−</button>
      <input id="capacity" name="capacity" type="number" required min="1" max="2147483647" value={capacity} onChange={e => setCapacity(e.target.value)} />
      <button type="button" aria-label="Add a seat" disabled={Number(capacity) >= 2147483647} onClick={() => setCapacity(String(Number(capacity) + 1))}>+</button>
    </div>
    {result && <p className="error" role="alert">Use a title, a future start time and a positive number of seats.</p>}
    <button className="primary" disabled={pending}>{pending ? "Creating…" : "Create event"} <span aria-hidden="true">→</span></button>
  </form>;
}
