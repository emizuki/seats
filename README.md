# Seats

Run `docker compose up` with Docker Compose v2 or later. Open [Seats](http://localhost:3000). The sample event starts with one seat left; data persists across restarts. No external account is required.

## Try the queue

Open the sample in two browsers. Take the last seat in one, then sign up with a different email in the other. The second guest sees waitlist position 1. Cancel the first signup, then refresh the second browser: the waiting guest is confirmed. Anyone can create an event, copy its URL and share it. Dates use the organizer's local timezone for entry and each guest's local timezone for display. Events become read-only when they start.

- Names are public. Email is private, trimmed and lowercased, unique per event and not verified. No accounts. Multiple people can register from a shared browser, which can manage all its signups through one HttpOnly cookie.
- Capacity is fixed. The first N active signups have seats. Cancellation deletes one row; the next guest moves up without a separate update. Rejoining puts you last. There is no cancellation history, live push, or event editing.
- PostgreSQL serializes writes per event before assigning IDs. FIFO is admission order, not the time a browser sent a request. This trades write throughput on a single event for predictable positions without a global lock.
- This core version does not send email. Losing the cookie loses cancellation access. Before a public deployment, add rate limits and address verification to protect against impersonation and abuse.

## Development and tests

Install Bun 1.5, run `bun install --frozen-lockfile` and start PostgreSQL with `docker compose up -d --wait db`. Run `bun test tests/events.test.ts tests/signup.test.ts tests/cancel.test.ts`. Tests create isolated temporary databases on the local Compose instance (port 55432), never the application database. They check the public projection, contention for a last seat, normalized duplicates, event cutoffs after lock waits, ownership and FIFO after repeated cancellations. These are the cases where a successful form submission alone could hide a data error.

## AI usage

- The first design stored confirmed and waiting states. Maintaining both could leave a free seat while someone was waiting. The implementation derives both lists from the same ordered read instead.
- A sequence alone sounded sufficient for FIFO, but an earlier ID can commit late and displace a guest. The design changed to lock before allocating the ID. A two-connection PostgreSQL test exercises that ordering.
- Independent AI review flagged a scaffold default that could change how request data is rendered. Cache Components were explicitly disabled; the production image was built and the flow exercised in real browsers.

Elapsed time through the core checkpoint: roughly 90 minutes, including the design and review conversation.
