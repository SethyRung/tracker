# Tracker

Tracker helps households split bills and settle up. One account can join several rooms, each with its own members, categories, and ledger. The app is mobile-first, uses a light theme, and is available in English and Khmer.

## What you can do

- Create or join a room and invite roommates with a link.
- Record one payer per bill, choose the attendees, and split the total equally or enter custom amounts.
- Set up recurring bills that post automatically at the start of the month.
- Clear one or more bills you paid during an open month. The ledger keeps the bills in spending history and shows suggested transfers for the cleared batch. Room admins review undo requests.
- Download the ledger as CSV, or share or download a PNG of the cleared bills and suggested transfers.
- Close a month as a room admin to save a settlement snapshot. USD and KHR have separate balances and transfers. Dates and month boundaries use Cambodia time.
- Use Food Pick to watch the room's spin and see the latest pick. Room admins manage the dish list and spin the wheel.

## Run locally

Install Bun and Docker with Compose. Copy the sample environment file for a fresh checkout.

```bash
cp .env.example .env
```

Set `NUXT_BETTER_AUTH_SECRET` to a random secret of at least 32 characters. The sample database URL matches the Docker Compose Postgres service. Leave `BLOB_STORE_ID` and `BLOB_READ_WRITE_TOKEN` unset to use local file storage. Set `NUXT_RESEND_API_KEY` and `NUXT_RESEND_FROM_EMAIL` to enable invite and password reset emails, or remove the sample values to skip delivery.

```bash
docker compose up -d postgres
bun install --frozen-lockfile
bun run db:migrate
bun run dev
```

Open [http://localhost:3000](http://localhost:3000) and create an account. Set `NUXT_PUBLIC_SITE_URL` to your app's origin for other environments. In production, use the public origin, such as `https://tracker.sethyrung.com`, for canonical URLs, social previews, and invite links.

## Development commands

| Command                                | Purpose                               |
| -------------------------------------- | ------------------------------------- |
| `bun run lint`                         | Run Oxlint                            |
| `bun run typecheck`                    | Check Nuxt and TypeScript types       |
| `bunx vitest run`                      | Run the test suite once               |
| `bunx vitest run --project unit money` | Run the money unit tests              |
| `bun run test`                         | Watch tests during development        |
| `bun run fmt:check`                    | Check formatting with Oxfmt           |
| `bun run db:generate`                  | Generate a NuxtHub migration          |
| `bun run db:migrate`                   | Apply migrations to the configured DB |

Local development uses `DATABASE_DRIVER=postgres-js`. With Neon, `DATABASE_DRIVER=neon-http` uses HTTP for regular queries and a WebSocket connection for transactions through `withDbTransaction`.

## Project layout

| Path         | Contents                                                       |
| ------------ | -------------------------------------------------------------- |
| `app/`       | Nuxt pages, Nuxt UI components, composables, and styling       |
| `server/`    | Nitro APIs, database schema and migrations, scheduled tasks    |
| `shared/`    | Money, splitting, settlement, and other shared types and logic |
| `i18n/`      | English and Khmer translations                                 |
| `test/unit/` | Vitest unit and API tests                                      |

Repository conventions are in [AGENTS.md](./AGENTS.md). UI guidance is in [DESIGN.md](./DESIGN.md).
