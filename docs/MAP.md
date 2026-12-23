---
tags: [hub]
---

# Mapa del projecte

Hub de navegació de MuixerApp. Els enllaços `[[...]]` són **wikilinks**: obre la carpeta `docs/` com a vault
d'Obsidian i tindràs la vista de graf; a GitHub es llegeixen com a text i les taules de codi porten enllaços
relatius que sí que funcionen.

- **Instruccions per a agents** → [`CLAUDE.md`](../CLAUDE.md) (arquitectura, convencions, comandes)
- **Setup per a humans** → [`README.md`](../README.md)
- **Endpoints exactes** → Swagger a `/api/docs` (mai una llista escrita a mà)

Seccions generades des del codi (no editar a mà):

| Comanda | Què regenera |
|---------|--------------|
| `pnpm run docs:map` | *Mapa del codi* d'aquest document |
| `pnpm run docs:model` | Secció *Entitats* de [[DATA_MODEL]] (des de les entitats TypeORM) |
| `pnpm run lint:dead` | Res: informa de fitxers, exports i deps sense consumidors (knip) |

---

## Els documents

```mermaid
graph TD
  MAP[MAP] --> ROADMAP
  MAP --> DEBT
  MAP --> DATA_MODEL
  MAP --> PINYES_MODULE
  MAP --> AUTH_FLOW
  MAP --> SYNC_ARCHITECTURE
  MAP --> DASHBOARD_UI
  MAP --> PWA_UI
  MAP --> DESIGN_SYSTEM
  DESIGN_SYSTEM --> DASHBOARD_UI
  DESIGN_SYSTEM --> PWA_UI
  PINYES_MODULE --> REQUEST_AUDIT
  MAP --> DOCKER_SETUP
  DATA_MODEL --> PINYES_MODULE
  MAP --> TAGS
  TAGS --> DATA_MODEL
  TAGS --> SYNC_ARCHITECTURE
  PINYES_MODULE --> SEGMENTS_FLEXIBILITY
  SEGMENTS_FLEXIBILITY --> SEGMENTS_FLEXIBILITY_PLAN
  AUTH_FLOW --> SSE_AUTH
  SYNC_ARCHITECTURE --> API_APPSISTENCIA
  SYNC_ARCHITECTURE --> SSE_AUTH
  DOCKER_SETUP --> DOCKER_ARCHITECTURE
  DOCKER_ARCHITECTURE --> DEPLOY_PRE
  DASHBOARD_UI --> AUDIT_SUITE
  ROADMAP --> DEBT
  MAP --> GDPR_COMPLIANCE
  GDPR_COMPLIANCE --> DATA_MODEL
  GDPR_COMPLIANCE --> DEBT
```

### Estat i planificació

| Document | Què hi trobaràs |
|----------|-----------------|
| [[ROADMAP]] | Estat de les fases, següent increment, decisions estructurals |
| [[DEBT]] | Deute tècnic i troballes obertes, verificades contra el codi |

### Domini i dades

| Document | Què hi trobaràs |
|----------|-----------------|
| [[DATA_MODEL]] | Entitats, camps, relacions i enums |
| [[PINYES_MODULE]] | Figures, rengles, instàncies, snapshot lazy, assignacions |
| [[TAGS]] | Etiquetes de persona: els quatre grups, el catàleg, la regla mínima i el lligam feble amb les posicions de les figures |
| [[EVENT_SUMMARY_PDF]] | Resum imprimible d'un esdeveniment: PDF compost amb Typst al servidor, notes amb `cmarker`, plantilla i proves |
| [[SEGMENTS_FLEXIBILITY]] | Pla pendent: permetre una persona dues vegades al mateix segment |
| [[SEGMENTS_FLEXIBILITY_PLAN]] | Pla d'execució fase a fase + protocol de verificació de cada fase |

### Autenticació

| Document | Què hi trobaràs |
|----------|-----------------|
| [[AUTH_FLOW]] | Login, refresh amb rotació, logout, guards, variables d'entorn |
| [[SSE_AUTH]] | Autenticació dels streams SSE (sync) |

### Sincronització amb el legacy

| Document | Què hi trobaràs |
|----------|-----------------|
| [[SYNC_ARCHITECTURE]] | Sincronització unidireccional, patró Strategy, SSE |
| [[API_APPSISTENCIA]] | API PHP del legacy APPsistència (endpoints descoberts) |

### Frontend i QA

| Document | Què hi trobaràs |
|----------|-----------------|
| [[DESIGN_SYSTEM]] | Tokens (color, tipografia, radius, shadow, motion, z-index) i llibreria `libs/ui` compartida |
| [[DASHBOARD_UI]] | Patrons d'UI, DaisyUI, composició de pàgines de llista |
| [[PWA_UI]] | Patrons d'UI de la PWA de membres: layout, chrome, components propis, routing |
| [[AUDIT_SUITE]] | Com executar les auditories responsive/a11y i els e2e de Playwright |
| [[PWA_RENDER_PERF]] | Rendiment de la pantalla de projecció (pan/zoom, Konva, overlay de troncs) i pla prioritzat |
| [[GDPR_COMPLIANCE]] | Informe tècnic i pla d'implementació del compliment LOPDGDD/RGPD |
| [[REQUEST_AUDIT]] | Auditoria de peticions al backend: què s'ha optimitzat al workspace de segments, impacte a l'UX i què queda pendent |
| [[DATA_FRESHNESS]] | Frescor de dades al Dashboard i a la PWA: per què no SSE, polling de revisió amb triggers, i enllaç al pla d'implementació |

