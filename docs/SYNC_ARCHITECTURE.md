---
tags: [domini]
---

# Arquitectura de Sincronització amb el Legacy API

Documentació del mòdul `apps/api/src/modules/sync/` — com carrega dades, d'on les obté, i
el pla per desconnectar-lo quan el legacy APPsistència quedi retirat.

---

## 1. Visió general

La sincronització és **unidireccional** (legacy → MuixerApp) i s'activa **manualment** via
endpoints SSE (`/api/sync/...`). No hi ha cap job automàtic ni webhooks.

```
Legacy APPsistència (PHP)
  ├── JSON API  →  Persons, Events
  └── XLSX export  →  Attendance
```

El `LegacyApiClient` gestiona la sessió PHP (cookie `PHPSESSID`), el login i tots els
accessos HTTP. Les tres estratègies (`PersonSyncStrategy`, `EventSyncStrategy`,
`AttendanceSyncStrategy`) l'utilitzen com a servei compartit.

---

## 2. Fonts de dades per entitat

### 2.1 Persones — `GET /api/castellers` (JSON)

| Camp legacy | Camp MuixerApp | Regla |
|---|---|---|
| `id` | `legacyId` | Clau de l'upsert |
| `nom`, `cognom1`, `cognom2` | `name`, `firstSurname`, `secondSurname` | Sempre sync |
| `mote` | `alias` | Sempre sync (deduplicat) |
| `email`, `telefon` | `email`, `phone` | Sempre sync |
| `data_naixement` | `birthDate` | Sempre sync |
| `alcada_espatlles` | `shoulderHeight` | Sempre sync |
| `propi` (Sí/No) | `isMember` | Sempre sync |
| `lesionat` (Sí/No) | `availability` | Sempre sync |
| `estat_acollida` | `onboardingStatus` | Sempre sync |
| `instant_camisa` | `shirtDate` | Sync només si el legacy en té; mai esborra una data posada a MuixerApp (la camisa també es lliura des de Persones → Camises) |
| `posicio` | *(ja no s'importa)* | Només se'n deriva `isXicallaManual`. Les etiquetes són propietat exclusiva de MuixerApp — vegeu [[TAGS]] |
| `observacions` | `notes` | **Només en CREATE** — mai sobreescrit |
| — | `isXicallaManual` | **Derivat** de `posicio` — Només en CREATE. Només compta sense `birthDate`; amb data, `isXicalla` surt de l'edat ([[DATA_MODEL]] invariant 14). La persona principal de cada compte es tria amb el valor calculat en TS a partir de la data que acaba d'escriure el sync |
| — | `isActive` | `true` si present al legacy; `false` si desapareix |

**Lògica especial:** persones presents a la DB però absents de la resposta del legacy API
passen a `isActive = false` (deactivateMissingPersons).

---

### 2.2 Temporades — Hardcoded (cap petició API)

Les dues temporades actuals es creen amb constants al codi (`EventSyncStrategy`):

```
Temporada 2024-2025  → legacyId: '2025', dates: 01/09/2024 – 05/09/2025
Temporada 2025-2026  → legacyId: '2026', dates: 06/09/2025 – 05/09/2026
```

L'assignació de temporada a un event és per data de tall (`SEASON_CUTOFF = 2025-09-06`).

> ⚠️ Limitació: les temporades futures no es crearan automàticament.
> Pendent: convertir en CRUD gestionat per admins.

---

### 2.3 Esdeveniments — JSON API (2 peticions per event)

Cada event requereix **dues** peticions al legacy:

| Petició | Dades obtingudes |
|---|---|
| `GET /api/assajos` | Llista + `n_si`, `n_no`, `hora_esdeveniment` — l'`event_id` s'extreu del camp HTML `"0"` via regex `/llista/(\d+)/` |
| `GET /api/assajos/{id}` | Detall: `lloc_esdeveniment`, `hora_final`, `informacio` |
| `GET /api/actuacions` | Ídem per actuacions |
| `GET /api/actuacions/{id}` | Detall: `lloc_event`, `colles`, `transport`, `casa`, `informacio` |

**Regles d'upsert:**

| Camp | Regla |
|---|---|
| `title`, `date`, `startTime`, `location`, `information`, `metadata` | Sempre sync |
| `countsForStatistics` | **Mai sobreescrit** — propietat de MuixerApp |
| `season` | **Mai sobreescrit** — propietat de MuixerApp |
| `legacyId`, `legacyType` | Immutables — clau de l'upsert |

> ⚠️ **Bug pendent** (`fix-colles`): `metadata.colles` per actuacions es divideix per `,`
> però el legacy usa ` i ` com a separador. Exemple: `"Jove Muixeranga de València i Castellers de Mollet"`
> hauria de donar `["Jove Muixeranga de València", "Castellers de Mollet"]`.

---

### 2.4 Assistència — XLSX export (1 petició per event)

**Font:** `GET /assistencia-export/{legacy_event_id}` → fitxer `.xlsx` en memòria.

El JSON endpoint `/api/assistencies/{id}` **no s'utilitza** (només retorna respostes
positives, no retorna "No vinc" ni "sense resposta").

