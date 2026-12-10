---
version: beta
name: Tracker
description: Mobile-first household bill tracker built with Nuxt 4 and Nuxt UI v4 — light and dark Zinc surfaces, custom OKLCH crimson primary accents, Source Serif 4 and Inter typography with Noto Khmer fallbacks, and compact 8px control rounding.
colorMode: light
colors:
  primary: "#b83634"
  primary-hover: "#9a181d"
  primary-subtle: "#fff5f4"
  primary-text: "#9a181d"
  background: "#ffffff"
  surface: "#ffffff"
  surface-muted: "#fafafa"
  surface-elevated: "#f4f4f5"
  surface-accented: "#e4e4e7"
  border: "#e4e4e7"
  border-muted: "#d4d4d8"
  text-highlighted: "#18181b"
  text-default: "#3f3f46"
  text-toned: "#52525b"
  text-muted: "#71717a"
  text-inverted: "#ffffff"
  success: "#15803d"
  success-subtle: "#f0fdf4"
  warning: "#854d0e"
  warning-subtle: "#fefce8"
  error: "#b91c1c"
  error-subtle: "#fef2f2"
  info: "#1d4ed8"
  info-subtle: "#eff6ff"
typography:
  display-hero:
    fontFamily: Source Serif 4, Noto Serif Khmer, serif
    fontSize: 52px
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: -0.025em
  h1:
    fontFamily: Source Serif 4, Noto Serif Khmer, serif
    fontSize: 30px
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: -0.02em
  h2:
    fontFamily: Source Serif 4, Noto Serif Khmer, serif
    fontSize: 24px
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: -0.02em
  balance-figure:
    fontFamily: Source Serif 4, Noto Serif Khmer, serif
    fontSize: 28px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: -0.015em
  h3:
    fontFamily: Inter, Noto Sans Khmer, sans-serif
    fontSize: 18px
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: -0.015em
  h4:
    fontFamily: Inter, Noto Sans Khmer, sans-serif
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: -0.01em
  body-lg:
    fontFamily: Inter, Noto Sans Khmer, sans-serif
    fontSize: 18px
    fontWeight: 400
    lineHeight: 1.6
  body-md:
    fontFamily: Inter, Noto Sans Khmer, sans-serif
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: Inter, Noto Sans Khmer, sans-serif
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.4
  label-md:
    fontFamily: Inter, Noto Sans Khmer, sans-serif
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.35
  label-sm:
    fontFamily: Inter, Noto Sans Khmer, sans-serif
    fontSize: 12px
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: 0.01em
  label-2xs:
    fontFamily: Inter, Noto Sans Khmer, sans-serif
    fontSize: 11px
    fontWeight: 500
    lineHeight: 1.45
    letterSpacing: 0.02em
  eyebrow:
    fontFamily: Inter, Noto Sans Khmer, sans-serif
    fontSize: 12px
    fontWeight: 600
    lineHeight: 1.33
    letterSpacing: 0.05em
rounded:
  none: 0px
  xs: 2px
  sm: 4px
  md: 6px
  lg: 8px
  xl: 12px
  2xl: 16px
  shelf: 28px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  2xl: 48px
  touch-target: 44px
  auth-control: 48px
  header-height: 56px
  room-max: 512px
  container-max: 1280px