### Infraestructura

| Document | Què hi trobaràs |
|----------|-----------------|
| [[DOCKER_SETUP]] | PostgreSQL en Docker per a desenvolupament local |
| [[DOCKER_ARCHITECTURE]] | Arquitectura multi-entorn: dev, pre, prod, backups |
| [[DEPLOY_PRE]] | Desplegament a PRE (Hetzner VPS) |

### Guies d'ús

| Document | Què hi trobaràs |
|----------|-----------------|
| [[ad-hoc-nodes-user-guide]] | Nodes extra: què són i com fer-los servir (`internal/`) |
| [[00-benvinguda]] | Manual d'ús del Dashboard per als tècnics: una pàgina per pantalla, també a Configuració → Manual (`manual/`) |
| [[demo-dashboard-guio]] | Guió de la demo del Dashboard basat en el manual: preparació, agenda d'1 h 30 min per perfils i seguiment (`internal/`) |
| [[DEMO_GUIO]] | Guió de la demo del Dashboard per als tècnics: preparació, agenda d'1 h 30 min i exercicis (`demo/`) |
| [[GUIA_PINYES]] | Guia ràpida per a tècnics de pinyes: tasques «Vull… → Feu…», dreceres i avisos (`demo/`) |
| [[GUIA_TRONCS_XICALLA]] | Guia ràpida per a tècnics de troncs i xicalla: alçades, estructura del tronc, filtres de xicalla (`demo/`) |

---

## Mapa del codi

<!-- BEGIN:AUTO — generat per scripts/generate-doc-map.mjs, no editar a mà -->

> Generat el 2026-12-17 amb `pnpm run docs:map`.

### Mòduls de l'API (`apps/api/src/modules`)

| Element | Fitxers | Línies | Docs |
|---------|--------:|-------:|------|
| [`audit`](../apps/api/src/modules/audit) | 3 | 99 | [[GDPR_COMPLIANCE]] |
| [`auth`](../apps/api/src/modules/auth) | 27 | 1492 | [[AUTH_FLOW]] · [[SSE_AUTH]] |
| [`colla-settings`](../apps/api/src/modules/colla-settings) | 7 | 507 | — |
| [`composition`](../apps/api/src/modules/composition) | 8 | 658 | [[PINYES_MODULE]] |
| [`database`](../apps/api/src/modules/database) | 5 | 223 | [[DATA_MODEL]] |
| [`event`](../apps/api/src/modules/event) | 13 | 1337 | [[DATA_MODEL]] |
| [`event-segment`](../apps/api/src/modules/event-segment) | 22 | 2212 | [[PINYES_MODULE]] |
| [`event-summary`](../apps/api/src/modules/event-summary) | 6 | 367 | [[EVENT_SUMMARY_PDF]] |
| [`figure`](../apps/api/src/modules/figure) | 13 | 1515 | [[PINYES_MODULE]] · [[DATA_MODEL]] |
| [`legal`](../apps/api/src/modules/legal) | 5 | 222 | [[GDPR_COMPLIANCE]] |
| [`mail`](../apps/api/src/modules/mail) | 6 | 146 | — |
| [`me`](../apps/api/src/modules/me) | 8 | 997 | — |
| [`news`](../apps/api/src/modules/news) | 6 | 224 | — |
| [`node-assignment`](../apps/api/src/modules/node-assignment) | 14 | 3653 | [[PINYES_MODULE]] |
| [`person`](../apps/api/src/modules/person) | 13 | 1374 | [[DATA_MODEL]] |
| [`person-delegate`](../apps/api/src/modules/person-delegate) | 7 | 528 | [[DATA_MODEL]] |
| [`push-notification`](../apps/api/src/modules/push-notification) | 28 | 2067 | — |
| [`season`](../apps/api/src/modules/season) | 7 | 530 | [[DATA_MODEL]] |
| [`statistics`](../apps/api/src/modules/statistics) | 7 | 1165 | — |
| [`sync`](../apps/api/src/modules/sync) | 10 | 1887 | [[SYNC_ARCHITECTURE]] · [[API_APPSISTENCIA]] |
| [`tag`](../apps/api/src/modules/tag) | 8 | 330 | [[TAGS]] · [[DATA_MODEL]] |
| [`user`](../apps/api/src/modules/user) | 13 | 1167 | [[DATA_MODEL]] |

Migracions TypeORM: **85** a [`apps/api/src/migrations`](../apps/api/src/migrations).

### Features del dashboard (`apps/dashboard/src/app/features`)

