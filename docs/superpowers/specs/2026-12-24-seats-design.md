# Seats: event signups and durable email

## Scope and decisions

An organizer creates a capacity-limited event and shares its URL. A guest signs up with a name and email, immediately sees a seat or a numbered waitlist position, and can cancel. The oldest waiting registration gets a freed seat automatically. Neither joining nor promotion waits for email.

The chosen stack is Next.js App Router, Server Actions, Bun as runtime and package manager, Drizzle ORM and PostgreSQL. The chosen ownership model is one anonymous browser cookie, supplemented by private email links. The single extra feature is registration email: a receipt with a management link and a notification on promotion. Both must survive an application restart. The design below proposes how to meet those requirements within the three-hour assessment limit.

The brief allows one extra only if the core is finished early. First make event creation, viewing, signup, cookie-authorized cancellation and automatic promotion runnable with one command, tested and documented. Then add the email feature with durable delivery semantics. If the time cap prevents completing it, disclose that explicitly rather than claiming direct SMTP is durable.

No accounts, pre-registration email verification, capacity edits, reserved seats, live push, cancellation history or message broker. The app is a local assessment, not an unrestricted public email sender. Public deployment would need abuse controls for event creation and mail-triggering signups.

## Approaches

- Server Actions keep the three mutations adjacent to the forms. A separate JSON API would help other clients, but none are required. Keep the transaction logic independent of Next.js so it can be tested against real PostgreSQL.
- One ordered list avoids maintaining seat counters, stored statuses and a promotion update. It costs an ordered read to locate the seat boundary. Explicit states would be preferable for expiring holds, manual priority or a transition history.
- Cookie-only cancellation is smaller, but fails after a browser change. A registration-specific link restores access without giving the recipient control of the browser's other signups. This does not verify the address before allocating a seat.
- Direct SMTP after commit or Next.js `after()` loses work on a crash. A transactional outbox costs one table, a worker and a retry schedule, but survives that gap without a second datastore.

## User-visible behavior

- Anyone can create an event with a nonblank title, a future instant and a positive integer capacity. Interpret input in the organizer's local timezone, persist the instant as `timestamptz` and display it in the viewer's timezone. Show a shareable event URL.
- Validate every action on the server. Trim names and normalize email by trimming and lowercasing, without provider-specific rewrites. Reject malformed input. A duplicate in one event does not issue credentials, send mail or change rank. The same email can join another event.
- The public page shows details, seats left, confirmed names and the numbered waitlist. Mark registrations the browser can manage. Do not expose email addresses or owner digests to the client. Refresh the current view after mutations; other viewers refresh to see changes. A missing event has a not-found page.
- At the start instant, keep the page readable but close signup and cancellation. A repeated or unauthorized cancellation changes nothing. Rejoining after cancellation creates a new entry at the tail.

## Data and concurrency

`events` holds a UUID, title, start and fixed capacity with a positive check. `registrations` holds a monotonically allocated bigint identity, event FK, name, normalized email and owner digest. Enforce uniqueness on `(event_id, email)` and index `(event_id, id)`. Only active registrations exist.

Read the event's ordered list once. For capacity **N**, the first N entries are confirmed, rank **r > N** has waitlist position **r − N**, and seats left are **max(0, N − count)**. Derive ownership without filtering the list before ranking. IDs need not be consecutive. Do not cache a personalized result across browsers.

Every signup and cancellation takes the same event row lock with `SELECT ... FOR UPDATE` in a short PostgreSQL `READ COMMITTED` transaction. Check the start cutoff against current time after acquiring the lock. Read registrations in subsequent statements so a waiter sees the previous writer's commit. Different events do not share this lock.

- **Signup:** Allocate the identity only after acquiring the lock (ascending sequence, `CACHE 1`). FIFO means successful admission order at that event, not browser click time. Without this lock, an earlier ID could commit late and displace someone already confirmed. Insert the registration, determine its initial position, and insert a receipt intent in the same transaction.
- **Cancel:** Authorize and delete exactly the targeted registration for this event, returning its ID. Stop if nothing was deleted. In the remaining ordered list fetch the Nth entry (`OFFSET N - 1 LIMIT 1`). If it exists and the deleted ID was smaller, this entry was previously at N+1: enqueue its promotion in the same transaction. Otherwise nobody crossed the boundary. Never compare IDs lexicographically or compute rank by subtraction.

