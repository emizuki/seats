import Link from "next/link";
import { demoId } from "@/events/events";
import { CreateEvent } from "./create-event";
import { Ticket } from "./ticket";

export default function Home() {
  return <div className="home">
    <div className="intro">
      <h1>Save a seat.<br/><em>Or a hundred.</em></h1>
      <p>Set the guest limit and share one link. When someone cancels, the next person in line gets their seat.</p>
      <Ticket />
    </div>
    <div>
      <CreateEvent />
      <Link className="demo" href={`/events/${demoId}`}>Explore a sample event <span aria-hidden="true">↗</span></Link>
    </div>
  </div>;
}