| Element | Fitxers | Línies | Docs |
|---------|--------:|-------:|------|
| [`auth`](../apps/dashboard/src/app/features/auth) | 3 | 185 | [[AUTH_FLOW]] · [[SSE_AUTH]] |
| [`communication`](../apps/dashboard/src/app/features/communication) | 13 | 1282 | — |
| [`config`](../apps/dashboard/src/app/features/config) | 25 | 3390 | [[DASHBOARD_UI]] |
| [`design-system`](../apps/dashboard/src/app/features/design-system) | 6 | 386 | — |
| [`events`](../apps/dashboard/src/app/features/events) | 21 | 4286 | [[DASHBOARD_UI]] |
| [`home`](../apps/dashboard/src/app/features/home) | 2 | 114 | [[DASHBOARD_UI]] |
| [`persons`](../apps/dashboard/src/app/features/persons) | 10 | 1880 | [[DASHBOARD_UI]] |
| [`pinyes`](../apps/dashboard/src/app/features/pinyes) | 60 | 11966 | [[PINYES_MODULE]] · [[DASHBOARD_UI]] |
| [`statistics`](../apps/dashboard/src/app/features/statistics) | 20 | 2875 | — |
| [`sync`](../apps/dashboard/src/app/features/sync) | 2 | 68 | [[SYNC_ARCHITECTURE]] · [[API_APPSISTENCIA]] |

### Features de la PWA (`apps/pwa/src/app/features`)

| Element | Fitxers | Línies | Docs |
|---------|--------:|-------:|------|
| [`auth`](../apps/pwa/src/app/features/auth) | 4 | 325 | [[AUTH_FLOW]] · [[SSE_AUTH]] |
| [`dependents`](../apps/pwa/src/app/features/dependents) | 1 | 105 | [[PWA_UI]] |
| [`events`](../apps/pwa/src/app/features/events) | 12 | 1757 | [[PWA_UI]] |
| [`home`](../apps/pwa/src/app/features/home) | 2 | 156 | [[PWA_UI]] |
| [`news`](../apps/pwa/src/app/features/news) | 2 | 74 | [[PWA_UI]] |
| [`profile`](../apps/pwa/src/app/features/profile) | 5 | 446 | [[PWA_UI]] |

### Codi compartit (`libs/shared/src`)

| Element | Fitxers | Línies | Docs |
|---------|--------:|-------:|------|
| [`constants`](../libs/shared/src/constants) | 7 | 291 | — |
| [`enums`](../libs/shared/src/enums) | 25 | 240 | — |
| [`interfaces`](../libs/shared/src/interfaces) | 31 | 1512 | — |
| [`utils`](../libs/shared/src/utils) | 26 | 2328 | — |

### Fitxers més grans (candidats a dividir)

| Fitxer | Línies |
|--------|-------:|
| [`apps/api/src/modules/node-assignment/node-assignment.service.ts`](../apps/api/src/modules/node-assignment/node-assignment.service.ts) | 2270 |
| [`apps/dashboard/src/app/features/pinyes/components/template-editor/template-editor.component.ts`](../apps/dashboard/src/app/features/pinyes/components/template-editor/template-editor.component.ts) | 1270 |
| [`apps/dashboard/src/app/features/events/components/event-participation/event-participation.component.ts`](../apps/dashboard/src/app/features/events/components/event-participation/event-participation.component.ts) | 905 |
| [`apps/api/src/modules/figure/figure-template.service.ts`](../apps/api/src/modules/figure/figure-template.service.ts) | 865 |
| [`apps/dashboard/src/app/features/pinyes/components/template-editor/template-editor.component.html`](../apps/dashboard/src/app/features/pinyes/components/template-editor/template-editor.component.html) | 798 |
| [`apps/dashboard/src/app/features/events/components/segment-manager/segment-manager.component.ts`](../apps/dashboard/src/app/features/events/components/segment-manager/segment-manager.component.ts) | 787 |
| [`apps/dashboard/src/app/features/pinyes/services/segment-workspace-state.service.ts`](../apps/dashboard/src/app/features/pinyes/services/segment-workspace-state.service.ts) | 709 |
| [`apps/dashboard/src/app/features/events/components/segment-manager/segment-manager.component.html`](../apps/dashboard/src/app/features/events/components/segment-manager/segment-manager.component.html) | 708 |
| [`apps/api/src/modules/event-segment/figure-instance.service.ts`](../apps/api/src/modules/event-segment/figure-instance.service.ts) | 698 |
| [`apps/dashboard/src/app/features/pinyes/components/person-panel/person-panel.component.ts`](../apps/dashboard/src/app/features/pinyes/components/person-panel/person-panel.component.ts) | 687 |

<!-- END:AUTO -->

---

## Convencions d'aquest mapa

- **Un tema, un document.** Si un document nou repeteix el 80% d'un existent, actualitza l'existent.
- **Res d'històric.** Els documents descriuen com és el sistema **ara**. La història és el git log i les PR.
- **Res de taules "✅ Resolt".** Quan un ítem de [[DEBT]] es resol, s'esborra.
- **Sense llistes d'endpoints.** Swagger és la font de veritat i no es desincronitza.
- **Enllaça.** Cada document acaba amb els seus `[[veïns]]` perquè el graf tinga sentit.
