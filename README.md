# MuixerApp

APPsistència 2.0 — Sistema de gestió d'assistència i figures per a Muixerangues.

## Stack Tecnològic

- **Backend**: NestJS + TypeScript + TypeORM + PostgreSQL (Docker local / VPS)
- **Frontend Dashboard**: Angular 21+ (standalone, signals, OnPush) + Tailwind CSS v3 + DaisyUI + Angular CDK
- **PWA**: Angular 21+ per a membres (assistència, events i perfil)
- **Monorepo**: Nx workspace

> **Nota**: Utilitzem Tailwind CSS v3 + DaisyUI v4 per estabilitat i compatibilitat.

## Estructura del Projecte

```
apps/
  api/          → Backend NestJS
  dashboard/    → Dashboard web Angular (admin i tècnics)
  pwa/          → PWA per a membres
  *-e2e/        → Playwright (e2e + auditoria responsive)
libs/
  shared/       → Codi compartit (enums, interfaces, constants)
docs/           → Documentació (índex: docs/MAP.md)
scripts/
  appsistencia_extractor.py  → Extractor de dades legacy (opcional)
  generate-doc-map.mjs       → Regenera el mapa de codi de docs/MAP.md
```

## Documentació


| Document                                                     | Descripció                                            |
| ------------------------------------------------------------ | ----------------------------------------------------- |
| [docs/MAP.md](docs/MAP.md)                                   | **Mapa del projecte: docs + codi** ⭐                  |
| [CLAUDE.md](CLAUDE.md)                                       | Arquitectura, convencions i comandes (font per agents) |
| [docs/ROADMAP.md](docs/ROADMAP.md)                           | Estat de les fases i següent increment                |
| [docs/DEBT.md](docs/DEBT.md)                                 | Deute tècnic i troballes obertes                      |
| [docs/DOCKER_SETUP.md](docs/DOCKER_SETUP.md)                 | Setup ràpid amb Docker                                |
| [docs/DOCKER_ARCHITECTURE.md](docs/DOCKER_ARCHITECTURE.md)   | Arquitectura Docker (dev + pre + producció)           |
| [docs/AUTH_FLOW.md](docs/AUTH_FLOW.md)                       | Flux d'autenticació JWT + Passport                    |
| [docs/DATA_MODEL.md](docs/DATA_MODEL.md)                     | Model de dades i diagrama ER                          |
| [docs/PINYES_MODULE.md](docs/PINYES_MODULE.md)               | Mòdul de figures: domini i arquitectura               |
| [docs/API_APPSISTENCIA.md](docs/API_APPSISTENCIA.md)         | API legacy per a la migració de dades                 |

L'API es documenta a **Swagger** (`/api/docs`), no en fitxers Markdown.


## Arrencada ràpida (primera vegada)

Guia per arrencar el projecte en local amb **base de dades buida**. Les dades (persones, events, temporades…) s'importen després via dashboard (sincronització legacy) o des del CRUD.

### Versions requerides

| Eina | Versió | Comprovar |
| ---- | ------ | --------- |
| **Node.js** | **22.19.0** (veure `.node-version`) | `node -v` |
| **pnpm** | **9.x** (veure `packageManager` al `package.json`) | `pnpm -v` |
| **Docker Desktop** | recent | `docker --version` |

> Rang suportat de Node: `>=22.19.0 <23.0.0`. Si no tens pnpm: `corepack enable && corepack prepare pnpm@9 --activate`

