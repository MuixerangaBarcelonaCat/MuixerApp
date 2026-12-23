import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import {
  AttendanceStatus,
  EventType,
  FigureZone,
  buildAbsenceStreak,
} from '@muixer/shared';
import {
  IntegrationDb,
  realRepositoryProviders,
  setupIntegrationDb,
  teardownIntegrationDb,
} from '../../test-integration/integration-db';
import { addDaysToDateOnly, getLocalToday } from '../../common/utils/date.util';
import { SeasonService } from '../season/season.service';
import { Season } from '../season/season.entity';
import { Event } from '../event/event.entity';
import {
  StatisticsFactsRepository,
  StatisticsRange,
} from './statistics-facts.repository';

/**
 * Temporada en curs amb 3 assajos i 1 actuació passats, 1 assaig que no compta per a estadístiques,
 * 1 assaig futur i 1 assaig d'una temporada anterior. Plantilla «Piló» amb una instància per esdeveniment.
 * A: ASSISTIT a tot, segona a totes les figures. B: assignat a l'actuació però NO_VAIG.
 * C: creat després del 2n assaig, sense cap fila d'assistència. D: xicalla, assistix a un assaig.
 */
describe('StatisticsFactsRepository (integration)', () => {
  let db: IntegrationDb;
  let repo: StatisticsFactsRepository;

  const today = getLocalToday();
  const day = (offset: number) => addDaysToDateOnly(today, offset);

  let seasonId: string;
  let templateId: string;
  let tagId: string;
  const events: Record<string, string> = {};
  const persons: Record<string, string> = {};

  const id = async (
    ds: DataSource,
    sql: string,
    params: unknown[] = [],
  ): Promise<string> =>
    ((await ds.query(sql, params)) as { id: string }[])[0].id;

  const insertEvent = (
    key: string,
    type: EventType,
    offset: number,
    countsForStatistics = true,
  ) =>
    id(
      db.dataSource,
      `INSERT INTO "events" ("eventType", title, date, "countsForStatistics") VALUES ($1, $2, $3, $4) RETURNING id`,
      [type, key, day(offset), countsForStatistics],
    ).then((eventId) => (events[key] = eventId));

  const insertPerson = (
    alias: string,
    createdOffset: number,
    extra: { xicalla?: boolean; isActive?: boolean } = {},
  ) =>
    id(
      db.dataSource,
      `INSERT INTO "persons" (name, "firstSurname", alias, "isXicallaManual", "isActive", "createdAt")
       VALUES ($1, 'Estad', $1, $2, $3, $4::date + time '12:00') RETURNING id`,
      [
        alias,
        extra.xicalla ?? false,
        extra.isActive ?? true,
        day(createdOffset),
      ],
    ).then((personId) => (persons[alias] = personId));

  const attend = (person: string, event: string, status: AttendanceStatus) =>
    db.dataSource.query(
      `INSERT INTO "attendances" (status, "personId", "eventId") VALUES ($1, $2, $3)`,
      [status, persons[person], events[event]],
    );

  /** One segment + one «Piló» instance per event; returns the instance and segment ids. */
  const instances: Record<string, { instanceId: string; segmentId: string }> =
    {};
  const createInstance = async (event: string) => {
    const segmentId = await id(
      db.dataSource,
      `INSERT INTO "event_segments" ("eventId", name, "sortOrder") VALUES ($1, 'Ronda', 0) RETURNING id`,
      [events[event]],
    );
    const instanceId = await id(
      db.dataSource,
      `INSERT INTO "figure_instances" ("segmentId", "figureTemplateId", "sortOrder", "snapshotted")
       VALUES ($1, $2, 0, true) RETURNING id`,
      [segmentId, templateId],
    );
    instances[event] = { instanceId, segmentId };
  };

  const assign = async (
    person: string,
    event: string,
    zone: string,
    positionType: string,
    z: number,
  ) => {
    const { instanceId, segmentId } = instances[event];
    const nodeId = await id(
      db.dataSource,
      `INSERT INTO "instance_nodes" ("figureInstanceId", label, zone, "positionType", z, x, y, width, height, shape)
       VALUES ($1, 'N', $2, $3, $4, 0, 0, 1, 40, 'RECTANGLE') RETURNING id`,
      [instanceId, zone, positionType, z],
    );
    await db.dataSource.query(
      `INSERT INTO "node_assignments" ("figureInstanceId", "instanceNodeId", "personId", "segmentId")
       VALUES ($1, $2, $3, $4)`,
      [instanceId, nodeId, persons[person], segmentId],
    );
  };

  const currentRange = () => repo.resolveRange({});

  beforeAll(async () => {
    db = await setupIntegrationDb();

    const module = await Test.createTestingModule({
      providers: [
        StatisticsFactsRepository,
        SeasonService,
        { provide: DataSource, useValue: db.dataSource },
        ...realRepositoryProviders(db.dataSource, [Season, Event]),
      ],
    }).compile();
    repo = module.get(StatisticsFactsRepository);

    seasonId = await id(
      db.dataSource,
      `INSERT INTO "seasons" (name, "startDate", "endDate") VALUES ('Actual', $1, $2) RETURNING id`,
      [day(-100), day(180)],
    );
    await db.dataSource.query(
      `INSERT INTO "seasons" (name, "startDate", "endDate") VALUES ('Anterior', $1, $2)`,
      [day(-465), day(-101)],
    );
    templateId = await id(
      db.dataSource,
      `INSERT INTO "figure_templates" (name, slug) VALUES ('Piló', 'pilo') RETURNING id`,
    );
    tagId = await id(
      db.dataSource,
      `INSERT INTO "positions" (name, slug, category, "positionTypes")
       VALUES ('Estad Segones', 'segones-estad', 'TRONC', ARRAY['segona', 'terç', 'segona']) RETURNING id`,
    );

    await insertEvent('anterior', EventType.ASSAIG, -200);
    await insertEvent('assaig1', EventType.ASSAIG, -30);
    await insertEvent('assaig2', EventType.ASSAIG, -20);
    await insertEvent('exclos', EventType.ASSAIG, -15, false);
    await insertEvent('assaig3', EventType.ASSAIG, -10);
    await insertEvent('actuacio', EventType.ACTUACIO, -5);
    await insertEvent('futur', EventType.ASSAIG, 5);
    for (const event of Object.keys(events)) await createInstance(event);

    await insertPerson('A', -400);
    await insertPerson('B', -400);
    await insertPerson('C', -15);
    await insertPerson('D', -400, { xicalla: true });
    await insertPerson('E', -400, { isActive: false });

    await db.dataSource.query(
      `INSERT INTO "person_positions" ("personsId", "positionsId") VALUES ($1, $2)`,
      [persons.A, tagId],
    );

    for (const event of Object.keys(events)) {
      await attend('A', event, AttendanceStatus.ASSISTIT);
      await assign('A', event, 'TRONC', 'segona', 1);
    }
    await attend('B', 'actuacio', AttendanceStatus.NO_VAIG);
    await assign('B', 'actuacio', 'PINYA', 'mans', 0);
    await attend('D', 'assaig2', AttendanceStatus.ASSISTIT);
    // A PENDENT row is the same as no row: C did not exist at assaig2, so it stays out.
    await attend('C', 'assaig2', AttendanceStatus.PENDENT);
    await attend('E', 'assaig1', AttendanceStatus.ASSISTIT);
    await assign('E', 'actuacio', 'DIRECTION', 'direccio-tronc', 0);
  });

  afterAll(async () => {
    await teardownIntegrationDb(db);
  });

  describe('resolveRange', () => {
    it('defaults to the current season, up to yesterday', async () => {
      const range = await currentRange();

      expect(range).toEqual(
        expect.objectContaining({ from: day(-100), to: day(-1), today }),
      );
    });

    it('uses the requested season and carries the filters', async () => {
      const range = await repo.resolveRange({
        seasonId,
        eventType: EventType.ACTUACIO,
      });

      expect(range).toEqual(
        expect.objectContaining({
          from: day(-100),
          to: day(-1),
          eventType: EventType.ACTUACIO,
        }),
      );
    });

    it('allHistory returns from = first computable event date and to = yesterday', async () => {
      const range = await repo.resolveRange({ allHistory: true });

      const [{ min }] = (await db.dataSource.query(
        `SELECT to_char(min(date), 'YYYY-MM-DD') AS min FROM events WHERE "countsForStatistics"`,
      )) as { min: string }[];
      expect(range).toEqual(
        expect.objectContaining({ from: min, to: day(-1), today }),
      );
      expect(range.from < day(-100)).toBe(true);
    });

    it('seasonId is ignored when allHistory is true', async () => {
      const all = await repo.resolveRange({ allHistory: true });
      const withSeason = await repo.resolveRange({
        allHistory: true,
        seasonId,
      });

      expect(withSeason).toEqual(all);
    });

    it('allHistory without events gives an empty range (from > to)', async () => {
      await db.dataSource.query(
        `UPDATE events SET "countsForStatistics" = false`,
      );
      try {
        const range = await repo.resolveRange({ allHistory: true });

        expect(range.from > range.to).toBe(true);
        expect(await repo.findPopulation(range)).toEqual([]);
        expect(await repo.findFacts(range)).toEqual([]);
      } finally {
        await db.dataSource.query(
          `UPDATE events SET "countsForStatistics" = true WHERE title <> 'exclos'`,
        );
      }
    });

    it('throws NotFoundException for an unknown season', async () => {
      await expect(
        repo.resolveRange({ seasonId: '00000000-0000-4000-8000-000000000000' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('findFacts', () => {
    it('returns only facts from computable events in range', async () => {
      const facts = await repo.findFacts(await currentRange());

      const eventIds = new Set(facts.map((f) => f.eventId));
      expect(eventIds).toEqual(
        new Set([
          events.assaig1,
          events.assaig2,
          events.assaig3,
          events.actuacio,
        ]),
      );
    });

    it('maps every field, dates as YYYY-MM-DD', async () => {
      const facts = await repo.findFacts(await currentRange());

      expect(
        facts.find(
          (f) => f.personId === persons.A && f.eventId === events.assaig1,
        ),
      ).toEqual({
        personId: persons.A,
        eventId: events.assaig1,
        eventType: EventType.ASSAIG,
        eventDate: day(-30),
        eventTitle: 'assaig1',
        segmentId: instances.assaig1.segmentId,
        instanceId: instances.assaig1.instanceId,
        templateId,
        templateName: 'Piló',
        zone: 'TRONC',
        positionType: 'segona',
        z: 1,
        isAdHoc: false,
        figureMode: 'COMPLETA',
        attendanceStatus: AttendanceStatus.ASSISTIT,
      });
    });

    it('resolves the attendance status of the assigned person', async () => {
      const facts = await repo.findFacts(await currentRange());

      expect(
        facts.find((f) => f.personId === persons.B)?.attendanceStatus,
      ).toBe(AttendanceStatus.NO_VAIG);
      // Inactive persons still produce facts (Figures/Direccions need them); no row → PENDENT.
      expect(
        facts.find((f) => f.personId === persons.E)?.attendanceStatus,
      ).toBe(AttendanceStatus.PENDENT);
    });

    it('filters by event type and keeps every zone (the service picks them)', async () => {
      const ofType = await repo.findFacts(
        await repo.resolveRange({ eventType: EventType.ACTUACIO }),
      );

      expect(new Set(ofType.map((f) => f.eventId))).toEqual(
        new Set([events.actuacio]),
      );
      expect(ofType.some((f) => f.zone === FigureZone.TRONC)).toBe(true);
      expect(ofType.some((f) => f.zone === FigureZone.DIRECTION)).toBe(true);
    });

    it('restricts to personIds and, with allHistory, reaches previous seasons but never excluded or future events', async () => {
      const facts = await repo.findFacts(await repo.resolveRange({ allHistory: true }), {
        personIds: [persons.A],
      });

      expect(new Set(facts.map((f) => f.personId))).toEqual(
        new Set([persons.A]),
      );
      expect(new Set(facts.map((f) => f.eventId))).toEqual(
        new Set([
          events.anterior,
          events.assaig1,
          events.assaig2,
          events.assaig3,
          events.actuacio,
        ]),
      );
    });
  });

  describe('findAttendances', () => {
    it('only counts the events a person existed at (created after → not in the denominator)', async () => {
      const rows = await repo.findAttendances(await currentRange(), [
        persons.C,
      ]);

      expect(rows).toEqual(
        expect.arrayContaining([
          {
            personId: persons.C,
            eventId: events.assaig3,
            eventType: EventType.ASSAIG,
            eventDate: day(-10),
            status: AttendanceStatus.PENDENT,
          },
          {
            personId: persons.C,
            eventId: events.actuacio,
            eventType: EventType.ACTUACIO,
            eventDate: day(-5),
            status: AttendanceStatus.PENDENT,
          },
        ]),
      );
      expect(rows).toHaveLength(2);
    });

    it('defaults to the population and uses the stored status', async () => {
      const rows = await repo.findAttendances(await currentRange());

      expect(new Set(rows.map((r) => r.personId))).toEqual(
        new Set([persons.A, persons.B, persons.D]),
      );
      expect(
        rows
          .filter((r) => r.personId === persons.A)
          .every((r) => r.status === AttendanceStatus.ASSISTIT),
      ).toBe(true);
      expect(
        rows.find(
          (r) => r.personId === persons.B && r.eventId === events.actuacio,
        )?.status,
      ).toBe(AttendanceStatus.NO_VAIG);
      expect(rows.filter((r) => r.personId === persons.B)).toHaveLength(4);
    });
  });

  describe('findEventResponses', () => {
    const byEvent = (rows: { eventId: string; eligible: number; responded: number }[], event: string) =>
      rows.find((r) => r.eventId === events[event]);

    it('counts only answers as responses and persons that existed at the event as eligible', async () => {
      const rows = await repo.findEventResponses(await currentRange());

      // A ASSISTIT without respondedAt (roll call) is no answer; E is inactive and not counted.
      expect(byEvent(rows, 'assaig1')).toEqual(expect.objectContaining({ eligible: 3, responded: 0 }));
      // C did not exist yet at assaig2.
      expect(byEvent(rows, 'assaig2')).toEqual(expect.objectContaining({ eligible: 3, responded: 0 }));
      expect(byEvent(rows, 'actuacio')).toEqual(expect.objectContaining({ eligible: 4, responded: 1 }));
      expect(byEvent(rows, 'exclos')).toBeUndefined();
      expect(byEvent(rows, 'futur')).toBeUndefined();
    });

    it('counts ANIRE and ASSISTIT with respondedAt as responses, and keeps inactive persons who took part with includeInactive', async () => {
      await db.dataSource.query(
        `INSERT INTO "attendances" (status, "personId", "eventId", "respondedAt") VALUES ($1, $2, $3, now())`,
        [AttendanceStatus.ASSISTIT, persons.D, events.assaig3],
      );
      await db.dataSource.query(
        `INSERT INTO "attendances" (status, "personId", "eventId") VALUES ($1, $2, $3)`,
        [AttendanceStatus.ANIRE, persons.C, events.assaig3],
      );
      try {
        const range = await currentRange();
        const rows = await repo.findEventResponses(range);
        expect(byEvent(rows, 'assaig3')).toEqual(expect.objectContaining({ eligible: 4, responded: 2 }));

        const all = await repo.findEventResponses({ ...range, includeInactive: true });
        expect(byEvent(all, 'assaig1')).toEqual(expect.objectContaining({ eligible: 4, responded: 0 }));
        expect(byEvent(all, 'assaig3')).toEqual(expect.objectContaining({ eligible: 4 }));
      } finally {
        await db.dataSource.query(`DELETE FROM "attendances" WHERE "eventId" = $1 AND "personId" = ANY($2::uuid[])`, [
          events.assaig3,
          [persons.C, persons.D],
        ]);
      }
    });

    it('leaves provisional persons out of both eligible and responded', async () => {
      const range = await currentRange();
      const before = await repo.findEventResponses(range);
      const beforeAll = await repo.findEventResponses({ ...range, includeInactive: true });
      const provisional = await id(
        db.dataSource,
        `INSERT INTO "persons" (name, "firstSurname", alias, "isProvisional", "createdAt")
         VALUES ('~R', '', '~R', true, $1::date) RETURNING id`,
        [day(-400)],
      );
      await db.dataSource.query(
        `INSERT INTO "attendances" (status, "personId", "eventId") VALUES ($1, $2, $3)`,
        [AttendanceStatus.ANIRE, provisional, events.assaig3],
      );
      try {
        expect(await repo.findEventResponses(range)).toEqual(before);
        expect(await repo.findEventResponses({ ...range, includeInactive: true })).toEqual(beforeAll);
      } finally {
        await db.dataSource.query(`DELETE FROM "attendances" WHERE "personId" = $1`, [provisional]);
        await db.dataSource.query(`DELETE FROM persons WHERE id = $1`, [provisional]);
      }
    });

    it('narrows to the event type and tag, and is empty for an empty range', async () => {
      const range = await currentRange();
      const rehearsals = await repo.findEventResponses({ ...range, eventType: EventType.ASSAIG });
      expect(byEvent(rehearsals, 'actuacio')).toBeUndefined();
      const tagged = await repo.findEventResponses({ ...range, tagIds: [tagId] });
      expect(byEvent(tagged, 'actuacio')).toEqual(expect.objectContaining({ eligible: 1, responded: 0 }));
      expect(await repo.findEventResponses({ ...range, from: day(10), to: day(9) })).toEqual([]);
    });
  });

  describe('findPopulation', () => {
    it('lists active persons with a computable ASSISTIT or an assignment in range', async () => {
      const population = await repo.findPopulation(await currentRange());

      expect(population).toEqual([
        { id: persons.A, alias: 'A' },
        { id: persons.B, alias: 'B' },
        { id: persons.D, alias: 'D' },
      ]);
    });

    it('includeInactive keeps inactive persons in findPopulation', async () => {
      const range = await repo.resolveRange({});
      const active = await repo.findPopulation(range);
      const inactive = await insertPerson('Inactiu', -400, { isActive: false });
      await attend('Inactiu', 'assaig1', AttendanceStatus.ASSISTIT);

      try {
        const without = await repo.findPopulation(range);
        const withInactive = await repo.findPopulation({
          ...range,
          includeInactive: true,
        });

        expect(without.map((p) => p.id)).toEqual(active.map((p) => p.id));
        expect(withInactive.map((p) => p.id)).toContain(inactive);
        expect(without.map((p) => p.id)).not.toContain(inactive);
      } finally {
        await db.dataSource.query(
          `DELETE FROM attendances WHERE "personId" = $1`,
          [inactive],
        );
        await db.dataSource.query(`DELETE FROM persons WHERE id = $1`, [
          inactive,
        ]);
      }
    });

    it('with tagIds returns only tagged persons', async () => {
      const population = await repo.findPopulation(
        await repo.resolveRange({ tagIds: [tagId] }),
      );

      expect(population.map((p) => p.id)).toEqual([persons.A]);
    });
  });

  it('findPersonSummaries maps ids to alias and flags, inactive persons included', async () => {
    expect(await repo.findPersonSummaries([persons.A, persons.E])).toEqual(
      new Map([
        [persons.A, { alias: 'A', isActive: true, isProvisional: false }],
        [persons.E, { alias: 'E', isActive: false, isProvisional: false }],
      ]),
    );
    expect(await repo.findPersonSummaries([])).toEqual(new Map());
  });

  it('findPersonGenders maps ids to gender, null when not reported, unknown ids absent', async () => {
    const genders = await repo.findPersonGenders([persons.A, persons.E, '00000000-0000-4000-8000-000000000000']);
    expect(genders.size).toBe(2);
    expect(genders.has(persons.A)).toBe(true);
    expect(await repo.findPersonGenders([])).toEqual(new Map());
  });

  describe('Persones tab', () => {
    it('findListPersons: participants plus active persons who existed in range, without participation', async () => {
      const list = await repo.findListPersons(await currentRange());

      // C never came but existed: exactly who the absence streak is for.
      expect(list.map(({ id, alias, isActive }) => ({ id, alias, isActive }))).toEqual([
        { id: persons.A, alias: 'A', isActive: true },
        { id: persons.B, alias: 'B', isActive: true },
        { id: persons.C, alias: 'C', isActive: true },
        { id: persons.D, alias: 'D', isActive: true },
      ]);
      // Gender and the derived xicalla flag travel with each row (null gender when not reported).
      expect(list.every((p) => (p.gender === null || typeof p.gender === 'string') && typeof p.isXicalla === 'boolean')).toBe(true);
    });

    it('findListPersons: inactive persons only with includeInactive, and only if they took part in range', async () => {
      const idle = await insertPerson('Inactiu sense res', -400, {
        isActive: false,
      });
      try {
        const list = await repo.findListPersons({
          ...(await currentRange()),
          includeInactive: true,
        });
        expect(list.map((p) => p.id)).toContain(persons.E);
        expect(list.find((p) => p.id === persons.E)?.isActive).toBe(false);
        expect(list.map((p) => p.id)).not.toContain(idle);
      } finally {
        await db.dataSource.query(`DELETE FROM persons WHERE id = $1`, [idle]);
      }
    });

    it('findListPersons: leaves out provisional persons who did not take part, and follows the tags', async () => {
      const provisional = await id(
        db.dataSource,
        `INSERT INTO "persons" (name, "firstSurname", alias, "isProvisional", "createdAt")
         VALUES ('~P', '', '~P', true, $1::date) RETURNING id`,
        [day(-400)],
      );
      try {
        expect(
          (await repo.findListPersons(await currentRange())).map((p) => p.id),
        ).not.toContain(provisional);
        expect(
          await repo.findListPersons(
            await repo.resolveRange({ tagIds: [tagId] }),
          ),
        ).toEqual([expect.objectContaining({ id: persons.A, alias: 'A', isActive: true })]);
      } finally {
        await db.dataSource.query(`DELETE FROM persons WHERE id = $1`, [
          provisional,
        ]);
      }
    });

    it('findListPersons: a person created after the range is left out; an empty range gives nothing', async () => {
      const previous = await repo.resolveRange({ allHistory: true });
      const before = { ...previous, to: day(-101) };
      expect(
        (await repo.findListPersons(before)).map((p) => p.id),
      ).not.toContain(persons.C);
      expect(
        await repo.findListPersons({
          ...before,
          from: before.to,
          to: before.from,
        }),
      ).toEqual([]);
    });

    it('findStreakCandidates: every active, non-provisional person, whether they came or not', async () => {
      const provisional = await id(
        db.dataSource,
        `INSERT INTO "persons" (name, "firstSurname", alias, "isProvisional", "createdAt")
         VALUES ('~P', '', '~P', true, $1::date) RETURNING id`,
        [day(-400)],
      );
      try {
        const candidates = await repo.findStreakCandidates();
        // E is inactive; C never attended.
        expect(candidates.map(({ id, alias, isActive, isProvisional }) => ({ id, alias, isActive, isProvisional }))).toEqual(
          ['A', 'B', 'C', 'D'].map((alias) => ({ id: persons[alias], alias, isActive: true, isProvisional: false })),
        );
        expect(candidates.find((p) => p.id === persons.D)).toMatchObject({ gender: null, isXicalla: true });
      } finally {
        await db.dataSource.query(`DELETE FROM persons WHERE id = $1`, [provisional]);
      }
    });

    it('findStreakAttendances: rows from the last answer on, enough to build every streak', async () => {
      const rows = await repo.findStreakAttendances([
        persons.A,
        persons.B,
        persons.C,
        persons.D,
        persons.E,
      ]);
      const streak = (person: string) =>
        buildAbsenceStreak(rows.filter((r) => r.personId === person));

      expect(streak(persons.A)).toEqual({ rehearsals: 0, performances: 0 });
      // Never answered a rehearsal, all history; NO_VAIG at the actuació breaks that streak.
      expect(streak(persons.B)).toEqual({ rehearsals: 4, performances: 0 });
      // Created after assaig2: only the events after the sign-up count.
      expect(streak(persons.C)).toEqual({ rehearsals: 1, performances: 1 });
      expect(streak(persons.D)).toEqual({ rehearsals: 1, performances: 1 });
      expect(streak(persons.E)).toEqual({ rehearsals: 2, performances: 1 });
      // Only the tail is read: A gets its last rehearsal and its actuació, not the whole history.
      expect(rows.filter((r) => r.personId === persons.A)).toHaveLength(2);
      expect(await repo.findStreakAttendances([])).toEqual([]);
    });

    it('findLastAttendanceDates: latest computable ASSISTIT, whole history, any type', async () => {
      const last = await repo.findLastAttendanceDates([
        persons.A,
        persons.B,
        persons.D,
        persons.E,
      ]);

      expect(last).toEqual(
        new Map([
          [persons.A, day(-5)],
          [persons.D, day(-20)],
          [persons.E, day(-30)],
        ]),
      );
      expect(await repo.findLastAttendanceDates([])).toEqual(new Map());
    });
  });

  it('findSeasonBuckets lists every season by start date as YYYY-MM-DD buckets', async () => {
    const buckets = await repo.findSeasonBuckets();

    expect(buckets).toEqual([
      {
        key: expect.any(String),
        label: 'Anterior',
        from: day(-465),
        to: day(-101),
      },
      { key: seasonId, label: 'Actual', from: day(-100), to: day(180) },
    ]);
  });

  it('findFirstAttendanceDates gives the first computable ASSISTIT of everyone, whole history', async () => {
    const firsts = await repo.findFirstAttendanceDates();

    expect(firsts.get(persons.A)).toBe(day(-200));
    expect(firsts.get(persons.D)).toBe(day(-20));
    // Inactive persons count: they were part of the team.
    expect(firsts.get(persons.E)).toBe(day(-30));
    // NO_VAIG and no answer are not attendance.
    expect(firsts.has(persons.B)).toBe(false);
    expect(firsts.has(persons.C)).toBe(false);
  });

  it('findFirstAttendanceDates ignores excluded and future events', async () => {
    const late = await insertPerson('Tardà', -400);
    await attend('Tardà', 'exclos', AttendanceStatus.ASSISTIT);
    await attend('Tardà', 'futur', AttendanceStatus.ASSISTIT);
    await attend('Tardà', 'actuacio', AttendanceStatus.ASSISTIT);
    try {
      expect((await repo.findFirstAttendanceDates()).get(late)).toBe(day(-5));
    } finally {
      await db.dataSource.query(
        `DELETE FROM attendances WHERE "personId" = $1`,
        [late],
      );
      await db.dataSource.query(`DELETE FROM persons WHERE id = $1`, [late]);
    }
  });

  describe('findXicallaPersonIds', () => {
    it('returns the xicalla of the population', async () => {
      expect(await repo.findXicallaPersonIds(await currentRange())).toEqual(
        new Set([persons.D]),
      );
    });

    it('follows the population filters', async () => {
      expect(
        await repo.findXicallaPersonIds(
          await repo.resolveRange({ tagIds: [tagId] }),
        ),
      ).toEqual(new Set());
    });

    it('is empty for an empty range', async () => {
      const range = await currentRange();
      expect(
        await repo.findXicallaPersonIds({
          ...range,
          from: range.to,
          to: range.from,
        }),
      ).toEqual(new Set());
    });
  });

  describe('Events tab and event view', () => {
    it('findEvent maps one event, any event (excluded or future too); null when unknown', async () => {
      expect(await repo.findEvent(events.exclos)).toEqual({
        id: events.exclos,
        date: day(-15),
        type: EventType.ASSAIG,
        title: 'exclos',
      });
      expect(
        await repo.findEvent('00000000-0000-4000-8000-000000000000'),
      ).toBeNull();
    });

    it('findEventStatuses: everyone who existed at the event with the resolved status', async () => {
      const rows = await repo.findEventStatuses(events.actuacio);
      const byPerson = new Map(rows.map((r) => [r.personId, r]));

      expect(byPerson.get(persons.A)).toEqual({
        personId: persons.A,
        alias: 'A',
        isActive: true,
        isProvisional: false,
        status: AttendanceStatus.ASSISTIT,
      });
      expect(byPerson.get(persons.B)?.status).toBe(AttendanceStatus.NO_VAIG);
      expect(byPerson.get(persons.C)?.status).toBe(AttendanceStatus.PENDENT);
      expect(byPerson.get(persons.E)).toMatchObject({
        status: AttendanceStatus.PENDENT,
        isActive: false,
      });
      // C did not exist yet at assaig2 and its PENDENT row is no answer: left out.
      const earlier = await repo.findEventStatuses(events.assaig2);
      expect(earlier.some((r) => r.personId === persons.C)).toBe(false);
      expect(earlier.find((r) => r.personId === persons.D)?.status).toBe(
        AttendanceStatus.ASSISTIT,
      );
    });

    it('findEventFacts: every assignment of the event, even an excluded or future one', async () => {
      expect(
        (await repo.findEventFacts(events.exclos)).map((f) => f.personId),
      ).toEqual([persons.A]);
      expect(
        (await repo.findEventFacts(events.futur)).map((f) => f.eventId),
      ).toEqual([events.futur]);
      const facts = await repo.findEventFacts(events.actuacio);
      expect(facts.map((f) => f.zone).sort()).toEqual([
        'DIRECTION',
        'PINYA',
        'TRONC',
      ]);
    });

    it('findHistoryFacts: computable past facts of the persons, whole history, both types', async () => {
      const facts = await repo.findHistoryFacts([persons.A]);
      expect(facts.map((f) => f.eventId)).toEqual([
        events.anterior,
        events.assaig1,
        events.assaig2,
        events.assaig3,
        events.actuacio,
      ]);
      expect(await repo.findHistoryFacts([])).toEqual([]);
    });

    it('findEventNodes: tronc, base and pinya nodes of the template instances, with the instance setup', async () => {
      const nodes = await repo.findEventNodes(events.actuacio);
      expect(nodes.map((n) => n.zone).sort()).toEqual(['PINYA', 'TRONC']);
      expect(nodes[0]).toMatchObject({
        instanceId: instances.actuacio.instanceId,
        templateId,
        templateName: 'Piló',
        figureMode: 'COMPLETA',
        numberOfCordons: null,
        cordonsObertsEnabled: true,
        renglaPosition: null,
      });
    });

    it('findEventSegments: segments of the event with their figure instances, in order', async () => {
      const segments = await repo.findEventSegments(events.actuacio);
      expect(segments).toHaveLength(1);
      expect(segments[0]).toMatchObject({ name: 'Ronda' });
      expect(segments[0].instances.map((i) => [i.instanceId, i.templateName, i.figureMode])).toEqual([
        [instances.actuacio.instanceId, 'Piló', 'COMPLETA'],
      ]);
      expect(await repo.findEventSegments('00000000-0000-0000-0000-000000000000')).toEqual([]);
    });

    it('findSegmentsOfEvents: segments of several events at once, none for no ids', async () => {
      const ids = Object.values(events);
      const segments = await repo.findSegmentsOfEvents(ids);
      // Every event has its own «Ronda»: look for the one holding the actuació's instance.
      expect(segments.flatMap((s) => s.instances.map((i) => i.instanceId))).toContain(instances.actuacio.instanceId);
      expect(segments.length).toBeGreaterThanOrEqual(1);
      expect(await repo.findSegmentsOfEvents([])).toEqual([]);
    });

    it('findRecentAttendances: the last N computable events per person, oldest first, after the sign-up', async () => {
      const rows = await repo.findRecentAttendances([persons.A, persons.C], 3);
      const of = (person: string) => rows.filter((r) => r.personId === person);

      expect(of(persons.A).map((r) => r.eventId)).toEqual([
        events.assaig2,
        events.assaig3,
        events.actuacio,
      ]);
      expect(of(persons.C).map((r) => [r.eventId, r.status])).toEqual([
        [events.assaig3, AttendanceStatus.PENDENT],
        [events.actuacio, AttendanceStatus.PENDENT],
      ]);
      expect(await repo.findRecentAttendances([], 10)).toEqual([]);
    });

    it('findPreviousEventCounts: attended of the computable events of the same type before the event', async () => {
      const event = {
        id: events.assaig3,
        date: day(-10),
        type: EventType.ASSAIG,
      };
      expect(await repo.findPreviousEventCounts(event, 5)).toEqual([
        {
          eventId: events.assaig2,
          eventType: EventType.ASSAIG,
          eventDate: day(-20),
          attended: 2,
        },
        {
          eventId: events.assaig1,
          eventType: EventType.ASSAIG,
          eventDate: day(-30),
          attended: 2,
        },
        {
          eventId: events.anterior,
          eventType: EventType.ASSAIG,
          eventDate: day(-200),
          attended: 1,
        },
      ]);
      expect(await repo.findPreviousEventCounts(event, 1)).toHaveLength(1);
    });

    it('findEventsInRange: computable events, newest first, with the mean of the 5 previous of the type', async () => {
      const rows = await repo.findEventsInRange(await currentRange());

      expect(rows).toEqual([
        {
          eventId: events.actuacio,
          eventDate: day(-5),
          eventType: EventType.ACTUACIO,
          title: 'actuacio',
          attended: 1,
          typeAverage: null,
          figures: 1,
        },
        expect.objectContaining({
          eventId: events.assaig3,
          attended: 1,
          typeAverage: 5 / 3,
          figures: 1,
        }),
        expect.objectContaining({
          eventId: events.assaig2,
          attended: 2,
          typeAverage: 1.5,
          figures: 1,
        }),
        // The average reaches before the range (anterior).
        expect.objectContaining({
          eventId: events.assaig1,
          attended: 2,
          typeAverage: 1,
          figures: 1,
        }),
      ]);
    });

    it('findEventsInRange counts figures per template, as the event view groups them', async () => {
      const { segmentId } = instances.assaig3;
      const instanceId = await id(
        db.dataSource,
        `INSERT INTO "figure_instances" ("segmentId", "figureTemplateId", "sortOrder", "snapshotted")
         VALUES ($1, $2, 1, true) RETURNING id`,
        [segmentId, templateId],
      );
      const nodeId = await id(
        db.dataSource,
        `INSERT INTO "instance_nodes" ("figureInstanceId", label, zone, "positionType", z, x, y, width, height, shape)
         VALUES ($1, 'N', 'PINYA', 'mans', 0, 0, 0, 1, 40, 'RECTANGLE') RETURNING id`,
        [instanceId],
      );
      await db.dataSource.query(
        `INSERT INTO "node_assignments" ("figureInstanceId", "instanceNodeId", "personId", "segmentId") VALUES ($1, $2, $3, $4)`,
        [instanceId, nodeId, persons.A, segmentId],
      );
      try {
        const rows = await repo.findEventsInRange(await currentRange());
        expect(rows.find((r) => r.eventId === events.assaig3)?.figures).toBe(1);
      } finally {
        await db.dataSource.query(
          `DELETE FROM "figure_instances" WHERE id = $1`,
          [instanceId],
        );
      }
    });

    it('findEventsInRange follows the type filter and gives nothing for an empty range', async () => {
      const range = await currentRange();
      const performances = await repo.findEventsInRange({
        ...range,
        eventType: EventType.ACTUACIO,
      });
      expect(performances.map((r) => r.eventId)).toEqual([events.actuacio]);
      expect(
        await repo.findEventsInRange({
          ...range,
          from: range.to,
          to: range.from,
        }),
      ).toEqual([]);
    });
  });

  describe('assignment facts', () => {
    it('keeps B (assigned, NO_VAIG) as a non-attended fact with the actuació ids', async () => {
      const facts = await repo.findFacts(await currentRange());
      expect(facts.find((f) => f.personId === persons.B)).toMatchObject({
        attendanceStatus: AttendanceStatus.NO_VAIG,
        segmentId: instances.actuacio.segmentId,
        instanceId: instances.actuacio.instanceId,
        eventTitle: 'actuacio',
      });
    });

    it('maps comodin and ad-hoc null-type nodes', async () => {
      await insertPerson('G', -400);
      const { instanceId, segmentId } = instances.assaig3;
      await attend('G', 'assaig3', AttendanceStatus.ASSISTIT);
      for (const [type, adHoc] of [
        ['comodin', false],
        [null, true],
      ] as const) {
        const nodeId = await id(
          db.dataSource,
          `INSERT INTO "instance_nodes" ("figureInstanceId", label, zone, "positionType", z, x, y, width, height, shape, "isAdHoc")
           VALUES ($1, 'N', 'PINYA', $2, 0, 0, 0, 1, 40, 'RECTANGLE', $3) RETURNING id`,
          [instanceId, type, adHoc],
        );
        await db.dataSource.query(
          `INSERT INTO "node_assignments" ("figureInstanceId", "instanceNodeId", "personId", "segmentId") VALUES ($1, $2, $3, $4)`,
          [instanceId, nodeId, persons.G, segmentId],
        );
      }

      const facts = (await repo.findFacts(await currentRange())).filter(
        (f) => f.personId === persons.G,
      );
      expect(facts.map((f) => [f.positionType, f.isAdHoc])).toEqual([
        ['comodin', false],
        [null, true],
      ]);
    });
  });

  describe('with no seasons at all', () => {
    let saved: {
      id: string;
      name: string;
      startDate: string;
      endDate: string;
    }[];

    beforeEach(async () => {
      saved = await db.dataSource.query(
        `SELECT id, name, "startDate"::text AS "startDate", "endDate"::text AS "endDate" FROM "seasons"`,
      );
      await db.dataSource.query(`DELETE FROM "seasons"`);
    });

    afterEach(async () => {
      for (const season of saved) {
        await db.dataSource.query(
          `INSERT INTO "seasons" (id, name, "startDate", "endDate") VALUES ($1, $2, $3, $4)`,
          [season.id, season.name, season.startDate, season.endDate],
        );
      }
    });

    it('the range is empty and every query returns nothing', async () => {
      const range: StatisticsRange = await currentRange();

      expect(range.from > range.to).toBe(true);
      expect(await repo.findFacts(range)).toEqual([]);
      expect(await repo.findAttendances(range)).toEqual([]);
      expect(await repo.findPopulation(range)).toEqual([]);
    });
  });

  describe('findTopFloorChildren', () => {
    /** A non-computable event of its own, so the shared fact assertions do not move. */
    const instanceFor = async (key: string) => {
      await insertEvent(key, EventType.ASSAIG, -8, false);
      await createInstance(key);
      return instances[key].instanceId;
    };

    it('returns who holds the highest tronc floor of each instance', async () => {
      const instanceId = await instanceFor('top-ple');
      await attend('A', 'top-ple', AttendanceStatus.ASSISTIT);
      await attend('D', 'top-ple', AttendanceStatus.ASSISTIT);
      await assign('A', 'top-ple', 'TRONC', 'segona', 1);
      await assign('D', 'top-ple', 'TRONC', 'terça', 2);

      expect(await repo.findTopFloorChildren([instanceId])).toEqual([
        { instanceId, personId: persons.D },
      ]);
    });

    it('never falls to the floor below when the top node is empty', async () => {
      const instanceId = await instanceFor('top-buit');
      await attend('A', 'top-buit', AttendanceStatus.ASSISTIT);
      await assign('A', 'top-buit', 'TRONC', 'segona', 1);
      await db.dataSource.query(
        `INSERT INTO "instance_nodes" ("figureInstanceId", label, zone, "positionType", z, x, y, width, height, shape)
         VALUES ($1, 'N', 'TRONC', 'xiqueta', 2, 0, 0, 1, 40, 'RECTANGLE')`,
        [instanceId],
      );

      expect(await repo.findTopFloorChildren([instanceId])).toEqual([]);
    });

    it('leaves out a top occupant who did not attend', async () => {
      const instanceId = await instanceFor('top-absent');
      await assign('D', 'top-absent', 'TRONC', 'terça', 2);

      expect(await repo.findTopFloorChildren([instanceId])).toEqual([]);
    });

    it('asks nothing for no instances', async () => {
      expect(await repo.findTopFloorChildren([])).toEqual([]);
    });
  });

  describe('findTemplateHeights', () => {
    const node = (tpl: string, zone: string, z: number) =>
      db.dataSource.query(
        `INSERT INTO "figure_nodes" ("templateId", label, zone, z, x, y, width, height, shape)
         VALUES ($1, 'N', $2, $3, 0, 0, 1, 40, 'RECTANGLE')`,
        [tpl, zone, z],
      );

    it('is the highest tronc/base floor + 1; pinya-only and unknown templates are absent', async () => {
      const tall = await id(
        db.dataSource,
        `INSERT INTO "figure_templates" (name, slug) VALUES ('Alt', 'alt-heights') RETURNING id`,
      );
      const flat = await id(
        db.dataSource,
        `INSERT INTO "figure_templates" (name, slug) VALUES ('Pla', 'pla-heights') RETURNING id`,
      );
      await node(tall, 'BASE', 0);
      await node(tall, 'TRONC', 1);
      await node(tall, 'TRONC', 2);
      await node(tall, 'PINYA', 7);
      await node(flat, 'PINYA', 0);

      const heights = await repo.findTemplateHeights([tall, flat, templateId]);
      expect(heights.get(tall)).toBe(3);
      expect(heights.has(flat)).toBe(false);
      expect(heights.has(templateId)).toBe(false);
      expect((await repo.findTemplateHeights([])).size).toBe(0);
    });
  });
});
