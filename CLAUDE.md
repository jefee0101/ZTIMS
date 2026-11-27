# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

ZTIMS — the Zamboanguita Tourism Information Management System, a site for one
Philippine municipality. Two halves live in this repo:

- `Zamboanguita-project/` — the frontend (static pages, Vite build).
- `zamboanguita-backend/` — the API (Express + Postgres on Supabase, via `pg`).

Both deploy together as one **Vercel** project whose Root Directory is the
repo root: `vercel.json` builds the frontend into `Zamboanguita-project/dist`
and rewrites `/api/*` to `api/index.js`, which is nothing but
`require('../zamboanguita-backend/server')`. So pages and API share one
origin. The API still runs on its own too (`npm start`, the `Dockerfile`) —
`server.js` only binds a port when run directly. It was previously on Render
at `ztims-api.onrender.com`; see `docs/HANDOVER-NOTES.md` for the move.

`vercel.json` pins every build setting so the dashboard's don't matter,
except the Root Directory, which only the dashboard can set. It must be the
repo root: with a subfolder there, Vercel still applies this `vercel.json` but
runs its commands from the subfolder, and the install fails. The frontend
install passes `--include=dev` because Vite is a devDependency, and a
`NODE_ENV=production` in the project's variables would otherwise make npm
skip it (`vite: not found`). The function is pinned to `sin1`
(Singapore) because the database is in AWS `ap-southeast-1` (Supabase's
"Southeast Asia (Singapore)"); the default (`iad1`, Washington) would put every
database round trip across the Pacific. If the database moves region, move
`regions` with it.
The build uses `npm ci`, so a `package.json` change must come with its
`package-lock.json`, or the deploy fails at install.

The halves share no source files. Where the same fact must exist on both
sides (see "Duplicated facts" below), it is duplicated by hand, not imported.

The repo root has no `package.json` and no `node_modules/` on purpose. An
earlier, abandoned Supabase auth prototype left a root `package.json`
(`@supabase/supabase-js`, `express` 5, ...), a committed root `node_modules/`
and `Zamboanguita-project/index.js`; all three have been deleted. Don't
recreate them: Node resolves modules upward, so anything installed at the
root gets picked up by the backend whenever its own install lacks a package.
If a root `package.json` is ever needed, never give it `"type": "module"` —
the Node runtime reads the nearest one, and the backend is CommonJS. Real auth
is the JWT system in `zamboanguita-backend/server.js`, called from
`staff_login.html`.

## How every session works (read first)

Several Claude sessions work on this repo, often on the same days. They all
follow this one routine, so each one's work lands the same way and nothing
collides. The user's chat is in plain, simple language.

1. **Start from the latest `main`.** `git fetch origin`, then build on
   `origin/main` (`git checkout -B <your branch> origin/main`). Look at
   `git log origin/main` and the other `claude/*` branches first: don't redo or
   undo another session's work, and don't rely on anything not yet on `main`.
2. **One finished change = one commit**, on your branch, then on `main` as a
   fast-forward: `git fetch origin main`, check
   `git merge-base --is-ancestor origin/main HEAD`, then
   `git push origin HEAD:main`. Never force-push `main`. If `main` moved,
   bring your work onto it, test again, then push. The user asks for
   "push to main" after each piece; that is the normal end of a task.
   Another session's unmerged branch goes to `main` only when the user says so.
3. **Check before every push** (there is no test suite): `npm run check` and
   `npm run build` in `Zamboanguita-project/`; the backend files load
   (`node -e "require('./server')"` with `JWT_SECRET` set); and the change is
   exercised for real on a local Postgres + API (API calls, and a headless
   browser for pages). Say what was checked, and what could not be.
4. **Database: `db/schema.sql` only, always re-runnable** (`if not exists`,
   `do $$ … if not exists (select 1 from pg_constraint …)`, `drop … if exists`
   before re-adding). Run it twice on the local database to prove it.
   **Never change the live Supabase database ahead of `main`**: the code that
   uses a schema change goes to `main` first, then the user re-runs
   `schema.sql` in the Supabase SQL Editor, then redeploys. (A schema applied before its code once broke checkout.)
   Anything that deletes live data needs the user's yes first.
5. **Keep this file current in the same commit** as the change: a new table,
   route, page, rule or decision is written here, so the next session knows.
   New decisions go under "Standing constraints".
6. **Finish with a short report**: what changed, what was tested, and last,
   what the user must do themselves (re-run `schema.sql`, Vercel variables,
   redeploy, manuscript updates).
7. **Keep the second brain current.** The user keeps an Obsidian vault in the
   private repo `jefee0101/ztims-notes` (overview, rules, open items,
   manuscript changes, panel feedback, to-do, session log). Whenever your work
   changes a decision, a rule, what the manuscript must say, an open item or
   the user's to-do list, add it there, briefly (a line or two, dated, in the
   matching note; never passwords, keys or visitors' data), add one line to its
   `Sessions/Session log.md`, and push to its `main`. If the repo is not
   attached to your session, attach it with `add_repo` first; if that is
   refused, say so in your report. This is in addition to updating this file,
   not instead of it.

**Wording on every page** (decided): professional and brief. No page intros
or help lines under fields; keep only what appears at the moment of an action,
a warning, an error, or a confirmation before something risky. The staff roles
are Tourism Officer, Enterprise Manager and Support Staff (visitors are
Tourists with their own accounts); a place a manager runs is an
**enterprise**, never an "establishment" (the panel's wording, October 2026;
code and database names such as `establishment_managers` keep the old word);
visitors pay
**onsite** (never "at the gate"); statistics months are **Finalized** and
**Reopened**; visitor pages and emails don't say "test mode".

## Commands

Frontend (`Zamboanguita-project/`):
```
npm run dev      # vite dev server on :3000; proxies /api to the live site,
                  # or to a local API with ZTIMS_API=http://localhost:8080
npm run build    # vite build — every src/**/*.html page must be wired into
                  # vite.config.js's glob-generated `pages` map or it's dropped
                  # from dist/ silently (see that file's own comment)
npm run lint     # eslint . (flat config, src/*.jsx only — the standalone
                  # HTML pages' inline <script> blocks are NOT linted by this)
npm run check    # check-undefined.cjs && check-open-days.cjs
```
`npm run check` is the safety net for the two failure modes ESLint can't see
because these pages carry inline `<script>`, not modules:
- `check-undefined.cjs` — parses every page's inline + local `<script>` as one
  shared scope and flags identifiers that are read/called but never defined
  anywhere on the page. Catches a helper deleted alongside dead code while a
  caller was left behind.
- `check-open-days.cjs` — runs the page's and the server's opening-days reader
  (`open-days.js`, one on each side) on the same texts and every combination of
  ticked days, and fails if they disagree. Needs a sibling backend checkout;
  skips (exit 0) if `../zamboanguita-backend` isn't present.

Run `npm run check` and `npm run build` before committing changes to any
`src/**/*.html` page.

Backend (`zamboanguita-backend/`):
```
npm run dev           # nodemon server.js
npm start              # node server.js
npm run migrate        # node migrate.js — applies db/schema.sql (idempotent)
                       # and the first-officer bootstrap (not run at startup)
npm run create-admin   # node create-admin.js
```
Needs a `.env` (see `.env.example` for every variable, each documented inline
with what it defaults to when unset — most integrations degrade gracefully
rather than erroring; read that file before touching auth, uploads, or
directions).

**There is no test suite in this repo.** `docs/HANDOVER-NOTES.md` describes a
Playwright/`cove_test.js` suite that validated Leaflet calls and layout — it
is not present in this checkout; don't assume it exists or try to run it.

## Frontend architecture

The real site is **not** a React SPA. It's a set of standalone, mostly
server-independent HTML pages under `src/` (`index.html` at the root, plus
`src/spot.html`, `src/history.html`, `src/staff_login.html`, the
information pages `src/terms.html`, `src/privacy.html`, `src/faq.html`,
`src/contact.html` (visitor feedback form → `POST /api/feedback`),
`src/admin/*.html`, `src/resort/*.html`, `src/user/*.html`), each loading
Tailwind from the CDN and its own inline `<script>` blocks. That CDN script only
runs in development: `npm run build` compiles each page's CSS from its own
`tailwind.config` (the `ztims-compile-tailwind` plugin in `vite.config.js`),
writes it into the page and swaps the CDN tag for a one-line stand-in, so
visitors on weak signal never download or run Tailwind. A class built from
pieces at runtime (`'bg-' + colour`) is invisible to that compile — write class
names out whole. `src/App.jsx` /
`src/main.jsx` are the unused default Vite+React template — `index.html` has
no `#root` element, so nothing mounts them. Don't build new features as React
components; follow the existing page pattern.

Shared logic lives in `src/shared/` as plain global-scope IIFEs (not ES
modules), loaded via `<script src="...">` on the pages that need them, on
purpose — see the header comment in `spot-form.js`:
- `spot-form.js` (~2200 lines) — the one listing form used by the
  enterprise portal, the officer's Destinations page, and the officer's
  Dashboard quick-add. Owns barangay list, validation, the location picker
  and its Zamboanguita bounding-box sanity check. Its look is the standard one wherever it
  opens: the four steps as round numbered buttons joined by a line
  (`.sf-steps`, like the visitor's booking steps), sentence-case labels, pills
  for the secondary controls (`.sf-chip`), open days as pills, yes/no settings
  as switches (`.sf-switch`), and a Cancel / Next / Save row that stays at the
  bottom of the window (`.sf-footer`). **Adding** walks Back / Next to Publish
  and cannot skip ahead; **editing** shows only Cancel and Save changes, and
  any step opens straight away. The preview says "Free entrance" and prices
  have no cents. Windows outside `<main>` take the flat buttons from
  `portal-flat.css` (`.ztims-modal .btn…`).
- `tourism-map.js` — Leaflet + OpenStreetMap tiles + ZTIMS's own category
  markers, and the one list of categories every page uses
  (`window.ZTIMS_CATEGORIES`: `CODES`, `info`, `label`, `of(spot)` — the main
  one first — `isStay`, and `matches(spot, filter)` with `'STAY'` for places to
  stay; old codes are read as their new ones). Never calls a routing provider directly; hands off to the backend's
  `/api/directions/route`.
- `theme.css` — the design system: the single source of the color palette
  (RGB-triple custom properties so Tailwind opacity modifiers like `/40` keep
  working, consumed by every page's own inline `tailwind.config`) and the
  reusable components (`.glass*`, `.btn-*`, `.ztims-card`, `.cat-badge`,
  `.tone-*`, `.ztims-modal`, fields). See "Design system" below.
- `theme.js` — light/dark, for every page: a classic, render-blocking
  `<script src>` placed right after `<meta charset>` so the first frame is
  already the right theme. It must stay classic (a module would run after
  paint), which is why `vite.config.js` copies it into `dist/` itself — Vite
  only bundles module scripts. Pages keep calling `toggleTheme()` /
  `toggleDarkMode()`; no page reads `localStorage.theme` itself any more.
- `motion.css` — the duration and easing scale, and every shared animation
  (page enter, `.ztims-stagger`, dialogs, menus, skeletons), plus the one
  `prefers-reduced-motion` switch-off.
- `site-footer.js` — the visitor pages' footer, drawn into a
  `<footer data-site-footer data-root="../">` placeholder so the visitor pages
  share one copy. Since October 2026 it is the user's UX Pilot design: one
  rounded card (`.site-footer*` in `theme.css`) — the ZTIMS seal and
  "ZAMBOANGUITA TOURISM", a sentence, Explore (Destinations, Places to stay,
  Heritage sites, History), Information (My account, FAQ, Terms &
  Conditions, Privacy Policy, Tourism Map), Contact us (Send feedback as a dark pill;
  **no staff sign-in link anywhere on the visitor pages** since 26 November 2026, the
  panel's request — staff open `staff_login.html` by its web address), and a line with the year and
  the place. It no longer shows the office's details or a tile strip. It still
  fetches `GET /api/office` and fills every page's `[data-office-field]` spots
  (a `[data-office-group]` hides while all its `[data-office-row]`s are empty)
  and the `[data-emergency]` boxes (`data-emergency="inline"`: one line of
  "Label: number" into its `[data-emergency-list]`, as on Home's Tourism Office
  card).
- **The staff portals' header** (officer and manager — the fixed
  `header.glass-nav` beside the sidebar) wears a strip of flat tiles, one
  tile high, from `/tiles.svg` (one rule in `theme.css`; no colour, border or
  shadow behind the tiles, so browser zoom can never show a line under them);
  its buttons sit on
  solid grounds, on the right on every portal.
- `portal-flat.css` — the flat, standard look for both staff portals
  (every `src/admin/*.html` and `src/resort/*.html`,
  after theme.css and motion.css): flat outlined panels
  and cards, sentence-case labels, pill buttons (no gradient) and status
  pills, the current page in the menu a solid burnt-orange pill with
  off-white words (`.is-current` on the page's own link; the officer's
  `.nav-active` from nav-active.js, outranked so its old tint never shows),
  labels, kickers, table headers and status tags in sentence case (codes typed
  in capitals excepted), sideways-scrolling tables holding their own hidden
  labels with labels wrapping rather than
  cut, and the subpage tabs (`.settings-tab`).
- **Many enterprises, one sign-in.** `src/shared/enterprise-switcher.js` keeps
  which enterprise the portal works in (`localStorage.ztimsEnterprise`, a listing
  id, checked against `GET /api/spots?mine=true` so a stale id falls back to the
  first; cleared at sign-in), draws the switcher in each manager page's header
  (`#enterpriseSwitcherSlot`, `.ent-switch` in `portal-flat.css`: a pill with the
  enterprise's name, a `.pg-btn--plain`; its menu a `.dest-menu`: "Working in"
  list, My enterprises, Add enterprise) and reloads the page on a change.
  **My enterprises** (`resort/resort_enterprises.html`, first in the menu):
  Destinations' head and cards (`.pg-head`, `.pg-grid`, `.pg-card`: photo, Place
  to stay and Working in badges, name, categories, barangay, on the site or not,
  what visitors still need in red — Enterprise's five checklist items — Open
  and View page; the current one outlined) and an Add card (`.pg-card--add`);
  Add opens the listing form on Enterprise (`resort_spots.html?add=1`), and the new
  enterprise becomes the current one. Enterprise, Guest Register and Tourist Influx Report
  all work on the current enterprise (the two reports' Place picker is gone, the
  name shows instead). The corner menu names the person (`localStorage.userName`).
- **The manager's Enterprise** (`resort/resort_spots.html`, the menu's
  "Enterprise"; it was "My Listing"): the whole listing on one page in five
  subpages — `#basics`, `#location`, `#visiting`, `#photos`, `#contact` — shown
  as underline tabs under the title, with an icon each (`.est-tabs` in
  `portal-flat.css`, the same look as Statistics' and Settings' tabs; the open
  one burnt orange with an underline; sideways scroll on a phone; always shown,
  13 November 2026, the user's choice: they were folder tabs hanging from the
  header and hidden until pointed at). Each subpage shows the
  saved facts plainly (`.est-fact`; missing required facts in red, empty
  optional ones "None") with "Last updated" and one Edit button. Edit opens the
  shared listing form on that part only (`spotForm.openSection(spot, step)`:
  no step rail, no preview, just the fields and Save — the whole listing is
  still sent to `PUT /api/spots/:id`); Contact edits this enterprise's
  name, phone and public email in a small window (a partial `PUT /api/spots/:id`;
  the manager's own name is the Account's). Above them, a checklist of what
  visitors need (description, map pin, open days and hours, 3 photos, phone),
  each linking to its subpage, and "See it as visitors do". Location shows a
  small map from OpenStreetMap tiles (3 × 3 around the pin, `pinMap`). "Remove
  listing" is a small solid red pill at the end of Basics. With no listing yet,
  the page offers "Create your listing" (the full four-step form).
- **The manager's Account** (`resort/resort_settings.html`, was "My
  Enterprise"), laid out like the officer's Settings: two tabs with their
  own addresses — `#account` (My Account: initials, full name and contact
  number, saved by `PATCH /api/establishment-managers/me` — the
  `managerName` Enterprise → Contact shows as "Manager" — with how many
  enterprises, plus the
  sign-in email, read only and set by the Tourism Office, and account issued)
  and `#security` (signed in since, change password, sign out of all devices).
- **The manager's Rooms and Bookings** (`resort/resort_rooms.html`,
  `resort/resort_bookings.html`, in the menu after Enterprise): see "Room
  booking" below.
