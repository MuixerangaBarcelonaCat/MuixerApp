# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository. It is the **single source of truth for agents**: `README.md` is for humans (setup + product overview) and the topic docs live in `docs/` (navigable index: [docs/MAP.md](docs/MAP.md)).

For exact endpoints always read **Swagger** at `/api/docs` — never a hand-maintained list.

## Commands

```bash
# Setup
pnpm install
cp .env.example .env
pnpm run docker:up         # Start PostgreSQL in Docker (required for dev)

# Dev servers
pnpm run dev:up             # Postgres + API + dashboard + PWA, waits until ready (pnpm run dev:down to stop)
nx serve api --no-watch    # http://localhost:3000/api  |  Swagger: /api/docs  (watch mode restart-loops; restart by hand after API edits)
nx serve dashboard          # http://localhost:4200  (proxied to API via proxy.conf.json)
nx serve pwa                # Members PWA

# Tests
nx test api                # Jest — backend unit tests
nx test dashboard          # Vitest — dashboard unit tests
nx test pwa                # Vitest — PWA unit tests
nx test api --testFile=apps/api/src/modules/person/person.service.spec.ts   # single file
nx run api:test-integration  # Jest — integration tests against real Postgres (testcontainers)
pnpm run ci:local          # lint + test + build (all; e2e projects are linted, not run)

# Lint / build / dead code
nx lint api | nx lint dashboard | nx lint pwa
nx build api | nx build dashboard | nx build pwa
pnpm run lint:dead         # knip: files, exports and deps with no consumers

# Database — migrations (synchronize: false; auto-run in dev via migrationsRun)
nx run api:migration-run | api:migration-generate | api:migration-revert
nx run api:reset-figure-data         # Dev reset: wipe instances/nodes/assignments

# Docker
pnpm run docker:down | docker:clean | docker:psql
pnpm run docker:pre:up | docker:prod:up   # Pre-production / production stacks
```

## Domain

**MuixerApp** manages *colles muixerangueres*: people, attendance to rehearsals/performances, and the design and staffing of **figures** (human constructions).

**Roles:** `ADMIN` (≡ TECHNICAL until multi-tenant exists) · `TECHNICAL` (full Dashboard + PWA access) · `MEMBER` (PWA: self-service attendance + read-only views).

**Flow:** Persons → Seasons → Events → Attendance. Per event: Segments → Figures (instances) → Assignment of persons to nodes → Fullscreen projection.

## Architecture

### Monorepo layout

```
apps/api/          → NestJS 11 REST API (port 3000, prefix /api)
apps/dashboard/    → Angular 21 SPA admin (port 4200)
apps/pwa/          → Angular 21 PWA for members
apps/*-e2e/        → Playwright (e2e + responsive audit suite)
libs/shared/       → Shared enums, constants, interfaces — import via @muixer/shared
libs/pinyes-render/→ Shared figure rendering (Konva canvas, tronc panels, projection) — import via
                     @muixer/pinyes-render; consumed by both apps/dashboard and apps/pwa. The
                     render-settings token alone is @muixer/pinyes-render/settings (no Konva:
                     safe for app.config / root services)
docs/              → Topic documentation (see docs/MAP.md)
.cursor/rules/     → Agent coding rules (important patterns)
.agents/skills/    → Stack-specific agent skills
```

**Stack:** NestJS 11 · TypeORM 0.3 · PostgreSQL 15+ · Passport/JWT · Swagger · Angular 21 (standalone, OnPush, Signals) · DaisyUI v4 + Tailwind v3.4 · Konva 10 (imperative) · Lucide · Angular CDK · Nx 22 · pnpm · Node 22 · Docker Compose (dev/pre/prod) · GitHub Actions.

### Backend (`apps/api/src`)

