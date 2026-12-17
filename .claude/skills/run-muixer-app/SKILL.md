---
name: run-muixer-app
description: Run, start, screenshot and drive MuixerApp (NestJS API + Angular dashboard + members PWA) locally. Use to launch the stack, log in, take screenshots of dashboard/PWA routes, or confirm a change works in the real app.
---

Paths are relative to the repo root. Stack: Postgres (Docker) + API `:3000` + dashboard `:4200` (proxies `/api`) + PWA `:4300`. Driven by `driver.mjs` (Playwright chromium from repo `node_modules`; no `chromium-cli` needed). Verified on macOS.

## Prerequisites
`pnpm install`, `.env` copied from `.env.example` (DB on `localhost:5433`), Docker running, Playwright chromium cached (`npx playwright install chromium` if missing).

## Start
```bash
pnpm run dev:up                 # Postgres + API + dashboard + PWA; waits until ready, logs in tmp/dev-logs/
pnpm run dev:up api dashboard   # only some apps
```
Idempotent: skips apps already listening. Migrations auto-run on API boot. Dev DB already holds synced data.

## Drive + screenshot
```bash
E2E_EMAIL=... E2E_PASSWORD=... node .claude/skills/run-muixer-app/driver.mjs dashboard /home /persons /pinyes
E2E_EMAIL=... E2E_PASSWORD=... node .claude/skills/run-muixer-app/driver.mjs pwa /home /events
```
Logs in once via UI, navigates client-side, prints final URL + first heading, saves `tmp/run-shots/<app>-<route>.png` (override with `OUT=`). Look at the PNGs. Dev credentials: see the `e2e-dev-credentials` memory; 401 means stale password, ask the user.

## Test
```bash
npx nx test api --testFile=apps/api/src/modules/person/person.service.spec.ts
```
Others: `nx test dashboard|pwa`, `pnpm run ci:local`, Playwright suites in `apps/*-e2e` (see `docs/AUDIT_SUITE.md`).

## Stop
`pnpm run dev:down` (add `--db` via `scripts/dev-down.sh --db` to stop Postgres too).

## Gotchas
- Plain `nx serve api` (watch mode) crash-looped here: Nest restarts every ~1s, port 3000 never opens. Use `--no-watch`.
- `--no-watch` never reloads: after editing API code, kill and restart it. A stale process on :3000 serves old `dist/apps/api/main.js` (check `lsof -nP -iTCP:3000 -sTCP:LISTEN`).
- Access token is memory-only and the refresh cookie is single-use: a page reload (`page.goto`) after login logs you out. The driver navigates via `history.pushState` + `popstate`; do the same in custom scripts.
- Log in once per run, not per route (the refresh cookie is single-use; see above). Rate limits live only in Caddy (pre/prod), so local dev is not throttled.
- `POST /api/auth/login` requires `clientType` (`dashboard`|`pwa`) in the body, else 400.
- Login selectors are `input[type="email"]`/`input[type="password"]` (`formcontrolname` sits on the `<lib-input>` wrapper).
- PWA viewport is 390x844 in the driver; dashboard 1440x900.

## Troubleshooting
- `api 000` / `proxy 500` on `:4200/api/docs`: API not listening; see above.
- `Missing credentials` from driver: export `E2E_EMAIL`/`E2E_PASSWORD`.
