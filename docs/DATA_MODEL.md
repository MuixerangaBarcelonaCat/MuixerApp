---
tags: [domini]
---

# Model de dades

> La secció **Entitats** es genera des de les entitats TypeORM amb `pnpm run docs:model`.
> Si un camp no quadra amb el codi, no l'arregles ací: arregla l'entitat i torna a generar.
> Les parts escrites a mà (relacions, invariants, notes) queden fora dels marcadors AUTO.

Font de veritat del codi: `apps/api/src/modules/**/*.entity.ts`, registrades a
`apps/api/src/modules/database/entities.ts`. Migracions a `apps/api/src/migrations/`
(`synchronize: false`).

---

## Relacions

**Usuaris i persones**

```
User ──1:1──? Person                  : un User pot tenir 0 o 1 Person vinculada
Person ──< Person (mentor)            : autoreferència (mentor / aprenent)
Person >──< Tag                       : via person_positions (M:N)
User ──< RefreshToken                 : N tokens actius per usuari
User >──< Person (person_delegates)   : delegació d'assistència (unique user + person)
```

**Events i assistència**

```
Season ··· Event                      : derivada per data (sense FK): la que conté event.date
Event ──< Attendance                  : unique (person, event)
Event ──< EventSegment                : CASCADE
```

**Figures**

```
FigureTemplate ──< FigureNode          : CASCADE (totes les zones al mateix lloc)
FigureTemplate ──< Rengla              : cordons de pinya
Composition ──< CompositionEntry       : CASCADE
CompositionEntry >── FigureTemplate    : M:1 (esborrar el template dona 409 si està en ús)

EventSegment ──< FigureInstance        : CASCADE
FigureInstance >──? FigureTemplate     : M:1 opcional ─┐ XOR
FigureInstance >──? Composition        : M:1 opcional ─┘
FigureInstance ──< InstanceNode         : CASCADE (snapshot lazy)
FigureInstance ──< NodeAssignment       : CASCADE
NodeAssignment >── InstanceNode         : M:1 RESTRICT (mai a FigureNode)
NodeAssignment >── Person               : M:1 RESTRICT
NodeAssignment >── EventSegment         : FK denormalitzada per validar unicitat per segment
```

---

## Invariants

1. **Soft delete** = `isActive: boolean` (a `Person`, `PersonDelegate`…). No s'usa
   `@DeleteDateColumn`. `Tag` no en té: l'esborrat és real i es rebutja mentre hi haja
   persones amb l'etiqueta assignada (vegeu [[TAGS]]).
2. **Snapshot lazy**: una `FigureInstance` és lleugera fins a la primera assignació; llavors es copien els
   `FigureNode` a `InstanceNode` i `snapshotted = true`. Els canvis posteriors al template no l'afecten.
3. **`NodeAssignment` apunta sempre a `InstanceNode`**, mai a `FigureNode`.
4. **`FigureInstance` té `figureTemplate` o `composition`**, mai les dues (XOR).
5. **Unicitat d'assignacions:** un node només pot tenir una persona (`figureInstance + instanceNode`), una
   persona no pot repetir-se dins d'una instància (`figureInstance + person`) ni dins d'un segment
   (`segment + person`).
6. **IDs de node estables**: el `PUT` de templates fa upsert per ID (crea, actualitza, esborra els absents);
   `FigureNode.id` no canvia entre saves. Un node nou es crea amb l'id que envia el client (l'editor el
   genera), així els autosaves següents l'actualitzen en lloc de recrear-lo. Duplicar una plantilla dona
   ids nous a les còpies. `originNodeId` traça el llinatge en duplicar.
7. **Zona BASE**: els nodes amb `zone = BASE` (z=0) surten tant a la vista de pinya com al tronc.
8. **Protecció referencial**: no es pot esborrar un `FigureTemplate` amb `CompositionEntry`s o
   `FigureInstance`s (409).
9. **Traçabilitat del legacy**: `legacyId` + `lastSyncedAt` a `Person` (vegeu [[SYNC_ARCHITECTURE]]).
10. **Alçada relativa**: al tronc, si la persona té `shoulderHeight`, es mostra la diferència respecte al
    baseline de 140 cm ("+3" / "-5").
11. **Assistència = estat de (persona, event)**, no una entitat: no tindre fila a `attendances` equival a
    `PENDENT`. Només es desa una fila `PENDENT` quan algú havia respost i torna a Pendent (`respondedAt`
    en marca el moment) o quan l'equip hi deixa una nota. Hi ha un sol endpoint d'escriptura,
    `PUT /events/:id/attendance/:personId`, i no se'n pot esborrar el registre. Tota persona (activa o
    no) compta per a un event; la que no té resposta i es va crear després del dia de l'event
    (`createdAt` en hora de Madrid) té l'estat derivat `NO_REGISTRAT` (mai desat): les llistes i
    recomptes de l'event l'exclouen, i `/me` el retorna (la PWA el mostra com a Pendent).
    `attendanceSummary.pending`/`total` es calculen en llegir (canvien en crear persones).