**Estructura del XLSX:**

| Columna | Camp | Notes |
|---|---|---|
| `Id` | `legacyPersonId` | Identificador directe — sense fuzzy matching per nom |
| `Persona` | — | `"Cognom, Nom / Alias"` — ignorat (tenim Id) |
| `Comentari` | `notes` | Només escrit en CREATE (`WHERE notes IS NULL`) |
| `Resposta` | `estat` | `Vinc` / `No vinc` / `Potser` / `null` (sense resposta) |
| `Instant` | `respondedAt` | `DD/MM/YYYY HH:MM:SS` |

El XLSX inclou **totes les persones** (≈212 files), incloent les que no han respost (`estat = null`).
Les files de capçalera repetides que separen seccions (`Id = "Id"`) es filtren automàticament.

**Mapping d'estats:** el legacy ja no registra qui ha vingut; només aporta la intenció. L'assistència
(`ASSISTIT`) es passa a MuixerApp (tauleta, «Passa llista», conversió automàtica de les actuacions),
de manera que la sync **no escriu mai `ASSISTIT`** i el mapping és el mateix abans i després de l'event:

| `estat` | ASSAIG | ACTUACIÓ |
|---|---|---|
| `Vinc` | `ANIRE` | `ANIRE` |
| `Potser` | `ANIRE` (única resposta afirmativa que ofereix el legacy per a un assaig) | `PENDENT` |
| `No vinc` | `NO_VAIG` | `NO_VAIG` |
| `null` | `PENDENT` | `PENDENT` |

**Un `ASSISTIT` de MuixerApp no canvia mai:** la sync deixa fora la fila sencera (estat, `respondedAt`,
`lastSyncedAt` i notes), no la torna a `PENDENT` encara que la resposta del legacy estiga en blanc, i
la garantia és a la base de dades: l'`ON CONFLICT DO UPDATE`, el reset a `PENDENT` i l'escriptura de
notes porten `status <> 'ASSISTIT'`, de manera que un check-in que arriba mentre la sync corre tampoc
es trepitja. Les files `ASSISTIT` importades abans d'aquest canvi (amb el mapping antic, on un «Vinc» o
«Potser» d'un event passat es convertia en `ASSISTIT`) també queden congelades.

