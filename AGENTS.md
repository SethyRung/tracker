# AGENTS.md

Tracker is a multi-room household bill tracker built with Nuxt 4, Nuxt UI, Better Auth, and Drizzle on Postgres. For local setup, see [README.md](./README.md).

## Working in this repo

- Build mobile-first for users coming from mobile apps. Support light and dark appearances with Nuxt UI semantic utilities. Screen reader support is out of scope for now.
- Keep the room dashboard at `app/pages/rooms/[id].vue`. Use Nuxt UI fullscreen modals and drawers for actions within a room.
- Check the active theme in `app/app.config.ts` and `app/assets/css/main.css`. Use `color: "success"` for success toasts. Follow the UI guidance in [DESIGN.md](./DESIGN.md).
- Update English and Khmer together in `i18n/locales/`. Reuse existing `common` keys for shared copy.
- Preserve existing worktree edits. Keep changes focused, reuse existing code, and comment only when the reason is hard to infer.
- Ask before adding dependencies or introducing pages, APIs, or tables outside the task scope. Omit author trailers from commit messages.
- Keep `future.compatibilityVersion` and `compatibilityDate` in `nuxt.config.ts` unchanged.

## Routes and data access

- Both the dashboard route and room APIs use the `id` param. Server handlers under `server/api/rooms/[id]/` use `getRoomId(event)` with `requireRoomContext` or `requireRoomAdmin`. Return `createResponse` with an `ApiResponseCode`.
- One account can belong to several rooms. `app/middleware/02.room.global.ts` uses `resolveRoomLanding` to route signed-in users from `/` to onboarding, their only room, or the room list. It also sends members with zero active rooms from `/rooms` to onboarding.
- Use Nuxt auto-imports in app and Nitro code. Use explicit imports in standalone shared modules, configuration, database schema files, and tests.
- Group helpers by domain. Put isomorphic helpers in `shared/`, browser-only helpers in `app/utils/`, and database-backed code in `server/utils/`. Define Zod schemas in the API route or form that uses them.
- Import `db` and `schema` from `@nuxthub/db`. Older code also uses `hub:db` aliases. Import Better Auth tables from `#auth/schema`.
- Keep SQL columns in snake_case and TypeScript properties in camelCase. Generate and apply migrations from `server/db/schema.ts` through NuxtHub. Migration files live in `server/db/migrations/postgresql/`.
- Use `withDbTransaction` for atomic room writes. For writes that can race month closure, follow the existing `lockRoomForMonthWrites` and `closedMonthResponse` pattern.

## Billing invariants

- Store and settle integer minor units. USD uses cents and KHR uses whole riel. Settle each currency separately. Drizzle and API payloads use `amountMinor`, while `shared/types/money.ts` uses `amount_minor`.
- Each bill has one payer and its own attendee snapshot in `entry_weights`. Equal splits distribute remainder units deterministically. Custom `shareMinor` values must sum to the bill total. Keep `weightBps` totals at 10,000 and support older snapshots that store weights alone.
- Use `Asia/Phnom_Penh` for display dates, day keys, and `YYYY-MM` month keys.
- Only the payer can clear a published bill or request an undo. A room admin reviews undo requests. Cleared bills stay in spending history and stop contributing to outstanding balances. Closed months block bill writes.
- Category types are `unlimited`, `once` (one bill per month), and `recurring` (one template per category). New bills and materialized recurring bills are published even though the schema defaults to draft.
- The scheduled recurring task runs at 07:00 Cambodia time on the first day of each month. Creating an active recurring template also materializes the current month.

## Authentication and email

- Use `routeRules` for guest and signed-in routes. Leave `app/middleware/01.auth.global.ts` as the ordering shim.
- Better Auth uses email and password. Email verification is disabled. Configuration lives in `server/auth.config.ts` and `app/auth.config.ts`. Keep request-time database access in server auth configuration dynamic where practical.
- `server/utils/email.ts` logs a warning and skips delivery when `NUXT_RESEND_API_KEY` is unset.

## Checks

```bash
bun run lint
bun run typecheck
bunx vitest run
bunx vitest run --project unit money
bun run fmt:check
```

Use Oxlint and Oxfmt. Formatting uses two spaces, double quotes, semicolons, trailing commas, and a 100-column print width.

Keep tests in the globs defined in `vitest.config.ts`. Unit tests go directly in `test/unit/`. The Nuxt test project stubs `bun:test`. Use Vitest imports in unit and E2E tests. The `bun run test` scripts start the watch runner.

Install Chromium for E2E tests with `bunx playwright-core install chromium --only-shell`.

When changing authentication, load the checked-in [Better Auth skill](./.agents/skills/nuxt-better-auth/SKILL.md).