components:
  page-canvas:
    backgroundColor: "{colors.background}"
    textColor: "{colors.text-default}"
    typography: "{typography.body-md}"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.text-inverted}"
    rounded: "{rounded.lg}"
    padding: "10px 16px"
    typography: "{typography.label-md}"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.text-inverted}"
    rounded: "{rounded.lg}"
    padding: "10px 16px"
    typography: "{typography.label-md}"
  button-outline:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-highlighted}"
    rounded: "{rounded.lg}"
    padding: "10px 16px"
    typography: "{typography.label-md}"
  balance-hero-card:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.text-inverted}"
    rounded: "{rounded.2xl}"
    padding: "12px"
    typography: "{typography.balance-figure}"
  shortcut-icon-box:
    backgroundColor: "{colors.primary-subtle}"
    textColor: "{colors.primary-text}"
    rounded: "{rounded.xl}"
    padding: "8px"
    typography: "{typography.label-sm}"
  activity-icon-box:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.text-toned}"
    rounded: "{rounded.lg}"
    padding: "10px"
    typography: "{typography.label-sm}"
  badge-neutral:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.text-toned}"
    rounded: "{rounded.md}"
    padding: "4px 10px"
    typography: "{typography.label-sm}"
  badge-success:
    backgroundColor: "{colors.success-subtle}"
    textColor: "{colors.success}"
    rounded: "{rounded.md}"
    padding: "4px 10px"
    typography: "{typography.label-sm}"
  badge-warning:
    backgroundColor: "{colors.warning-subtle}"
    textColor: "{colors.warning}"
    rounded: "{rounded.md}"
    padding: "4px 10px"
    typography: "{typography.label-sm}"
  badge-error:
    backgroundColor: "{colors.error-subtle}"
    textColor: "{colors.error}"
    rounded: "{rounded.md}"
    padding: "4px 10px"
    typography: "{typography.label-sm}"
  badge-info:
    backgroundColor: "{colors.info-subtle}"
    textColor: "{colors.info}"
    rounded: "{rounded.md}"
    padding: "4px 10px"
    typography: "{typography.label-sm}"
  card-default:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-highlighted}"
    rounded: "{rounded.xl}"
    padding: "{spacing.md}"
    typography: "{typography.body-md}"
  card-muted:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.text-default}"
    rounded: "{rounded.xl}"
    padding: "{spacing.md}"
    typography: "{typography.body-md}"
  row-hover:
    backgroundColor: "{colors.surface-accented}"
    textColor: "{colors.text-default}"
    rounded: "{rounded.lg}"
    padding: "12px"
    typography: "{typography.body-md}"
  divider-hairline:
    backgroundColor: "{colors.border}"
    height: "1px"
    width: "100%"
  divider-strong:
    backgroundColor: "{colors.border-muted}"
    height: "1px"
    width: "100%"
  input-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-highlighted}"
    rounded: "{rounded.lg}"
    padding: "10px 14px"
    typography: "{typography.body-md}"
  header-bar:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-muted}"
    height: "{spacing.header-height}"
    typography: "{typography.label-md}"
---

## Overview

Tracker is a mobile-first household bill tracker with light and dark appearances built on Nuxt 4 and `@nuxt/ui` v4. Its visual language combines crisp documentary clarity—Zinc canvases and hairline borders, and tabular financial typography—with a warm, high-contrast crimson brand palette (`--color-primary-*`) and a compact app-like shell tailored for mobile roommates splitting USD and KHR expenses in English and Khmer.

The interface separates public marketing, focused authentication, and authenticated room workflows while sharing one set of Nuxt UI semantic tokens:

- **Appearance:** System follows the device by default. Light and Dark apply immediately and persist in the current browser or installed app. Appearance uses the Language drawer pattern in Account Settings and sits beside Language on auth screens. The public landing header also offers the picker.
- **Mobile-First Room Shell:** Authenticated room routes run inside a centered `max-w-lg` mobile column (`app/layouts/room.vue`), driving room actions through URL-synced fullscreen `USlideover` sheets (`?sheet=`) and bottom `UDrawer` confirmations rather than multi-level page navigation.
- **Dual-Currency Separation:** USD (cents) and KHR (whole riel) remain in distinct ledger rows, balance columns, and settlement plans without mixing or cross-converting unless inside the dedicated Quick Split converter tool.

## Colors

Color tokens are configured in `app/app.config.ts` (`primary: "primary"`, `neutral: "zinc"`) and `app/assets/css/main.css` (`@theme static`). Components consume Nuxt UI semantic utility classes (`bg-default`, `bg-muted`, `bg-elevated`, `text-highlighted`, `text-default`, `text-toned`, `text-muted`, `border-default`) rather than hardcoded hex values.

### Custom Primary Palette (OKLCH Crimson)

Defined in `app/assets/css/main.css` around OKLCH hue `25.708`, with `primary-500` as `--ui-primary` and `primary-600` as hover/gradient anchor:

