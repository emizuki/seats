# Seats

Run `docker compose up` with Docker Compose v2 or later. Open [Seats](http://localhost:3000) and [Mailpit](http://localhost:8025). The sample event starts with one seat left. The local setup captures mail without an external account, API key or outbound relay. Use fictional addresses such as `guest@example.test`. PostgreSQL and the signing key persist across restarts.

## Try the queue

Open the sample in two browsers. Take the last seat in one, then sign up with a different email in the other. The second guest sees waitlist position 1. Cancel the first signup, then refresh the second browser: the waiting guest is confirmed. Anyone can create an event, copy its URL and share it. Dates use the organizer's local timezone for entry and each guest's local timezone for display. Events become read-only when they start.

- Names are public. Email is private, trimmed and lowercased, unique per event and not verified. No accounts. Multiple people can register from a shared browser, which can manage all its signups through one HttpOnly cookie.
- Capacity is fixed. The first N active signups have seats. Cancellation deletes one row; the next guest moves up without a separate update. Rejoining puts you last. There is no cancellation history, live push, or event editing.
- PostgreSQL serializes writes per event before assigning IDs. FIFO is admission order, not the time a browser sent a request. This trades write throughput on a single event for predictable positions without a global lock.
- Look in Mailpit for a registration receipt and, after promotion, a second email. Each contains a private link for **one** registration. Paste it into another browser to see its live status. Opening the link does not cancel anything. Losing both the cookie and the email loses cancellation access.

## Design decisions

Next.js Server Actions keep the forms and their mutations together without a separate API. Bun runs both the app and the worker. Drizzle keeps the data model typed while letting PostgreSQL enforce uniqueness, serialize admissions and commit seat changes and email together. Deriving positions avoids synchronizing counters and statuses, at the cost of reading the ordered guest list on each page load.

Email is the one extra feature. A guest can leave the page and still learn that a seat opened up. A private link also lets them manage that signup from a different device without making everyone create an account.

## Email delivery

A signup or promotion commits its email intent in the same PostgreSQL transaction. A Bun worker claims rows with `SKIP LOCKED` and releases the database transaction before SMTP. A timeout or crash leaves an attempt eligible for retry after 30 seconds, doubling to one hour. The attempt number prevents late acknowledgements from deleting newer work. A permanent recipient rejection parks the row with `next_attempt_at IS NULL` for inspection. After resolving the issue, an operator can set that row's `next_attempt_at` to `now()`.

A receipt describes the original signup; delivery order is not guaranteed. Cancelling removes pending work and invalidates the link. Messages already in flight cannot be recalled. Jobs for started events are discarded when processed. A crash after SMTP acceptance can cause a duplicate. [Resend's idempotency window](https://resend.com/docs/dashboard/emails/idempotency-keys) is 24 hours; this is not exactly-once inbox delivery.

Compose deliberately keeps Mailpit local. For deployment supply `DATABASE_URL`, the public HTTPS `APP_ORIGIN` and a stable, shared `SIGNING_KEY_FILE` containing 32 random bytes. Changing that key invalidates existing links. Set `MAIL_TRANSPORT=resend`, `RESEND_API_KEY` and a verified `EMAIL_FROM` **only on the worker** for TLS SMTP on port 465. Disable link tracking. Do not expose the test inbox. Before opening signups publicly, add abuse controls and address verification: the current flow allocates a seat without proving ownership of the address.

## What I would do next

First, rate-limit submissions and verify addresses before accepting public traffic. A verification step needs a policy for how long an unverified signup can hold a seat. Next, add a way to recover lost management links with proof of email ownership. Event editing and cancellation history are out of scope; both would need rules for guests who have already been promised seats.

## Development and tests

Install Bun 1.5 and run:

```sh
bun install --frozen-lockfile
docker compose up -d --wait db
bun test tests
bunx tsc --noEmit
bunx eslint src tests
```

Tests create isolated temporary databases on the local Compose instance (port 55432), never the application database. They cover public data, last-seat contention, duplicate addresses, cutoffs after lock waits, ownership, FIFO and stale links. Forced transaction failures and reclaimed leases check two cases a successful form submission cannot prove: mail intent survives exactly when the seat change does, and a delayed worker cannot lose a later attempt.

## AI usage

The applicant chose the architecture and reviewed the design and implementation plan. A coding assistant implemented the app; a second model reviewed the branch. Three decisions changed during that process:

- The initial cookie-only approach made cancellation depend on one browser. The revised design keeps quick browser access and adds a signed link for one signup, never the secret controlling the browser's other registrations.
- The assistant suggested sending mail directly after commit. A crash in between would lose the notification. The architect chose a durable outbox, accepting a worker and a retry schedule for recovery.
- A single conditional delete was enough to update the lists, but not to identify distinct promotion recipients during concurrent cancellations. Both writes now lock the event before computing who crossed the seat boundary. The cancellation test checks which people get notifications, not just the final seat count.

The assistant checked two claims against running software rather than trusting generated code: lock ordering with separate PostgreSQL connections, and delivery after stopping the worker or Mailpit. A clean checkout also exposed a startup problem that warm restarts missed: database initialization took longer than the health check allowed. Compose now waits for the TCP server, with a grace period for a new volume.

Elapsed time: about 1 hour 50 minutes for design, implementation, automated checks and independent AI review, including fixes. The runnable core was ready around minute 90.
