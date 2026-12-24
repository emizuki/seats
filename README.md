# Seats

Run `docker compose up` with Docker Compose v2 or later. Open [Seats](http://localhost:3000). The sample event starts with one seat left; data persists across restarts. No external account is required.

For local development, install Bun 1.5, run `bun install --frozen-lockfile` and start PostgreSQL with `docker compose up -d --wait db`. Run `bun test tests/events.test.ts`. Tests create isolated temporary databases on the local Compose instance (port 55432), never the application database.