| Scale Token   | OKLCH Value                 | Hex       | Role                                              |
| :------------ | :-------------------------- | :-------- | :------------------------------------------------ |
| `primary-50`  | `oklch(0.977 0.011 25.708)` | `#fff5f4` | Shortcut icon tile tint, soft primary surface     |
| `primary-100` | `oklch(0.936 0.032 25.708)` | `#ffe2df` | Subtle interactive highlight                      |
| `primary-200` | `oklch(0.868 0.066 25.708)` | `#fcc4bd` | Soft primary borders                              |
| `primary-300` | `oklch(0.768 0.11 25.708)`  | `#f2988f` | Secondary highlight accents                       |
| `primary-400` | `oklch(0.636 0.15 25.708)`  | `#d7615a` | Mid-tone accent                                   |
| `primary-500` | `oklch(0.528 0.167 25.708)` | `#b83634` | `--ui-primary`: solid buttons, hero balance start |
| `primary-600` | `oklch(0.443 0.164 25.708)` | `#9a181d` | Solid hover state, hero balance gradient end      |
| `primary-700` | `oklch(0.36 0.143 25.708)`  | `#77040e` | Pressed/high-contrast primary text                |
| `primary-800` | `oklch(0.291 0.118 25.708)` | `#580007` | Deep crimson accent                               |
| `primary-900` | `oklch(0.239 0.094 25.708)` | `#410205` | Darkest foreground accent                         |
| `primary-950` | `oklch(0.123 0.049 25.708)` | `#150001` | Deepest crimson ink                               |

### Semantic Status & Neutral Surfaces (Light Mode)

| Utility Class                | CSS Variable            | Value / Shade | Hex       | Role                                              |
| :--------------------------- | :---------------------- | :------------ | :-------- | :------------------------------------------------ |
| `bg-primary`, `text-primary` | `--ui-primary`          | `primary-500` | `#b83634` | Primary CTAs, owner role badge, hero balance card |
| `bg-success`, `text-success` | `--ui-success`          | `green-500`   | `#22c55e` | Positive balances ("gets"), open month status     |
| `bg-warning`, `text-warning` | `--ui-warning`          | `yellow-500`  | `#eab308` | Validation warnings, pending undo notices         |
| `bg-error`, `text-error`     | `--ui-error`            | `red-500`     | `#ef4444` | Unbalanced shares, owed amounts, destructive rows |
| `bg-info`, `text-info`       | `--ui-info`             | `blue-500`    | `#3b82f6` | Admin role badge, informational alerts            |
| `bg-default`                 | `--ui-bg`               | `white`       | `#ffffff` | Page canvas, cards, inputs, sticky headers        |
| `bg-muted`                   | `--ui-bg-muted`         | `zinc-50`     | `#fafafa` | Grouped panels, hero eyebrow pill, hover rows     |
| `bg-elevated`                | `--ui-bg-elevated`      | `zinc-100`    | `#f4f4f5` | Activity icon boxes, active/pressed subtle rows   |
| `bg-accented`                | `--ui-bg-accented`      | `zinc-200`    | `#e4e4e7` | Dashboard top shelf gradient end, active rows     |
| `bg-inverted`                | `--ui-bg-inverted`      | `zinc-900`    | `#18181b` | Inverse badges, tooltips, shadow tint source      |
| `text-highlighted`           | `--ui-text-highlighted` | `zinc-900`    | `#18181b` | Headings, monetary amounts, primary row titles    |
| `text-default`               | `--ui-text`             | `zinc-700`    | `#3f3f46` | Standard body copy, form values                   |
| `text-toned`                 | `--ui-text-toned`       | `zinc-600`    | `#52525b` | Eyebrows, shortcut labels, secondary icons        |
| `text-muted`                 | `--ui-text-muted`       | `zinc-500`    | `#71717a` | Subtitles, timestamps, placeholders               |
| `text-dimmed`                | `--ui-text-dimmed`      | `zinc-400`    | `#a1a1aa` | Disabled labels, minor decorative metadata        |
| `text-inverted`              | `--ui-text-inverted`    | `white`       | `#ffffff` | Solid `UButton` text (`app.config.ts`), hero card |
| `border-default`             | `--ui-border`           | `zinc-200`    | `#e4e4e7` | 1px card rings, list dividers, header borders     |
| `border-muted`               | `--ui-border-muted`     | `zinc-200`    | `#e4e4e7` | Inner section dividers                            |
| `border-accented`            | `--ui-border-accented`  | `zinc-300`    | `#d4d4d8` | Active input rings, utility shelf divider         |

### Semantic Surfaces (Dark Mode)