The lock now covers cancellation because two concurrent deletions could otherwise identify the same recipient even though the final seat count was correct. No SMTP calls occur under a database lock.

## Ownership and links

Use a persistent random 256-bit browser secret in an HttpOnly, SameSite=Lax, host-only cookie, Secure over HTTPS. Store only its SHA-256 digest on registrations. A shared browser can manage all signups it made. Losing the cookie, including a lost first signup response, does not remove a seat. Without either the cookie or the email link, the guest cannot cancel. Explain this limit in the UI and README; knowing the email address alone never restores access.

Both emails link to the current registration using a scoped signature, not the browser secret. Use standard HMAC-SHA-256 signing and verification over a versioned, unambiguous encoding of event and registration IDs. The worker can regenerate the same link on retry without storing a bearer token. Links are reusable until cancellation or event start; re-registration gets a different ID. Changing the signing key invalidates old links.

Build URLs from the configured app origin. Keep the signature in the URL fragment, out of request logs and referrers. The management view shows the current position and an explicit cancel confirmation. Only the cancellation POST presents the signature to the server, which verifies it against the targeted event and registration. Opening a link never mutates anything or grants browser-wide access. Disable email link tracking and never log credentials or message bodies.

## Durable email

`mail_outbox` has a primary key `(registration_id, kind)` for `receipt` or `promotion`, an optional initial waitlist position for the receipt, an attempt count and a next-attempt timestamp. Reference the active registration with `ON DELETE CASCADE`. This stores pending work, not a second source of current seat status. No rendered HTML, address copy or raw token is needed.

1. A committed signup or promotion leaves a due row; rollback leaves neither the mutation nor the intent. A receipt describes the status **at signup**, not a promise that the queue is unchanged. Both templates link to live status, since messages can arrive out of order.
2. A separate Bun worker claims one due row in a short transaction using `FOR UPDATE SKIP LOCKED`, increments its attempt number and moves the due time forward. Commit before SMTP. The next-attempt time doubles as the crash-recovery lease. Poll once per second when idle; drain ready rows without sleeping between them.
3. Start with a 30-second lease, doubling on subsequent claims up to one hour. Bound a send to less than the lease. Before sending, check that the claimed attempt still exists and the event has not started. Discard expired work. Cancellation removes pending intents; mail already in flight cannot be recalled, but its management link no longer works.
4. On SMTP acceptance delete the row only if the claimed attempt still matches. A crash, timeout or transient failure leaves it eligible for retry. Park permanent recipient rejections with a null due time and log a sanitized diagnostic for manual intervention. Never undo a seat change because SMTP is down.

The guarantee is durable intent and retryable submission, **not exactly-once inbox delivery**. A crash after SMTP acceptance and before acknowledgement can cause a duplicate. Use a stable `Resend-Idempotency-Key` per event, registration and kind. [Resend's SMTP deduplication window](https://resend.com/docs/dashboard/emails/idempotency-keys) is 24 hours; correctness must not rely on it or assume Mailpit provides it.

## Running and evaluating

`docker compose up` starts PostgreSQL with persistent storage, a one-shot migration/seed step, Next.js, the worker and Mailpit. Web and worker use the same image and start after initialization. Generate the local signing key once on a shared persistent volume; deployments supply a stable secret. Keep the local app and mailbox on loopback. No external credentials or outbound relay are required. One SMTP transport targets `mailpit:1025` locally (inbox `http://localhost:8025`) or `smtp.resend.com:465` with TLS, a verified sender and server-only credentials. Seed a small future event with one seat left, without sending real mail or duplicating data on restart.

Prioritize real PostgreSQL tests for the last seat, duplicate email, concurrent cancellations, FIFO rejoin and exactly the intended promotion recipients. Verify cross-owner denial, scoped links, repeat cancel and safe link previews. Exercise rollback, worker restart before send, lease recovery after a crash and cancellation before delivery. In a browser, use two profiles and Mailpit to demonstrate signup, waitlist position, cancellation, promotion and cross-device management.

The submission includes run instructions, assumptions, trade-offs, omissions, actual elapsed time, reasons for the tests, and two or three real examples of AI output corrected or rejected and what was checked independently. The applicant supplies the four written answers in their own words and relevant project links. Do not invent personal experience or AI review evidence.
