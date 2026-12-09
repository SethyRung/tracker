# Tracker

Tracker is a mobile-first, installable PWA for splitting household bills and settling balances. One account can join multiple rooms, each with its own members, categories, and dual-currency ledger (USD and KHR kept separate) in English and Khmer.

## Features

- **Multi-room households:** Create or join rooms via shared invite links, manage owner/admin/member roles, add placeholder roommates, and merge placeholders into joined accounts.
- **Flexible bill splitting:** Record one payer per bill, select attendees, and split equally or by custom amounts with per-bill snapshots.
- **Recurring bills:** Configure monthly recurring templates that automatically post on the 1st of each month at 07:00 ICT (`Asia/Phnom_Penh`).
- **Ledger search & filters:** Filter by currency, category, payer, or clearing status (`Uncleared`, `Cleared`, `Undo pending`), and search across descriptions, categories, roommates, and amounts.
- **Bill clearing & settlement:** Batch-clear bills you paid during an open month to see suggested minimum transfers, request/review undos, close months into settlement snapshots, and export CSV or PNG summaries.
- **Notifications & preferences:** In-app inbox and OneSignal Web Push alerts for bills, clearing/undo requests, recurring posts, month close/reopen, room joins, role changes, and Food Pick — with per-category preferences and per-room mute controls.
- **Food Pick & PWA:** Real-time dish wheel per room and standalone home-screen installation with an in-app install prompt.

## Tech Stack

- **App:** Nuxt 4, Nuxt UI v4, Tailwind CSS v4, `@nuxtjs/i18n`
- **Auth & Data:** Better Auth (`@nuxtjs/better-auth`), Drizzle ORM on PostgreSQL (`@nuxthub/core`)
- **Integrations:** OneSignal Web Push, Resend (invite and password reset emails)

## Run Locally

Install [Bun](https://bun.sh) and Docker with Compose, then set up your environment and database:

```bash
cp .env.example .env
docker compose up -d postgres
bun install --frozen-lockfile
bun run db:migrate
bun run dev
```

Open [http://localhost:3000](http://localhost:3000) and create an account.

## Environment Variables

See [`.env.example`](./.env.example) for defaults.

| Variable                                                      | Purpose                                                                                                         |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `DATABASE_DRIVER`                                             | `postgres-js` locally or `neon-http` in production (`withDbTransaction` opens a WebSocket transaction for Neon) |
| `DATABASE_URL`                                                | PostgreSQL connection string                                                                                    |
| `BLOB_DRIVER`, `BLOB_DIR`, `BLOB_BUCKET_NAME`, `BLOB_BINDING` | Optional NuxtHub blob storage overrides (defaults to local storage when unset)                                  |
| `NUXT_BETTER_AUTH_SECRET`                                     | Random secret (32+ chars) for Better Auth sessions                                                              |
| `NUXT_PUBLIC_SITE_URL`                                        | Public app origin (for canonical URLs, social previews, invite links, and push URLs)                            |
| `NUXT_RESEND_API_KEY`, `NUXT_RESEND_FROM_EMAIL`               | Optional Resend credentials; email delivery is skipped with a warning when unset                                |
| `NUXT_PUBLIC_ONESIGNAL_APP_ID`, `NUXT_ONESIGNAL_REST_API_KEY` | Optional OneSignal credentials for Web Push notifications                                                       |

## Development Commands

| Command                             | Purpose                                     |
| ----------------------------------- | ------------------------------------------- |
| `bun run lint`                      | Run Oxlint                                  |
| `bun run typecheck`                 | Check Nuxt and TypeScript types             |
| `bunx vitest run`                   | Run the test suite once                     |
| `bunx vitest run --project unit`    | Run unit and API tests                      |
| `bun run test`                      | Watch tests during development              |
| `bun run fmt` / `bun run fmt:check` | Format or check formatting with Oxfmt       |
| `bun run db:generate`               | Generate a Drizzle migration via NuxtHub    |
| `bun run db:migrate`                | Apply migrations to the configured database |

## Project Layout

| Path         | Contents                                                                              |
| ------------ | ------------------------------------------------------------------------------------- |
| `app/`       | Nuxt pages, layouts, composables, Nuxt UI components, and styles                      |
| `server/`    | Nitro API routes, Drizzle schema and migrations, auth, utilities, and scheduled tasks |
| `shared/`    | Isomorphic money, splitting, settlement, filtering, and notification types/logic      |
| `i18n/`      | English and Khmer translations                                                        |
| `public/`    | PWA manifest, icons, social preview, and `OneSignalSDKWorker.js`                      |
| `test/unit/` | Vitest unit and PGlite API tests                                                      |

Repository conventions are documented in [AGENTS.md](./AGENTS.md) and UI guidelines in [DESIGN.md](./DESIGN.md).