Global guards registered in `app.module.ts`: `JwtAuthGuard` (all routes by default) + `RolesGuard`. Mark public endpoints with `@Public()`, role-restricted ones with `@Roles()`. Rate limiting is enforced at the Caddy reverse proxy (see `apps/dashboard/Caddyfile`), keyed by client IP (`Cf-Connecting-Ip`, trusted only from the pinned Cloudflare ranges): `/api/auth*` 60 req/min per IP (except `refresh`/`me`/`logout*`, which run on every app boot), `/api/*` 600 req/min per IP on the dashboard host and 1800 on the PWA host; on the PWA host the segment revision poll (`/api/me/events/*/segments/*/revision`) has its own 3000 req/min zone and doesn't count toward the 1800.

Modules under `src/modules/`:

| Module | Content |
|--------|---------|
| `auth` | JWT (15min) + httpOnly refresh token (7d), Passport, token rotation, invite accept, bootstrap |
| `user` | admin/member accounts (`users`), roles, invite provisioning; OneToOne `Person`. ADMIN-only device admin: `GET /users/devices-summary` (per account: open sessions = usable refresh-token families, active push devices, last access, last push, invite PENDING/EXPIRED), `users/:id/sessions` (list/revoke one/revoke all — the 15-min access token is not cut) and `users/:id/push-subscriptions` (list/remove/test); all audited |
| `person` | CRUD + soft delete via `isActive` boolean; the legacy sync skips inactive persons (never reactivates, updates or duplicates them). ADMIN-only permanent delete `DELETE /persons/:id/permanent` (+ `GET /persons/:id/deletion-check`): 409 while the person has node assignments, any attendance row, a linked user or mentees (rule `personDeletionBlockerReasons` in `@muixer/shared`); tags and delegations cascade; audited as `PERSON_DELETED`. `isXicalla` is derived on read, never stored: a `@VirtualColumn` over `xicallaSql()` (by age vs the colla `majorityAge` when `birthDate` is set, else the `isXicallaManual` column); write `isXicallaManual`, re-read after a save, TS mirror `deriveIsXicalla` — see [docs/DATA_MODEL.md](docs/DATA_MODEL.md) invariant 14. `GET /persons/shirt-candidates`: active, non-provisional persons with `shirtDate` null plus their `ASSISTIT` counts per type (all seasons, `countsForStatistics` events only), eligible first then closest, ties broken by most recent attendance (`lastAttendedDate`) then alias — requirements from the colla settings (`shirtRequirements`, default 2 actuacions + 6 assajos), rule `shirtProgress` / `shirtCandidateComparator` in `@muixer/shared`. The camisa is awarded through the regular `PATCH /persons/:id { shirtDate }`; the legacy sync only writes `shirtDate` when legacy has one (never clears it) |
| `person-delegate` | delegation: attendance on behalf of others (`managedBy` / `mentor`) |
| `season` · `event` | seasons, events and attendance. An event's season is derived from its date, not stored; see [docs/DATA_MODEL.md](docs/DATA_MODEL.md) invariant 12. Attendance is a status of (person, event): **no row ≡ `PENDENT`**, single write endpoint `PUT /events/:id/attendance/:personId` (no create/delete); a person created after the event day with no answer resolves to the derived `NO_REGISTRAT` (never stored, left out of event lists/counts, PWA shows it as Pendent); `attendanceSummary.pending`/`total` are computed on read — see [docs/DATA_MODEL.md](docs/DATA_MODEL.md) invariant 11. `AttendanceSweepService` (cron `EVERY_DAY_AT_3AM`): for every `ACTUACIO` dated today, flips `ANIRE` → `ASSISTIT` (performances have no arrival tablet), unless the colla setting `autoCheckInPerformances` is off; never touches `ASSAIG`/`PENDENT`/`NO_VAIG`/`respondedAt`, idempotent |
| `figure` | `FigureTemplate`, `FigureNode`, `Rengla` |
| `composition` | `Composition` + `CompositionEntry` |
| `event-segment` | `EventSegment`, `FigureInstance`, `InstanceNode`, distribution, `ProjectionService`. Live freshness is polling, not SSE: Postgres triggers (migration `AddRevisionCounters`) maintain `event_segments.revision` (nodes/assignments), `event_segments.structureRevision` (figures) and `events.attendanceRevision`; `GET /events/:eventId/segments/:segmentId/revision` (staff, `StaffSegmentRevision`; `?editing=1` registers the caller in the in-memory `SegmentPresenceService`, 30 s window, and `editors` lists the others). `ProjectionService` caches the projection body per segment by stamp `revision:structureRevision:attendanceRevision` (TTL 60 s, max 200 entries) — see [docs/DATA_FRESHNESS.md](docs/DATA_FRESHNESS.md) |
| `node-assignment` | assignment logic, lazy snapshot, ad-hoc nodes |
| `tag` | CRUD of person labels; entity maps to the legacy-named `positions` table (M:N with Person via `person_positions`); `category` **is the group** (PINYA/TRONC/XICALLA/ALTRES); person assignment via `POST/DELETE /tags/:id/persons`. `positionTypes` points at figure-node `positionType`s with no FK, no validation and no server-side filtering. The colla's default tag for new persons (`defaultTagId` setting) can't be deleted (409) — see [docs/TAGS.md](docs/TAGS.md) |
| `event-summary` | `GET /events/:id/summary.pdf` (TECHNICAL/ADMIN): printable event summary (header, notes, numbered segments with directors + tronc floors, two flowing columns). Compiled in-process by Typst (`@myriaddreamin/typst-ts-node-compiler`) from `assets/typst/event-summary.typ`; data enters as JSON only; notes rendered by vendored `cmarker` with `raw-typst: false` — see [docs/EVENT_SUMMARY_PDF.md](docs/EVENT_SUMMARY_PDF.md) |
| `me` | member-scoped API consumed by the PWA (own events/attendance, published segments + projection; `GET /me/events/:eventId/segments/:segmentId/revision` → `{ revision }`, 404 if unpublished) |
| `colla-settings` | single-row `colla_settings` table (unique index on a constant): colla name, shirt requirements, shoulder-height baseline, tronc height thresholds, lock days (`assignmentLockDays`), `autoCheckInPerformances`, `defaultTagId`, `majorityAge`, `rehearsalDefaults` (title, `HH:mm` start time, place and place link a new rehearsal starts with in the event form; performances start empty). `GET /colla-settings/public` (`@Public`, name only — PWA login), `GET /colla-settings` (any role), `PATCH /colla-settings` (ADMIN, audited as `COLLA_SETTINGS_UPDATED` with a from/to diff). `CollaSettingsService.get()` is cached (60 s; refreshed on update) and recreates the row with `DEFAULT_COLLA_SETTINGS` if missing; specs use `CollaSettingsStub`. Frontends: a root `CollaSettingsService` per app (defaults until loaded) that provides `PINYES_RENDER_SETTINGS` |
| `legal` | legal documents (terms/privacy) + versioning, consent read/accept |
| `audit` | `AuditLog` entity + service; records sensitive mutations |
| `mail` | `MailService` + provider abstraction; used by `auth` for password reset (invites still don't email — see Authentication) |
| `sync` | SSE strategy pattern for legacy data import; imports no tags at all — only `Person.isXicallaManual` is still derived from the legacy `posicio` field (on create) |
| `push-notification` | Web Push (VAPID) notifications: `PushSubscription` entity, provider abstraction (`console` dev / `web-push` prod via `PUSH_PROVIDER` env), `PushSubscriptionService` (register/unsubscribe/status, max 10/user), `PushNotificationService` (send with target resolution: ALL/EVENT_ATTENDANCE/PERSON, async via `push.requested` event), `PushNotificationCronService` (scheduled news push, stale sub cleanup). Controllers: `me/push-subscriptions` (MEMBER+) + `notifications` (TECHNICAL/ADMIN); an account's devices are managed under `users/:id/push-subscriptions` (ADMIN). Requires `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` env vars. |

**TypeORM conventions:** UUID primary keys · `createdAt`/`updatedAt` always present · soft delete = `isActive: boolean` (not `@DeleteDateColumn`) · enums imported from `@muixer/shared` · table names plural snake_case.

**API response envelope:** list endpoints return `{ data: T[], meta: { total, page, limit } }`. Single resource returns the object directly. Soft deletes return 204.

**Filter/sort DTOs:** always use `@IsIn(SORT_FIELDS)` whitelist — never trust raw `sortBy` in `ORDER BY`. Numeric query params need `@Type(() => Number)`.

**Migrations:** `apps/api/src/migrations/`, `synchronize: false`, auto-run in dev. No seed script — data enters via the `sync` module.

### Frontend dashboard (`apps/dashboard/src/app`)

All components are standalone + `OnPush` + Signals. No NgRx. No `@Input()`/`@Output()` — use `input()` / `output()`.

Routes (all behind `authGuard` + `rolesGuard(TECHNICAL, ADMIN)`):

- `/home` · `/persons` (+ `/persons/camises` → `ShirtCandidatesComponent`: who is pending their camisa, award it with a date; non-eligible persons can still get it, with a warning) · `/rehearsals`, `/performances` (events feature: list + sync)
- `/events/:id` → `EventDetailComponent`, `/events/:id/confirmation` → `AttendanceConfirmationComponent`
- `/pinyes` → Pinyes module (see below) · `/sync` → legacy sync SSE UI
- `/config` → `ConfigComponent`, with `/config/users` (+ `/config/users/devices` → `UserDevicesListComponent`, ADMIN only: «Dispositius i sessions», row click opens `app-user-devices-modal`; also linked from `/communication`, and the old `/communication/notifications/devices` redirects here), `/config/tags` (inclou l'assistent d'etiquetatge de persones), `/config/seasons`, `/config/legal` (ADMIN only), `/config/colla` → `CollaSettingsComponent` (ADMIN only)
- `/design-system` → live token/component reference (ADMIN only, see below)

**Shared components** (`shared/components/`): `data/` (page-header, data-table, filter-bar, active-filters, column-toggle, pagination, stat-card) · `forms/` (emoji-picker, person-search-input) · `layout/` (header, tab-nav, user-chip). Compose list pages with these — never build raw table/pagination HTML. Buttons/badges/cards/inputs/modals/toasts/empty-states come from `@muixer/ui` (`lib-button`/`lib-badge`/`lib-card`/`lib-input`/`lib-modal`/`lib-toast-container`/`lib-empty-state`) — see **Design system** below before adding a new one of these by hand. Rich text is `lib-markdown-editor`, imported from `@muixer/ui/markdown-editor` (**not** the barrel) and always behind an `@defer` — it carries Tiptap; rendering stored markdown for display is `lib-markdown-view` (or `MarkdownService`) from `@muixer/ui/markdown`, behind an `@defer` on screens that load with the app.

`app-data-table` has a **responsive card mode** below `lg` (`matchMedia`); flag the title column with `primary: true` in its `ColumnDef`.

**Styling:** DaisyUI v4 + Tailwind CSS v3. No `@angular/material`, no `.scss` unless animations are needed, no `@apply`. Dynamic Tailwind classes must use static maps (not template literals). Theme generated via `generateCollaTheme(shirtHex, sashSpec)` in `libs/ui/src/lib/tokens/theme.ts`.

**Design system:** tokens (color/typography/radius/shadow/motion/z-index) and the shared `libs/ui` component library are documented in [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md), with a live, real-content reference at `/design-system` (ADMIN only). Reach for `libs/ui` to create any button/badge/card/input/modal/toast/empty-state, use the library components and not the DaisyUI classes. **Any new or touched UI must apply the design system**: use design tokens (never a raw hex code or an arbitrary Tailwind value) and use a `@muixer/ui` component whenever one fits, rather than hand-rolling raw DaisyUI/Tailwind markup — this applies everywhere in the codebase. Domain icons come from `DOMAIN_ICONS` in `@muixer/ui` (Lucide); emojis only ever stand for observations. The figure canvas draws with `buildCanvasTheme()` and node colors resolve through `resolveNodeTones()` (`@muixer/pinyes-render`): a node's stored `color` is `null` unless the user customized it.

**Dark mode:** light/dark themes per colla, chosen per device with `lib-theme-picker` (default «Sistema», follows the OS; stored in `localStorage`, applied before boot by an inline script in `index.html`). Figure rendering (canvas, tronc panels, projection) follows the page theme: `buildCanvasTheme(mode)` has a dark look of its own, read through `injectCanvasTheme()`. Projection HUDs are pinned dark with `libThemeScope` — never `bg-white`/`text-black`, use tokens inside the scope. See [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) «Theming / dark mode».

**Canvas:** Konva 10.x used imperatively — not `ng2-konva` (incompatible with Angular 20+).

**User manual:** any user-visible change to a dashboard screen, tab, button or flow must update the matching page of `docs/manual/` in the same PR — see [User manual](#user-manual).

### Members PWA (`apps/pwa`)

Angular 21 + Service Worker (offline cache + Web Push via `PushSubscriptionService`), signals + `rxResource`.

**Routes:** `login` (alreadyAuthGuard) · `AppShell` behind `authGuard` + `rolesGuard(MEMBER, TECHNICAL, ADMIN)`: `home`, `events`, `events/:id`, `events/:eventId/segments/:segmentId` (segment projection, lazy), `profile` (placeholder).

**Features:** login, home (next rehearsal/performance), event agenda, event detail (with a **Segments** list for published segments — titles auto-derived the same way as the Dashboard, via `computeSegmentDisplayName` in `@muixer/shared`, plus a muted "on sou" one-line summary per segment via `formatOwnPositionSummary`, e.g. «Vent (C1) a Roscana»), **segment projection** (`SegmentProjectionComponent`: fetches via `/me/events/:eventId/segments/:segmentId/projection`, renders `<lib-pinya-projection>` full-bleed with a back/prev/next HUD, passing `highlightPersonId` (the caller's own `Person.id`) so `PinyaProjectionComponent` can show the "you are here" ring/chevron overlay (`OwnPositionMarkerComponent`) and sentence banner (`OwnPositionBannerComponent`, both in `@muixer/pinyes-render`) and fly the camera to the caller's placement on arrival or on tap — inert (`null`) for the Dashboard's own use of the same component; `LayoutService.isFullscreen` hides the bottom tab bar and shell chrome while it's open; on the event day only, it polls the member revision endpoint every `PWA_REVISION_POLL_MS` (30 s) + up to `PWA_REVISION_JITTER_MS` (5 s) via `createRevisionPoller` and reloads silently with `ngsw-bypass` when it changes; the event detail refreshes on returning to the tab), and **attendance confirmation** (`AttendanceButton`: Vaig/No vaig → ANIRE/NO_VAIG; `ASSISTIT` replaces the Vaig/No vaig selector with a read-only "He assistit" badge). `no-person-banner` for accounts with no linked Person. TECHNICAL/ADMIN accounts also see a **Passa llista** link after their own attendance buttons on the event detail screen, shown only on the day of the event (mark any attendee's attendance via the same staff `/events/:id/attendance*` endpoints the Dashboard uses).

**User manual:** PWA changes visible to members are documented in `docs/manual/19-pwa.md` (plus the page of any other route you touch) in the same PR — see [User manual](#user-manual).

**Design system:** shares the same token/component library (`@muixer/ui`) as the dashboard — see [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md); the dashboard's `/design-system` route is the canonical live reference for both apps. New or touched PWA UI should apply design-system tokens and reach for a `@muixer/ui` component whenever one fits, the same rule as the dashboard — don't hand-roll a raw button/card/modal when a shared primitive already covers it. Dark mode works the same as in the dashboard; the PWA's picker is in Configuració → Aparença.

Member-scoped data comes from the `me` API module (`@Roles(MEMBER, TECHNICAL, ADMIN)`): `GET /me/events` (filters `type`/`timeFilter`/`limit`, returns `MeEvent` with caller's own `myAttendance`), `GET /me/events/:id` (`MeEventDetail`), `PUT /me/events/:id/attendance` (upsert own attendance, person derived from JWT — no `personId` in the body), `GET /me/events/:eventId/segments` (published segments only, `MeSegment[]` incl. `instances` for title derivation and `myPlacements` — the caller's own `nodeLabel`/`cordon`/`figureName`/`figureMode` per placement; person derived from the JWT by default, optional `personId` query param for TECHNICAL/ADMIN (unrestricted) or MEMBER (restricted to managed persons)), `GET /me/events/:eventId/segments/:segmentId/projection` (`ProjectionData`, 404s for an unpublished segment). Auth still uses `/auth/me`. Types live in `libs/shared/src/interfaces/me/`. The `me` module reuses `SeasonService`/`AttendanceService`/`EventSegmentService`/`ProjectionService` (the latter's `onlyPublished` option scopes both the segment lookup and prev/next navigation); never exposes the admin `/events` CRUD to members.

## Pinyes module — key domain concepts

Full detail (endpoints, frontend architecture, error handling, guide for new work): [docs/PINYES_MODULE.md](docs/PINYES_MODULE.md).

| Concept | Description |
|---------|-------------|
| FigureTemplate / FigureNode | Reusable blueprint + nodes (PINYA, TRONC, BASE, directions, DECORATION) |
| Stands-on (`standsOnNodeIds`) | TRONC only: the BASE/TRONC nodes on floor `z - 1` this person stands on. `uuid[]`, rule in `@muixer/shared` `tronc-support.util`, remapped on snapshot/duplicate/save-from-instance. Consumed by `analyzeTroncHeights` (`@muixer/shared` `tronc-height.util`): cumulative heights + floor/uneven-support warnings in the Troncs tab, thresholds from the colla settings (`troncHeightThresholds`, read via `injectPinyesRenderSettings()`) — see [docs/PINYES_MODULE.md](docs/PINYES_MODULE.md) «Estructura del tronc» / «Alçades acumulades» |
| Rengla | Radial sequence of pinya nodes per cordó |
| Composition / CompositionEntry | Reusable multi-figure composition |
| FigureInstance | A template/composition placed in a segment; lightweight until 1st assignment |
| InstanceNode | Immutable copy of a FigureNode (lazy snapshot); may be `isAdHoc` |
| NodeAssignment | Person → InstanceNode, **never** to FigureNode |
| EventSegment | Time block of an event |

**Instance lifecycle:** pre-snapshot (`snapshotted: false`, canvas reads live `FigureNode`s) → first assignment snapshots all `FigureNode`s into `InstanceNode`s in a transaction (`snapshotted = true`; later template edits no longer affect the instance) → post-snapshot, canvas + assignments read `InstanceNode`s only. Cordon selector / ad-hoc nodes mutate the instance (reversible via reset). Deletion cascades instance → InstanceNodes + NodeAssignments.

**Invariants:**
1. `NodeAssignment` always points to an `InstanceNode`, never a `FigureNode`.
2. Once `snapshotted`, `InstanceNode`s are unaffected by template changes.
3. `FigureInstance` has either `figureTemplate` **or** `composition` (XOR).
4. `NodeAssignment` uniqueness is per node only (`[figureInstance, instanceNode]`) — a person may legally hold ≥2 assignments in the same segment/instance; duplicates surface as soft conflicts (`TRONC_TRONC` / `TRONC_PINYA` / `PINYA_PINYA`, `classifyPlacementKind` in `@muixer/shared`), never rejected.
5. TRONC/BASE: `x`/`width` in relative units; PINYA: pixels.

**Key components:** `TemplateEditorComponent` — tabs Pinya / Rengles / Tronc; the Tronc tab takes the whole view: `TroncViewComponent` (`editor` mode) on the left, `TroncSupportEditorComponent` (drag-to-connect stands-on links) on the right; both lay floors out with `tronc-layout.util` in `@muixer/pinyes-render`. `SegmentWorkspaceComponent` — unified per-segment workspace: 5 tabs (Pinyes, Troncs, Distribució, Nodes extra, Previsualitza) backed by `SegmentWorkspaceStateService` (per-instance), composing the root `AssignmentStateService`. The Pinyes and Troncs tabs share a **display mode** (Posició/Alçada/Assistència/Gènere: `ws.displayMode`, keys 1–4, always Posició on phones via `LayoutService.isPhone`) that recolors staffed nodes through `displayModeOverrides()` (`@muixer/pinyes-render`) and is explained by `DisplayModeKeyComponent`; gender travels only in the staff `available-persons` roster, never in `AssignmentDetail` (members' projection) — see [docs/PINYES_MODULE.md](docs/PINYES_MODULE.md) «Modes de visualització». Previsualitza embeds `ProjectionViewComponent` (`[embedded]="true"`) — no separate distribution route. **Live sync:** the workspace polls the staff revision endpoint every `DASHBOARD_REVISION_POLL_MS` (3 s) while the tab is visible (`createRevisionPoller` in `@muixer/shared`); `SegmentWorkspaceStateService.applyRemoteRevision` reloads what changed, pauses while an own mutation is in flight, applies nothing on the Distribució/Nodes tabs, the projection view reloads silently, and a «X està editant este segment» badge shows other editors — see [docs/PINYES_MODULE.md](docs/PINYES_MODULE.md) «Sincronització en viu». `FigureCanvasComponent` Konva modes: `editor` | `segment-assignment` | `readonly` | `composition`. Every node, on the canvas and in the tronc panel, draws through one pipeline: `resolveNodeAppearance()` → `nodeDrawPlan()` → a Konva painter or the SVG `app-node-drawing` — see [docs/PINYES_MODULE.md](docs/PINYES_MODULE.md) «Dibuix dels nodes». `placeFigures` (`utils/figure-placement.util.ts`) is a deterministic space-optimizing layout packing figures into rows.

**Routes:**
```
/pinyes                                                     → TemplateListComponent
/pinyes/templates/new|:id/edit                              → TemplateEditorComponent (canDeactivate)
/pinyes/compositions/new|:id/edit                           → CompositionEditorComponent
/pinyes/events/:eventId/segments/:segmentId/assign[/:id]    → SegmentWorkspaceComponent (:id preselects)
/pinyes/events/:eventId/segments/:segmentId/project[/:id]   → ProjectionViewComponent (:id filters)
```

## Data model

Source of truth: `apps/api/src/modules/database/entities.ts`. Full entity/field table + relations: [docs/DATA_MODEL.md](docs/DATA_MODEL.md) (regenerate with `pnpm run docs:model`).

Core entities: User, Person, PersonDelegate, Tag, Season, Event, Attendance, RefreshToken, FigureTemplate, FigureNode, Rengla, Composition, CompositionEntry, EventSegment, FigureInstance, InstanceNode, NodeAssignment, LegalDocument, AuditLog, CollaSettings.

**Enums (`@muixer/shared`):** `UserRole` · `AttendanceStatus` (PENDENT/ANIRE/NO_VAIG/ASSISTIT) · `AvailabilityStatus` · `OnboardingStatus` · `EventType` (ASSAIG/ACTUACIO) · `FigureMode` (COMPLETA/PEU/REMAT/NETA) · `FigureZone` · `NodeShape` · `TagCategory` (PINYA/TRONC/XICALLA/ALTRES) · `Gender` · `ClientType` (dashboard/pwa) · `SegmentMoveConflictResolution`.

## Authentication

Login (email+password) → 15min JWT access token (in memory/signal) + 7d refresh token (httpOnly cookie with rotation and reuse detection). On 401 the interceptor refreshes and retries. `logout` revokes the token, `logout-all` revokes them all. `/api/auth` is rate-limited at Caddy (60 req/60s per IP). A cron job cleans expired refresh tokens. **Invites do not send email yet** (`user.service` only logs the token) — but `auth.service` does use `MailService` for password reset. Password recovery is email-only: «Heu oblidat la contrasenya?» → `/auth/forgot-password` → emailed `/reset-password` link. An admin-generated recovery link (a technician forwarding a reset link by hand) was built and then removed because it's a bearer token with no identity check — see [docs/AUTH_FLOW.md](docs/AUTH_FLOW.md) §8.1 for the rationale and mitigations before attempting it again.

Frontend: `AuthService` (signals `currentUser`, `isAuthenticated`, `userRole`, `hasLinkedPerson`), `authGuard`, `rolesGuard(...)`, `AuthInterceptor`. Bootstrap silent refresh is gated by the `muixer_has_session` localStorage hint (avoids the console 401 on the login screen).

Detail: [docs/AUTH_FLOW.md](docs/AUTH_FLOW.md) · SSE: [docs/SSE_AUTH.md](docs/SSE_AUTH.md).

## Language conventions

- **Code** (variables, functions, classes, endpoints, DB columns, commits): **English**
- **UI text** (buttons, labels, messages, placeholders): **Catalan**
- **Domain terms:** `Person` (not Casteller), `Membre` (gender-neutral), `Xicalla` (children, not canalla)
- **Style guide**: Read the skill language-rules (`.agents/skills/language-rules/`) before writing any text that may be visible to the user

## Testing conventions

- Backend: Jest, co-located `.spec.ts` files. Integration tests via testcontainers (`nx run api:test-integration`).
- Frontend: Vitest, co-located `.spec.ts` files.
- Coverage thresholds (enforced in CI via `--configuration=ci`): API 75/70/78/76 (statements/branches/functions/lines), dashboard 65/68/60/70.
- Test a single backend file: `nx test api --testFile=<path>`.
- Playwright e2e + responsive audit suite: [docs/AUDIT_SUITE.md](docs/AUDIT_SUITE.md).
- Phases/status → [docs/ROADMAP.md](docs/ROADMAP.md); open technical debt → [docs/DEBT.md](docs/DEBT.md).
- Always read the TDD skill (`.agents/skills/test-driven-development/`) and any other relevant skill before writing code.

## Documentation map

[docs/MAP.md](docs/MAP.md) is an Obsidian vault (open `docs/` as the vault) that indexes every doc with wikilinks and a generated map of the codebase. Check it before a broad architecture question — cheaper than exploring the tree from scratch. No automation keeps it in sync (deliberate): **you are the maintenance mechanism.**

- After adding/removing an API module, a dashboard/PWA feature, or editing a `.entity.ts` file, run `pnpm run docs:map` and `pnpm run docs:model` and include the diff in your commit. These only touch the `<!-- BEGIN:AUTO -->…<!-- END:AUTO -->` sections of `docs/MAP.md` and `docs/DATA_MODEL.md` — never edit inside those markers by hand.
- After creating a new doc under `docs/`, give it YAML frontmatter with a `tags: [domini|infra|qa|hub]`, a `*Veïns: [[...]]*` footer linking its 2–4 closest neighbors, and a row in the relevant table of `docs/MAP.md`.
- After changing user-visible behaviour of the dashboard or the PWA, update `docs/manual/` and its screenshots (see [User manual](#user-manual)). API changes with no visible effect don't need it.
- After resolving an item in [docs/DEBT.md](docs/DEBT.md), delete its row — don't mark it "✅ Resolved". The git log is the history; the doc only tracks what's still open.

## User manual

`docs/manual/` is the end-user manual for technicians (valencià, one page per screen, read the language-rules skill first), bundled into the dashboard at **Configuració → Manual** (`/config/manual`). Design: [docs/superpowers/specs/2026-10-21-manual-us-dashboard-design.md](docs/superpowers/specs/2026-10-21-manual-us-dashboard-design.md).

**Any change to user-visible behaviour of the dashboard or the PWA** (new/changed screen, tab, button, flow or button label) must, in the same PR:
- update the manual page that covers the route — find it with `grep -rl "rutes:.*<route>" docs/manual` (each page starts with a `<!-- rutes: ... -->` comment);
- regenerate the affected screenshots with `pnpm run docs:manual-shots`;
- add the page to `MANUAL_PAGES` when you create one.

Manual pages are exempt from the `docs/` frontmatter/«Veïns» rule (they render in-app).