- **The manager's Guest Register** (`resort/resort_register.html`, in the
  menu between Bookings and Tourist Influx Report; for a private place to stay it is
  the stay register instead, see "Accommodation reporting"): the place's own log through
  the month, so nobody adds up by hand. A place to stay logs each **stay**
  (check-in date, nights, rooms, and who came: country of residence with male
  and female, − / + steppers, Add a country); an attraction logs each
  **group** (date and who came). Month picker, four tiles (Guests arrived,
  Room-nights, Guest nights, Stays — or Visitors, Male, Female, Groups), "By
  country", one row per entry (`.rg-row` in `portal-flat.css`) with Edit and
  Remove (red), and "Open the monthly report" (`resort_statistics.html?month=`).
  Tables `register_entries` (+ `register_entry_guests`, counts per country,
  never a name); routes `GET /api/statistics/register/:spotId/:year/:month`,
  `POST /api/statistics/register/:spotId`, `PUT|DELETE
  /api/statistics/register/entries/:id`, allowed to whoever enters that
  place's reports (`mayEnterFor`). Totals (`registerTotals`): a stay's guests
  arrive in its check-in month; its room-nights and guest nights fall in the
  months they are spent in, so a stay over a month's end is split. The register
  only helps: the monthly report stays the record — `stat-form.js` shows "Fill
  from the Guest Register" when the month has entries, fills the boxes, and the
  manager checks and saves. A new accommodation report starts from the rooms
  in the place's last report (`lastRooms` on the report read; "From your last
  report").
  **The officer has no Guest Register** (10 November 2026, the user's
  decision): an office attraction's register is kept by its Support Staff (see
  "Support Staff"), a private enterprise's by its manager. The officer's page
  (`admin/admin_register.html`) and its menu item are gone, view included; the
  server refuses the officer's register writes (`mayKeepRegister` in
  `statistics.js`), while the officer may still read a register (the report
  form's "Fill from the Guest Register") and still enter or correct a monthly
  report as a backup. A manager sees the current enterprise's name (from the
  header switcher), not a picker, on the Guest Register and Tourist Influx Report.
- `analytics-view.js` — the officer's and the manager's Analytics pages
  (cards, SVG charts, coverage band, tables); see "Analytics".
- `stat-form.js` — the monthly statistics report form (counts by
  country of residence and sex, plus rooms and guest nights for an
  accommodation), used by `src/resort/resort_statistics.html` and the
  officer's `src/admin/admin_statistics.html`. See "Tourism statistics" below.
  A private place to stay never sees it: those pages mount the stay register
  and DAE-1B instead.
- `acc-common.js`, `acc-register.js`, `acc-report.js`, `acc-setup.js`,
  `acc-officer.js` — accommodation reporting's pages (stay register, DAE-1B
  and versions, room numbers and the reporting profile, the officer's tracker,
  month review and FORM A). See "Accommodation reporting" below.
- `att-common.js`, `att-staff.js`, `att-officer.js` — attraction visit
  reporting's pages (the Support Staff's Daily Visitor Record and Monthly
  Report; the officer's Attraction visits tab). Built on `acc-common.js`. See
  "Attraction visitor reporting" below.
- `open-days.js` — reads a destination's "working days" text into weekdays and
  writes ticked days back as text (`window.ZTIMS_OPEN_DAYS`); used by the
  listing form's day boxes and the officer's Visitor setup. See "Attraction
  setup" below.
- `idle-signout.js` — signs an officer (or Support Staff) out after 30 minutes
  with no activity on any of their tabs (loaded as a module on every
  `src/admin/*.html` and `src/staff/*.html` page). See
  "Sign-in safety" below.
- `visitor-session.js` and `visitor-auth.js` — visitor accounts' header control
  and sign-in pages (see "Visitor accounts"); `saved-places.js` — the heart
  (see "Saved places and reviews"); `staff-portal.js` — the Support Staff
  portal's header and banner (see "Support Staff").
- `password-eye.js` — the one show / hide eye on every password field (`.pw-eye*` in
  `theme.css`): it wraps each `<input type="password">`, dialogs' included, so no page
  draws an eye of its own. A page with a password field, or that loads
  `ztims-dialog.js`, loads it as a module.
- `photo-upload.js`, `nav-active.js`, `ztims-dialog.js` —
  smaller per-concern shared pieces.

### Design system

Glassmorphism over one orange identity (`--brand-*` in `theme.css`), decided
October 2026: tangerine and burnt orange on warm off-white and off-black —
never pure white or pure black. The full table is at the top of `theme.css`:
burnt orange `#BF5700` primary actions, links, active navigation; ember
`#7A2E00` (deep burnt orange) primary's pressed state, the hero, a map route;
tangerine `#F28500` highlights, focus rings, map/directions actions,
"waiting" status — always as a fill with ink on it, never text on the light
ground; ink `#1C1917` (off-black) text and the visitor's position on a map;
paper `#FAF7F2` (off-white) the light ground, `#121110` the dark one. Red
(errors, destructive) and green (success) are the only colours outside the
identity, so a status never looks like a brand colour. Categories use the four
shades on badges, map pins and legends (Beach & Sea, Diving and Leisure &
Recreation tangerine, Nature and Adventure ember, Culture & Heritage and Faith
burnt, Places to stay ink), always with their name and icon — several share each
colour, so the icon tells them apart (the map legend shows each as its pin); the
category badge (`.cat-badge`) is a pill everywhere. Emails
(`mailer.js`, the reset email in `server.js`) use the same colours.

- **Theme.** One choice for the whole site: the toggle on any page stores
  `theme` (light or dark) and every page, and every other open tab at once,
  shows it until toggled again. Until someone has chosen, the device's
  `prefers-color-scheme` is followed live. Signing out keeps it: pages sign out
  through `ztimsTheme.clearStorage()`, never a bare `localStorage.clear()`.
  All in `theme.js`.
- **Glass.** Translucent fill, hairline border, lit top edge, soft navy-tinted
  shadow, over a fixed ambient glow of the brand colours (`body::before`).
  `backdrop-filter` blur only on surfaces content scrolls behind — `.glass-nav`
  (header, sidebar), modals, menus, toasts; cards (`.glass-card`,
  `.glass-panel`, `.ztims-card`) are translucent without blur, for scrolling
  performance on phones.
- **Contrast.** Every text/background token pair is ≥ 4.5:1 in both themes,
  including over the brightest part of the glow. Tangerine is never text on
  the light ground (2.4:1) — it has an ink shade (`--ztims-gold-text`), burnt
  orange has `--ztims-primary-text`, and each category has `--ztims-cat-*-ink`. Don't use Tailwind's own palette
  (`text-amber-400`, `bg-white/10`, …) for status or tints: those were tuned for
  one theme. Use `.tone-warning|success|info|danger|neutral` (+ `.tone-pill`),
  `.cat-badge .cat-*`, and `on-surface/…` tints.
- **Foundations.** Type scale `--text-display|title|heading|body|support|label|micro`,
  weights `--weight-*`, a 4px spacing grid `--space-*`, radii `--radius-sm|md|lg|xl`
  (all 0: corners are square everywhere by decision, and each page's Tailwind
  config maps every `rounded-*` to 0 — the visitor pages' header and footer and
  the Home page are rounded by the user's UX Pilot design (their own `.hm-*`,
  `.site-header*` and `.site-footer*` classes), and so are the Destination,
  History and Staff sign in pages (`.sd-*`, `.hs-*`, `.ss-*`, November 2026);
  the officer's Destinations and Enterprise Managers card grids are rounded by
  the user's design, through their own `.pg-*` classes),
  three elevations `--ztims-shadow-card|raised|overlay`. Icons are Material
  Symbols Outlined, never meaning on their own; `.icon-chip` tints one by tone
  or category.
- **Components.** Buttons `.btn` + `.btn-primary|secondary|ghost|accent|highlight|danger`
  (+ `.btn-sm`); fields `.field`, `.glass-field` (search over the hero);
  surfaces `.glass-panel`, `.glass-card`, `.ztims-card`, `.ztims-modal`;
  `.ztims-dropdown` for anything that opens from a control (a native
  `<select>`'s options take the theme's surface and text, one rule in
  `theme.css`, so a transparent select's list stays readable in dark mode on
  Windows); `.ztims-table`;
  `.ztims-empty` for "nothing here yet" (add a `.tone-*` for a failed load);
  `.tone-*`/`.tone-pill` for status; `.cat-badge .cat-*` for categories.
  Toasts are pills on every page: each page builds them in `#toastHost`, and
  one rule in `theme.css` (`#toastHost > *`) shapes them all — solid surface,
  hairline outline, the tone in the icon only.
  **Leaving and destroying are red** (the user's decision, every page, rules
  at the end of `theme.css`): Delete / Remove / Cancel a booking and a
  dialog's destroying confirm (`.btn-danger`) are a solid red pill, the same
  deep red in both themes; a Cancel that only closes a form or dialog, Discard,
  and Sign out of all devices (`.btn-cancel`, `#signOutEverywhereBtn`) a red
  outlined pill, so Cancel never looks like Delete (ztims-dialog's cancel is
  `.btn-cancel` only when it reads "Cancel"; "Keep it" / "Go back" stay
  neutral); Log Out in the portals' menu red, a solid red pill on hover; the
  small removes (a photo, a language, an emergency number) and the map's
  Cancel while pinning red.
  Loading spinners (`animate-spin`, on every page) are a smooth circle — a
  faint ring with one arc turning — by one rule in `theme.css`, whatever
  square corners the page's config gives.
  Leaflet's zoom, attribution and popups are restyled in theme.css ("The map");
  pins and legends take their colours from `tourism-map.js`'s `CATEGORIES`.
- **Motion.** Durations 120/160 ms (micro), 200/240 ms (standard UI), 300/350 ms
  (dialogs, larger panels) — `--dur-*` — and easing by
  meaning (`--ease-standard` for things under the user's control,
  `--ease-decelerate` for arrivals, `--ease-accelerate` for exits,
  `--ease-spring` only for small things). Only transform and opacity move.
  Each page's `tailwind.config` points Tailwind's default transition curve at
  `--ease-standard`, so `transition-all duration-300` follows the system too.
  Page-to-page and theme switches crossfade via View Transitions.
  `prefers-reduced-motion` stills everything from `motion.css` alone.

The officer's first page is the **Dashboard**, `src/admin/admin_analystic.html`
(the file keeps its old name so sign-in and bookmarks still land on it). It holds
no data of its own: it reads the officer's existing endpoints (spots,
enterprise managers, feedback, `/api/accommodation/tracker` and `/form-a`,
`/api/attraction-visits/tracker`) and shows what is waiting on each — every card links to the
page where it is dealt with, Tourist Influx Report through the tab named in the link's
address (`admin_statistics.html#tracker`) — plus the month just ended's Tourist
Influx Reports from the private places to stay (a place that has not set up
reporting counts as not in, as FORM A counts it missing) and "Tourism at a
glance", FORM A's counts by month and by country. Counts only, like the statistics themselves. Its "Add new
spot" publishes, then opens Destinations at `?new=<id>`, which finds that
listing (search filled in, scrolled to, marked for a moment with
`.just-published`), says it is live, and drops `?new` from the address.

Each page sets its own `const API_BASE = "/api"` (`admin_analystic.html`
calls it `BASE_API_URL`; `admin_profile.html` writes `/api/...` into its
fetches) — same-origin, since Vercel serves the API beside the pages. There is
no shared config file for this, and none is needed: to use a local backend in
development, set `ZTIMS_API` for the dev server's proxy rather than editing
pages.

## Backend architecture

`zamboanguita-backend/server.js` (~2700 lines, Express) holds the routes. The
data lives in Postgres on Supabase (it moved off MongoDB Atlas; see
`docs/HANDOVER-NOTES.md` §3.5), in three files beside it:

- `db/schema.sql` — every table, constraint, index and trigger. Idempotent;
  `npm run migrate` or the Supabase SQL Editor applies it. Row Level Security is
  on for every table with **no policies**, on purpose: only the API (connecting
  as the table owner) can read anything, and Supabase's public REST API returns
  nothing. Don't add policies unless the browser is meant to read a table
  directly — nothing in ZTIMS does.
- `db.js` — the connection pool (small, lazy, serverless-safe; strips `sslmode`
  from the URL because node-postgres would otherwise verify Supabase's
  certificate against public authorities and fail) and a small `Table` class.
  Routes get rows back as the same plain objects Mongoose used to give them
  (`_id`, camelCase), and `Table.save(doc)` writes only the fields that changed.
  That's what let the move leave every page untouched. Postgres errors are
  translated into the shapes routes already handled (`code: 11000` for a
  duplicate, `ValidationError` for a bad value, `STILL_REFERENCED` for a delete
  that a reference blocks). A field can be `generated` (the database works it
  out; never written), `hidden` (a column routes never see, read and written
  through a `virtual`), or `external` (not a column of the table; its model
  writes it) — see "Normalisation" below.
- `models.js` — one `Table` per record type, field for field what the Mongoose
  schemas were, plus the few joined queries (a listing with its enterprise).
  `server.js` imports them under the old model names (`Spot`, `Payment`, …;
  `Admin` became `TourismOfficer`)
  so each route reads as it did.

Ids are text, 24 hex characters: the records copied from MongoDB kept their
ObjectIds, so shared links and signed-in sessions survived the move. Table names
say what the records are (`tourism_officers`, `establishment_managers`), which
the old collection names (`admins`, `resortOwners`) did not.

`server.js`, top to bottom:

1. Middleware: `helmet`, CORS (a page's own origin, the `CORS_ORIGIN` env
   allow-list, and this deployment's own Vercel addresses from `VERCEL_URL`,
   `VERCEL_BRANCH_URL` and `VERCEL_PROJECT_PRODUCTION_URL` — never "any
   `*.vercel.app`", which would trust anyone's site there; see
   `isSameOrigin` / `isAllowedOrigin`), rate limits, JSON body parsing
   capped at 1MB (photos go straight browser → Cloudinary, never through this
   API). The limits that guard something (login, password reset, room requests,
   feedback, directions) go through `sharedRateLimit`, which counts in the
   `rate_limits` table (`rate-limit-store.js`) so they hold across serverless
   instances; only the blanket per-request limit stays in memory, on purpose.
2. `runMigrations` and `bootstrapAdmin` (see below).
3. Auth middleware chains: `requireAuth` (a JWT checked as HS256 with its
   issuer and audience, then the account itself: it must exist, its
   `session_version` must match the token's `sv`, and it must not be waiting to
   replace an issued password; the row is `req.account`) →
   `requireAdmin`/`requireEstablishmentManager`/`requireStaff`
   (role checks; `requireAdmin` also refuses a deactivated officer, so their
   open session stops at once), `requirePasswordConfirmation` (after
   `requireAdmin`, on risky actions — see "Sign-in safety") and `optionalAuth`
   (attaches `req.auth` for a current, usable sign-in, never blocks). Roles: `admin` (Tourism Officer) and `establishment_manager` (Tourist
   Enterprise Manager) —
   `'resort_owner'` is a legacy spelling of the manager role, kept only so
   tokens issued before a rename don't get rejected mid-session; nothing
   issues it anymore. `requireStaff` (officer or manager) guards listing writes
   and upload signing. **Support Staff** (role `support_staff`, table
   `support_staff`; see "Support Staff") are a third staff account, under the
   officer: `requireSupportStaff` guards their own routes, and only
   `requireReporter` (statistics entry) and `requireListingEditor` (`PUT
   /api/spots/:id`, upload signing) let them in beside the officer and
   managers; every other staff chain refuses them, and their routes refuse
   officer and manager tokens. `requireAuth` refuses an inactive Support Staff
   account on every route. Visitors have their own accounts, role `tourist`, in
   `visitors.js` with their own table, routes and token audience — none of
   these staff chains accepts them (see "Visitor accounts"). Staff both sign
   in on the one staff page; the login
   route searches officers, then managers, then Support Staff, so `emailTakenBy`
   refuses any sign-in email another staff account already uses.
4. Routes, grouped by resource: admin, establishment-managers, login/forgot/
   reset-password, spots (listings), and room payments (`booking-payments.js`),
   feedback (public `POST /api/feedback`, rate-limited with a honeypot;
   officer inbox `GET`/`PATCH …/status` read in `src/admin/admin_feedback.html`),
   `/api/directions/*`, and `/api/statistics/*` — mounted from `statistics.js`
   (see "Tourism statistics" below).

Directions (`/api/directions/route|search|reverse|capabilities`) is a
provider-fallback layer, not a single API call:
- Routing: OpenRouteService (`ORS_API_KEY`, set) → OSRM public demo (unset).
  Motorbike is separate again — ORS has no motorcycle profile, so that one
  mode always goes through Valhalla (`VALHALLA_URL`, defaults to the FOSSGIS
  community server; set empty to remove the mode from `/api/directions/capabilities`
  entirely rather than show a mode nothing can calculate).
- Every router is asked for alternative routes and the handler picks the
  quickest by the provider's own numbers (see the comment above
  `viaRoadName` in `server.js`) — never just `routes[0]`.
- Geocoding: OpenRouteService's geocoder (key set) → Nominatim (unset).
- `/api/directions/capabilities` tells the frontend which modes are live, so
  a page only ever renders what the backend can actually calculate.

### No tour guides (taken out October 2026)