12. **Temporada d'un event = la que conté la seua data**, mai desada (no hi ha `events.seasonId`). Les
    temporades són rangs inclusius `[startDate, endDate]` que no se solapen (restricció d'exclusió
    `EX_seasons_no_overlap` i `CHECK endDate > startDate`), així que n'hi ha com a molt una. Un event
    la data del qual no és dins de cap temporada té `season: null` («Sense temporada»): no compta per
    a cap estadística de temporada. Crear un event, o canviar-ne la data, a una data fora de qualsevol
    temporada dona 400; editar un event antic sense temporada sense tocar-ne la data sí que es permet.
    Editar o esborrar una temporada que deixaria events sense temporada dona 409
    (`code: SEASON_LEAVES_EVENTS_UNCOVERED`, `uncoveredCount`) llevat que es confirme amb
    `allowUncovered=true`; així es mou la frontera entre dues temporades contigües en dos passos. La
    sincronització del legacy importa igualment els events fora de temporada i n'avisa del recompte.
13. **Qui va damunt de qui** (`standsOnNodeIds`, `uuid[]` sense FK a `figure_nodes` i `instance_nodes`):
    només els nodes `TRONC` en tenen, i cada id apunta a un node `BASE`/`TRONC` de la mateixa plantilla
    (o instància) amb `z` exactament un menys. El servei de plantilles ho valida en cada save (400);
    el snapshot, `duplicate` i `save-from-instance` remapegen els ids a les còpies. Vegeu
    [[PINYES_MODULE]] «Estructura del tronc».