Amb una altra versió de Node, `pnpm` falla amb `ERR_PNPM_UNSUPPORTED_ENGINE`. Per instal·lar la correcta amb [nvm](https://github.com/nvm-sh/nvm):

```bash
nvm install 22.19.0
nvm use 22.19.0      # cal repetir-ho a cada terminal nova si no és la versió per defecte
```

### Migracions de base de dades

| Entorn | Quan s'executen |
| ------ | --------------- |
| **Dev local** (`pnpm run dev:api`) | **Automàticament** en arrencar l'API (`migrationsRun: true` quan `NODE_ENV=development`) |
| **Manual** (si cal) | `pnpm run migration:run` |
| **Pre/Prod (Docker)** | Automàticament abans d'iniciar Node (`scripts/docker-entrypoint.sh`) |

No cal executar migracions a mà en el primer arrencada local: en fer `pnpm run dev:api`, TypeORM crea l'esquema i aplica les migracions pendents.

Per veure l'estat:

```bash
pnpm run migration:show
```

### 1. Clonar i instal·lar

```bash
git clone git@github.com:MuixerangaBarcelonaCat/MuixerApp.git
cd MuixerApp
pnpm install
```

### 2. Configurar `.env`

```bash
cp .env.example .env
```

Canvia com a mínim aquests valors al `.env`:

| Variable | Descripció |
| -------- | ---------- |
| `JWT_SECRET` | Secret aleatori per als access tokens |
| `SETUP_TOKEN` | Token per crear el primer usuari (p.ex. un UUID) |
| `LEGACY_API_USERNAME` / `LEGACY_API_PASSWORD` | Només si vols sincronitzar amb Appsistència legacy |

La `DATABASE_URL` per defecte (`localhost:5433`) ja apunta al PostgreSQL de Docker.

### 3. Arrencar PostgreSQL

```bash
pnpm run dev:db
```

Aixeca PostgreSQL 18 a `localhost:5433`.

> **Si ja tenies el projecte amb PostgreSQL 16**, el volum antic no és compatible amb la versió 18 i s'ha de recrear. `pnpm run docker:clean` **esborra totes les dades locals**: fes-ne abans una còpia si les necessites. Després, torna a executar `pnpm run dev:db`.

**Comprovar:**

```bash
docker ps --filter name=muixer-postgres-dev
docker exec muixer-postgres-dev pg_isready -U muixer -d muixer_dev
# Esperat: accepting connections
```

### 4. Arrencar l'API (aplica migracions)

```bash
pnpm run dev:api
```

- API: [http://localhost:3000/api](http://localhost:3000/api)
- Swagger: [http://localhost:3000/api/docs](http://localhost:3000/api/docs)

**Comprovar** (en una altra terminal):

```bash
curl -s http://localhost:3000/api/health
# Esperat: {"status":"ok"}
```

Al log de l'API hauries de veure les migracions TypeORM executant-se la primera vegada.

### 5. Crear el primer usuari admin

```bash
curl -X POST http://localhost:3000/api/auth/setup/user \
  -H "X-Setup-Token: <el-teu-SETUP_TOKEN-del-.env>" \
  -H "Content-Type: application/json" \
  -d '{"email": "admin@example.com", "password": "canvia-me-123"}'
```

**Comprovar** (login):

```bash
curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "admin@example.com", "password": "canvia-me-123", "clientType": "dashboard"}' \
  | head -c 200
```

Hauries de rebre un JSON amb `accessToken`.

### 6. Arrencar el Dashboard

```bash
pnpm run dev:dashboard
```

- Dashboard: [http://localhost:4200](http://localhost:4200)

Inicia sessió amb les credencials del pas 5.

### 7. Arrencar la PWA (opcional)

```bash
pnpm exec nx serve pwa
```

- PWA: [http://localhost:4300](http://localhost:4300)

Necessita l'API en marxa (pas 4).

### 8. Omplir dades (opcional)

Des del dashboard, secció **Sincronització** (`/sync`), importa persones i events des del legacy. També pots crear temporades manualment des del CRUD.

> Requereix `LEGACY_API_USERNAME` i `LEGACY_API_PASSWORD` al `.env`.

### Arrencar-ho tot d'un cop

Un cop fets els passos 1 i 2, pots arrencar PostgreSQL, API, dashboard i PWA amb una sola comanda, que espera que tot respongui:

```bash
pnpm run dev:up      # logs a tmp/dev-logs/
pnpm run dev:down    # atura API, dashboard i PWA (PostgreSQL continua en marxa)
```

**Veure els logs:** les apps corren en segon pla i cadascuna escriu al seu fitxer de `tmp/dev-logs/`:

```bash
tail -f tmp/dev-logs/*.log      # totes les apps alhora
tail -f tmp/dev-logs/api.log    # només una: api.log, dashboard.log o pwa.log
pnpm run docker:logs            # PostgreSQL
```

`Ctrl+C` tanca la visualització sense aturar cap servei. Cada fitxer se sobreescriu quan `dev:up` torna a arrencar l'app.

La primera vegada, crea també l'usuari del pas 5.

### Scripts `pnpm` per desenvolupament

| Script | Descripció |
| ------ | ---------- |
| `pnpm run dev:up` | Arrencar-ho tot: PostgreSQL, API, dashboard i PWA |
| `pnpm run dev:down` | Aturar API, dashboard i PWA |
| `pnpm run dev:db` | Arrencar PostgreSQL (Docker) |
| `pnpm run dev:api` | Arrencar API sense recàrrega automàtica (+ migracions auto) |
| `pnpm run dev:dashboard` | Arrencar dashboard Angular |
| `pnpm run migration:run` | Aplicar migracions manualment |
| `pnpm run migration:show` | Veure migracions pendents/aplicades |
| `pnpm run docker:down` | Aturar Docker (manté dades) |
| `pnpm run docker:clean` | Aturar Docker i **esborrar volums** (BBDD buida) |

### Resum de ports

| Servei | URL |
| ------ | --- |
| PostgreSQL | `localhost:5433` |
| API | `http://localhost:3000/api` |
| Health check | `http://localhost:3000/api/health` |
| Swagger | `http://localhost:3000/api/docs` |
| Dashboard | `http://localhost:4200` |
| PWA | `http://localhost:4300` |

> Guia Docker ampliada: [docs/DOCKER_SETUP.md](docs/DOCKER_SETUP.md)

## Tests

```bash
# Tests de l'API (Jest)
npx nx test api

# Tests del Dashboard (Vitest)
npx nx test dashboard

# Tests de la PWA (Vitest)
npx nx test pwa

# Lint
npx nx lint api
npx nx lint dashboard

# CI complet (lint + test + build)
pnpm run ci:local
```

## Scripts Docker


| Script                    | Descripció                      |
| ------------------------- | ------------------------------- |
| `pnpm run docker:up`     | Arrencar PostgreSQL en Docker   |
| `pnpm run docker:down`   | Aturar Docker (manté les dades) |
| `pnpm run docker:clean`  | Netejar tot (elimina volums!)   |
| `pnpm run docker:psql`   | Consola SQL interactiva         |
| `pnpm run docker:prod:up`| Arrencar stack de producció     |
| `pnpm run docker:pre:up` | Arrencar stack de pre-producció |


## Endpoints API

Documentació completa amb Swagger a `http://localhost:3000/api/docs`


## Funcionalitats implementades

- ✅ **API REST** amb NestJS + TypeORM
- ✅ **Swagger/OpenAPI** documentació interactiva
- ✅ **Autenticació** JWT + Refresh Tokens + Guards
- ✅ **Sincronització** amb l'API legacy (SSE)
- ✅ **Dashboard Angular** amb gestió de persones i events
- ✅ **Tests unitaris** amb Jest (API) i Vitest (dashboard i PWA)
- ✅ **Docker** per a PostgreSQL local i desplegament a VPS
- ✅ **CI/CD** configurat

## Terminologia

- **Membre**: terme neutre per a qualsevol persona de la colla (mai "casteller")
- **Xicalla**: menors de 16 anys (mai "canalla")
- **Colla**: grup de muixeranga

## Llicència

MIT