ZTIMS has no tourist guide feature (the user's decision, October 2026): no
Tourist Guide role or accounts, no guide portal, no Tourist Guides or Guide
Bookings page, no guide booking for visitors and no "requires a tourist guide"
on a listing. `schema.sql`'s last block ("Tour guides taken out") deleted the
guide tables and records — guides, their destinations and languages, their
reports, the guide bookings, and the payments and checkouts made for them —
and `spots.requires_guide`. Don't bring any of it back unless the user asks.

### Actual DAE-1B and the monthly accommodation package (16 November 2026)

Officer accommodation reports open the searchable enterprise directory by
default. Select an enterprise and reporting year, then one of 12 labeled month
cards to read its submitted DAE-1A and DAE-1B. Status wording is explicit:
Awaiting review, Needs resubmission, Finalized, Open for correction, Not
submitted (with due date), Overdue, No report recorded, Not operating, In
progress, Not set up and Not started. Future month cards are disabled. Finalize
submission and Reopen for correction apply to the monthly package, and refresh
the cards after success. Saved versions and history are collapsed disclosures.
Annual municipal Form A is separate from the monthly form tabs and always
includes all 12 months and all accommodation enterprises.

The owner's `DAE1B-30_days.pdf`, pages 1–3, is the DAE-1B reference; a copy of
only those pages is `docs/accommodation-reporting/DAE-1B-reference.pdf`.
Exclude its Manual-Summary pages. The monthly Excel package has exactly two
sheets, DAE-1A and the actual daily DAE-1B (days 1–31, with non-existent dates
blank and shaded). The blank DAE-1B template likewise excludes Manual-Summary.

The manager's Guest Records and Reports page uses one workspace
(`acc-workspace.js`): 30% Guest Register on the left, 70% Tourist Influx Report
on the right, synchronized month and refresh after stay changes. Under 1024px,
Records/Reports buttons switch panes in place. The old report URL redirects to
the canonical register URL with the month, hash and report view preserved.
`acc-forms.js` renders the actual daily forms from the server's template rows.
The DAE-1B's sticky residence labels and header use a solid theme surface
under their row tints, so daily numbers never show through during horizontal
scrolling (16 November 2026). Keep the subtotal and section tints on that
opaque backing rather than using a translucent background alone.
The officer opens a resort/month in Tracker to read its submitted DAE-1A and
DAE-1B, plus Zamboanguita's annual municipal Form A for that year. Form A always
covers all 12 months and combines all accommodation enterprises, not only the
selected resort. Each reported month remains filled as further months arrive;
only months without reports stay blank. Choosing a resort/month never filters
out the other months of Form A.

The existing immutable version detail saves both daily forms together. New
submissions also freeze the report profile and enterprise name in that JSON.
`GET /api/accommodation/versions/:id` returns saved daily detail and template
rows after the existing ownership/officer checks. Historical versions without
detail keep monthly totals and leave daily detail unavailable; they are never
rebuilt from the current register. A changed source digest now marks a
daily-only correction as Changed since submitted even when monthly totals
are identical, on the month page and tracker. No schema migration.
Regression checks: `docs/accommodation-reporting/tests/monthly-package-checks.js`
accepts only the explicitly named isolated local test database.

### Tourism statistics: the Tourist Influx Report

**Every report is called the Tourist Influx Report** (16 November 2026, the
user's decision): the officer's menu item and page (`admin_statistics.html`,
was "Statistics"), the manager's and Support Staff's report page and menu item
(was "Tourist Influx Report"), and every Excel file, whose name starts
`Tourist_Influx_Report_` and whose printed pages carry "TOURIST INFLUX REPORT"
as the page header (the DOT form's own headings stay as they are; `wb.title`
too). The DOT form code stays beside the name where a page shows one form
(e.g. "Tourist Influx Report · DAE-1B / DAE 2"). **The municipal report is
FORM A** (see "Accommodation reporting"). **Form A4 and the 2025 paper totals
were taken out** the same day: no Arrivals Report tab, no `/api/statistics/form-a4`
routes, no `statistics-excel.js`, no `scripts/import-form-a4.js`, no
`municipal_total` reports (schema.sql's last block deleted them with their counts
and change log, and `monthly_reports_kind` now allows only `accommodation` and
`attraction`). Routes in `statistics.js` (a place's monthly report, the Guest
Register, the old tracker), four tables in `schema.sql` (`residences`,
`monthly_reports`, `monthly_report_counts`, `report_changes`).

- **Counts and totals only.** No revenue, no percentages, anywhere — the
  office asked for both to stay out. DAE-2 is shown as its counts (rooms,
  room-nights available/occupied/not occupied, guest nights), not as rates.
  **Exception for private places to stay** (see "Accommodation reporting"):
  the rates and shares the DAE-1A, DAE-1B and FORM A templates require
  (occupancy rate, average length of stay, guests per room, % share, %
  difference) are shown there. Still no revenue.
- **Nothing from purchases.** Enterprises report their own already-totalled
  month; ZTIMS never derives these figures from online purchases.
- **Who reports.** A manager, for the listing they manage. Support Staff, for
  the office attraction they look after, now through the Daily Visitor Record
  (see "Attraction visitor reporting"; the officer's backup entry of an
  attraction's monthly report, allowed on 10 November 2026, is retired by D5);
  the officer keeps Finalize, Reopen and Void. A privately managed enterprise's reports are its manager's
  to enter, and the officer views them (`mayViewFor` / `mayEnterFor` in
  `statistics.js`; the officer's "Enter a report" tab shows them read-only).
  The Guest Register is never the officer's (`mayKeepRegister`). `kind` comes from the listing: an accommodation reports arrivals,
  rooms and nights; an attraction reports its arrivals only (no rooms or
  nights). A private place to stay reports through its stay register instead
  (see "Accommodation reporting"); FORM A reads its saved versions.
- **Arrivals are arrivals at places**: a guest counts once at each place they
  arrive at. Accommodation arrivals (FORM A) and attraction visits (DTA2M, VAR
  3M) are separate measures, never added together.
- **One report page.** The Tourist Influx Report page opens with a switch,
  **Accommodation / Attraction** (`.seg-switch` in `portal-flat.css`: a rounded
  track, the chosen side a raised pill; 13 November 2026, the user's choice).
  Accommodation shows two tabs, **FORM A** (first, where the page opens) and
  **Tracker** (16 November 2026: "only FORM A and its tracker"); a tracker cell
  opens that place's month (`#enter`, no tab of its own, a Back button to the
  Tracker). Attraction shows the **Attraction visits** panel (office
  attractions' daily counts, DTA2M and VAR 3M, with its own tabs; see
  "Attraction visitor reporting"). `#attractions` in the address opens
  Attraction; an old `#forma4` link opens FORM A.
- **The page's look** (the standard): title only. Tracker: Year
  (places to stay only, with a link to Attraction visits), a one-line legend of the cell pills,
  the on-time / late / missing counts as pills. **Who runs a place** shows
  everywhere a place is listed in Statistics (the user's decision): `.own-tag`
  pills in `portal-flat.css` — Tourism Office (tangerine, `account_balance`)
  or Private enterprise (ink outline, `storefront`) — and a bar down the row's left edge
  (`.own-row--office` tangerine, `.own-row--private` ink with a faint tint);
  Enter a report shows the same as a banner (`.own-banner`): "The Tourism
  Office enters this report" or "Entered by <manager>. View only."
  `formA4()`'s `places` carry `keptByOffice` for this.
- **Rows.** `residences` is the DOT forms' 72 residence rows in their order (ISO codes,
  plus `ph-filipino`, `ph-foreign`, `cis`, `other-foreign`,
  `overseas-filipino`, `unspecified`), seeded by `schema.sql`. It lives only
  in the database — the form fetches it — so it is not duplicated anywhere. Each row shows its flag beside the name, in the
  report form and FORM A (`flag` in `stat-form.js`,
  `.sf-flag` in `theme.css`): small SVGs in `Zamboanguita-project/public/flags/`
  (copies of flag-icons 7.5.0, MIT, `LICENSE.txt` beside them; only the
  countries the forms list), served from the site itself, never emoji (Windows
  shows those as letters) and never an outside host. The Philippine rows and
  overseas Filipinos take the Philippine flag; CIS, other foreign and
  unspecified take an icon. A country added to `residences` needs its flag
  copied there too.
- (Statistics read a place's kind from `spots.type`, never its categories.)
- **Count visitors here** (`spots.counts_visitors`, default true; November
  2026). Visitor counting applies to places that receive and record visitors:
  a statue or marker the office keeps has nothing to count. Switched off, the
  place stays on the site and the map but every Statistics place list leaves it
  out — the Tracker, `GET /api/statistics/places` (Enter a report, the officer's
  and manager's Guest Register pickers), and `formA4()`'s `places` (Arrivals by
  place, "Places reported", the Excel's By place sheet, the Dashboard) — and a
  report or register entry for it is refused (409, `NOT_COUNTED` in
  `statistics.js`). Only the officer sets it (not in
  `MANAGER_WRITABLE_SPOT_FIELDS`, so a manager's value is dropped), only for an
  office-run place (a private enterprise always counts: 400), and never over
  kept records: a place with a non-void report or any register entry stays on
  (409; `visitorCountingProblem` in `server.js`). Nothing is deleted. The
  listing form shows the switch (`.sf-switch`, "Count visitors here") to the
  officer only and hides it for a privately managed listing; Destinations'
  card shows a "Not counted" pill.
  **An office place counts only through its Support Staff** (10 November 2026,
  the user's decision): a new office-run listing starts Off (`POST /api/spots`);
  switching it On is refused (409) unless an active Support Staff account is on
  it; adding (or reactivating) Support Staff switches it On
  (`support-staff.js`); office places to stay never count (they cannot have
  Support Staff). Deactivating someone leaves the place On, waiting for the
  replacement. `schema.sql`'s last block switched off, once (only while no
  Support Staff account existed), every office place with nobody assigned and
  no records.
- **Rules the API enforces**, whatever the page does: one live report per
  place per month; male + female = total; room-nights occupied ≤ rooms × days
  in the month; guest nights ≥ arrivals; no month that hasn't started. Due on
  the 5th of the following month, Manila time (`DEADLINE_DAY`); late reports
  are accepted and marked late.
- **Stored permanently.** Reports are voided with a reason, never deleted;
  every create, update, void, lock and unlock is a `report_changes` row with
  the before and after. Locking marks months as sent to the province; a locked
  report refuses changes until the officer unlocks it, with a reason. The pages
  call these **Finalize** and **Reopen** (the API keeps `lock`/`unlock`).
- **No municipal totals.** The 2025 paper totals (`municipal_total`) were
  deleted on 16 November 2026 by the user's decision, and none can be recorded.

### Accommodation reporting (November 2026)

One record of each stay at a **private place to stay** (`spots.type =
'accommodation'` with a manager). The DAE-1A, DAE-1B, the enterprise's year and
the municipal FORM A are worked out from it, never typed. Approved mockup and
mapping, the data model and the rollout: `docs/accommodation-reporting/` (01
mapping, 02 gaps and security, 03 data model, pages, exports and rollout,
`rollback.sql`, `tests/`). Attractions keep `monthly_reports` and the Guest
Register above, unchanged. Office places to stay never count (see "Count
visitors here").
- **Code:** `accommodation-engine.js` (arithmetic, no database),
  `accommodation.js` (routes at `/api/accommodation/*`) and
  `accommodation-excel.js` (the workbooks). Tables are the `accommodation_*`
  block at the end of `schema.sql`. Pages: `src/shared/acc-common.js` (API,
  dates, state pills, windows, Part I / II tables), `acc-register.js`,
  `acc-report.js`, `acc-setup.js`, `acc-officer.js`.
- **Who:** the manager records stays and submits, own enterprises only. The
  officer reads all, finalizes and reopens, and never writes a stay or a room.
  Support Staff and visitors have no route (both refused on every
  `/api/accommodation/*` route).
- **Counting:** the night of D belongs to a stay when `starts_on <= D < ends_on`,
  so the check-out night never counts.
  - A guest row's `starts_on` is an arrival. A guest joining later is a dated row.
  - Room-nights occupied count distinct rooms per night, so shared rooms and
    transfers never count twice.
  - Available = rooms available that day − out of service; 0 on a closed day.
  - Annual figures are sums of saved versions, then ratios of the sums.
  - Missing is never zero. A month closed every day is N/A ("not operating").
- **Versions:** a submitted month is an immutable version (provenance
  `register` with a source digest and the day-by-day `detail` the DAE-1A
  export prints, or `legacy_manual` for a hand-typed report copied once). A
  correction is version n + 1 with a reason. Events (submitted / finalized /
  reopened) are immutable; reopening needs a reason of 10 or more characters,
  which the enterprise sees.
- **Finalized months refuse every change that would alter them**, directly or
  indirectly (a stay with a night or an arrival in it, out of service, a closed
  period, a room added or retired), enforced by database triggers as well as
  the API. Writes take a per-enterprise transaction lock. Stay edits name the
  `revision` they read; submit and finalize name the latest version
  (`expectedVersion`), so two at once give one result and one 409.
- **2025:** the paper municipal totals were taken out (16 November 2026), so
  FORM A has only enterprise versions. It compares with the previous year only
  over months with complete coverage in both years; the comparison is null when
  no month qualifies or the baseline is 0.
- **Old routes:** for a private place to stay, the hand-typed monthly report
  and the old Guest Register writes answer 409 `USE_STAY_REGISTER`.
  FORM A is the only municipal report (Form A4 was taken out).
- **The manager's pages** (current enterprise from the header switcher; the
  attraction pages are unchanged):
  - **Guest Register** (`resort_register.html`) becomes the stay register:
    month picker, tiles, Stays (filters: All stays, Arrived this month,
    Carried over from previous months, Voided — voided stays touching the month
    come as `voided` on `GET /api/accommodation/:spotId/stays`, shown struck
    through with their reason, never counted, opened read-only; 13 November
    2026; Open a stay: facts, guests, months it
    counts in, history; Edit, Change check-out, Transfer room, Void, each with
    a reason; a stay in a finalized month opens locked) Daily register
    (DAE-1A grid, with its legend — occupied, checked in, closed, not reached
    yet — in a column on the left that stays in view under the header while the
    month scrolls, a row above the grid on a phone; `.acc-legend`) and DAE-1B / DAE 2 (Part I of the 2019 monthly form: country
    of residence and total, every row of the form with its sub-totals and
    totals, `#dae1b`; the rows are `dae2` on the month read, from
    `accommodation-excel.js`'s `dae2Rows` over the Excel's own TEMPLATE; its
    Excel button is `export.xlsx?form=dae2`, that one sheet; 13 November 2026), Record a stay, Excel of the register now. Bookings → Check
    in opens it at `?booking=<id>` with the stay filled in
    (`accommodation_stays.booking_id`).
  - **Tourist Influx Report** (`resort_statistics.html`): Month (DAE-1B, a banner per
    state, Submit or Submit correction with what changed, Excel), Versions
    (View, Excel per version, history) and Year (the annual summary, says when
    incomplete, Excel).
  - **Rooms → Room numbers** (`resort_rooms.html#numbers`): numbered rooms
    (sleeps, label, shared, available from / last night), out of service, and
    rooms by night for a month.
  - **Enterprise → Reporting** (`resort_spots.html#reporting`, places to stay
    only): the DAE-1B header facts (kind of place, DOT classification, AE ID
    code), the month reporting starts, closed periods.
- **The officer's pages** (Tourist Influx Report, `admin_statistics.html`): Tracker →
  Places to stay is the stay-register tracker (enterprises × months, by state);
  a cell opens the month: the submitted version, Finalize
  (asked once), Reopen (a reason of 10+), versions, history, Excel. The first
  tab, **FORM A**, shows coverage per month ("Complete n/n", "n of m, k
  missing", "Before reporting"), Part I with % share and the
  comparable-month comparison, Part II, volume per sex, and its Excel.
- **Excel** (`accommodation-excel.js`, rebuilt from the four DOT PDFs: DAE-1A,
  DAE-1B v4a daily, DAE-1B 2019 monthly, FORM A): headings, country order and
  grouping, colours, borders, merged headings, signature lines, units and A4
  print set-up of the forms; page breaks where the PDFs break; the DAE-1A on
  one page whatever the rooms. A month exports a saved version exactly as
  submitted, or the register now marked "NOT SUBMITTED"; FORM A and the
  enterprise year from saved versions. ZTIMS's own formulas (blank when
  nothing is reported, "n/a" instead of `#DIV/0!`); no example records from the
  PDFs; text a person typed is written so it is never a formula
  (`safeText`); no email or guest names. Cached results are read back through
  `cell.result` (`cellNumber`): exceljs's `cell.value` drops a cached 0.
  Template adjustments (room columns follow the enterprise's rooms, 28–31
  days, the residence rows ZTIMS keeps mapped onto the 2019 rows) are listed
  in 03. Blank templates:
  `GET /api/accommodation/templates/dae1a.xlsx|dae1b.xlsx|form-a.xlsx`.
- **Draft constraint names (12 November 2026):** live received the
  `accommodation_*` tables from an early draft whose checks had no names
  (`accommodation_stays_check`, …), which clashed with the stay-integrity
  constraint triggers. `schema.sql` renames each of the 47 draft checks to its
  proper name (only where the old name has exactly the expected definition),
  and the triggers are now `<table>_integrity`. A constraint trigger shares the
  name list of a table's constraints: never name one `<table>_check`.
- **Booking-table repair:** live received the booking tables as an early
  draft. `schema.sql` drops and recreates them only while all seven are empty
  (see 03 §1).
- **Tests** (local only; they clear the `accommodation_*` tables):
  `docs/accommodation-reporting/tests/api-checks.js` (104),
  `security-checks.js` (41: roles, cross-enterprise ids, finalized months
  through every indirect route, triggers, bounds, races, formula injection),
  `reconcile-exports.py` (36: every export against its saved version).

### Attraction visitor reporting (stages 4 and 5; on main 12 November 2026, schema not yet run on live)

Officer packages (17 November 2026): Both accommodation and attraction reports
have Download submission package, with year/month preview and a ZIP. There is
no officer Submit DTA2M action. Downloading is not proof of external delivery.
`report-package.js` builds safe ZIP paths and a workbook checklist. GET
/accommodation/submission-package[.zip] and /attraction-visits/submission-package[.zip]
are officer-only. Preview returns included files, missing/unreviewed statuses
and a fingerprint; ZIP rejects a changed preview (409). Each build reads a
repeatable-read snapshot. Accommodation includes annual Form A (12 months),
saved paired DAE-1A/DAE-1B per enterprise and a checklist. Attraction includes
monthly DTA2M, required daily VAR1 for every applicable attraction, and a
checklist. Missing/unreviewed/correction or incomplete daily records mean DRAFT;
missing is never zero. VAR1 has no opt-out. Complete packages need an ended
month and reviewed records. ZIPs contain no raw guest registers or visitor names.
Attraction tabs remain Monthly DTA2M and Annual VAR3M. Annual now uses reviewed
monthly records (official consolidation), independent of package downloads.
Earlier stored DTA2M copies remain readable as Previous saved reports; legacy
outputs and basis=submitted endpoints remain compatible. No new schema or
package-delivery status. Support Staff still send records for review and only
Support Staff can edit daily attraction counts.

An office-run, counting attraction's visitors are recorded **one arriving group
per entry** by its Support Staff. The database maintains one daily aggregate for
the existing monthly report, saved versions, DTA2M, VAR 3M and VAR 2. Historical
daily totals stay separate and are never expanded into invented groups. Proposal, mockup, decisions and
the build: `docs/attraction-reporting/` (01 sources and mapping, 02 workflow and
model, 03 impact, gaps and security, 04 what was built, reconciliation and
rollout, 05 the pages, the exports compared with the PDFs and the verification,
`exports/` (printed exports beside the source pages), `rollback.sql`,
`reconcile.sql`, `tests/`, `mockup.html`). Backend and pages ship together: the
old attraction report and Guest Register routes answer 409 `USE_DAILY_RECORD`.
- **Pages (stage 5).** Support Staff (`src/staff/`, menu My attraction, Daily
  Visitor Record, Tourist Influx Report, Account): **Daily Visitor Record**
  (`staff_register.html`, `att-staff.js` / `att-groups.js`): saved group list,
  Record a group, a date filter and pagination (one list: voided groups stay in it,
  struck through, `.att-group-row--void`; the Active / Voided / All "Show" filter was
  removed on 26 November 2026, the user's request); calculated visit total,
  recorded dates and dates to complete; expandable daily totals and zero-date
  confirmation. The group form calculates size from male/female counts. Choosing
  one residence assigns the whole group explicitly; Mixed residences requires
  four counts that equal the group size. Edit and Void require reasons, preserve
  audit/revisions and update aggregates atomically. Dirty forms ask before closing;
  lost responses freeze inputs and retain the retry key. Historical daily totals
  have a separate review link (`?mode=daily&month=…&date=…`), read-only since
  18 November 2026 (the user's request: no "Record a date" form, the month
  calendar takes the full width; groups are recorded only through Record a group).
  The earlier daily form still appears only when group recording is not installed.
  With no reporting start, the first save starts its month. Before the new additive
  SQL block is installed, the capability check keeps the earlier daily recorder.
  **Tourist Influx Report** (`staff_statistics.html`, `report`): month picker, tiles,
  incomplete breakdowns said plainly, residence and sex tables (unknown stays
  empty), Day by day (VAR 1), Submit / Submit correction (a window with period,
  total, dates and incomplete breakdowns; a correction needs a reason; the
  "Send records for review" button shows in every month not yet sent, greyed
  out with the reason — month not ended, n dates to record, counts incomplete —
  until it can be sent, 18 November 2026),
  versions with what changed and an Excel each, history. Officer: Tourist Influx Report →
  **Attraction visits** (`att-officer.js`): Tracker (attractions × months by
  state; a cell opens the month: figures, versions, history, VAR 1 Excel,
  Finalize asked once, Reopen with a reason of 10+; "Reporting settings" sets the
  first month and the attraction code), Monthly (DTA2M, Official / Operational,
  coverage pills, Excel, Issue), Annual (VAR 3M, the same) and Issued (current,
  needs regenerating, superseded; Excel as issued). The officer's pages have no
  field to record a count. Dashboard: "attraction reports to finalize" card.
  Shared: `att-common.js` (pills, tiles, tables) on `acc-common.js`; styles
  `.att-*` at the end of `portal-flat.css`.
- **Unknown is empty.** A month with no residence recorded at all has its classes
  `null` in DTA2M and VAR 3M (screens and Excel), never 0 (`residenceKnown`,
  `addN` in `attraction-engine.js`).
- **Excel print arrangement (as the PDFs):** VAR 1, VAR 2 and VAR 3M A4 portrait,
  DTA2M A4 landscape, continuing sideways onto further pages (VAR 1 days 1–28 on
  page 1, the rest on page 2, Foreign and Grand Total on pages 3–4). Breaks fall
  at column-group boundaries; ExcelJS cannot write column breaks, so
  `attraction-visits-excel.js` adds `<colBreaks>` to the sheet XML (JSZip,
  declared in `package.json`). Signature lines only where the PDF has them (VAR 2).
- **Code:** `attraction-engine.js` (arithmetic, no database), `attraction-visits.js`
  (routes at `/api/attraction-visits/*`), `attraction-visits-excel.js`. Tables are
  the `attraction_*` block at the end of `schema.sql`.
- **Who:** the Support Staff account assigned to the attraction records and
  submits, for that attraction only (the id in the URL is compared with the
  account's own `spot_id`). The officer reads, finalizes and reopens, and **never
  records** (no officer recording route). Managers and visitors have no route.
- **One source:** `attraction_daily_counts`, unique per attraction and date. No row =
  missing; `total` 0 = a confirmed zero (breakdowns empty); a null breakdown =
  unknown. Residence is four classes that never overlap (Zamboanguita, rest of
  Negros Oriental, other Philippine provinces, foreign), each required for positive counts, with a
  `residence_complete` flag; sex (male, female) is a separate observation with its
  own flag. **Sex by residence is never stored or estimated.** Authorized
  closures come from `spot_closed_dates`. A save names the `revision` it read and a
  `requestKey` (a retry returns the first result).
- **Lifecycle:** Recording → Submit (version n, needs every date counted or closed,
  month ended) → officer Finalize or Reopen (reason of 10+) → Support Staff
  corrects → Submit n+1 (with a reason). Submitted and finalized months lock the
  counts in the database too (triggers). Versions, events and history are never
  edited. While a finalized month is reopened its last finalized version stays
  official ("correction pending"). Reopening marks issued outputs
  `needs_regeneration`; issuing the replacement marks the old one `superseded`.
- **Statistics:** official outputs use finalized versions; the operational view
  also takes submitted and draft, labeled. A month with nothing usable is "not
  submitted", never 0. Incomplete residence: known Domestic and Foreign, the rest
  on a ZTIMS note outside the official grid, never assigned. Visits are never
  added to accommodation arrivals or guest-nights, and totals across attractions
  are not unique tourists.
- **Old records:** `monthly_reports` kind `attraction`, their country rows and the
  attraction Guest Register stay as they are, read only (database guards
  `LEGACY_*_FROZEN`). Attraction visits are never added to accommodation
  arrivals (decision D1; Form A4 itself was taken out on 16 November 2026).
  Live has none of the old records.
- **Assumed, not yet decided by the office (D1 to D5, doc 03):** D1 as above; VAR 1
  has a row for every real day (28 to 31); DTA2M "This Province" excludes "This
  Municipality"; the figure is visits to the attraction, not claimed to be a
  same-day-visitor count; the officer's backup entry and the attraction Guest
  Register are retired. The attraction code list was not supplied (blank in
  exports). The 5th of the next month is a ZTIMS target, not an official deadline.
- **RLS:** the API connects as the table owner, which bypasses Row Level Security;
  RLS only keeps Supabase's public REST roles out. Authorization is in code and in
  triggers.
- **Tests (local only; they clear the `attraction_*` tables):**
  `docs/attraction-reporting/tests/api-checks.js` (149 checks), `check-exports.py`,
  `page-flow.js` (57 browser checks: record → submit → finalize → DTA2M / VAR 3M →
  reopen → correct → resubmit → regenerated outputs), `page-flow-extra.js` (20:
  agreement down to the Excel cells, year boundary, a change of Support Staff, an
  attraction switched off) and `page-security.js` (14: stored markup, cross-site,
  download names, no secrets).

### Analytics (stages 2 and 3; on main 12 November 2026; needs the attraction schema on live)

Read-only trends, coverage, peaks and breakdowns of accommodation arrivals and
attraction visits, from the approved design in `docs/analytics/` (`05-implementation.md`
is what was built). `analytics-engine.js` (arithmetic, no database) and
`analytics.js` (routes at `/api/analytics/*`: `accommodation`, `accommodation/places`,
`accommodation/stays` (manager only), `attractions`,
`attractions/places`, `attractions/daily`, `reservations`, `coverage` (officer only),
`:domain/export.xlsx`). No tables of its own; no schema change.
- **Sources:** accommodation from the saved versions (official = the finalized
  one, operational = the latest), coverage as FORM A counts it; attractions from
  `attraction-visits.js`'s exported `sources.yearSources`, the same function DTA2M
  and VAR 3M use; reservations from `bookings` (never arrivals). No paper-total
  baseline (the 2025 totals were taken out on 16 November 2026).
- **Rules:** missing is `null`, a confirmed zero is 0; coverage on every period;
  partial periods never ranked as peak or low; rates from summed counts; comparisons
  are count differences between complete periods only (no percentages, G4);
  unknown residence or sex stays `null`; accommodation, attractions and
  reservations never added together; no unique tourists; no money.
- **Who:** scope from the signed-in account. Officer all (since 26 November 2026
  also any private place to stay's stay-level patterns, `accommodation/stays`);
  manager own enterprises (accommodation, reservations, stays); Support Staff own
  attraction; visitors nothing. `no-store`, 300 reads
  per 15 minutes per account, unknown or repeated parameters refused.
- **Pages (stage 3, `docs/analytics/06-interface.md`):** the officer's
  `admin/admin_insights.html` ("Analytics" after Tourist Influx Report in the officer menu)
  with tabs `#accommodation`, `#attractions`, `#requests`, `#coverage`, and the
  manager's `resort/resort_analytics.html` ("Analytics" after Tourist Influx Report;
  current enterprise from the switcher; tabs Arrivals and nights, Guests and
  stays, Room requests). Both drawn by `src/shared/analytics-view.js`
  (`window.ztimsAnalytics`, on `acc-common.js`), styles `.ax-*` at the end of
  `portal-flat.css`; plain SVG/HTML charts, no library. Filters: months, group
  by, Finalized / Include submitted and draft, compare, and for the officer
  barangay, category, place. Not reported is a dashed outline and "–", never 0;
  partial periods hatched; every chart has "Show as a table"; Excel is the
  server's. No Support Staff analytics page yet.
  Wording (18 November 2026, the user's request): tiles and cards carry only a
  short note in plain words, or none; no explanatory notice boxes (the Room
  requests tab's "A room request is not an arrival…" box was removed).
- **Interpretation and resort patterns (26 November 2026, the user's request):**
  every tab opens with **What the figures say** (`.ax-insights`): plain sentences
  the page writes from the same numbers the charts show (`insights()` and the
  `*Sentence` helpers in `analytics-view.js`), never typed by a person; a sentence
  is left out when its numbers are missing, and partial totals say so. They cover
  the period total, peak and low, the year-earlier difference over periods complete
  in both years, occupancy and average length of stay (DAE rates), the top
  countries of residence, guests living abroad, the busiest weekday, weekend
  (Friday to Sunday) against weekdays (Monday to Thursday) as a mean per recorded
  day, the busiest and quietest full week (Monday to Sunday, every day recorded or
  closed; `busiestWeek`, `weekendSplit` in `analytics-engine.js`), the busiest day,
  the usual length of stay, and for room requests what happened to them, the
  busiest request month, the check-in weekday asked for (`checkInWeekdays`), lead
  time, answer time and where guests live. **Compare with a year earlier** is on
  by default. The accommodation tab also shows the **Tourist Influx Report:
  arrivals by month** table (arrivals, a year earlier, the difference when
  comparable) and **Arrivals by country of residence** (`byCountry` on
  `/analytics/accommodation`: the DAE-1B / FORM A residence rows from the same
  versions, with a year earlier). The officer, choosing a place to stay under
  Place, gets that place's day-by-day, weekday, weekend and busiest-week cards
  (from its stay register, live); choosing an attraction, the same from its Daily
  Visitor Record. Counts and the DAE rates only: no other percentage, no money.
- **Tests (local; read-only apart from one temporary visitor):**
  `docs/analytics/tests/api-checks.js` (132) and `page-flow.js` (62, browser,
  built site on :3000), run after the attraction and accommodation suites have
  left their data; restart the local API between suites (the blanket per-address
  limit).

### Online payments — room bookings only (14 November 2026)

`xendit-gateway.js` owns gateway access, development-key validation, callback
token checking, allowed methods/URLs, checkout duration and minimum amount.
`booking-payments.js` owns room checkout, settlement and full cancellation
refunds. `payments.js` mounts only `POST /api/payments/webhook`; keep that exact
path because Xendit's dashboard calls it. Only `ztims-b-<id>` external IDs route
to booking settlement. Unknown or retired invoice types are ignored after
callback authentication. A webhook body never proves payment: fetch Xendit and
verify the invoice ID, external ID, amount and PHP currency, then record once.
Live keys are refused and online booking payments keep `is_demo=true`.
Keep the Xendit CSP hosts in vercel.json. `XENDIT_API_BASE` is a local-test
stand-in override, not a production setting. The officer never sees booking money.

Stage 1 removes entrance sales, checks, refunds, checkout pages and collections
from application code only. The existing database remains unchanged. Stage 2
is optional, requires a separate explicit yes and a separate commit, and must
not be applied live ahead of main. Never delete live data without explicit yes.

### The officer's Destinations (`admin_dashboard_manage.html`)

A card grid, by the user's design (October 2026; styles `.pg-*` at the end of
`portal-flat.css`): the title with "N destinations across Zamboanguita" under
it, then **Grid view / Map view** (`#viewToggle`; the map is the visitor's
map, `ZTIMS_MAP.mountTourismMap`, showing the filtered places and how many have
no pin) and **Add destination** (the shared listing form, empty; a new place is
then found, scrolled to and marked, as from the Dashboard's `?new=`); the
starter list as one line with "Publish them" while any are missing; a filter
box — the counts as a segmented control (All, Tourism Office, Private
enterprises, Needs attention with a red count) beside the search, then
CATEGORY and the category pills (one scrolling row). Each place is a card
(`destinationCard`, `.pg-card`): photo (a soft placeholder without one), "Place
to stay" and "Needs attention" badges on it, name, category badges, barangay,
"Run by …" or Tourism Office, what is missing in red ("No photo · Fix" opens
the editor), a line with the entrance fee (or travel fare, or Free) · open
days, then **Edit details** (office-run) or **View details** (manager-run: only
the manager edits it) and a ⋯ menu (View public page, Visitor setup where it
applies, Take down in red). Nine cards, then **Load more**; "Showing n of m
destinations" counts the filtered list. Prices without cents.

### The officer's Enterprise Managers

Laid out like Destinations (same `.dest-chips`, `.dest-row`, `.dest-menu` from
`portal-flat.css`), no page intro or help lines:
- **Enterprise Managers** (`admin_managers.html`), a card grid by the user's
  design like Destinations: title, "Manage enterprise accounts and manager
  access." (hidden on a phone) and **New manager account**; counts that filter
  as pills (All, Active, Suspended, No enterprise yet); the search; one card per
  account (`managerCard`: initials, ACTIVE / SUSPENDED, No enterprise yet and
  "n enterprises" chips, the manager's name, their enterprises (`enterprises` on
  `GET /api/establishment-managers`), sign-in email, phone, "Since <date>", a
  full-width **Edit** and ⋯ — View <each enterprise>, Resend invitation while
  one is waiting, New password, Suspend / Restore, Delete in red; a "Waiting for
  the person to accept" pill while an invitation is open). New manager account
  asks for the manager's name, sign-in email, how they sign in (an invitation
  link, the default, or a password now; see "Staff invitations"), the
  officer's own password (and optional contact email, phone), never an
  enterprise. The page reads everything from that one list (no listing fetch). Pages of 6 cards (three columns), 4 (two) or 3 (a phone), with
  Previous / numbers / Next and "Showing n of m managers".
- The list boxes have no `overflow-hidden`, so a ⋯ menu on the last row is never
  cut off (Destinations too). `ztims-dialog`'s field labels are sentence case.
### The officer's Feedback (`admin_feedback.html`)

One private inbox for office-run attractions and general Tourism Office
messages; filter by attraction, status, topic and search. Open (new/read) is
the default. Compact expandable rows retain the full message, name/email,
topic and source context; Mark read, Mark resolved and Reopen use the existing
officer-only feedback routes. `shared/officer-feedback.js` loads only office
messages and attraction context, never enterprise reviews.

**Owner's correction, 14 November 2026:** enterprise reviews belong in the
manager portal, not in Tourism Officer Feedback. The two-group officer view
released in `055d9c2` was a misinterpretation and is superseded.

Contact's optional office-attraction selector sends `spotId`; the server
requires a public office-run attraction and records its canonical destination
URL in the existing feedback `page` column. No schema change. General and
legacy messages remain available. The context is visitor-supplied, not proof
of a visit. Private feedback never becomes a public review, and managers have
no private office-message access. Accommodation reviews still require a completed stay.

### The manager's Reviews (`resort_reviews.html`)

The manager menu has **Reviews**, with the existing enterprise switcher.
`shared/manager-reviews.js` displays only the selected accommodation's visible
reviews: average/count, rating filter, text search, newest-first rows and
10-row pagination. Names use the public abbreviated format. Managers can read;
no reply, hide/show, delete, email, private messages or moderation history is
exposed. The API `GET /api/reviews/manage/:spotId` requires an active manager
session and checks `spots.managed_by = req.auth.sub` and accommodation type on
the server. Other managers' enterprises and office attractions return 404;
officers, visitors and Support Staff cannot use this manager route.

The old `admin_reviews.html` sends a manager to the new manager Reviews page,
otherwise to officer Feedback. Existing officer-only moderation APIs and
stored moderation history remain unchanged; there is no enterprise-review
panel in officer Feedback. This correction grants managers no moderation powers.

### Announcements and events (November 2026)

`announcements.js`, mounted at `/api`; one table, `announcements` (category
`advisory` | `event` | `closure` | `general`, `title` ≤ 140, `body` ≤ 4000,
`body_other` — the same notice in Filipino or Bisaya, optional — `starts_at`,
`ends_at` ≥ start, `spot_id` (optional place), `photo_url`, `hidden`,
`created_by_email`; index on `(hidden, ends_at)`). The user's decisions:
- **Only the Tourism Officer posts**, no approval step: live when saved.
  `POST /api/announcements`, `PUT /api/announcements/:id`, `PATCH
  /api/announcements/:id/hidden` and `GET /api/announcements/admin`
  (everything, hidden and ended included) are `requireAdmin`. **No delete
  route**: records are never deleted, only hidden.
- **The public** (`Cache-Control` 60 s): `GET /api/announcements` (not hidden,
  not ended; `?category=`, `?spotId=` for a destination's notices,
  `?page=&limit=`, returns `{ items, total, page, pages }`),
  `GET /api/announcements/:id` (a hidden one, or an ended one that is not an
  event, is 404), `GET /api/events?month=YYYY-MM` (every event touching that
  Manila month, ended ones too, for the calendar; without `month`, the events
  still to come, soonest first, `?limit=`) and `GET /api/events/past` (ended
  events, latest first, paged). A notice's `place` is shown only while that
  listing is published; the public never sees `created_by_email`.
- **Manila time.** A time sent without an offset ("2026-11-21T07:00", what a
  `datetime-local` field gives) is Manila's (`manilaTime`); the API returns ISO
  times and each item's `state` (`live` | `upcoming` | `ended` | `hidden`).
- Checked on the server: category, title and text lengths, end ≥ start, the
  place exists, and the photo passes `checkPhotoSources` (the listings' hosts).
- No Facebook feature: no Facebook code, tokens or fields (the user's decision).
- **The officer's page** (`admin/admin_announcements.html`, "Announcements" in
  the officer menu after Bookings; `nav-active.js` marks it by its file
  name), from the design images in the notes repo
  (`Design/Announcements and events/`), laid out like Statistics and Settings
  (November 2026, to match the other officer pages): the title only, then two
  tabs under it with icons and their own addresses (`#announcements`,
  `#calendar`; `.settings-tab`; each panel fades in, `.an-panel`, stilled by
  reduced motion). The Past announcements / Past events switches are
  `.pg-btn--plain` buttons (`.an-switch`). **Announcements**: Published notices (current and hidden;
  "Past announcements" swaps to the ended ones) as rows (`.an-row`: category
  pill `.an-cat--*`, "Live until …", an event's start, "Hidden", or "Hidden
  after …" once ended; Edit and Hide / Show, no confirmation, nothing deleted)
  beside the form (`.an-form`: Title, Category, Place — any listing not
  archived — Start and End as `datetime-local` in Manila time, Text (English),
  Text (Filipino or Bisaya), Photo through `photo-upload.js`, Cancel and Save
  and publish; Edit fills the same form, "Save changes"). **Calendar of
  events**: the month (`.an-cal`, Previous / Next; an event is a tangerine chip
  on each day it covers, a dot on a phone; hidden ones struck through) beside
  Upcoming events (`.an-dateblock`; "Past events" swaps the list). Clicking an
  event opens it in the form. The pills, date block and month grid are in
  `theme.css` (shared with the visitor pages); the page layout `.an-*` is in
  `portal-flat.css`.
- **The visitor's side** (`.np-*` in `theme.css`, helpers in
  `src/shared/notices.js` — `window.ZTIMS_NOTICES`: Manila dates, `when`
  ("7:00 AM to 11:00 AM", "all day"), the pill, the date block, the month grid
  and **Add to calendar**, an `.ics` made in the browser like `payment.html`'s):
  `src/announcements.html` ("Municipal Tourism Office" kicker, no breadcrumb,
  "Calendar of events" as an `.hm-btn--ghost` pill,
  category chips kept in `?category=`, a card per notice — pill, date, place
  linked to its page, title, English and second-language text, "Shown until …"
  or an event's time and Add to calendar, photo — 10 a page with Previous /
  Next, `#n-<id>` opens on one notice; beside it Upcoming events and the
  Tourism Office box) and `src/events.html`. Both are rounded like the other
  visitor pages (November 2026; the block "ANNOUNCEMENTS AND EVENTS ON THE
  VISITOR PAGES" at the end of `theme.css`: rounded outlined cards, no coloured
  left bars, no rule under the title). **Calendar of events** follows the
  user's design (`.ev-*` at the end of `theme.css`, this page only): "Calendar
  *of events*" (the serif accent), an Announcements pill, **Next up** — the next
  event with a days / hours / minutes / seconds countdown, "Happening now" once
  it has started (`loadNext`, `GET /api/events?limit=1`) — Upcoming / Past
  events as a segmented pill, Previous / Next / **Today**, the month as rounded
  day tiles in a card (today a tangerine circle, an event a burnt-orange chip,
  a dot on a phone) with a legend, Upcoming events with a count and an open
  arrow per event, and "Plan around an event" as a burnt-orange card. No photo
  behind the title (the user's choice). The officer's calendar keeps its
  square look. Both pages are in the visitor
  header (Announcements, Events, after Map, on every visitor page) and the
  footer's Explore column (Announcements, Calendar of events).
- **Home** has one section for it, `#happening` ("What is *happening* in
  Zamboanguita" in Home's own heading style, `.hm-section`/`.hm-head`, between
  the hero's strip and Browse by interest): the newest
  notice that is not an event, the next three events, "See all" links, and
  "Nothing scheduled." when there is nothing. Nothing else on Home uses it.
- **A destination's notices** show under its title on `spot.html`
  (`#spotNotices`, `.np-notice`: pill, "Notice: …", until or when, Read the
  notice), from `GET /api/announcements?spotId=`.

### Attraction setup

`attractions.js` keeps the officer's opening days and `spot_closed_dates`.
Both POST `/spots/:id/closed-dates` and `/spots/:id/close-date` only mark a date
closed; there are no sale, refund or visitor-email side effects. Reopening
removes that closure. The frontend/backend open-days readers remain in sync.
Regular, student and child entrance fees (and child age limit) remain displayed
information, paid onsite. Student/child fields may be empty. There is no
cancellation-share control or selling calculation. Support Staff still read
fees without editing them; attraction Daily Visitor Records still use closures.

### The visitor's journey (Home → destination → visit or stay)

Home cards offer Directions, listing details or Book a room for accommodation.
Attractions display entrance fees and opening days; visitors pay onsite.
Visitor headers no longer have a purchase CTA. Spot pages keep directions,
galleries, saved places, announcements and room booking. The room window
retains Dates and guests, Rooms, Your details, Payment and Sent. Online payment
is offered only for room bookings after confirmation. My account starts with
My bookings and retains saved places, reviews, profile and security.
No new React or offline features. Keep the existing design and wording rules.

### Visitor emails and Manage my booking

`notices.js` and `mailer.js` send room request, confirmation, decline, expiry,
date-change, cancellation and online-payment notices. `manage.html` and
`manage.js` only manage the signed-in visitor's own room booking, using its
code. Lookup settles pending room payments; move/cancel retain the resort's
rules and refund flow. No public code/email search. Emails are a courtesy;
failure to deliver never rolls back a stored action.

### Normalisation

The schema keeps one fact in one place (3NF), with `schema.sql`'s
"Normalisation" block converting a database from before:

- **Worked out, never typed in**: `monthly_report_counts.total` (male + female, or the unsplit total); generated columns are not written by models.
- **One value per column or row**: a listing's gallery is `spot_photos` (one
  row per photo, `position` 0–29; routes still see `spot.images`, written by
  `spots.create/save` in one transaction); a listing's other
  categories are `spot_more_categories` (routes see `moreCategories`).
- **Not stored**: a listing's municipality and province (always Zamboanguita,
  Negros Oriental — `MUNICIPALITY`/`PROVINCE` in `models.js`, added on read)
  and status note; reports retain the submitting email as provenance.
- **Kept on purpose**: what a record says about its own moment — the price a
  room was booked at, who recorded or changed something (by email, so it
  outlives the account). Those are facts of
  that record, like a receipt's price, not copies to keep in step.

### Room booking (November 2026; database, API and the manager's pages)

**Unified Rooms (14 November 2026, approved and built):** numbered rooms now
serve both bookings and the stay register. `room-inventory.js` owns the shared
availability checks and manager CRUD at `GET /room-inventory/:spotId`,
`POST /room-inventory/:spotId/rooms`, and `PUT`/`DELETE /room-inventory/rooms/:id`.
Types provide defaults; numbered rooms may override the nightly price and hold
up to 12 ordered photos in `accommodation_room_photos` (first is cover).
`accommodation_rooms.nightly_rate` is nullable for the default. Quantities are
derived from physical room rows, never independently entered. `booking_rooms`
has its own `id` primary key and optional `room_id`, with one unit per numbered
line, allowing differently priced rooms of the same type in a booking.
Guests submit room IDs; the server prices and snapshots each line. Older
type-only lines retain their identity, quantities and prices; never invent
room assignments. Active older reservations conservatively protect the whole
type, and date moves retain pooled lines and check remaining capacity.
Shared rooms remain in reporting and are not offered as whole-room bookings.
Only unused rooms and empty types without history may be deleted, with a
confirmation. Existing bookings/stays/outages and finalized inventory remain
protected; used rooms end availability and types retire. Ended legacy bookings
do not prevent deletion of unused rooms added after those bookings. Booking,
walk-in, room-outage and closure writes use the same enterprise advisory lock.
New type-wide blocks are refused; existing ones remain visible and can be
lifted. Use Availability for numbered out-of-service periods and reservation
markers. `scripts/check-rooms.cjs` runs local-only migration/API checks against
a disposable `*_rooms_test` database; never run it on the live database.

`bookings.js`, mounted at `/api`, for private places to stay (`spots.type`
`accommodation` with a manager). The user's decisions (notes repo,
`Design/Booking system/Booking system proposal.md`, 8 November 2026):
- **Tables** (`schema.sql`, block "Room booking"): `enterprise_booking_settings`
  (one row per listing: `accepts_bookings`, `paused_by_office` — the officer's
  pause, which the manager's settings save leaves alone — `response_hours`
  1–72, check-in/out times, `min_nights`/`max_nights`, `advance_days`,
  `free_cancel_days`, `payment_instructions`, required before taking bookings);
  `room_types` (name, beds, `max_guests`, `base_rate`, `units`, photo, `active`,
  `position`; unused empty types can be deleted, used types retire); `room_blocks` (legacy type-wide units out
  of booking, `starts_on`–`ends_on` inclusive nights); `bookings` (`code`
  like `LR-XXXXXX`, the guest's name/email/phone/country, adults, children,
  dates, `nights` generated, `status` one of `requested`, `confirmed`,
  `checked_in`, `completed`, `declined`, `expired`, `cancelled`, `no_show`,
  `total_amount`, `expires_at`, `reminder_sent_at`, decided by/at,
  `decline_reason`); `booking_rooms` (units and `rate_per_night` at booking);
  `booking_changes` (action, before/after, by, at — never a guest's name, email
  or phone); `booking_payments` (what the guest paid the resort, recorded by
  the manager). `register_entries.booking_id` (unique) links a Guest Register
  entry to its booking.
- **Rooms held** = confirmed, checked in, and requested while `expires_at` is
  ahead. `room-inventory.freeRooms` requires a physical room to be free for
  every night, considering reservations, stays, outages, closures, availability
  dates and legacy blocks. `holdRooms` rechecks under the shared enterprise
  advisory lock, preventing competing bookings and walk-ins from taking it.
- **Public:** `GET /api/rooms/countries` (the residence rows, for a
  visitor's form, worded for visitors — "Philippines (Filipino)", … — the
  Philippines first; cached a day), `GET /api/rooms/open` (ids of the places to
  stay taking requests now: published, manager active, accepting, not paused,
  with an active room; for Home's cards), `GET /api/rooms/:spotId` (open or
  not, rules, active rooms; the enterprise named by its listing's
  `enterpriseName`),
  `GET /api/rooms/:spotId/availability?checkIn=&checkOut=` (free per numbered room
  and the stay's price), `POST /api/bookings` (rate-limited 10 an hour per
  connection, honeypot `website`; checks dates against the resort's rules,
  capacity ≥ guests, the country; the **server** prices it from the room
  rates/defaults — the page's figure is never read; status Requested, `expires_at` =
  now + response hours). Emails: request received (guest), new request
  (manager's sign-in email, a Review request link to
  `src/resort/resort_bookings.html?code=`, which opens that request, signed
  in — see the manager's pages below; it never confirms by itself).
- **Visitor** (`manage.js`, the signed-in account's own booking by code
  (`findOwnBooking`); `kind: 'booking'`):
  lookup, move (new dates, same rooms at the same rates, back to Requested with
  a new expiry; both sides emailed), cancel (while requested or confirmed).
  Changes close at 11:59 PM Manila, `free_cancel_days` (at least 1) before
  check-in. Another account's code is "not in your account". The view carries
  `minNights`, `maxNights` and `lastCheckIn` for the new-dates pickers.
- **Manager** (`requireEstablishmentManager`, own listings only, else 403):
  `GET /api/rooms/manage/:spotId` (settings, rooms, blocks), `PUT …/settings`,
  `POST …/types`, `PUT /api/rooms/manage/types/:id`, `POST
  /api/rooms/manage/types/:id/blocks`, `DELETE /api/rooms/manage/blocks/:id`;
  `GET /api/rooms/manage/:spotId/calendar?month=YYYY-MM` (the Bookings
  page's month view: per room type and Manila night, rooms `booked`
  (confirmed, checked in), `waiting` (requests still open), `blocked` and
  `free`, by the same "held" rule as `freeRooms`; a retired type shows only
  while something holds it that month);
  `GET /api/bookings/manage/:spotId` (`?status=`, `?when=upcoming|past`;
  each row carries `requestedAt` for the inbox's oldest-first order),
  `GET /api/bookings/manage/item/:id`, and on an item `POST confirm`,
  `decline` {reason}, `price` {totalAmount, reason} (requested only),
  `payments` {amount, method, receivedOn, reference} (confirmed on), `status`
  {checked_in | completed | no_show} (check-in and no-show on or after the
  check-in date). Confirmed sends the guest the resort's payment instructions;
  declined, expired and cancelled are emailed too. Checked in returns a
  `registerDraft` (a private place to stay records it in its stay register
  instead: Check in opens `resort_register.html?booking=`, see "Accommodation
  reporting"); `POST /api/statistics/register/:spotId` takes `bookingId`
  (once per booking) and the manager adds male and female — a booking itself is
  never a count, a no-show is never counted.
- **Officer** (`requireAdmin`): `GET /api/bookings/overview` (per enterprise:
  open, paused, rooms, counts per status, upcoming — no prices or money) and
  `PATCH /api/bookings/overview/:spotId/pause` {paused}. A paused place refuses
  new requests; requests already made stay for the manager.
- **Expiry and reminders** (`sweepBookings`): the reminder goes to the manager
  halfway through the response time; an unanswered request becomes Expired
  (rooms free, guest emailed). Run by the daily cron (`/api/maintenance/privacy`
  calls it, one Vercel cron) and, at most once a minute per instance, before
  availability, requests, the manager's reads and a visitor's lookup — Vercel
  Hobby's cron is daily, so this keeps expiry on time. An overdue request holds
  nothing even before the sweep marks it.
- **Privacy:** `privacy.js` erases a booking's name, email, phone and note a
  year after check-out; dates, rooms, counts, country and price stay.
- Version 1 has blocked dates only, no seasonal rates. No SMS.
- **Pay at the property or pay online** (13 November 2026, the user's choice
  from `docs/booking-payment/mockup.html`; `booking-payments.js`, mounted
  before `bookings.js`). The resort switches each way on in Rooms → Settings
  (`enterprise_booking_settings.allow_pay_at_property` default on,
  `allow_pay_online` default off; at least one; the instructions are required
  only with paying at the property). `GET /api/rooms/:spotId` carries
  `payment: { atProperty, online }` (online only while the resort allows it
  and the gateway is in test mode). The guest picks in the room window's new
  **Payment** step (five steps: Dates and guests, Rooms, Your details,
  Payment, Sent; "Send request and pay later" for online), stored as
  `bookings.payment_choice` (`property` | `online`). Online is paid **only
  after the resort confirms, for what is still owed** (the total less what is
  paid; a deposit recorded at the property counts), on a Xendit test-mode
  invoice: `POST /api/bookings/pay` {code} (the visitor's own,
  confirmed, choice online) opens or reuses one (`booking_checkouts`,
  external_id `ztims-b-<id>`, back to `manage.html?code=&paid=`);
  `POST /api/bookings/payment-choice` {code, choice} switches while requested
  or confirmed and nothing was paid online. A payment is believed only by
  asking Xendit (`settle`, from the visitor's lookup or Xendit's callback, which
  `payments.js`'s webhook passes to `booking-payments.js` for `ztims-b-` ids);
  recorded once in `booking_payments` (`channel` online, `gateway_ref`,
  `is_demo`), with emails to the guest and the manager. A payment arriving for a
  booking no longer confirmed or already paid is `duplicate` and refunded at
  once. A booking paid online cannot be moved (cancel, then book again);
  cancelled by the guest within the free-cancellation window, every online
  payment goes back in full (`refundOnline`, before the booking is cancelled;
  `booking_payments.refunded_at|refund_amount|refund_reason`). Pages: Move or
  cancel's Payment panel (Pay ₱…, "Pay at the property instead" / "Pay online
  instead", Paid online with method, date and reference), My account's booking
  row ("Pay ₱…"), the manager's Bookings pills (`.bkm-paypill`: Pay at the
  property, Pay online · after you confirm, Paid online) and payments marked
  online or refunded. The officer still sees no money. Tests (local):
  `pay-test.js` (53 API checks) and `pay-browser.js` (17 browser checks), in
  the session's scratchpad, not in the repo.
- **The officer's Bookings** (`admin/admin_bookings.html`, "Bookings" in the
  officer menu after Destinations, on all eleven officer pages): one month at a
  time (Previous / Next; stays whose check-in falls in it,
  `GET /api/bookings/overview?month=YYYY-MM`), four tiles (Waiting for an
  answer, Confirmed, Checked in or stayed, Declined / expired / cancelled /
  no-show), and a row per private place to stay (`.bko-row` in
  `portal-flat.css`: name, Taking bookings / Not taking bookings / No rooms to
  book / Paused by the Tourism Office, manager, room types, rooms, stays ahead,
  the counts) with a **Paused** switch, asked once
  (`PATCH /api/bookings/overview/:spotId/pause`). Counts only: no prices, money
  or guest details.
- **The visitor's side** (November 2026): on a place to stay taking requests,
  `spot.html` shows **Book a room** in the action bar and the phone's bottom
  bar (it replaces the resort's own booking link, whose panel is hidden; a
  place not taking requests keeps its link) and a "Book your stay" panel
  (check-in and check-out times, each room type with sleeps and price a night,
  Book a room · from ₱…). The window (`renderRoomOffer`, `#roomModal`, styles
  `.rb-*` at the end of `theme.css`, the booking window's `.bk-*`, `.qty` and
  `.journey-steps`) has four steps — **Dates and guests** (check-in, check-out,
  adults, children), **Rooms** (only what is free for every night, each with
  its number, room photos, price a night and for the stay, selection 0 or 1;
  "No rooms are free for those dates" when none; Continue waits until the
  rooms sleep everyone), **Your details** (name, phone, email, country of
  residence from `/api/rooms/countries`, an optional note, the honeypot) and
  **Sent** ("will reply by email within n hours", the booking code large, the
  dates and total, "You pay the resort directly", a link to My
  account). No payment step. A request refused because rooms went meanwhile
  (409) goes back to Rooms, counted again.
- **The manager's pages** (November 2026), in the manager menu after
  Enterprise (My enterprises, Enterprise, Rooms, Bookings, Guest Register,
  Tourist Influx Report, Account, on every `src/resort/` page), both working on the
  current enterprise from the header switcher; an attraction gets "Rooms and
  bookings are for places to stay". Styles `.bkm-*` at the end of
  `portal-flat.css`; dialogs, toasts, pills and tabs are the shared ones.
  - **Rooms** (`resort/resort_rooms.html`), four tabs with their own
    addresses: `#types` — grouped room types with default prices and nested
    room numbers (`unified-rooms.js/css`), per-room rate override, guest
    capacity, details, availability dates, ordered photos through the shared
    uploader, cover selection and guarded Delete; type Edit, Retire / Bring
    back, Add room and guarded Delete type. `#blocked` shows legacy blocks
    with Lift; no new pooled blocks. `#numbers` is labelled Availability:
    numbered out-of-service dates and the Rooms by night grid, including
    reserved rooms. `#settings` — Take bookings
    (`.sf-switch`), time to answer (hours), check-in and check-out times,
    shortest and longest stay, how far ahead, free cancellation days, how
    guests pay (required to take bookings). A pill by the title says Taking
    bookings / Not taking bookings / No rooms to book / Paused by the Tourism
    Office.
  - **Bookings** (`resort/resort_bookings.html`), two tabs: `#inbox` — **Needs
    your answer** with its count, oldest request first, one card each (guest,
    code, dates, rooms, guests, country, total, the deadline "Answer by … · n
    hours left", red under 3 hours) with **Confirm** (one tap), **Decline**
    (ready-made reasons as one-tap choices, or Another reason typed) and
    **Adjust price** (new total and a reason, before confirming); then the
    rest filtered as pills (Upcoming, Checked in — was "Staying now", renamed
    26 November 2026 because it lists exactly the checked-in bookings — Past, Declined and
    cancelled, All) with Arrives today / Leaves today / Not checked in tags
    and, by status, **Record payment** (amount, GCash / Maya / cash / bank /
    card / other, day received, reference), **Check in** and **No-show** (from
    the check-in date; no-show asked once), **Check out** (`completed`). A row
    opens the booking (a full-screen sheet on a phone): guest and contact
    links, stay with the resort's times, rooms and rates, total, paid,
    balance, payments, the reason given, history. Checking in opens the Guest
    Register (`resort_register.html?booking=<id>`) with the entry filled from
    the booking (check-in date, nights, rooms, the country, "From booking …");
    the manager adds male and female (the line shows "the booking says n") and
    saves, which sets `register_entries.booking_id`; later, "Add to the Guest
    Register" in the booking does the same. A booking never checked in is
    never counted.
    `#month` — rooms free per room type and night (`.bkm-cal`, sideways
    scroll with the names kept in view; all free, some taken, full, a request
    waiting dashed, blocked striped; today circled), Previous / Next.
  - **The email's Review request link** (`?code=`) opens that booking; if it
    belongs to another of the manager's places to stay, the switcher moves
    there first. Signed out, the page sends the manager to the staff sign-in
    with `?next=`, which comes back to it: `staff_login.html` accepts `next`
    only as a page in the signer's own portal (`resort/…` for a manager,
    `admin/…` for an officer; `returnTo`), never another site.

### Visitor accounts (November 2026)

`visitors.js`, mounted at `/api`. Decided 9 November 2026 (the panelist's
request; notes repo `Design/Visitor accounts/`): visitors get accounts, role
`tourist`, for My bookings, Saved places, Reviews and a faster
checkout, and **signing in is required** to book a room.
- **Tables** (`schema.sql`, block "Visitor accounts"): `visitors` (`email`
  unique case-insensitive and null only once deleted, `email_verified_at`,
  `password_hash` null for Google-only, `google_sub` unique, `full_name`,
  `phone`, `country_code`, `session_version`, `status` active | suspended |
  deleted, `last_sign_in_at`, `deleted_at`); `visitor_tokens` (emailed links:
  sha-256 hash only, purpose `verify` | `reset`, single-use, `expires_at`);
  `saved_places` (visitor, spot; the pair is the key); `reviews` (rating 1–5,
  body ≤ 600, `visible` | `hidden` with reason, by and when, the completed
  booking that proves the visit, one per visitor per place; see "Saved places
  and reviews"). `bookings.visitor_id` (nullable).
- **Tokens.** Signed like staff tokens but with audience `ztims-visitor`
  (staff: `ztims-web`), role `tourist`, `sv` (the account's
  `session_version`), 30 days. A staff check (`requireAuth`, `optionalAuth`)
  refuses a visitor token at the signature check, and `requireVisitor` refuses
  a staff token the same way. `requireVisitor` also needs the account to exist,
  be active and verified, and `sv` to match.
- **Routes:** `POST /api/visitors/sign-up` {fullName, email, password,
  consent: true} (passwords.js; an email any staff account uses is refused via
  `emailTakenBy`; emails a verify link), `POST /api/visitors/verify` {token}
  (signs in), `POST /api/visitors/verify/resend`, `POST /api/visitors/sign-in`
  (an unverified account gets a new link instead of a token), `POST
  /api/visitors/google` {credential, password?}, `GET /api/visitors/config`
  (the public Google client id, for the page), `POST /api/visitors/forgot` and
  `POST /api/visitors/reset` {token, password} (also verifies the email; ends
  every session), `GET|PATCH /api/visitors/me`, `POST
  /api/visitors/me/password`, `POST /api/visitors/me/sign-out-everywhere`,
  `DELETE /api/visitors/me` {password} or {credential}, and `GET
  /api/visitors/me/bookings|saved|reviews`, `PUT|DELETE
  /api/visitors/me/saved/:spotId`. Rate limits (`sharedRateLimit`): sign-up 5
  an hour, failed sign-ins 10 per 15 minutes, emails 5 per 15 minutes, links
  and Google 20 per 15 minutes, wrong own passwords 10 per 15 minutes per
  account. Forgot and resend answer the same for any email.
- **Google.** The server checks the ID token itself: RS256 against Google's
  keys (`https://www.googleapis.com/oauth2/v3/certs`, cached as Google says),
  audience `GOOGLE_CLIENT_ID`, issuer Google, and only a verified email.
  `GOOGLE_CERTS_URL` overrides the keys' address for local tests only. A
  Google sign-in joins an existing account with that email only when its email
  was never verified (Google proves the mailbox; the unproven password is
  dropped and its sessions end) or when the visitor also gives its password
  (`LINK_NEEDS_PASSWORD`). Without `GOOGLE_CLIENT_ID` Google sign-in is off.
- **Linking.** Once an account's email is verified (verify, reset, Google)
  and at each sign-in, guest bookings with that email and no owner
  get its `visitor_id` (`linkOldRecords`).
- **Purchases.** `POST /api/bookings` take
  `requireVisitor`; the name, email and phone (and, for a room, the country)
  come from the account (`checkoutDetails`), never the page. A missing phone or
  country may be given once at checkout and is saved to the account (409
  `PROFILE_INCOMPLETE` when neither has it). Move or cancel opens only the
  account's own bookings; a guest one from before accounts opens
  once it is linked (the account with its email signs in). The room-payment return opens the signed-in account's booking in `manage.html`.
- **Deleting** (`DELETE /api/visitors/me`; the password, or for Google-only a
  Google sign-in from the last ten minutes with the same Google account)
  erases the email, name, phone, country, password hash and `google_sub`,
  marks the row `deleted`, ends every session and removes saved places. The row
  stays so old bookings and reviews still point somewhere. **Reviews
  stay and show as "Former visitor"** (chosen so places' ratings stay honest).
  Bookings keep counts and amounts and their own guest details
  until `privacy.js`'s one-year rule. The email can sign up again; the new
  account does not inherit the old one's records.
- **Pages.** `src/user/sign_in.html`, `sign_up.html` (consent line linking
  Terms and Privacy), `verify_email.html`, `forgot_password.html`,
  `new_password.html`: the Staff sign in card (`.ss-*`, plus `.va-*` in
  `theme.css`), all run by `src/shared/visitor-auth.js` (`<body
  data-auth-page>`). "Continue with Google" is Google Identity Services' own
  button, shown only when `GET /api/visitors/config` gives a client id. After
  loading GIS, `shared/google-button.js` renders it once the host is visible,
  measures the real width (up to Google's 400px maximum), and follows theme
  and width changes without reinitializing Google or changing the credential
  callback. Dark uses Google's `filled_black`, light uses `outline`.
  The scoped iframe `color-scheme: light` prevents a white canvas around its
  transparent padding on dark pages. Sign-in, sign-up and the account-deletion
  reconfirmation share this renderer. Google's branding and personalized
  account label stay Google-controlled. After
  signing in the visitor returns to `?next=` (an address on this site only;
  kept in `sessionStorage.ztimsNext` across the emailed link).
  **Staff sign-in link (26 November 2026):** the footer's "Staff and Enterprise
  Manager sign in →" (which had replaced the header button, October 2026) is removed:
  no visitor page links to the staff sign-in. Pages that send a signed-out staff
  member back to it (session end, idle sign-out, `?next=`, the reset-password page)
  are unchanged. Presentation only; staff routes and authorization are unchanged.
  `src/shared/visitor-session.js` (every visitor page) keeps the token in
  `localStorage.ztimsVisitorToken` (never the staff `authToken`) and draws the
  header's **Sign in** pill, or the initials and first name with a menu (My
  account, Sign out) — `.site-header__signin`, `.site-acct*`; with it present,
  Book a room shows only on the two-row header from 560 to 1259px (on a phone
  and on the one-row header there is no room for both).
  **My account** (`src/user/account.html`, `.ac-*`): six tabs with their own
  addresses — `#bookings`, `#bookings` (coming up, then past; "Move or cancel"
  opens `manage.html?code=` for that one),
  `#saved`, `#reviews`, `#profile`, `#security` (change password, or "Set a
  password by email" for Google-only; Sign out of all devices; Delete account
  with the password or a fresh Google sign-in). **Checkout** (`spot.html`):
  signed out, Book a room and Book a room go to Sign in with `next` back to
  `#bookings` / `#rooms`, which reopens the form; signed in, "Your details" shows
  the account's name and email, and asks only a missing phone (and, for a
  room, country). A failed account check (no signal) says so instead of
  sending the visitor to Sign in.
- **What visitors are told** (9 November 2026): Privacy (§3 "Your account":
  what an account keeps, email confirmation, what Google shares, kept until
  deleted, what deleting erases and what stays; reviews public as "Maria S.";
  the browser keeps the sign-in token 30 days), Terms (§3 Your account, §7
  Reviews: who may review, the rules, the office hides with a reason,
  enterprises cannot reply) and FAQ ("Your account & reviews") say the same as
  the code. Change them with it. No page or route suspends a visitor yet
  (`visitors.status` 'suspended' exists in the database only), so the pages do
  not promise it.
- **Testing a purchase locally**: Xendit cannot be reached from a test machine;
  `XENDIT_API_BASE` (see `.env.example`) points `payments.js` at a local
  stand-in that creates invoices, shows a pay button and reports PAID, with
  `PUBLIC_SITE_URL` set to the page server so the return lands there.
- Emails (`mailer.js`): confirm your email (`src/user/verify_email.html?token=`,
  48 hours), choose a new password (`src/user/new_password.html?token=`, 30
  minutes), and a notice when the password changes. Links carry a token, never
  the email.

### Saved places and reviews (November 2026)

`reviews.js`, mounted at `/api`, and `src/shared/saved-places.js`. The user's
decisions (9 November 2026): only a visitor who has been there reviews; one
review per visitor per place, edited or deleted by its author; the Tourism
Officer hides or unhides with a reason; managers cannot reply; counts and
ratings only, never money.
- **Saved places.** A heart (`.sv-heart`, any `[data-save-spot="<id>"]`
  button) on Home's cards (`.sv-heart--card`, on the photo) and on a
  destination's photo (`.sv-heart--hero`). `saved-places.js` marks the saved
  ones (`aria-pressed`) from `GET /api/visitors/me/saved` and toggles with
  `PUT|DELETE /api/visitors/me/saved/:spotId`; signed out, a click opens a
  small window (`#svAsk`, `.sv-ask`: "Sign in to save places", Not now / Sign
  in, which comes back to the page). Home redraws its cards when the module
  arrives (`ztims-saved-ready`). The list is My account → Saved places.
- **Who may review** (`proofOfVisit`, enforced on each post): the account must have a completed booking at that accommodation. The review stores `booking_id`. No visit: 403 `NO_VISIT`. A second review of
  the same place: 409 `ALREADY_REVIEWED` (and `reviews_one_per_place`). Rating
  a whole number 1–5 (400 `BAD_RATING`), text ≤ 600.
- **Routes.** Public: `GET /api/reviews/summary` (each published place with
  visible reviews: `{ average, count }`, cached 60 s; Home's cards and the
  officer's Destinations cards) and `GET /api/spots/:spotId/reviews?page=`
  (visible only: average, count, `byStars`, 10 a page newest first; the author
  as "Maria S." or "Former visitor", never an email; cached 30 s). Visitor
  (`requireVisitor`, 30 writes an hour per account): `GET
  /api/spots/:spotId/reviews/mine` (`review`, `canReview`), `POST
  /api/spots/:spotId/reviews`, `PUT|DELETE /api/reviews/:id` (own only, else
  404; editing a hidden review keeps it hidden). Officer (`requireAdmin`): `GET
  /api/reviews/admin` (every review with place, author's name, reasons and
  history; no email, no money) and `PATCH /api/reviews/:id/visibility`
  {hidden, reason} — a reason of 3–300 characters both ways, each a
  `review_changes` row (action `hidden` | `shown`, reason, by, at; goes with
  the review if its author deletes it). Hidden reviews leave the public list,
  its average and the card ratings; their author still sees them, marked
  "Hidden by the Tourism Office".
- **The destination page** (`spot.html`, `#reviews`, an `.sd-panel` before
  Nearby places; `.rv-*` at the end of `theme.css`): the average, its stars,
  the count and a bar per number of stars with its count; then, signed out,
  "Sign in to write a review" (back to `#reviews`); signed in with a visit,
  Write a review (five stars to pick, optional text with a counter, Post
  review); with a review, Your review with Edit and Delete (pressed twice). The
  list: initial, name, stars, date, Visited / Stayed here, text; Show more
  reviews. After the visitor's own change the list is fetched past the
  browser's cache. My account → My reviews links each to `#reviews` ("Edit or
  delete").
- **Cards.** Home's card shows "★ 4.6 (12)" under the name
  (`.hm-card__rating`) and the officer's Destinations card "★ 4.6 from 12
  reviews" (`.pg-card__rating`), only when the place has visible reviews.
- **The manager's reviews** live in `resort/resort_reviews.html`, scoped to
  the selected manager-owned accommodation (see "The manager's Reviews").
  Officer Feedback contains private office messages only. Existing officer
  moderation APIs/audit records are retained; managers get no moderation or replies.

### Support Staff (November 2026)

`support-staff.js`, mounted at `/api`, and the shared sign-in in `server.js`.
The user's decisions (9 November 2026; notes repo `Design/Support Staff/`): a
person of the Municipal Tourism Office, under the Tourism Officer, who looks
after **one office-run attraction** (no manager, `type` `spot`, published;
adding them switches its Count visitors here on — an office place counts
visitors only through its Support Staff, and the officer has no Guest
Register, 10 November 2026). They keep its Daily Visitor Record and submit its
monthly report (see "Attraction visitor reporting"; until stage 5 this was a Guest
Register and a typed monthly report) and its listing details except
category and prices. They never see room money or
refunds, set closed dates, take a place down, Finalize or Reopen, touch other
places, accounts, settings or feedback, or delete anything. One active account
per attraction; accounts are deactivated, never deleted; to replace someone the
officer deactivates the old account and adds a new one.
- **Table** `support_staff` (`schema.sql`, block "Support Staff"): `email`
  (unique, any case), `password_hash`, `reset_token_hash|expires` (password
  reset, as for the other staff), `full_name`, `position`, `contact_number`,
  `spot_id` → spots, `status` active | inactive, `must_change_password`
  (true when added), `session_version`, `last_sign_in_at`, `created_by_email`;
  unique index `support_staff_one_active_per_spot` on `spot_id` where active.
- **Sign-in** is the staff one: `/api/login` finds officers, then managers,
  then Support Staff (`role: 'support_staff'` too), the password checked first;
  the token has role `support_staff` and `sv`; "deactivated" is told only after
  the right password; the issued password is replaced first (`POST
  /api/me/password`); forgot-password works while active. `ACCOUNT_TABLES`
  names the table, so `storePassword`, `endSessions` and `changeOwnPassword`
  work unchanged. The staff sign-in page sends them to
  `staff/staff_attraction.html` (`PORTAL_HOME.support_staff`; `?next=` only a
  `staff/…` page).
- **Own routes** (`requireSupportStaff`): `GET|PATCH /api/support-staff/me`
  (name, position, contact number; the response carries the attraction),
  `POST /api/support-staff/me/password`, `POST
  /api/support-staff/me/sign-out-everywhere`.
- **Officer routes** (`requireAdmin`; add, password and status also
  `requirePasswordConfirmation`): `GET /api/support-staff`, `POST
  /api/support-staff` {fullName, email, position?, contactNumber?, spotId,
  method?, password?} (`method` `invite`, the default, emails an invitation
  link — see "Staff invitations"; `password`: a blank password is generated
  and returned once; refused for a
  private place, a place to stay or an unpublished one (400), an email another
  staff account uses or a second active account on the attraction (409); the
  attraction's counting is switched on), `POST /api/support-staff/:id/password`,
  `PATCH /api/support-staff/:id/status` {active} (deactivating ends every
  session and leaves the attraction counting, waiting for a replacement;
  reactivating checks the attraction again and switches counting on). The person is emailed when added
  or issued a password (`alertAccountOwner`). No delete route.
- **Entry** (`statistics.js`): `requireReporter` on residences, places, report
  read and save, register read, add and change; `mayViewFor` / `mayEnterFor`
  allow Support Staff their own `spot_id` only, office-run and counting
  (`ownsAsSupportStaff`); `/statistics/places` lists that one place. Register
  entries (`created_by_email`), reports (`submitted_by_email`,
  `submitted_by_role`) and `report_changes` name the person. Removing a
  register entry stays `requireStaff` (Support Staff never delete; they fix a
  mistake with Edit); void, Finalize and Reopen stay `requireAdmin`. The officer
  never writes a Guest Register (`mayKeepRegister`); the backup entry of an
  attraction's monthly report is retired (D5), and the officer never records a
  daily count.
- **Listing** (`PUT /api/spots/:id`, `authorizeSpotWrite(auth, spot, account)`
  scope `support_staff`): own attraction only. `SUPPORT_STAFF_WRITABLE_SPOT_FIELDS`
  — description, photos, opening days and hours, phone, contact email,
  address, barangay, map pin — are written; any other field (category, other
  categories, every fee, child age limit, cancellation share, kind, status,
  publishing, manager, Count visitors here, name, label, booking link) is
  refused with 403 `LOCKED_FIELD` naming it **when its value would change**
  (`supportStaffSpotProblem`): the shared form sends the whole listing. Upload
  signing is `requireListingEditor`.
- **Protecting the attraction** (`activeSupportStaffOn`): while an active
  account is on it, the officer cannot switch Count visitors off, change its
  kind, take it down (`PATCH …/status` to unpublished or archived) or delete
  it: 409 `HAS_SUPPORT_STAFF`, naming the person.
- **Their portal** (`src/staff/`, the manager pages' shell and portal-flat
  look; menu: My attraction, Daily Visitor Record, Tourist Influx Report, Account only;
  `idle-signout.js` and `src/shared/staff-portal.js` on each). `staff-portal.js`
  reads `GET /api/support-staff/me` once (`window.ztimsStaff.me()`), puts the
  attraction's name in the header on a solid pill (`#staffPlace`,
  `.staff-place`, where managers have the switcher) and fills the "Entered by
  <name>" banner (`#staffWho`, `.own-banner--office` with the Tourism Office
  tag). Pages: **My attraction** (`staff_attraction.html`): Basics, Location,
  Visiting, Photos and Contact as saved facts (`.est-fact`), the locked ones
  marked with a lock pill "Tourism Office" (`.sf-locked`), each with Edit; Edit
  opens the shared listing form on that part (`mountSpotForm({ role:
  'support_staff' })`, `openSection`), which shows the name, kind, categories,
  fees, tagline and booking link disabled (`lockOfficeFields`); Contact is a
  small window (phone, public email); "See it as visitors do". **Daily Visitor
  Record** and **Tourist Influx Report** (`staff_register.html`,
  `staff_statistics.html`): see "Attraction visitor reporting" (they no longer
  follow the manager's Guest Register and report pages). **Account**
  (`staff_settings.html`): name, position, contact number, the sign-in email
  and attraction (set by the Tourism Office), change password, sign out of all
  devices. The pages were made from the `src/resort/` ones; change both when a
  shared part changes.
- **The officer's side:** Settings → **Support Staff** (`admin_profile.html#support`):
  name, attraction, position, last sign-in, status; Add (the Attraction list
  holds every published office attraction with nobody active, counting or not;
  adding switches its counting on),
  New password, Deactivate / Reactivate, each asking "Your password"; a new or
  issued password is shown once in a toast. Destinations' card says "Support
  Staff: <name>" on an attraction with someone active (`.pg-card__staff`).
  Tourist Influx Report → a place's month: "Entered by <name>, Support Staff."
  (`/statistics/places` carries `supportStaffName`); the report's change log
  names each person (`changed_by_name`, "(Support Staff)").
- Tested with real API calls (first sign-in and forced change; refused on
  officer, manager, money and other-place routes and the reverse; own
  register and report only; every locked field; one active per attraction; a
  deactivated session stops at once; the officer's password for add, issue and
  deactivate),
  and end to end in a browser (the officer adds an account → first sign-in and
  password change → a contact detail edited → two Guest Register entries → the
  monthly report filled from the register and saved → the officer finalizes the
  month → the officer deactivates the account; the records stay). The Privacy
  page (§8) says what Support Staff can see: their attraction and its counts,
  never names, room payments, bookings or feedback. The full manuscript
  entry is "Support Staff: the complete module" in `docs/MANUSCRIPT-NOTES.md`. The officer-password limit (10 refusals per 15 minutes) counts
  every refused confirmation, a validation error included.

### Listings and the visitor's day out

- **Categories, by the visitor's purpose** (October 2026, the user's choice):
  Beach & Sea (`BEACH`), Diving & Snorkeling (`DIVING`), Nature (`NATURE`),
  Adventure (`ADVENTURE`), Culture & Heritage (`CULTURE`), Faith (`FAITH`), and
  Leisure & Recreation (`LEISURE`, icon `pool`: swimming pools, water parks,
  parks — added so a pool-only place has a home). A
  place can have several: `spots.category` is the main one (checked against the
  seven), `spot_more_categories` holds the others (one row each, never the main
  again; routes see `spot.moreCategories`, written by `spots.create/save` in the
  same transaction as the photos). Whether it is a **place to stay** is its own
  question, `spots.type` (`accommodation` | `spot`), and it alone decides the
  monthly report's kind and "Book a room". The form asks "Kind of
  place" (two pills) and "Known for" (seven pills to tick; the first ticked is the
  main one, marked Main); `normaliseSpotCategories` in `server.js` checks them
  and reads the four old codes a cached page may send. Home's tiles and filter
  are the seven plus Places to stay (`?category=` accepts old names too); a place
  shows under every category it has. `schema.sql` converted the old values once
  (ACCOMMODATION → a place to stay, Beach & Sea if its words speak of the sea,
  else Nature; BEACH / DIVING → Beach & Sea + Diving; MOUNTAIN → Nature, +
  Adventure for a peak or ridge; CULTURAL → Culture & Heritage, Faith first for
  a church) — the office and managers adjust from there.

- **One manager, many enterprises** (November 2026, the panelist's request).
  The account is the person (`establishment_managers`: sign-in email, password,
  `manager_name`, `phone`); each **enterprise is one listing** (`spots.managed_by`
  no longer unique — `schema.sql`'s last block dropped `spots_one_per_establishment`)
  with its own `enterprise_name`, `phone` and `contact_email` on the listing
  (copied once from the account by that block; the account's `contact_email`
  is the fallback where an enterprise has no public email, and its
  `establishment_name` stays unused and is no longer required). Everywhere an
  enterprise is named it is `enterprise_name`, else the listing's title
  (`ztimsEnterprise.nameOf`, `MANAGER_SUMMARY`, statistics' `managerName`). The manager adds enterprises themselves, live at once, no
  limit (the user's choices); the officer creates the account with a manager name
  and no enterprise. A new listing's enterprise name defaults to its title;
  `PUT /api/spots/:id` takes `enterpriseName`, `phone`, `contactEmail` from a
  manager like its other fields. Public reads (`MANAGER_SUMMARY`) show the
  listing's own phone and public email, falling back to the account's when blank.
  Suspending an account hides all its enterprises; an account with enterprises
  cannot be deleted. The trading status (`operational_status`, `status_needs_review`)
  stays on the account for now (no page sets it). Statistics already filed per
  place, so the reports and the Guest Register are unchanged. Listings the office
  keeps (`managed_by` null) are not limited.
- **Visitors' details are kept one year.** `privacy.js` erases names, phones and
  emails from purchases a year after the visit, and from feedback a year after
  it was resolved; dates, counts, amounts and OR numbers stay. Run daily by
  Vercel's cron (`vercel.json` → `GET /api/maintenance/privacy`, which needs
  `CRON_SECRET`, 2 AM Manila) through the daily cron. The Privacy page says so.
- **Emergency numbers** are kept by the officer on Settings → Office Information
  (`emergency_numbers`, one row each) and show in the footer and each
  destination's `[data-emergency]` box; nothing shows while there are none.

### Settings (the officer's `admin_profile.html`)

Six subpages, one tab each, each with its own address so a link or a reload
opens it and Back returns to the one before: `#account` (the default),
`#security`, `#accounts`, `#support` (Support Staff; see "Support Staff"),
`#office`, `#privacy` (`SUBPAGES` / `showSubpage` in the page; tabs styled like
Statistics').

- **My Account**: the officer's full name, position and contact number
  (`tourism_officers.full_name|position|contact_number`; `GET`/`PATCH
  /api/admin/me`), shown with initials, never a photo. The sign-in email is
  the account's identity and is not changed here. The name is stored as
  `localStorage.userName` at sign-in and shown in every officer page's account
  menu.
- **Security**: change password (`/api/admin/me/password`, needs the current
  one; other devices are signed out and this one gets a fresh token), when this
  session signed in (`last_sign_in_at`, set at each login), and "Sign out of
  all devices" (`POST /api/me/sign-out-everywhere`, this one too). The
  manager's Account has the same two.
- **Tourism Office Accounts**: every officer with position, date added, last
  sign-in and status. Add one (name required; an invitation link, or a password
  now — a blank one is generated and shown once; see "Staff invitations"),
  Resend invitation while one is waiting, issue a new password (`POST /api/admin/:id/password`), and
  deactivate or reactivate (`PATCH /api/admin/:id/status`) — all three ask for
  the officer's own password. Officers are never deleted; nobody deactivates
  themselves; a deactivated officer cannot sign in or reset a password, and an
  open session stops at once. Every active officer is emailed when an officer
  account is added.
- **Office Information** (`office.js`, `office_info` single row +
  `emergency_numbers`): address, phone, email, office hours and the emergency
  list. `GET /api/office` is public (cached 5 minutes), `PUT /api/office` is
  the officer's and replaces the emergency list in one transaction.
- **Data Privacy**: the Data Protection Officer's name and email
  (`office_info.dpo_name|dpo_email`, `PUT /api/office/privacy`, both or
  neither), published on the Privacy page through `GET /api/office`; the
  one-year erasure rule (room guests' details too, a year after check-out);
  and when it last ran (`office_info.privacy_checked_at`,
  written by `privacy.js`, officer-only via `GET /api/office/admin`). office_info
  has its own `updated_at` trigger (`ztims_touch_office_info`) so that daily run
  never changes Office Information's "last updated".

### Staff invitations (14 November 2026)

`staff-invitations.js`, mounted at `/api`; table `staff_invitations`
(`account_table`, `account_id`, `token_hash`, `expires_at`, `used_at`,
`created_by_email`, `created_at`; RLS on, no policies). When the officer adds a
Tourism Officer (`POST /api/admin/create`), Enterprise Manager (`POST
/api/establishment-managers`) or Support Staff account (`POST
/api/support-staff`), the body's `method` chooses how the person gets in, and
every create asks for the officer's password (`requirePasswordConfirmation`):
- **`invite` (the default)**: the account gets the bcrypt hash of a random
  secret nobody sees (no usable password), and a token (32 random bytes;
  only its sha-256 hash stored; single-use; 72 hours) is emailed through
  `mailer.compose` as `src/staff/accept_invite.html?token=` — the token only,
  never the email. The response carries `inviteLink`, `emailSent`,
  `emailMessage`, `expiresAt`; the officer's window (`src/shared/staff-invite.js`,
  `window.ztimsInvite`, `.inv-*` in `portal-flat.css`) shows the link with
  **Copy invitation link**, and "Email could not be sent. Copy the link
  instead." when the email failed (the account stays).
- **`password`**: unchanged — typed or generated, returned once,
  `must_change_password` forces a change at first sign-in.
- **Accepting**: `POST /api/invitations/check` {token} (the email and account
  kind, for the page) and `POST /api/invitations/accept` {token, password}
  (`passwords.js`; sets the password, spends the token, clears
  `must_change_password`, adds one to `session_version`). The page then sends
  the person to Staff sign in. An expired, used, replaced or unknown token, or
  a deactivated / suspended account, gets one message: "This invitation link
  is no longer valid. Ask the Tourism Office for a new one." Rate-limited (30
  per 15 minutes, `staff-invite`). The page removes the token from the address.
- **Before accepting** the sign-in route refuses the account exactly like a
  wrong password (`hasOpenInvitation`).
- **Resend**: `POST /api/invitations/:kind/:id/resend` (`officer` | `manager` |
  `support`; officer's password) replaces the token, so the old link stops; 409
  once accepted ("Use New password instead") or while deactivated. Lists carry
  `invitePending`, `inviteExpired`, `inviteExpiresAt`: a "Waiting for the
  person to accept" pill (and "Link expired") and Resend invitation.
- Any password set another way (New password, a reset link) spends open
  invitations (`storePassword`). Forgot-password, 401
  `PASSWORD_CHANGE_REQUIRED`, deactivate and suspend are unchanged; no account
  is deleted. Every active officer is still emailed when an officer account
  is added.

### Sign-in safety (October 2026)

- **Password rule** (`passwords.js`, every place a password is set — chosen,
  issued or reset; never checked at sign-in, so older passwords still work):
  10–72 characters, not a common password, not the site's/town's name or a
  similar word with digits, no repeated patterns or digit runs, not containing
  the account's email name. Generated passwords are 12 characters with no
  look-alike characters. The pages' minimum (10) is written on each password
  form and in `src/user/reset_password.html`.
- **Sessions end when they should.** Every token carries `sv`, the account's
  `session_version`. Changing a password, an officer issuing one, a reset link,
  and "Sign out of all devices" add one to it
  (`storePassword`, `endSessions`), so every token from before stops working at
  once. A token without `sv` (issued before this) counts as 0.
- **Issued passwords are replaced first.** `must_change_password` is set when
  someone else chose the password (officer creating or issuing one, the first
  officer from the environment). Sign-in returns `mustChangePassword`, the
  staff sign-in page asks for the person's own password (`POST /api/me/password`,
  allowed by `requireSignedInForPasswordChange`), and every other route answers
  401 `PASSWORD_CHANGE_REQUIRED` until then.
- **Sign-in says nothing without the password.** The password is checked first
  (against a stand-in hash for an unknown email), so "suspended" / "deactivated"
  / "inactive" is only told to someone who knows the password. Only failed
  sign-ins count toward the 10-per-15-minutes limit (the Municipal Hall shares
  one address); wrong current passwords on a password change are limited per
  account (`ownPasswordRateLimit`).
- **Risky actions ask for the officer's password again**
  (`requirePasswordConfirmation`, body field `confirmPassword`, 428 when
  missing, 403 when wrong, 10 wrong per 15 minutes per account): add an
  officer, deactivate/reactivate an officer, issue a password (officer,
  manager), refund (`POST /api/payments/:id/refund`) and remove
  demo data. The pages put a "Your password" field in those dialogs.
- **Emails to the account's owner** (`alertAccountOwner`, through `mailer.js`):
  their password was changed or reset, or a new one was issued; and every active
  officer when an officer account is added.
- **Photos only from our own hosting** (`PHOTO_SOURCES`, `checkPhotoSources`):
  listing photos must be on the municipality's Cloudinary account
  (or the office's earlier onecompiler folder); a photo already on the record
  is kept. Signed uploads also sign `allowed_formats` (jpg, jpeg, png, webp).
- **Idle sign-out**: officer pages sign out after 30 minutes without activity
  (`src/shared/idle-signout.js`, `ztimsLastActivity` in localStorage, shared by
  all officer tabs and cleared at each sign-in); the sign-in page says why
  (`?idle=1`).
- **Page security headers** (`vercel.json` `headers`, every path but `/api/`):
  Content-Security-Policy, no framing, nosniff, a referrer policy, a
  permissions policy (location for this site only, no camera) and HSTS.
  Google sign-in needs `https://accounts.google.com/gsi/client` (script),
  `/gsi/style` (style), `/gsi/` (connect and frame — `frame-src` is otherwise
  none), and `Cross-Origin-Opener-Policy: same-origin-allow-popups` on
  `src/user/*` only (everything else keeps `same-origin`). The
  CSP lists every outside host the pages use: a new CDN, image host, font or
  API called from a page must be added there, or the browser blocks it.

## Open notes

`docs/QUALITY-AND-TOOLS.md` (October 2026): how ZTIMS meets each ISO/IEC
25010:2023 characteristic, the gaps and the tools that would close them, and
which outside tools to switch (now: serve Leaflet and the fonts from the
site; before real use: email service, map tiles, routing servers, paid plans).
Nothing in it is built yet; read it before working on quality, tooling or a
framework change.

`docs/ideas/VISITOR-ORIGINS.md` (October 2026, held by the user): counting each
group's countries and male / female when it arrives (at Let them in) so
Statistics can suggest a month's visitor report. Its guide-report half no
longer applies (no guides). Not built; it needs the user's yes to change
"Nothing from purchases", and the
user noted weak signal at many places makes counting at the entrance hard
(see the note's "Weak signal").

## Duplicated facts (keep both sides in step by hand)

- **Zamboanguita bounding box**: `ZAMBOANGUITA_BOUNDS` in
  `Zamboanguita-project/src/shared/spot-form.js` and
  `ZAMBOANGUITA_SEARCH_BOX` in `zamboanguita-backend/server.js`. Deliberately
  a coarse envelope, wider than the municipality — used only to reject
  wildly-wrong pins and to bias search ranking, not as proof a pin is inside
  the municipality.
- **Barangay list**: `BARANGAYS` in `spot-form.js`, mirrored in the chips/count
  on `src/history.html`. The dropdown
  only accepts a name in this list, and reverse-geocoding is matched against
  it — a missing barangay makes auto-detection silently fail for listings in it.
- **Opening-days reader**: `zamboanguita-backend/open-days.js` (decides what is
  sold) and `Zamboanguita-project/src/shared/open-days.js` (the forms). Checked
  by `npm run check` in the frontend.
- **The tile pattern**: `Zamboanguita-project/public/tiles.svg` (the portals'
  header) is now its only copy; the visitor footer and Home no longer draw it.
- **Photo hosts**: `PHOTO_SOURCES` in `server.js` and the CSP's `img-src` in
  `vercel.json`. A host only in the first is saved but never shown.
- **Password minimum (10)**: `MIN_PASSWORD_LENGTH` in
  `zamboanguita-backend/passwords.js`, and the password forms' `minlength` and
  messages (Settings, manager Settings, staff sign-in,
  `user/reset_password.html`, issue-password dialogs).

## Standing constraints

Decisions already made on purpose — don't reintroduce what they rule out:

- Room-date validation wording (18 November 2026): `STAY_ROOM_OUTSIDE` tells the
  manager "The selected room is not available for all the assigned stay dates.
  Check the stay dates and the room’s availability period." This is wording only;
  room availability/stay-date rules and status 400 remain unchanged.

- Attraction group register (18 November 2026, owner chose each arriving group):
  `attraction_visit_groups` is the editable source for new dates. Its trigger
  maintains `attraction_daily_counts` with `group_managed=true`; report readers
  continue to use daily counts, not a second sum of groups. Never add groups to
  a positive historical daily total. Previously confirmed zero can become a
  positive group date. Voiding the last active group leaves the date MISSING
  (`group_zero_confirmed=false`); only explicit zero confirmation counts it as 0.
  Required residence and sex data remain separate observations: do not infer or
  fill sex-by-residence cells in official templates. No personal names/contacts
  are collected for group records. Date corrections use Void + a new record.
  Reasons/revisions, fixed identity/date, immutable audit, daily 100,000 limit,
  office closures, reporting start, period locks and shared advisory locks apply
  in API and database. New tables have RLS and no public/anon/authenticated grants;
  the API owns account/assignment checks. Officer and manager cannot record groups.
  Additive/re-runnable block is at schema.sql's end; never apply to live ahead of
  main. `GET /api/attraction-visits/group-recording` advertises readiness; until
  installed, existing daily recording/reporting remain usable. Group routes are
  GET/POST `/api/attraction-visits/:spotId/groups`, PUT `…/groups/:id`, and POST
  `…/groups/:id/void`. Lists accept month, date, status and page (50 entries).
  Shared dialogs accept optional `beforeClose`; existing callers are unchanged.

- Manager Guest Records and Reports (17 November 2026): one sidebar entry and
  one page heading at `resort/resort_register.html`. The workspace still contains
  Guest Register and Tourist Influx Report sections; preserve official DAE-1A /
  DAE-1B labels and all submission/version/year actions. Desktop shows both panes;
  mobile Records/Reports buttons switch in place without reloading or discarding
  edits, with shared enterprise/month. `?view=report` opens the report pane.
  `resort_statistics.html` is a compatibility redirect preserving query/hash and
  defaulting to the report view, not another navigation entry. Enterprise's quick
  actions link once to the combined page. This is manager-only navigation work;
  officer and Support Staff labels/routes, data, schema and Home are unchanged.

- Support Staff daily visitor records (17 November 2026): residence and sex
  breakdowns are required for every positive total. All four residence counts
  and both sex counts must be entered explicitly (0 where none); each group must
  sum exactly to the total. Enforced in the form and `attraction-engine.parseCount`;
  the server derives completeness flags. Confirmed zero dates need no breakdown,
  including bulk zero confirmation. New month submissions/resubmissions reject
  any incomplete positive daily breakdown. Preserve old unknown fields, submitted
  snapshots and finalized reports; never backfill them with invented zeroes.
  Corrections retain the existing reopen/version workflow. No schema change.

- Optional enterprise bookings (17 November 2026): each accommodation's Enterprise
  page has one "Accept bookings through ZTIMS" switch using the existing
  `enterprise_booking_settings.accepts_bookings`. Rooms settings link to it;
  they do not expose a second switch. Off stops new requests without cancelling,
  refunding or deleting existing records. Guest Register, Rooms, monthly reporting
  and visitor analytics remain usable. Hide Bookings/Payments only when off AND
  there is no booking history; otherwise retain Existing bookings/Booking payments.
  Do not hide history after the last active reservation ends. Enabling cannot lift
  the Tourism Office pause and requires onsite payment instructions when applicable.
  Toggle writes and new booking requests use the inventory advisory lock; requests
  recheck the flag inside that lock. Rooms settings saves without an explicit
  `acceptsBookings` preserve the current flag.
- Manager Payments (`resort/resort_payments.html`) is an enterprise-owned register,
  not a wallet, payout service or officer revenue report. Show actual recorded
  onsite receipts separately from simulated online transactions. Totals are net of
  recorded refunds for receipts in the selected received month; they are not a
  cash-flow ledger of the month refunds occurred. Balances show confirmed,
  checked-in and completed stays arriving that month, using all net payments
  including demonstration payments, explicitly labelled. Existing booking payment,
  refund and review eligibility rules remain unchanged. No schema update required.
  `GET /api/bookings/manage/:spotId/access`, `PATCH .../enabled` (boolean enabled),
  and `GET .../payment-records?month=YYYY-MM&page=1` are manager-only and validate
  selected-enterprise ownership. The register pages 50 receipts and displays up to
  100 outstanding balances; further bookings remain reachable in Bookings.

- No API key (ORS, Cloudinary secret, etc.) ever reaches frontend source; all
  third-party calls needing a key are server-side.
- A visitor's GPS coordinate is used for a directions request and discarded,
  never stored. A manager's own position becomes a listing's coordinates only
  when they explicitly press Confirm in the location picker.
- Authorization is enforced backend-side only. Hiding a button client-side is
  never treated as a control.
- Online only. The site needs a connection: nothing works offline (no service
  worker, no saved routes), as the manuscript's Limitations say. Don't add offline features.
- Visitor accounts (9 November 2026, the panelist's request; this reverses
  the old "no `tourist` role, no tourist accounts" rule): visitors sign in
  (email and password, or Google) with role `tourist`, and signing in is
  required to book rooms — there is no guest buying. Their
  tokens never open a staff route and staff tokens never a visitor route. The
  account stays until the visitor deletes it. Reviews only after a completed stay, one per place; the officer may hide or unhide one, always
  with a reason; no manager replies; ratings and counts only. Bookings open only in the account that holds them:
  no public search by code and email (9 November 2026). See "Visitor accounts".
- Feedback / Reviews separation (owner's correction, 14 November 2026): officer
  Feedback contains private office-managed attraction/general messages only.
  Managers read reviews in their own portal, per selected owned accommodation.
  No private enterprise inbox, manager moderation or replies. Reviews require
  a completed stay; existing officer-only moderation APIs and history remain.
  Message context does not prove a visit.
- Support Staff (9 November 2026, the user's decisions): one office-run,
  counting attraction each, one active account per attraction; Guest
  Register, monthly report and listing details except category and prices;
  no money, closed dates, taking down, Finalize / Reopen, other
  places, accounts, settings, feedback or deletes; created and deactivated by
  the officer with the officer's password, never deleted. See "Support Staff".
- Attraction visits (stages 4 and 5; group entry added 18 November): group
  records feed one daily total per attraction and date, kept
  apart from accommodation arrivals everywhere; unknown is never zero; sex by
  residence is never invented; the officer never records. See "Attraction
  visitor reporting".
- No Guest Register for the officer (10 November 2026, the user's decision):
  Support Staff keep office attractions' daily records and submit their monthly
  reports; the officer only reads and Finalizes / Reopens (the backup entry is
  retired, D5). An office place counts visitors only while it has
  (or waits for) Support Staff; office places to stay never count; places that
  need no counting have Count visitors here off.
- Online payment exists only as a
  **demonstration in Xendit's test mode** (see "Online payments" above): a
  live key is refused, every online record is `is_demo`, and entrance fees are paid onsite at attractions. Collecting real fees would need a
  municipal ordinance, the Municipal Treasurer, a merchant account in the
  municipality's name and COA-compliant official receipts — don't switch it to
  live keys. (Saved at the user's request, October 2026, as a known limit to
  state in the manuscript.)
- No tour guide feature (October 2026, the user's decision): no Tourist Guide
  role or accounts, no guide portal, no guide bookings, no "requires a tourist
  guide" on a listing; the guide tables were deleted (see "No tour guides").
  Don't add any of it back unless the user asks.
- "Enterprise", never "establishment", in every page, message, email and
  document (October 2026, the panel's wording): Enterprise Manager, private
  enterprise. Code and database names keep the old word on purpose
  (`establishment_managers`, `establishmentName`, `/api/establishment-managers`,
  the `establishment_manager` role in tokens): renaming them would break saved
  sign-ins and the live data for no visible gain.
- Room booking (8 November 2026, the user's decisions): the resort confirms by
  hand (the email's Review request button only opens it); unanswered requests
  expire after the resort's response hours, with a reminder halfway; payment
  stays outside ZTIMS except the test-mode online option below; the server computes every price and a booking keeps its
  rates; the officer sees counts and can pause, never money; a guest pays at
  the property or, where the resort allows it, online after it confirms (13
  November 2026; Xendit test mode only, all `is_demo`); a booking is not
  a count (only the Guest Register entry saved at check-in is); the guest signs
  in to a visitor account to book (since 9 November); no SMS, no seasonal rates
  in version 1; booking history is never deleted. Since 14 November, unused
  numbered rooms and empty types can be deleted after confirmation; protected
  history and finalized reporting cannot be removed.
- `docs/MANUSCRIPT-NOTES.md` lists what the manuscript must say after each
  system change; add to it in the same commit as a change the manuscript
  describes.
- Tourism records (spots/listings) are never hard-deleted, only marked
  inactive. Statistics reports likewise: voided, never deleted.
- Accommodation reporting (11 November 2026, the user's approval of the
  stage-1 mockup; built 12 November): one stay register per private place to
  stay. Monthly and annual reports and FORM A are worked out from it, never
  typed. Submitted versions are never changed. The officer finalizes and
  reopens with a reason and never edits stays or rooms. A finalized month
  refuses every direct and indirect change. Bookings are never
  arrivals. Exports keep the DOT templates' layout with ZTIMS's own formulas,
  never a formula from typed text, and no personal details.
- Analytics (12 November 2026): read only, from the
  authoritative versions and daily counts; accommodation arrivals, attraction
  visits and reservations always separate; missing never 0; official means
  finalized; no percentages beyond the DAE rates, no money, no unique tourists;
  role scope from the account. Interpretations are written by the page from the
  figures, never typed (26 November 2026). See "Analytics".
- Tourist Influx Report (16 November 2026, the user's decision): every report
  page, menu item and Excel file is called the Tourist Influx Report (DOT form
  code beside it); the municipal report is FORM A; Form A4, its Excel, the
  Arrivals Report tab and the 2025 paper totals are gone (deleted, the one
  exception to "reports are never deleted"); the officer's accommodation side is
  FORM A and its Tracker only. Don't bring Form A4 back unless the user asks.
- Tourism statistics hold counts and totals only — no revenue and no
  percentages — except the rates and shares the DAE-1A, DAE-1B and FORM A
  templates require for places to stay (see "Accommodation reporting").
- Staff invitations (14 November 2026, the user's decision): new staff
  accounts default to an emailed, single-use, 72-hour invitation link (hash
  only stored) so nobody else knows the person's password; "Set a password
  now" stays as the alternative. See "Staff invitations".
- Security decisions (October 2026): passwords follow `passwords.js` (length
  and guessability, no forced symbols, no expiry); a password someone else
  chose is always replaced at first sign-in; risky officer actions re-ask the
  officer's password; officer pages sign out after 30 idle minutes; left out by
  the user's decision: a per-account lockout after wrong sign-ins, cutting off
  a suspended manager's open session at once (it runs to
  its 2-hour expiry; officers are cut off at once), and an officer activity
  log; two-step sign-in is not built yet. Pages never load anything from a host the CSP doesn't list.
- No staff sign-in link on the visitor pages (26 November 2026, the panel's
  request, the second time: first the header button moved to the footer, then the
  footer link removed). Staff and managers reach `staff_login.html` by its web
  address only. Don't add the link back.
- The Home page, the visitor pages' header and their footer follow the user's
  UX Pilot design (October 2026): rounded corners, soft shadows, an italic
  serif accent (Fraunces, Home only) and teal (`--hm-teal`) as a third accent
  for "Free entrance" and the third step, on the visitor pages only — the staff
  portals keep their square, flat look. The hero film (Cloudinary
  `v1793436461/zambo-10_31_2026_4_46_PM`) is darkened toward its words by a
  gradient (`.hm-hero::before`), not by a brightness setting on the film. Keep
  what the design shows only where ZTIMS has the thing: the categories' counts and the office's details
  come from the database, never typed into the page. The Destination, History
  and Staff sign in pages follow the user's UX Pilot designs too (November
  2026), made in UX Pilot from the Framer mock-ups; UX Pilot's own HTML needs a
  paid plan, so they were rebuilt from its preview images.