14. **`Person.isXicalla` es calcula en llegir, no es desa.** És un `@VirtualColumn` sobre
    `xicallaSql()` (`person/xicalla.sql.ts`): amb `birthDate`, xicalla si encara no ha complit
    `colla_settings.majorityAge` (un 29 de febrer compta l'1 de març en anys no de traspàs); sense,
    la columna `isXicallaManual`, marcada a mà o pel sync. L'edat de majoria es llig amb una
    subconsulta (si falta la fila, la de `DEFAULT_COLLA_SETTINGS`), així que canviar-la s'aplica a
    l'instant sense reescriure res. TypeORM no escriu mai una columna virtual ni la refresca després
    d'un `save()`: s'escriu `isXicallaManual` (el DTO hi mapeja `isXicalla`, i l'ignora si hi ha data)
    i les respostes es tornen a llegir. Mirall en TS per a escriptures i per a l'editor:
    `deriveIsXicalla` (`@muixer/shared`), amb una prova d'integració que en garanteix la paritat.
    La regla del gestor principal d'un membre de la xicalla es comprova quan el valor efectiu passa a
    cert en editar la persona (marca, data nova o data esborrada); **no** es torna a comprovar quan
    puja `majorityAge` ni quan el sync reescriu `birthDate`: els gestors principals que ja hi havia
    es mantenen.

---

## Entitats

<!-- BEGIN:AUTO — generat per scripts/generate-data-model.mjs, no editar a mà -->

> Generat el 2026-12-15 des de les entitats TypeORM amb `pnpm run docs:model`.
> **24 entitats.** No editar a mà: canvia l'entitat i torna a executar l'script.

### Resum

| Taula | Entitat | Camps |
|-------|---------|------:|
| `attendances` | `Attendance` | 10 |
| `audit_logs` | `AuditLog` | 8 |
| `colla_settings` | `CollaSettingsEntity` | 22 |
| `composition_entries` | `CompositionEntry` | 13 |
| `compositions` | `Composition` | 6 |
| `event_segments` | `EventSegment` | 13 |
| `events` | `Event` | 21 |
| `figure_instances` | `FigureInstance` | 21 |
| `figure_nodes` | `FigureNode` | 23 |
| `figure_templates` | `FigureTemplate` | 11 |
| `instance_nodes` | `InstanceNode` | 26 |
| `legal_documents` | `LegalDocument` | 9 |
| `news` | `News` | 9 |
| `node_assignments` | `NodeAssignment` | 7 |
| `notification_logs` | `NotificationLog` | 11 |
| `notification_schedules` | `NotificationSchedule` | 13 |
| `person_delegates` | `PersonDelegate` | 8 |
| `persons` | `Person` | 26 |
| `positions` | `Tag` | 10 |
| `push_subscriptions` | `PushSubscription` | 10 |
| `refresh_tokens` | `RefreshToken` | 11 |
| `rengles` | `Rengla` | 5 |
| `seasons` | `Season` | 8 |
| `users` | `User` | 15 |

### Enums (`libs/shared/src/enums`)

| Enum | Valors |
|------|--------|
| `AssignmentArea` | `TRONC` · `PINYA` · `DIRECTION` |
| `AttendanceStatus` | `PENDENT` · `ANIRE` · `NO_VAIG` · `ASSISTIT` |
| `AuditAction` | `CONSENT_ACCEPTED` · `SENSITIVE_DATA_ACCESS` · `SENSITIVE_DATA_EXPORT` · `ATTENDANCE_LOCK_OVERRIDE` · `COLLA_SETTINGS_UPDATED` · `USER_SESSIONS_REVOKED` · `PUSH_SUBSCRIPTION_REMOVED` · `PUSH_SUBSCRIPTION_TESTED` · `PERSON_DELETED` |
| `AvailabilityStatus` | `AVAILABLE` · `TEMPORARILY_UNAVAILABLE` · `LONG_TERM_UNAVAILABLE` |
| `BeforeEventOffsetUnit` | `DAYS` · `HOURS` |
| `ClientType` | `dashboard` · `pwa` |
| `DelegateType` | `PARENT` · `GUARDIAN` · `OTHER` |
| `EventReferenceKind` | `SPECIFIC` · `NEXT_ACTUACIO` · `NEXT_ASSAIG` · `NEXT_ACTUACIO_OR_ASSAIG` · `TRIGGERING_EVENT` |
| `EventType` | `ASSAIG` · `ACTUACIO` |
| `FigureMode` | `COMPLETA` · `PEU` · `REMAT` · `NETA` |
| `FigureZone` | `BASE` · `PINYA` · `TRONC` · `DIRECTION` · `DECORATION` |
| `Gender` | `MALE` · `FEMALE` · `OTHER` |
| `ImportScope` | `PINYA` · `TRONC` · `ALL` |
| `LegalDocumentType` | `PRIVACY_POLICY` · `TRANSPARENCY_CLAUSE` |
| `NewsStatus` | `DRAFT` · `SCHEDULED` · `PUBLISHED` |
| `NodeShape` | `ELLIPSE` · `RECTANGLE` · `ARROW` · `ARROW_LEFT` · `ARROW_UP` · `ARROW_DOWN` · `DOUBLE_ARROW` · `TRIANGLE` · `STAR` · `CIRCLE` |
| `NotificationLinkType` | `HOME` · `EVENT` · `CUSTOM` |
| `NotificationScheduleType` | `ONE_OFF` · `WEEKLY` · `BEFORE_EVENT` |
| `NotificationSource` | `MANUAL` · `SCHEDULED_ONE_OFF` · `SCHEDULED_WEEKLY` · `SCHEDULED_BEFORE_EVENT` |
| `NotificationTargetType` | `ALL` · `EVENT_ATTENDANCE` · `PERSON` |
| `OnboardingStatus` | `COMPLETED` · `IN_PROGRESS` · `LOST` · `NOT_APPLICABLE` |
| `SegmentConflictKind` | `TRONC_TRONC` · `TRONC_PINYA` · `PINYA_PINYA` |
| `SegmentMoveConflictResolution` | `KEEP_TARGET` · `KEEP_MOVED` · `KEEP_BOTH` |
| `TagCategory` | `TRONC` · `PINYA` · `XICALLA` · `ALTRES` |
| `UserRole` | `ADMIN` · `TECHNICAL` · `MEMBER` |

### `attendances` — `Attendance`

Definició: [`apps/api/src/modules/event/attendance.entity.ts`](../apps/api/src/modules/event/attendance.entity.ts)

**Unique:** `person + event`

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `status` | `enum` | `AttendanceStatus` | no | enum `AttendanceStatus` |
| `respondedAt` | `timestamptz` | `Date` | sí | — |
| `notes` | `text` | `string` | sí | — |
| `person` | `relation` | `Person` | no | ManyToOne → `Person` |
| `event` | `relation` | `Event` | no | ManyToOne → `Event` |
| `legacyId` | `varchar` | `string` | sí | — |
| `lastSyncedAt` | `timestamptz` | `Date` | sí | — |
| `createdAt` | `timestamptz` | `Date` | no | creació |
| `updatedAt` | `timestamptz` | `Date` | no | actualització |

### `audit_logs` — `AuditLog`

Definició: [`apps/api/src/modules/audit/audit-log.entity.ts`](../apps/api/src/modules/audit/audit-log.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `actorUserId` | `uuid` | `string` | sí | — |
| `action` | `enum` | `AuditAction` | no | enum `AuditAction` |
| `targetType` | `varchar` | `string` | sí | — |
| `targetId` | `uuid` | `string` | sí | — |
| `metadata` | `jsonb` | `Record<string, unknown>` | sí | — |
| `ipAddress` | `varchar` | `string` | sí | — |
| `createdAt` | `timestamptz` | `Date` | no | creació |

### `colla_settings` — `CollaSettingsEntity`

Definició: [`apps/api/src/modules/colla-settings/colla-settings.entity.ts`](../apps/api/src/modules/colla-settings/colla-settings.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `collaName` | `varchar` | `string` | no | — |
| `shirtRequiredPerformances` | `int` | `number` | no | — |
| `shirtRequiredRehearsals` | `int` | `number` | no | — |
| `shoulderHeightBaselineCm` | `int` | `number` | no | — |
| `troncFloorWarningCm` | `int` | `number` | no | — |
| `troncFloorErrorCm` | `int` | `number` | no | — |
| `troncSupportWarningCm` | `int` | `number` | no | — |
| `troncSupportErrorCm` | `int` | `number` | no | — |
| `assignmentLockDays` | `int` | `number` | no | — |
| `autoCheckInPerformances` | `boolean` | `boolean` | no | — |
| `defaultTagId` | `uuid` | `string` | sí | — |
| `defaultTag` | `relation` | `Tag` | sí | ManyToOne → `Tag`, onDelete SET NULL |
| `majorityAge` | `int` | `number` | no | — |
| `absenceStreakRehearsals` | `int` | `number` | no | default `5` |
| `absenceStreakPerformances` | `int` | `number` | no | default `2` |
| `rehearsalDefaultTitle` | `varchar` | `string` | no | — |
| `rehearsalDefaultStartTime` | `varchar` | `string` | sí | — |
| `rehearsalDefaultLocation` | `varchar` | `string` | no | — |
| `rehearsalDefaultLocationUrl` | `varchar` | `string` | sí | — |
| `createdAt` | `timestamptz` | `Date` | no | creació |
| `updatedAt` | `timestamptz` | `Date` | no | actualització |

### `composition_entries` — `CompositionEntry`

Definició: [`apps/api/src/modules/composition/entities/composition-entry.entity.ts`](../apps/api/src/modules/composition/entities/composition-entry.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `composition` | `relation` | `Composition` | no | ManyToOne → `Composition`, onDelete CASCADE |
| `figureTemplate` | `relation` | `FigureTemplate` | no | ManyToOne → `FigureTemplate`, onDelete RESTRICT |
| `label` | `varchar` | `string` | sí | — |
| `offsetX` | `float` | `number` | no | default `0` |
| `offsetY` | `float` | `number` | no | default `0` |
| `angle` | `float` | `number` | no | default `0` |
| `troncPanelX` | `float` | `number` | sí | — |
| `troncPanelY` | `float` | `number` | sí | — |
| `figureMode` | `enum` | `FigureMode` | no | enum `FigureMode`, default `FigureMode.COMPLETA` |
| `numberOfCordons` | `int` | `number` | sí | — |
| `cordonsObertsEnabled` | `boolean` | `boolean` | no | default `true` |
| `sortOrder` | `int` | `number` | no | default `0` |

### `compositions` — `Composition`

Definició: [`apps/api/src/modules/composition/entities/composition.entity.ts`](../apps/api/src/modules/composition/entities/composition.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `name` | `varchar` | `string` | no | — |
| `description` | `text` | `string` | sí | — |
| `entries` | `relation` | `CompositionEntry[]` | no | OneToMany → `CompositionEntry` |
| `createdAt` | `timestamptz` | `Date` | no | creació |
| `updatedAt` | `timestamptz` | `Date` | no | actualització |

### `event_segments` — `EventSegment`

Definició: [`apps/api/src/modules/event-segment/entities/event-segment.entity.ts`](../apps/api/src/modules/event-segment/entities/event-segment.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `event` | `relation` | `Event` | no | ManyToOne → `Event`, onDelete CASCADE |
| `name` | `varchar` | `string` | sí | — |
| `sortOrder` | `int` | `number` | no | — |
| `startTime` | `varchar` | `string` | sí | — |
| `endTime` | `varchar` | `string` | sí | — |
| `notes` | `text` | `string` | sí | — |
| `isPublished` | `boolean` | `boolean` | no | default `false` |
| `instances` | `relation` | `FigureInstance[]` | no | OneToMany → `FigureInstance` |
| `revision` | `int` | `number` | no | default `0` |
| `structureRevision` | `int` | `number` | no | default `0` |
| `createdAt` | `timestamptz` | `Date` | no | creació |
| `updatedAt` | `timestamptz` | `Date` | no | actualització |

### `events` — `Event`

Definició: [`apps/api/src/modules/event/event.entity.ts`](../apps/api/src/modules/event/event.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `eventType` | `enum` | `EventType` | no | enum `EventType` |
| `title` | `varchar` | `string` | no | — |
| `description` | `text` | `string` | sí | — |
| `date` | `date` | `Date` | no | — |
| `startTime` | `varchar` | `string` | sí | — |
| `location` | `varchar` | `string` | sí | — |
| `locationUrl` | `varchar` | `string` | sí | — |
| `information` | `text` | `string` | sí | — |
| `notes` | `text` | `string` | sí | — |
| `countsForStatistics` | `—` | `boolean` | no | default `true` |
| `metadata` | `jsonb` | `RehearsalMetadata \| PerformanceMetadata` | no | — |
| `attendanceSummary` | `jsonb` | `AttendanceSummary` | no | default `DEFAULT_ATTENDANCE_SUMMARY` |
| `attendanceRevision` | `int` | `number` | no | default `0` |
| `attendances` | `relation` | `Attendance[]` | no | OneToMany → `Attendance` |
| `segments` | `relation` | `EventSegment[]` | no | OneToMany → `EventSegment` |
| `legacyId` | `varchar` | `string` | sí | unique |
| `legacyType` | `varchar` | `string` | sí | — |
| `lastSyncedAt` | `timestamptz` | `Date` | sí | — |
| `createdAt` | `timestamptz` | `Date` | no | creació |
| `updatedAt` | `timestamptz` | `Date` | no | actualització |

### `figure_instances` — `FigureInstance`

Definició: [`apps/api/src/modules/event-segment/entities/figure-instance.entity.ts`](../apps/api/src/modules/event-segment/entities/figure-instance.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `segment` | `relation` | `EventSegment` | no | ManyToOne → `EventSegment`, onDelete CASCADE |
| `figureTemplate` | `relation` | `FigureTemplate` | sí | ManyToOne → `FigureTemplate`, onDelete RESTRICT |
| `label` | `varchar` | `string` | sí | — |
| `sortOrder` | `int` | `number` | no | — |
| `figureMode` | `enum` | `FigureMode` | no | enum `FigureMode`, default `FigureMode.COMPLETA` |
| `snapshotted` | `boolean` | `boolean` | no | default `false` |
| `numberOfCordons` | `int` | `number` | sí | — |
| `cordonsObertsEnabled` | `boolean` | `boolean` | no | default `true` |
| `projectionX` | `float` | `number` | sí | — |
| `projectionY` | `float` | `number` | sí | — |
| `projectionScale` | `float` | `number` | no | default `1.0` |
| `projectionAngle` | `float` | `number` | sí | — |
| `troncPanelX` | `float` | `number` | sí | — |
| `troncPanelY` | `float` | `number` | sí | — |
| `troncPanelWidth` | `float` | `number` | sí | — |
| `troncPanelHeight` | `float` | `number` | sí | — |
| `instanceNodes` | `relation` | `InstanceNode[]` | no | OneToMany → `node` |
| `assignments` | `relation` | `NodeAssignment[]` | no | OneToMany → `a` |
| `createdAt` | `timestamptz` | `Date` | no | creació |
| `updatedAt` | `timestamptz` | `Date` | no | actualització |

### `figure_nodes` — `FigureNode`

Definició: [`apps/api/src/modules/figure/entities/figure-node.entity.ts`](../apps/api/src/modules/figure/entities/figure-node.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `template` | `relation` | `FigureTemplate` | no | ManyToOne → `FigureTemplate` |
| `label` | `varchar` | `string` | no | — |
| `zone` | `enum` | `FigureZone` | no | enum `FigureZone` |
| `positionType` | `varchar` | `string` | sí | — |
| `x` | `float` | `number` | no | — |
| `y` | `float` | `number` | no | — |
| `z` | `int` | `number` | no | default `0` |
| `width` | `float` | `number` | no | — |
| `height` | `float` | `number` | no | — |
| `rotation` | `float` | `number` | no | default `0` |
| `color` | `varchar` | `string` | sí | — |
| `shape` | `enum` | `NodeShape` | no | enum `NodeShape` |
| `sortOrder` | `int` | `number` | no | default `0` |
| `climbIndicator` | `varchar` | `string` | sí | — |
| `ringLevel` | `int` | `number` | sí | — |
| `originNodeId` | `uuid` | `string` | sí | — |
| `renglaId` | `uuid` | `string` | sí | — |
| `renglaPosition` | `int` | `number` | sí | — |
| `standsOnNodeIds` | `uuid` | `string[]` | no | — |
| `metadata` | `jsonb` | `Record<string, unknown>` | no | — |
| `createdAt` | `timestamptz` | `Date` | no | creació |
| `updatedAt` | `timestamptz` | `Date` | no | actualització |

### `figure_templates` — `FigureTemplate`

Definició: [`apps/api/src/modules/figure/entities/figure-template.entity.ts`](../apps/api/src/modules/figure/entities/figure-template.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `name` | `varchar` | `string` | no | unique |
| `slug` | `varchar` | `string` | no | unique |
| `description` | `text` | `string` | sí | — |
| `direction` | `float` | `number` | no | default `0` |
| `metadata` | `jsonb` | `Record<string, unknown>` | no | — |
| `nodes` | `relation` | `FigureNode[]` | no | OneToMany → `FigureNode` |
| `rengles` | `relation` | `Rengla[]` | no | OneToMany → `Rengla` |
| `instances` | `relation` | `FigureInstance[]` | no | OneToMany → `FigureInstance` |
| `createdAt` | `timestamptz` | `Date` | no | creació |
| `updatedAt` | `timestamptz` | `Date` | no | actualització |

### `instance_nodes` — `InstanceNode`

Definició: [`apps/api/src/modules/event-segment/entities/instance-node.entity.ts`](../apps/api/src/modules/event-segment/entities/instance-node.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `figureInstance` | `relation` | `FigureInstance` | no | ManyToOne → `instance` |
| `sourceNodeId` | `uuid` | `string` | sí | — |
| `originNodeId` | `uuid` | `string` | sí | — |
| `label` | `varchar` | `string` | no | — |
| `zone` | `enum` | `FigureZone` | no | enum `FigureZone` |
| `positionType` | `varchar` | `string` | sí | — |
| `x` | `float` | `number` | no | — |
| `y` | `float` | `number` | no | — |
| `z` | `int` | `number` | no | default `0` |
| `width` | `float` | `number` | no | — |
| `height` | `float` | `number` | no | — |
| `rotation` | `float` | `number` | no | default `0` |
| `color` | `varchar` | `string` | sí | — |
| `shape` | `enum` | `NodeShape` | no | enum `NodeShape` |
| `sortOrder` | `int` | `number` | no | default `0` |
| `climbIndicator` | `varchar` | `string` | sí | — |
| `ringLevel` | `int` | `number` | sí | — |
| `renglaId` | `uuid` | `string` | sí | — |
| `renglaPosition` | `int` | `number` | sí | — |
| `standsOnNodeIds` | `uuid` | `string[]` | no | — |
| `metadata` | `jsonb` | `Record<string, unknown>` | no | — |
| `isAdHoc` | `boolean` | `boolean` | no | default `false` |
| `createdBy` | `relation` | `User` | sí | ManyToOne → `undefined`, onDelete SET NULL |
| `createdById` | `uuid` | `string` | sí | — |
| `createdAt` | `timestamptz` | `Date` | no | creació |

### `legal_documents` — `LegalDocument`

Definició: [`apps/api/src/modules/legal/legal-document.entity.ts`](../apps/api/src/modules/legal/legal-document.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `type` | `enum` | `LegalDocumentType` | no | enum `LegalDocumentType` |
| `version` | `int` | `number` | no | — |
| `content` | `text` | `string` | no | — |
| `isActive` | `boolean` | `boolean` | no | default `false` |
| `requiresConsent` | `boolean` | `boolean` | no | default `false` |
| `publishedAt` | `timestamptz` | `Date` | sí | — |
| `createdAt` | `timestamptz` | `Date` | no | creació |
| `updatedAt` | `timestamptz` | `Date` | no | actualització |

### `news` — `News`

Definició: [`apps/api/src/modules/news/news.entity.ts`](../apps/api/src/modules/news/news.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `title` | `varchar` | `string` | no | — |
| `body` | `text` | `string` | no | — |
| `publishedAt` | `timestamptz` | `Date` | sí | — |
| `createdBy` | `uuid` | `string` | sí | — |
| `sendPush` | `boolean` | `boolean` | no | default `false` |
| `pushSentAt` | `timestamptz` | `Date` | sí | — |
| `createdAt` | `timestamptz` | `Date` | no | creació |
| `updatedAt` | `timestamptz` | `Date` | no | actualització |

### `node_assignments` — `NodeAssignment`

Definició: [`apps/api/src/modules/node-assignment/entities/node-assignment.entity.ts`](../apps/api/src/modules/node-assignment/entities/node-assignment.entity.ts)

**Unique:** `figureInstance + instanceNode`

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `figureInstance` | `relation` | `FigureInstance` | no | ManyToOne → `FigureInstance` |
| `instanceNode` | `relation` | `InstanceNode` | no | ManyToOne → `InstanceNode`, onDelete RESTRICT |
| `person` | `relation` | `Person` | no | ManyToOne → `Person`, onDelete RESTRICT |
| `segment` | `relation` | `EventSegment` | no | ManyToOne → `EventSegment`, onDelete CASCADE |
| `createdAt` | `timestamptz` | `Date` | no | creació |
| `updatedAt` | `timestamptz` | `Date` | no | actualització |

### `notification_logs` — `NotificationLog`

Definició: [`apps/api/src/modules/push-notification/entities/notification-log.entity.ts`](../apps/api/src/modules/push-notification/entities/notification-log.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `title` | `varchar` | `string` | no | — |
| `body` | `varchar` | `string` | no | — |
| `url` | `varchar` | `string` | sí | — |
| `target` | `jsonb` | `NotificationTarget` | no | — |
| `recipientCount` | `int` | `number` | no | — |
| `source` | `enum` | `NotificationSource` | no | enum `NotificationSource` |
| `scheduleId` | `uuid` | `string` | sí | — |
| `triggeredEventId` | `uuid` | `string` | sí | — |
| `triggeredByUserId` | `uuid` | `string` | sí | — |
| `sentAt` | `timestamptz` | `Date` | no | creació |

### `notification_schedules` — `NotificationSchedule`

Definició: [`apps/api/src/modules/push-notification/entities/notification-schedule.entity.ts`](../apps/api/src/modules/push-notification/entities/notification-schedule.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `title` | `varchar` | `string` | no | — |
| `body` | `varchar` | `string` | no | — |
| `linkedEvent` | `jsonb` | `EventReference` | sí | — |
| `linkTo` | `enum` | `NotificationLinkType` | no | enum `NotificationLinkType` |
| `url` | `varchar` | `string` | sí | — |
| `target` | `jsonb` | `NotificationTarget` | no | — |
| `scheduleType` | `enum` | `NotificationScheduleType` | no | enum `NotificationScheduleType` |
| `ruleConfig` | `jsonb` | `NotificationScheduleRuleConfig` | no | — |
| `isActive` | `boolean` | `boolean` | no | default `true` |
| `createdByUserId` | `uuid` | `string` | sí | — |
| `createdAt` | `timestamptz` | `Date` | no | creació |
| `updatedAt` | `timestamptz` | `Date` | no | actualització |

### `person_delegates` — `PersonDelegate`

Definició: [`apps/api/src/modules/person-delegate/person-delegate.entity.ts`](../apps/api/src/modules/person-delegate/person-delegate.entity.ts)

**Unique:** `user + person`

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `user` | `relation` | `User` | no | ManyToOne → `User`, onDelete CASCADE |
| `person` | `relation` | `Person` | no | ManyToOne → `Person`, onDelete CASCADE |
| `delegateType` | `enum` | `DelegateType` | no | enum `DelegateType` |
| `isActive` | `boolean` | `boolean` | no | default `true` |
| `isPrimary` | `boolean` | `boolean` | no | default `false` |
| `createdAt` | `timestamptz` | `Date` | no | creació |
| `updatedAt` | `timestamptz` | `Date` | no | actualització |

### `persons` — `Person`

Definició: [`apps/api/src/modules/person/person.entity.ts`](../apps/api/src/modules/person/person.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `name` | `varchar` | `string` | no | — |
| `firstSurname` | `varchar` | `string` | no | — |
| `secondSurname` | `varchar` | `string` | sí | — |
| `alias` | `varchar` | `string` | no | unique |
| `phone` | `varchar` | `string` | sí | — |
| `birthDate` | `date` | `Date` | sí | — |
| `shoulderHeight` | `int` | `number` | sí | — |
| `gender` | `enum` | `Gender` | sí | enum `Gender` |
| `isXicallaManual` | `boolean` | `boolean` | no | default `false` |
| `isActive` | `boolean` | `boolean` | no | default `true` |
| `isMember` | `boolean` | `boolean` | no | default `false` |
| `isProvisional` | `boolean` | `boolean` | no | default `false` |
| `availability` | `enum` | `AvailabilityStatus` | no | enum `AvailabilityStatus`, default `AvailabilityStatus.AVAILABLE` |
| `onboardingStatus` | `enum` | `OnboardingStatus` | no | enum `OnboardingStatus`, default `OnboardingStatus.NOT_APPLICABLE` |
| `notes` | `text` | `string` | sí | — |
| `notesEmoji` | `varchar` | `string` | sí | — |
| `shirtDate` | `date` | `Date` | sí | — |
| `joinDate` | `date` | `Date` | sí | — |
| `legacyId` | `varchar` | `string` | sí | — |
| `lastSyncedAt` | `timestamptz` | `Date` | sí | — |
| `positions` | `relation` | `Tag[]` | no | ManyToMany → `Tag` |
| `user` | `relation` | `Relation<User>` | sí | OneToOne → `User` |
| `mentor` | `relation` | `Person` | sí | ManyToOne → `Person` |
| `createdAt` | `timestamptz` | `Date` | no | creació |
| `updatedAt` | `timestamptz` | `Date` | no | actualització |

### `positions` — `Tag`

Definició: [`apps/api/src/modules/tag/tag.entity.ts`](../apps/api/src/modules/tag/tag.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `name` | `varchar` | `string` | no | unique |
| `slug` | `varchar` | `string` | no | unique |
| `shortDescription` | `varchar` | `string` | sí | — |
| `longDescription` | `text` | `string` | sí | — |
| `color` | `varchar` | `string` | sí | — |
| `positionTypes` | `text` | `string[]` | no | — |
| `category` | `varchar` | `TagCategory` | no | — |
| `createdAt` | `timestamptz` | `Date` | no | creació |
| `updatedAt` | `timestamptz` | `Date` | no | actualització |

### `push_subscriptions` — `PushSubscription`

Definició: [`apps/api/src/modules/push-notification/entities/push-subscription.entity.ts`](../apps/api/src/modules/push-notification/entities/push-subscription.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `user` | `relation` | `Relation<User>` | no | ManyToOne → `undefined`, onDelete CASCADE |
| `userId` | `uuid` | `string` | no | — |
| `endpoint` | `varchar` | `string` | no | unique |
| `keys` | `jsonb` | `{ p256dh: string; auth: string }` | no | — |
| `userAgent` | `varchar` | `string` | sí | — |
| `isActive` | `boolean` | `boolean` | no | default `true` |
| `lastUsedAt` | `timestamptz` | `Date` | sí | — |
| `createdAt` | `timestamptz` | `Date` | no | creació |
| `updatedAt` | `timestamptz` | `Date` | no | actualització |

### `refresh_tokens` — `RefreshToken`

Definició: [`apps/api/src/modules/auth/entities/refresh-token.entity.ts`](../apps/api/src/modules/auth/entities/refresh-token.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `user` | `relation` | `User` | no | ManyToOne → `User`, onDelete CASCADE |
| `userId` | `uuid` | `string` | no | — |
| `tokenHash` | `varchar` | `string` | no | unique |
| `family` | `uuid` | `string` | no | — |
| `clientType` | `enum` | `ClientType` | no | enum `ClientType` |
| `userAgent` | `varchar` | `string` | sí | — |
| `expiresAt` | `timestamptz` | `Date` | no | — |
| `usedAt` | `timestamptz` | `Date` | sí | — |
| `revokedAt` | `timestamptz` | `Date` | sí | — |
| `createdAt` | `timestamptz` | `Date` | no | creació |

### `rengles` — `Rengla`

Definició: [`apps/api/src/modules/figure/entities/rengla.entity.ts`](../apps/api/src/modules/figure/entities/rengla.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `template` | `relation` | `FigureTemplate` | no | ManyToOne → `FigureTemplate` |
| `name` | `varchar` | `string` | sí | — |
| `sortOrder` | `int` | `number` | no | default `0` |
| `createdAt` | `timestamptz` | `Date` | no | creació |

### `seasons` — `Season`

Definició: [`apps/api/src/modules/season/season.entity.ts`](../apps/api/src/modules/season/season.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `name` | `—` | `string` | no | unique |
| `startDate` | `date` | `Date` | no | — |
| `endDate` | `date` | `Date` | no | — |
| `description` | `text` | `string` | sí | — |
| `legacyId` | `varchar` | `string` | sí | unique |
| `createdAt` | `timestamptz` | `Date` | no | creació |
| `updatedAt` | `timestamptz` | `Date` | no | actualització |

### `users` — `User`

Definició: [`apps/api/src/modules/user/user.entity.ts`](../apps/api/src/modules/user/user.entity.ts)

| Camp | Tipus DB | Tipus TS | Nullable | Notes |
|------|----------|----------|----------|-------|
| `id` | `—` | `string` | no | PK |
| `email` | `varchar` | `string` | sí | unique |
| `passwordHash` | `varchar` | `string` | sí | — |
| `role` | `enum` | `UserRole` | no | enum `UserRole`, default `UserRole.MEMBER` |
| `isActive` | `boolean` | `boolean` | no | default `false` |
| `inviteToken` | `varchar` | `string` | sí | — |
| `inviteExpiresAt` | `timestamptz` | `Date` | sí | — |
| `resetToken` | `varchar` | `string` | sí | — |
| `resetExpiresAt` | `timestamptz` | `Date` | sí | — |
| `privacyPolicyAcceptedAt` | `timestamptz` | `Date` | sí | — |
| `privacyPolicyVersion` | `int` | `number` | sí | — |
| `pwaInstalledAt` | `timestamptz` | `Date` | sí | — |
| `createdAt` | `timestamptz` | `Date` | no | creació |
| `updatedAt` | `timestamptz` | `Date` | no | actualització |
| `person` | `relation` | `Relation<Person>` | sí | OneToOne → `undefined` |

<!-- END:AUTO -->

---

## Pendent de modelar

| Entitat | Quan | Descripció |
|---------|------|------------|
| `Notification` | amb el push de la PWA | Notificacions push/email |
| `Colla` | multi-tenant | Arrel del model; caldrà `collaId` al JWT i als guards (vegeu [[DEBT]] SEC4) |

`LegalDocument` i `AuditLog` (compliment LOPDGDD/RGPD) ja estan modelats — vegeu la secció
**Entitats** més amunt i [[GDPR_COMPLIANCE]]. Pendent (ajornat): `anonymizedAt` a `Person` per al
dret a l'oblit, vegeu [[DEBT]] SEC5.

Els camps sensibles (`email`, `phone`, `birthDate`) encara no s'encripten en repòs: [[DEBT]] SEC3.

---

*Veïns: [[PINYES_MODULE]] · [[SYNC_ARCHITECTURE]] · [[AUTH_FLOW]] · [[DEBT]] · [[MAP]]*