| Utilities                                        | Dark value                                  | Role                                            |
| ------------------------------------------------ | ------------------------------------------- | ----------------------------------------------- |
| `bg-default`                                     | Zinc 900 (`#18181b`)                        | Page canvas, cards, inputs, sticky headers      |
| `bg-muted`                                       | Zinc 800 (`#27272a`)                        | Grouped panels and hover states                 |
| `bg-elevated`                                    | Charcoal (`#303037`)                        | Settings rows, popovers, and the KHQR card      |
| `bg-accented`                                    | Zinc 700 (`#3f3f46`)                        | Active rows and stronger separation             |
| `text-highlighted`, `text-default`, `text-muted` | White, Zinc 200, Zinc 400                   | Headings, body copy, and secondary labels       |
| `border-default`, `border-accented`              | `#34343a`, Zinc 700                         | Dividers and stronger control boundaries        |
| `text-primary`, `bg-primary/10`                  | Crimson 300 (`#f2988f`), tinted Crimson 300 | Links, focus, selected controls, and icon tiles |

Use the light frontmatter palette as the reference for light mockups. Status colors, text, borders, and surfaces resolve through the same semantic Nuxt UI utilities in both appearances.

### Contrast & Accessibility Guardrails

- **Solid Primary Buttons:** Use the Nuxt UI primary fill and inverted label color for the active appearance.
- **Hero Balance Card:** Uses a primary-500 to primary-600 gradient with white text and slightly muted white currency and month labels.
- **Tinted Badges & Alerts:** Use Nuxt UI semantic colors with `variant="subtle"`.
- **Payment and exports:** Apply appearance to the KHQR viewer and card. Keep the uploaded image pixels intact and use a white backing for transparent artwork. Clearing exports retain the light palette.
- **PWA launch:** The first Tracker-rendered screen and supported browser chrome follow the resolved appearance. Native launch uses the device mode on supported startup surfaces. The web manifest supplies a neutral Zinc fallback.

## Typography

Fonts are loaded via `@nuxt/fonts` in `nuxt.config.ts` and bound in `app/assets/css/main.css` to support seamless English (`en`) and Khmer (`km`) rendering:

- **Serif (`--font-serif`):** `"Source Serif 4", "Noto Serif Khmer", serif` — used for the Tracker wordmark, landing hero display headlines, room directory page titles, and hero balance currency figures (`text-[1.75rem] font-semibold tabular-nums`).
- **Sans (`--font-sans`):** `"Inter", "Noto Sans Khmer", sans-serif` — default body font across all layouts (`font-sans`), form controls, ledger rows, slideover titles, and tabular monetary amounts (`tabular-nums`).

### Type Scale

| Level            | Size / Tailwind Class        | Weight | Line Height | Tracking   | Usage                                         |
| :--------------- | :--------------------------- | :----- | :---------- | :--------- | :-------------------------------------------- |
| `display-hero`   | `52px` (`lg:text-[3.25rem]`) | `700`  | `1.12`      | `-0.025em` | Landing hero headline (`font-serif`)          |
| `h1`             | `30px` (`sm:text-3xl`)       | `700`  | `1.2`       | `-0.02em`  | Directory & page headers (`font-serif`)       |
| `h2`             | `24px` (`text-2xl`)          | `700`  | `1.25`      | `-0.02em`  | Brand wordmark, slideover titles, greeting    |
| `balance-figure` | `28px` (`text-[1.75rem]`)    | `600`  | `1.2`       | `-0.015em` | Hero balance USD/KHR figures (`font-serif`)   |
| `h3`             | `18px` (`text-lg`)           | `700`  | `1.3`       | `-0.015em` | Section headers (`Recent activity`)           |
| `h4`             | `16px` (`text-base`)         | `600`  | `1.35`      | `-0.01em`  | Card titles, room names, drawer headers       |
| `body-lg`        | `18px` (`sm:text-lg`)        | `400`  | `1.6`       | `0`        | Landing hero lede paragraph                   |
| `body-md`        | `14px` (`text-sm`)           | `400`  | `1.5`       | `0`        | Ledger rows, form inputs, descriptions        |
| `body-sm`        | `12px` (`text-xs`)           | `400`  | `1.4`       | `0`        | Subtitles, date metadata, impact lines        |
| `label-md`       | `14px` (`text-sm`)           | `600`  | `1.35`      | `0`        | Buttons, shortcut tiles, list titles          |
| `label-sm`       | `12px` (`text-xs`)           | `500`  | `1.35`      | `+0.01em`  | Badges, status chips, currency labels         |
| `label-2xs`      | `11px` (`text-2xs`)          | `500`  | `1.45`      | `+0.02em`  | Dense micro-metadata (`--text-2xs`)           |
| `eyebrow`        | `12px` (`text-xs`)           | `600`  | `1.33`      | `+0.05em`  | Uppercase section eyebrows (`tracking-wider`) |

