import { notFound } from "next/navigation";
import { readEvent, type Guest } from "@/events/events";
import { db } from "../../db";
import { LocalTime } from "../../local-time";
import { Share } from "../../share";
import { currentOwner } from "../../owner";
import { SignupForm } from "../../signup";
import { Cancel } from "../../cancel";

function List({ title, guests, openEvent }: { title: string; guests: Guest[]; openEvent?: string }) {
  return <section className="list">
    <h2>{title} <span className="count">{guests.length}</span></h2>
    {guests.length === 0 ? <p className="muted">{title === "Waitlist" ? "No one is waiting." : "No guests yet."}</p> :
      <ol>{guests.map((guest, i) => <li key={guest.id}>
        <span className="number">{i + 1}</span><strong>{guest.name}</strong>
        {guest.mine && <span className="mine">Yours</span>}
        {guest.mine && openEvent && <Cancel eventId={openEvent} registrationId={guest.id} name={guest.name} />}
      </li>)}</ol>}
  </section>;
}

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await readEvent(db, id, await currentOwner());
  if (!event) notFound();
  const { closed } = event;
  const positions: Record<string, number | null> = {};
  for (const guest of event.confirmed) if (guest.mine) positions[guest.id] = null;
  event.waiting.forEach((guest, i) => { if (guest.mine) positions[guest.id] = i + 1; });
  return <>
    <section className="event-head">
      <div><LocalTime iso={event.startsAt}/><h1>{event.title}</h1><Share /></div>
      <div className="stub"><b>{event.seatsLeft}</b><span>of {event.capacity} seats left</span></div>
    </section>
    <div className="event-body">
      <div>
        <List title="Confirmed" guests={event.confirmed} openEvent={closed ? undefined : id} />
        <List title="Waitlist" guests={event.waiting} openEvent={closed ? undefined : id} />
        {!closed && Object.keys(positions).length > 0 &&
          <p className="muted">Keep this browser’s cookies or save your email link. Without either, you can’t cancel.</p>}
      </div>
      {closed ? <div className="panel"><h2>Event started</h2><p>Signups and cancellations have closed.</p></div>
        : <SignupForm eventId={id} full={event.seatsLeft === 0} positions={positions} />}
    </div>
  </>;
}