**Una resposta canviada a MuixerApp es respecta:** el legacy recull les respostes dels membres, però
els tècnics també en canvien a MuixerApp (el «No ve» de passa llista, respostes en nom d'algú). Una
fila és de MuixerApp si `lastSyncedAt` és nul o `respondedAt > lastSyncedAt`: les escriptures de l'app
posen `respondedAt` a l'hora actual i no toquen `lastSyncedAt`, mentre que la sync posa `respondedAt` a
l'instant del legacy, sempre anterior a l'hora de la sync. Per a eixes files:

| Cas | Resultat |
|---|---|
| Resposta en blanc al legacy | Es manté la de MuixerApp (no es torna a `PENDENT`) |
| Resposta del legacy més antiga | Es manté la de MuixerApp |
| Resposta del legacy més nova, i la de MuixerApp és d'abans de l'inici de l'event | Mana el legacy; la fila torna a ser del legacy |
| Resposta de MuixerApp feta des de l'inici de l'event (passa llista) | Es manté sempre |
| Fila sense resposta (`respondedAt` nul: només una nota) | Mana el legacy |

Tota la condició és a la base de dades (l'`ON CONFLICT DO UPDATE ... WHERE` i el `WHERE` del reset a
`PENDENT`), de manera que una resposta feta a MuixerApp mentre la sync corre també es respecta. Una fila
que es manté no es toca gens (ni `lastSyncedAt`), i per això continua sent de MuixerApp a la sync següent.

Una resposta `PENDENT` sense `Instant` (algú que no ha respost mai) **no es desa**: no tindre fila
equival a `PENDENT` (vegeu l'invariant 11 de [[DATA_MODEL]]).

**Baixes tardanes (`lateCancel`):** camp calculat al `attendanceSummary` (no guardat per fila).
Un registre compta com a baixa tardana si `status = NO_VAIG` i `respondedAt` cau dins les
6h anteriors a l'inici de l'event. Es recalcula en cada sync, de manera que és sempre consistent
amb l'estat actual (si algú canvia de "No vinc" a "Vinc", el comptador s'actualitza).

**Regla de notes:** les notes del XLSX s'escriuen **només si** el registre d'assistència no
en té cap (`notes IS NULL`). Mai es sobreescriuen notes editades per l'equip.

---

## 3. Flux complet d'una sincronització (`GET /api/sync/events`)

```
EventSyncStrategy.execute()
  1. legacyApiClient.login()                       → sessió PHP (cookie)
  2. createStaticSeasons()                         → upsert 2 temporades (idempotent)
  3. legacyApiClient.getAssajos()                  → llista 74 assajos (JSON)
     └─ per cada assaig:
        legacyApiClient.getAssaigDetail(id)        → detall (JSON)
        upsertRehearsalEvent()
  4. legacyApiClient.getActuacions()               → llista 15 actuacions (JSON)
     └─ per cada actuació:
        legacyApiClient.getActuacioDetail(id)      → detall (JSON)
        upsertPerformanceEvent()
  5. AttendanceSyncStrategy.syncAll(allLegacyEvents)
     └─ per cada event amb legacyId:
        legacyApiClient.getAssistenciesXlsx(id)   → XLSX binari
        parse + upsert assistències
        recalculateSummary()                       → actualitza attendanceSummary al event
```

**Sincronització individual d'assistència** (`GET /api/sync/events/:id/attendance`):
Executa només el pas 5 per un sol event (bypass dels passos 1-4).

---

## 4. Codi obsolet / a eliminar

> **Actualitzat 23/04/2026:** Els elements marcats com a obsolets al document anterior ja han estat eliminats.

| Fitxer | Element | Estat |
|---|---|---|
| `legacy-api.client.ts` | `getAssistencies()` | ✅ Eliminat — substituït per `getAssistenciesXlsx()` |
| `legacy-event.interface.ts` | `LegacyAttendance` | ✅ Eliminat — ja no existeix al codebase |
| `sync.controller.ts` | Injecció de `LegacyApiClient` | ✅ Eliminat — el controller no necessitava el client directament |

---

## 5. Camps de traçabilitat del legacy (a eliminar en desconnexió)

Tots els camps `legacy*` i `lastSyncedAt` existeixen **únicament** per gestionar la
sincronització. Quan el legacy quedi retirat:

| Entitat | Camps a eliminar | Migració necessària |
|---|---|---|
| `persons` | `legacyId`, `lastSyncedAt` | Sí — DROP COLUMN |
| `events` | `legacyId`, `legacyType`, `lastSyncedAt` | Sí — DROP COLUMN |
| `attendances` | `legacyId`, `lastSyncedAt` | Sí — DROP COLUMN |
| `seasons` | `legacyId` | Sí — DROP COLUMN |

El mòdul `sync/` sencer pot eliminar-se. Les temporades hauran de tenir un CRUD propi.

---

## 6. Pendent abans de desconnectar

- [ ] CRUD de temporades (ara hardcoded al codi)
- [ ] `colles` parsing bug (split per ` i ` a més de `,`)
- [ ] Decidir si `legacyId` en events s'exposa al frontend (spec §6.2 diu que no)
- [x] ~~Eliminar `getAssistencies()` i `LegacyAttendance` del codi~~ — ✅ Fet (23/04/2026)
- [ ] Migració per eliminar tots els camps `legacy*` (veure §5)

---

## 7. Edició manual d'assistència (Dashboard + PWA)

El sync és unidireccional i té les limitacions descrites al §2.4. Per cobrir els casos que
el legacy no pot resoldre automàticament, MuixerApp oferirà edició manual en dues capes:

### 7.1 Dashboard — Admins i Tècnics

Els usuaris amb rol `ADMIN` o `TECNIC` podran:

- **Modificar l'estat** de qualsevol assistent a un event (p.ex. canviar `ASSISTIT` → `NO_PRESENTAT` per a les persones que van dir que vindrien però no van aparèixer).
- **Afegir/eliminar** registres d'assistència manualment (per a persones que no consten al legacy o events nous creats directament a MuixerApp).
- **Editar notes** per a cada assistent.
- **Veure la llista de confirmats** per planificar les pinyes i figures amb les persones que se sap que assistiran.

**Regla de protecció vs. sync:** no hi ha cap flag; la sync deduïx qui ha fet l'últim canvi a partir
de `respondedAt` i `lastSyncedAt` (vegeu «Una resposta canviada a MuixerApp es respecta» al §2).

### 7.2 PWA — Membres de la colla

Els membres podran canviar el seu propi estat d'assistència des de la PWA mòbil:

- Confirmar o cancel·lar assistència a un event (`ANIRE` / `NO_VAIG`).
- Indicar dubte (`PENDENT`) si no saben encara.
- Afegir una nota opcional (p.ex. "Arribo tard").

Això permet que l'equip tècnic tingui una llista actualitzada de confirmats **en temps real**
per organitzar les pinyes i figures abans de l'event.

> ⚠️ Pendent d'implementar: requeriria el sistema d'autenticació (P1 auth) i les APIs
> de modificació d'assistència (`PATCH /api/events/:id/attendances/:personId`).

---

*Veïns: [[API_APPSISTENCIA]] · [[SSE_AUTH]] · [[DATA_MODEL]] · [[DEBT]] · [[MAP]]*
