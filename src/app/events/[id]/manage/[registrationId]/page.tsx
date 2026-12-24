import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/app/db";
import { LocalTime } from "@/app/local-time";
import { Manage } from "@/app/manage";
import { readEvent } from "@/events/events";

export default async function ManagementPage({params}: {params: Promise<{id:string; registrationId:string}>}) {
  const { id, registrationId } = await params;
  const event = await readEvent(db, id);
  if (!event) notFound();
  const confirmed = event.confirmed.find(g => g.id === registrationId);
  const index = event.waiting.findIndex(g => g.id === registrationId);
  const guest = confirmed ?? event.waiting[index];
  return <div className="management panel">
    <LocalTime iso={event.startsAt} />
    <h1>{event.title}</h1>
    {guest ? <>
      <h2>{guest.name} · {confirmed ? "Confirmed" : `Waitlist #${index + 1}`}</h2>
      {event.closed ? <p>Cancellation has closed.</p> : <Manage eventId={id} registrationId={registrationId} />}
    </> : <p>This registration is no longer active.</p>}
    <Link href={`/events/${id}`}>View event</Link>
  </div>;
}