## Layout

Tracker uses three dedicated Nuxt layouts tailored to each context:

1. **Room App Shell (`app/layouts/room.vue`):** Centered mobile-first column (`mx-auto min-h-screen max-w-lg bg-default`) serving `/rooms`, `/rooms/onboarding`, and `/rooms/[id]`.
   - Sticky top action bar (`sticky top-0 z-10 h-16 bg-default px-4`) housing notification bell (`UChip` unread indicator) and account settings trigger.
   - Dashboard top shelf (`rounded-b-[1.75rem] bg-linear-to-b from-default to-accented px-4 pt-4 pb-6`) framing the crimson balance hero card, a 3-column shortcut grid (`grid-cols-3 gap-3`), and a horizontal snap utility strip (`no-scrollbar flex snap-x gap-2 overflow-x-auto`) for Food Picker and Quick Split.
   - Recent activity section below (`px-4 pt-6 pb-8`) showing the 5 latest entries in a divided bordered list.
   - **Overlay Architecture (`useRoomDashboard` + `useOverlayBack`):** Only one dashboard overlay mounts at a time, synchronized with `?sheet=<name>` so browser/hardware back closes the active sheet cleanly. Fullscreen `USlideover`s (`fullscreenSlideoverUi`) constrain their body content to `mx-auto w-full max-w-xl`.
2. **Auth Shell (`app/layouts/auth.vue`):** Compact centered column (`mx-auto max-w-sm px-5 pt-7 pb-10 sm:pt-12`) with brand header, Appearance and Language controls, and a scoped `UTheme` enforcing `min-h-12` (48px) full-width buttons and inputs.
3. **Public Landing Shell (`app/layouts/default.vue`):** Full-width marketing layout with sticky `UHeader` (`border-b border-default bg-default/90 backdrop-blur-md`), `UContainer` (`max-w-7xl` / 1280px), responsive section spacing (`py-10 sm:py-16 lg:py-24`), and `LandingFooter`.

### Responsive & Touch-Target Rules

- **Minimum Touch Targets:** Interactive buttons, icon triggers, and list rows maintain at least `min-h-11` (44px) in room views and `min-h-12` (48px) on auth controls and `ActionDrawer` rows.
- **No Horizontal Overflow:** Views remain strictly contained at 320px+ viewports; horizontal utility strips and wide tables scroll inside their own `overflow-x-auto` container.
- **Safe-Area Support:** Bottom `UDrawer` confirmations apply `pb-[max(1rem,env(safe-area-inset-bottom))]`, and `viewport-fit=cover` is enabled in `nuxt.config.ts`.

## Elevation & Depth

Hierarchy relies on tonal contrast, hairline borders, and structural framing rather than heavy drop shadows:

- **Hairline Containment:** List containers, cards, and inputs use 1px `border border-default` (`#e4e4e7`) with `divide-y divide-default` separating stacked rows.
- **Subtle Shelf Shadow:** Only the room dashboard top shelf uses a tight directional grounding shadow (`shadow-[0_4px_4px_-3px] shadow-(color:--ui-bg-inverted)/15`) to separate the rounded control shelf from the activity feed below.
- **Backdrop Glass:** Sticky marketing headers use `bg-default/90 backdrop-blur-md border-b border-default`.
- **Dotted Tile Texture:** Room shortcut tiles add subtle tactile depth over `bg-default` using a micro-dot pattern (`bg-[radial-gradient(circle,var(--ui-border)_0.45px,transparent_0.65px)] bg-size-[3px_3px]`).
- **Focused Overlays:** Fullscreen `USlideover`s (`close-icon="i-lucide-chevron-left"`) and bottom `UDrawer`s replace nested cards when deep forms or confirmations are open.

## Shapes

Tracker builds on Nuxt UI's `--ui-radius: 0.25rem` (4px) scale, with `app/app.config.ts` setting `controlRadius = "rounded-lg"` (8px) globally on `button`, `input`, `textarea`, `select`, `selectMenu`, and `tabs`:

| Class                    | Dimension | Role & Application                                                                         |
| :----------------------- | :-------- | :----------------------------------------------------------------------------------------- |
| `rounded` / `rounded-sm` | `4px`     | Compact inline tags (e.g., `Closed` pill inside balance card)                              |
| `rounded-md`             | `6px`     | Default `UBadge` sizes `sm`–`lg` (`RoomRoleBadge`, status)                                 |
| `rounded-lg`             | `8px`     | **Global control radius:** buttons, inputs, selects, tabs, activity icons, room list cards |
| `rounded-xl`             | `12px`    | Recent activity list container, shortcut icon boxes (`size-10`)                            |
| `rounded-2xl`            | `16px`    | Hero balance card, 3-column shortcut tiles, bottom drawer top corners (`rounded-t-2xl`)    |
| `rounded-b-[1.75rem]`    | `28px`    | Dashboard top shelf bottom edge                                                            |
| `rounded-full`           | `9999px`  | `UAvatar`, utility strip chips, status pills, landing badge                                |

## Components

### Core Primitives & Patterns

- **Primary Button (`UButton color="primary" variant="solid"`):** Rounded `rounded-lg` (8px), semantic primary fill and inverted label, `min-h-11` (or `min-h-12` in `auth` layout).
- **Outline & Ghost Controls (`UButton color="neutral"`):** `variant="outline"` uses `bg-default` + `border-default`; icon triggers in top bars use `variant="ghost" square size="xl"`.
- **Balance Hero Card:** `rounded-2xl bg-linear-to-br from-primary-500 to-primary-600 p-3 text-white`. Houses month title, privacy eye toggle (`eye` / `eye-off`), 2-column divided `dl` for USD & KHR (`font-serif text-[1.75rem] tabular-nums`), and 3-column action row (`Send`, `Receive`, `Summary`).
- **Room Shortcut Grid:** 3-column grid (`grid-cols-3 gap-3`) of `min-h-21 rounded-2xl bg-default` buttons with centered `size-10 rounded-xl text-primary` icon boxes with a crimson tint.
- **Fullscreen Slideovers (`fullscreenSlideoverUi`):** Configured in `app/utils/fullscreen-ui.ts` with `divide-y-0`, `min-h-14 pl-14` header, left-aligned `size-11` back/close button (`i-lucide-chevron-left`), `text-2xl` title, `px-5 py-6` body, and `px-5 py-4` footer.
- **Bottom Drawers (`ActionDrawer`, `RemoveModal`):** `UDrawer` constrained to `mx-auto max-w-xl`, `rounded-t-2xl` on confirmation drawers, `min-h-12` action rows with `divide-y divide-default`, error-tinted destructive items, and `pb-[max(1rem,env(safe-area-inset-bottom))]`.
- **Role & Status Badges (`RoomRoleBadge`, `UBadge`):** `owner` uses `primary` + crown icon, `admin` uses `info` + shield-check, `member` uses `neutral` + user-round, and unjoined placeholders use `neutral` + `variant="outline"`.
- **Toast Notifications:** Success toasts always pass `color: "success"`; error toasts pass `color: "error"`.

## Do's and Don'ts

### Do

- **Do** design for light and dark using Nuxt UI semantic utilities (`bg-default`, `bg-muted`, `bg-elevated`, `text-highlighted`, `text-muted`, `border-default`).
- **Do** keep `controlRadius = "rounded-lg"` (8px) for buttons, inputs, selects, and tabs as configured in `app/app.config.ts`.
- **Do** keep USD and KHR ledgers, balances, and settlement transfers separate, formatting figures with `tabular-nums`.
- **Do** route room sub-flows through `useRoomDashboard` (`?sheet=`) and `fullscreenSlideoverUi` (`max-w-xl` body) or bottom `UDrawer`s with safe-area padding.
- **Do** maintain `min-h-11` (44px) minimum touch targets (`min-h-12` in auth forms and action drawers) and test bilingual English + Khmer (`i18n/locales/en.json`, `km.json`) text wrapping (`wrap-anywhere`, `min-w-0`).
- **Do** preserve `color: "success"` on success toasts and display all dates in `Asia/Phnom_Penh`.

### Don'ts

- **Don't** use colored structural surfaces. Use the zinc ramps and reserve crimson for actions, accents, and branded panels.
- **Don't** add heavy diffused drop shadows (`shadow-xl`, `shadow-2xl`) to cards or list items; use 1px `border-default` containment.
- **Don't** combine USD and KHR totals into a single converted balance in room ledgers or settlement plans.
- **Don't** allow entry splits to sum to anything other than 100% (10,000 bps) or permit writes inside closed months.
- **Don't** reintroduce a room bottom navigation bar or extra pages for actions that belong in `/rooms/[id]` slideovers and drawers.
