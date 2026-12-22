import { NotFoundException } from '@nestjs/common';
import {
  Gender,
  AttendanceStatus,
  EventType,
  FigureMode,
  FigureZone,
  StatisticsAttendance,
  StatisticsFact,
} from '@muixer/shared';
import {
  StatisticsFactsRepository,
  StatisticsRange,
} from './statistics-facts.repository';
import { StatisticsService } from './statistics.service';
import { CollaSettingsService } from '../colla-settings/colla-settings.service';
import { CollaSettingsStub } from '../colla-settings/colla-settings.stub';

const range: StatisticsRange = {
  from: '2026-09-01',
  to: '2026-12-13',
  today: '2026-12-14',
};

const attendance = (
  personId: string,
  eventId: string,
  status: AttendanceStatus,
): StatisticsAttendance => ({
  personId,
  eventId,
  eventType: EventType.ASSAIG,
  eventDate: '2026-10-01',
  status,
});

const fact = (over: Partial<StatisticsFact>): StatisticsFact => ({
  personId: 'p1',
  eventId: 'e1',
  eventType: EventType.ASSAIG,
  eventDate: '2026-10-01',
  segmentId: 's1',
  instanceId: 'i1',
  templateId: 't1',
  templateName: 'Pilar',
  zone: FigureZone.PINYA,
  positionType: 'vent',
  z: 0,
  isAdHoc: false,
  figureMode: FigureMode.COMPLETA,
  attendanceStatus: AttendanceStatus.ASSISTIT,
  ...over,
});

const attendances = (
  personId: string,
  attended: number,
  total: number,
): StatisticsAttendance[] =>
  Array.from({ length: total }, (_, i) =>
    attendance(
      personId,
      `${personId}-e${i}`,
      i < attended ? AttendanceStatus.ASSISTIT : AttendanceStatus.NO_VAIG,
    ),
  );

describe('StatisticsService', () => {
  let repo: jest.Mocked<
    Pick<
      StatisticsFactsRepository,
      | 'resolveRange'
      | 'findFacts'
      | 'findAttendances'
      | 'findEventResponses'
      | 'findPopulation'
      | 'findPersonSummaries'
    | 'findTopFloorChildren'
      | 'findListPersons'
      | 'findStreakCandidates'
      | 'findStreakAttendances'
      | 'findRecentAttendances'
      | 'findLastAttendanceDates'
      | 'findFirstAttendanceDates'
      | 'findXicallaPersonIds'
      | 'findSeasonBuckets'
      | 'findEventsInRange'
      | 'findEvent'
      | 'findEventStatuses'
      | 'findEventFacts'
      | 'findHistoryFacts'
      | 'findEventNodes'
      | 'findEventSegments'
      | 'findSegmentsOfEvents'
      | 'findPreviousEventCounts'
      | 'findTemplateHeights'
      | 'findPersonGenders'
    >
  >;
  let service: StatisticsService;
  let settings: CollaSettingsStub;

  beforeEach(() => {
    repo = {
      resolveRange: jest.fn().mockResolvedValue(range),
      findFacts: jest.fn().mockResolvedValue([]),
      findAttendances: jest.fn().mockResolvedValue([]),
      findEventResponses: jest.fn().mockResolvedValue([]),
      findPopulation: jest.fn().mockResolvedValue([]),
      findTopFloorChildren: jest.fn().mockResolvedValue([]),
    findPersonSummaries: jest
        .fn()
        .mockResolvedValue(
          new Map([
            ['p1', { alias: 'Pep', isActive: true, isProvisional: false }],
          ]),
        ),
      findListPersons: jest.fn().mockResolvedValue([]),
      findStreakCandidates: jest.fn().mockResolvedValue([]),
      findStreakAttendances: jest.fn().mockResolvedValue([]),
      findRecentAttendances: jest.fn().mockResolvedValue([]),
      findLastAttendanceDates: jest.fn().mockResolvedValue(new Map()),
      findFirstAttendanceDates: jest.fn().mockResolvedValue(new Map()),
      findXicallaPersonIds: jest.fn().mockResolvedValue(new Set()),
      findSeasonBuckets: jest.fn().mockResolvedValue([]),
      findEventsInRange: jest.fn().mockResolvedValue([]),
      findEvent: jest.fn().mockResolvedValue(null),
      findEventStatuses: jest.fn().mockResolvedValue([]),
      findEventFacts: jest.fn().mockResolvedValue([]),
      findHistoryFacts: jest.fn().mockResolvedValue([]),
      findEventNodes: jest.fn().mockResolvedValue([]),
      findEventSegments: jest.fn().mockResolvedValue([]),
      findSegmentsOfEvents: jest.fn().mockResolvedValue([]),
      findPreviousEventCounts: jest.fn().mockResolvedValue([]),
      findTemplateHeights: jest.fn().mockResolvedValue(new Map()),
      findPersonGenders: jest.fn().mockResolvedValue(new Map()),
    };
    settings = new CollaSettingsStub();
    service = new StatisticsService(
      repo as unknown as StatisticsFactsRepository,
      settings as unknown as CollaSettingsService,
    );
  });

  describe('getOverview (General tab)', () => {
    const att = (
      personId: string,
      eventDate: string,
      status = AttendanceStatus.ASSISTIT,
    ): StatisticsAttendance => ({
      personId,
      eventId: `e-${eventDate}`,
      eventType: EventType.ASSAIG,
      eventDate,
      status,
    });

    beforeEach(() => {
      repo.findFirstAttendanceDates.mockResolvedValue(
        new Map([
          ['a', '2020-01-01'],
          ['b', '2026-11-03'],
        ]),
      );
      repo.findXicallaPersonIds.mockResolvedValue(new Set(['b']));
    });

    it('one season: monthly buckets up to the end of the range, inactive persons included', async () => {
      repo.findAttendances.mockResolvedValue([
        att('a', '2026-09-08'),
        att('a', '2026-11-03'),
        att('b', '2026-11-03'),
      ]);

      const result = await service.getOverview({ seasonId: 's1' });

      expect(result.granularity).toBe('MONTH');
      expect(
        result.points.map((p) => [
          p.key,
          p.label,
          p.distinctPersons,
          p.entries,
          p.xicalla,
        ]),
      ).toEqual([
        ['2026-09', 'set.', 1, 0, 0],
        ['2026-11', 'nov.', 2, 1, 1],
      ]);
      const expectedRange = expect.objectContaining({
        ...range,
        includeInactive: true,
      });
      expect(repo.findAttendances).toHaveBeenCalledWith(expectedRange);
      expect(repo.findXicallaPersonIds).toHaveBeenCalledWith(expectedRange);
      expect(repo.findSeasonBuckets).not.toHaveBeenCalled();
    });

    it('all history: one bucket per season overlapping the range, clipped to it', async () => {
      repo.resolveRange.mockResolvedValue({
        from: '2024-10-01',
        to: '2026-12-13',
        today: '2026-12-14',
      });
      repo.findSeasonBuckets.mockResolvedValue([
        { key: 'old', label: '2022-23', from: '2022-09-01', to: '2023-08-31' },
        { key: 's24', label: '2024-25', from: '2024-09-01', to: '2025-08-31' },
        { key: 's26', label: '2026-27', from: '2026-09-01', to: '2027-08-31' },
        { key: 'next', label: '2027-28', from: '2027-09-01', to: '2028-08-31' },
      ]);
      repo.findAttendances.mockResolvedValue([
        att('a', '2024-10-01'),
        att('b', '2026-11-03'),
      ]);

      const result = await service.getOverview({ allHistory: true });

      expect(result.granularity).toBe('SEASON');
      expect(
        result.points.map((p) => [
          p.key,
          p.distinctPersons,
          p.entries,
          p.exits,
        ]),
      ).toEqual([
        ['s24', 1, 0, 0],
        ['s26', 1, 1, 1],
      ]);
    });

    describe('all history: no attendance is lost outside the seasons', () => {
      beforeEach(() => {
        repo.resolveRange.mockResolvedValue({
          from: '2023-05-01',
          to: '2026-12-13',
          today: '2026-12-14',
        });
        repo.findSeasonBuckets.mockResolvedValue([
          {
            key: 's23',
            label: '2023-24',
            from: '2023-09-01',
            to: '2024-06-30',
          },
          {
            key: 's25',
            label: '2025-26',
            from: '2025-09-01',
            to: '2026-06-30',
          },
        ]);
      });

      it('an event before the first season counts in the first season', async () => {
        repo.findAttendances.mockResolvedValue([att('a', '2023-05-10')]);

        const result = await service.getOverview({ allHistory: true });

        expect(result.points.map((p) => [p.key, p.distinctPersons])).toEqual([
          ['s23', 1],
        ]);
      });

      it('an event in a gap between seasons counts in the preceding season', async () => {
        repo.findAttendances.mockResolvedValue([
          att('a', '2023-10-01'),
          att('b', '2025-01-15'),
        ]);

        const result = await service.getOverview({ allHistory: true });

        expect(result.points.map((p) => [p.key, p.distinctPersons])).toEqual([
          ['s23', 2],
        ]);
      });

      it('an event after the last season counts in the last season', async () => {
        repo.findAttendances.mockResolvedValue([
          att('a', '2023-10-01'),
          att('b', '2026-11-03'),
        ]);

        const result = await service.getOverview({ allHistory: true });

        expect(
          result.points.map((p) => [
            p.key,
            p.distinctPersons,
            p.entries,
            p.exits,
          ]),
        ).toEqual([
          ['s23', 1, 0, 0],
          ['s25', 1, 1, 1],
        ]);
      });
    });

    it('all history: no events (they come one season at a time) and gender counts per season', async () => {
      repo.findAttendances.mockResolvedValue([
        att('a', '2026-10-01'),
        att('b', '2026-10-01', AttendanceStatus.NO_VAIG),
      ]);
      repo.findPersonGenders.mockResolvedValue(
        new Map([
          ['a', Gender.FEMALE],
          ['b', null],
        ]),
      );

      const result = await service.getOverview({ allHistory: true });

      expect(result.events).toEqual([]);
      expect(result.points[0].genderCounts).toEqual({
        female: 1,
        male: 0,
        other: 0,
        unknown: 0,
      });
      expect(repo.findPersonGenders).toHaveBeenCalledWith(
        expect.arrayContaining(['a', 'b']),
      );
    });

    it('all history with no season overlapping: one bucket for the whole range', async () => {
      repo.resolveRange.mockResolvedValue({
        from: '2024-10-01',
        to: '2026-12-13',
        today: '2026-12-14',
      });
      repo.findSeasonBuckets.mockResolvedValue([]);
      repo.findAttendances.mockResolvedValue([
        att('a', '2024-10-01'),
        att('b', '2026-11-03'),
      ]);

      const result = await service.getOverview({ allHistory: true });

      expect(
        result.points.map((p) => [p.key, p.label, p.distinctPersons]),
      ).toEqual([['all', "Tot l'historial", 2]]);
    });

    it('adds per-event data and the response rate from the repository', async () => {
      repo.findAttendances.mockResolvedValue([
        att('a', '2026-09-08'),
        att('b', '2026-09-08'),
      ]);
      repo.findEventResponses.mockResolvedValue([
        { eventId: 'e-2026-09-08', eligible: 4, responded: 3 },
      ]);

      const result = await service.getOverview({ seasonId: 's1' });

      expect(result.events).toEqual([
        {
          eventId: 'e-2026-09-08',
          date: '2026-09-08',
          type: EventType.ASSAIG,
          attended: 2,
          adults: 1,
          xicalla: 1,
          responded: 3,
          eligible: 4,
        },
      ]);
      expect(result.points[0].responseRate).toBe(0.75);
      expect(repo.findEventResponses).toHaveBeenCalledWith(
        expect.objectContaining({ ...range, includeInactive: true }),
      );
    });

    it('an empty range gives no points without querying', async () => {
      repo.resolveRange.mockResolvedValue({
        from: '2026-12-14',
        to: '2026-12-13',
        today: '2026-12-14',
      });

      expect(await service.getOverview({ allHistory: true })).toEqual({
        granularity: 'SEASON',
        points: [],
        events: [],
      });
      expect(await service.getOverview({})).toEqual({
        granularity: 'MONTH',
        points: [],
        events: [],
      });
      expect(repo.findAttendances).not.toHaveBeenCalled();
    });
  });

  describe('getFigures', () => {
    it('lists figures from attended tronc/pinya facts, inactive persons included', async () => {
      repo.findFacts.mockResolvedValue([
        fact({ personId: 'p1' }),
        fact({
          personId: 'inactive',
          instanceId: 'i2',
          eventType: EventType.ACTUACIO,
        }),
        fact({
          personId: 'p2',
          zone: FigureZone.DIRECTION,
          positionType: 'direccio-tronc',
        }),
      ]);
      expect((await service.getFigures({})).data).toEqual([
        {
          templateId: 't1',
          templateName: 'Pilar',
          timesRehearsal: 1,
          timesPerformance: 1,
          lastDate: '2026-10-01',
          distinctPersons: 2,
        },
      ]);
      expect(repo.findPopulation).not.toHaveBeenCalled();
    });

    it('summarises figures per event of the period, a template once per event', async () => {
      const event = (eventId: string, eventType: EventType) => ({
        eventId,
        eventDate: '2026-10-01',
        eventType,
        title: eventId,
        attended: 10,
        typeAverage: null,
        figures: 0,
      });
      repo.findEventsInRange.mockResolvedValue([
        event('e1', EventType.ASSAIG),
        event('e2', EventType.ASSAIG),
        event('e3', EventType.ACTUACIO),
      ]);
      repo.findFacts.mockResolvedValue([
        // e1: eleven instances of the same template are one figure
        ...Array.from({ length: 11 }, (_, i) =>
          fact({ eventId: 'e1', instanceId: `i${i}`, personId: `p${i}` }),
        ),
        fact({
          eventId: 'e1',
          instanceId: 'x',
          templateId: 't2',
          templateName: 'Altra',
        }),
      ]);
      const response = await service.getFigures({});
      expect(response.summary).toEqual({
        avgFiguresRehearsal: 1,
        avgFiguresPerformance: 0,
        distinctFigures: 2,
      });
      expect(repo.findEventsInRange).toHaveBeenCalledWith(range);
    });

    it('with tags, restricts to the tagged population, inactive persons included', async () => {
      repo.resolveRange.mockResolvedValue({ ...range, tagIds: ['tag'] });
      repo.findPopulation.mockResolvedValue([{ id: 'p1', alias: 'Pep' }]);
      repo.findFacts.mockResolvedValue([
        fact({ personId: 'p1' }),
        fact({ personId: 'p2' }),
      ]);
      const { data: rows } = await service.getFigures({ tagIds: ['tag'] });
      expect(rows[0].distinctPersons).toBe(1);
      expect(repo.findPopulation).toHaveBeenCalledWith(
        expect.objectContaining({ includeInactive: true }),
      );
    });

    it('an empty range gives an empty list and an empty summary', async () => {
      repo.resolveRange.mockResolvedValue({
        ...range,
        from: '2026-12-14',
        to: '2026-12-13',
      });
      expect(await service.getFigures({})).toEqual({
        data: [],
        meta: { total: 0, page: 1, limit: 0 },
        summary: {
          avgFiguresRehearsal: null,
          avgFiguresPerformance: null,
          distinctFigures: 0,
        },
      });
    });
  });

  describe('getRankings', () => {
    it('ranks persons by attended with the request event type, inactive persons included', async () => {
      repo.resolveRange.mockResolvedValue({
        ...range,
        eventType: EventType.ASSAIG,
      });
      repo.findAttendances.mockResolvedValue([
        ...attendances('p1', 2, 3),
        ...attendances('p2', 0, 2),
      ]);
      repo.findPersonSummaries.mockResolvedValue(
        new Map([
          ['p1', { alias: 'Pep', isActive: false, isProvisional: false }],
        ]),
      );

      const result = await service.getRankings({ eventType: EventType.ASSAIG });

      expect(result.persons).toEqual([
        { personId: 'p1', alias: 'Pep', attended: 2 },
      ]);
      expect(repo.findAttendances).toHaveBeenCalledWith(
        expect.objectContaining({
          includeInactive: true,
          eventType: EventType.ASSAIG,
        }),
      );
      expect(repo.findPersonSummaries).toHaveBeenCalledWith(['p1']);
    });

    it('figure rankings ignore the event type filter and use the template heights', async () => {
      repo.resolveRange.mockResolvedValue({
        ...range,
        eventType: EventType.ASSAIG,
      });
      repo.findFacts.mockResolvedValue([
        fact({ instanceId: 'a' }),
        fact({ instanceId: 'b', eventType: EventType.ACTUACIO }),
      ]);
      repo.findTemplateHeights.mockResolvedValue(new Map([['t1', 4]]));

      const result = await service.getRankings({ eventType: EventType.ASSAIG });

      expect(repo.findFacts).toHaveBeenCalledWith(
        expect.not.objectContaining({ eventType: expect.anything() }),
      );
      expect(repo.findTemplateHeights).toHaveBeenCalledWith(['t1']);
      const pilar = (times: number) => ({
        templateId: 't1',
        templateName: 'Pilar',
        times,
      });
      expect(result.figures.ASSAIG.all).toEqual([pilar(1)]);
      expect(result.figures.ACTUACIO.all).toEqual([pilar(1)]);
      expect(result.figures.ALL.all).toEqual([pilar(2)]);
      expect(result.figures.ASSAIG.byHeight[4]).toEqual([pilar(1)]);
      expect(result.figures.ACTUACIO.byHeight[4]).toEqual([pilar(1)]);
      expect(result.figures.ALL.byHeight[4]).toEqual([pilar(2)]);
    });

    it('with tags, only tagged persons count in the figure rankings', async () => {
      repo.resolveRange.mockResolvedValue({ ...range, tagIds: ['tag'] });
      repo.findPopulation.mockResolvedValue([{ id: 'p1', alias: 'Pep' }]);
      repo.findFacts.mockResolvedValue([
        fact({ personId: 'p1' }),
        fact({ personId: 'p2', instanceId: 'x', templateId: 't2' }),
      ]);

      const result = await service.getRankings({ tagIds: ['tag'] });

      expect(result.figures.ASSAIG.all.map((r) => r.templateId)).toEqual([
        't1',
      ]);
    });

    it('an empty range gives empty rankings', async () => {
      repo.resolveRange.mockResolvedValue({
        ...range,
        from: '2026-12-14',
        to: '2026-12-13',
      });
      const emptyGroup = { all: [], byHeight: { 3: [], 4: [], 5: [] } };
      expect(await service.getRankings({})).toEqual({
        persons: [],
        figures: {
          ASSAIG: emptyGroup,
          ACTUACIO: emptyGroup,
          ALL: emptyGroup,
        },
      });
    });
  });

  describe('getFigureDetail', () => {
    it('gives the occurrences with person summaries and segment labels, inactive flagged', async () => {
      repo.findFacts.mockResolvedValue([
        fact({ personId: 'p1' }),
        fact({
          personId: 'p3',
          zone: FigureZone.TRONC,
          z: 1,
          positionType: 'segona',
        }),
        fact({
          personId: 'p2',
          zone: FigureZone.DIRECTION,
          positionType: 'direccio-xicalla',
        }),
        fact({
          personId: 'p4',
          templateId: 't2',
          instanceId: 'i9',
          eventId: 'e9',
        }),
      ]);
      repo.findPersonSummaries.mockResolvedValue(
        new Map([
          ['p1', { alias: 'Pep', isActive: true, isProvisional: false }],
          ['p2', { alias: 'Marta', isActive: true, isProvisional: false }],
          ['p3', { alias: 'Sergi', isActive: false, isProvisional: false }],
        ]),
      );
      repo.findSegmentsOfEvents.mockResolvedValue([
        {
          segmentId: 's1',
          name: 'Bloc A',
          instances: [
            {
              instanceId: 'i1',
              label: null,
              figureMode: FigureMode.COMPLETA,
              templateName: 'Pilar',
            },
          ],
        },
      ]);
      const detail = await service.getFigureDetail('t1', {});
      expect(repo.findPersonSummaries).toHaveBeenCalledWith(['p1', 'p3', 'p2']);
      expect(repo.findSegmentsOfEvents).toHaveBeenCalledWith(['e1']);
      expect(detail.occurrences).toEqual([
        {
          eventId: 'e1',
          date: '2026-10-01',
          type: EventType.ASSAIG,
          instances: [
            {
              segmentId: 's1',
              instanceId: 'i1',
              segmentLabel: 'Bloc A',
              floors: [
                {
                  key: 'pinya:vent',
                  group: 'PINYA',
                  label: 'Vent',
                  persons: [{ personId: 'p1', alias: 'Pep', isActive: true }],
                },
                {
                  key: 'pis-1',
                  group: 'TRONC',
                  label: 'Pis 1',
                  persons: [
                    { personId: 'p3', alias: 'Sergi', isActive: false },
                  ],
                },
                {
                  key: 'direccio-XICALLA',
                  group: 'DIRECTION',
                  label: 'Xicalla',
                  persons: [{ personId: 'p2', alias: 'Marta', isActive: true }],
                },
              ],
            },
          ],
        },
      ]);
    });

    it('throws NotFoundException when the figure has no attended facts in range', async () => {
      repo.findFacts.mockResolvedValue([
        fact({ attendanceStatus: AttendanceStatus.PENDENT }),
      ]);
      await expect(service.getFigureDetail('t1', {})).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(
        service.getFigureDetail('unknown', {}),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repo.findSegmentsOfEvents).not.toHaveBeenCalled();
    });

    it('throws NotFoundException, never a 500, for an empty range', async () => {
      repo.resolveRange.mockResolvedValue({
        ...range,
        from: '2026-12-14',
        to: '2026-12-13',
      });
      await expect(service.getFigureDetail('t1', {})).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('with tags, drops untagged persons from the floors', async () => {
      repo.resolveRange.mockResolvedValue({ ...range, tagIds: ['tag'] });
      repo.findPopulation.mockResolvedValue([{ id: 'p1', alias: 'Pep' }]);
      repo.findFacts.mockResolvedValue([
        fact({ personId: 'p1' }),
        fact({ personId: 'p2' }),
      ]);
      const detail = await service.getFigureDetail('t1', { tagIds: ['tag'] });
      expect(
        detail.occurrences[0].instances[0].floors[0].persons.map(
          (p) => p.personId,
        ),
      ).toEqual(['p1']);
    });
  });

  describe('getEvents (Events tab)', () => {
    it('lists the events of the resolved range', async () => {
      const row = {
        eventId: 'e1',
        eventDate: '2026-10-01',
        eventType: EventType.ASSAIG,
        title: 'Assaig',
        attended: 30,
        typeAverage: 28.5,
        figures: 4,
      };
      repo.findEventsInRange.mockResolvedValue([row]);
      expect(await service.getEvents({ eventType: EventType.ASSAIG })).toEqual({
        data: [row],
        meta: { total: 1, page: 1, limit: 1 },
        summary: {
          events: 1,
          avgAttended: 30,
          avgLast5Rehearsals: 30,
          avgFigures: 4,
        },
      });
      expect(repo.resolveRange).toHaveBeenCalledWith({
        eventType: EventType.ASSAIG,
      });
    });

    it('an empty range gives an empty list', async () => {
      repo.resolveRange.mockResolvedValue({
        ...range,
        from: '2026-12-14',
        to: '2026-12-13',
      });
      const result = await service.getEvents({});
      expect(result.data).toEqual([]);
      expect(result.summary).toEqual({
        events: 0,
        avgAttended: null,
        avgLast5Rehearsals: null,
        avgFigures: null,
      });
    });

    it('the summary follows the filtered list: the last 5 rehearsals ignore performances', async () => {
      const event = (n: number, eventType: EventType, attended: number) => ({
        eventId: `e${n}`,
        eventDate: `2026-10-0${n}`,
        eventType,
        title: 'x',
        attended,
        typeAverage: null,
        figures: n,
      });
      repo.findEventsInRange.mockResolvedValue([
        event(3, EventType.ACTUACIO, 90),
        event(2, EventType.ASSAIG, 10),
        event(1, EventType.ASSAIG, 20),
      ]);
      expect((await service.getEvents({})).summary).toEqual({
        events: 3,
        avgAttended: 40,
        avgLast5Rehearsals: 15,
        avgFigures: 2,
      });
    });
  });

  describe('getEventStatistics (event view)', () => {
    const past = {
      id: 'ev',
      date: '2026-12-01',
      type: EventType.ASSAIG,
      title: 'Assaig',
    };
    const status = (personId: string, s: AttendanceStatus) => ({
      personId,
      alias: personId.toUpperCase(),
      isActive: true,
      isProvisional: false,
      status: s,
    });

    beforeEach(() => {
      jest.useFakeTimers({ now: new Date('2026-12-14T10:00:00Z') });
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('404 when the event does not exist', async () => {
      await expect(service.getEventStatistics('nope')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('a past event reads its facts, nodes, segments and the places of those who came', async () => {
      repo.findEvent.mockResolvedValue(past);
      repo.findEventStatuses.mockResolvedValue([
        status('silent', AttendanceStatus.PENDENT),
        status('novaig', AttendanceStatus.NO_VAIG),
        status('came', AttendanceStatus.ASSISTIT),
      ]);
      repo.findEventFacts.mockResolvedValue([
        fact({ personId: 'came', eventId: 'ev' }),
      ]);

      const stats = await service.getEventStatistics('ev');

      // First times are a performance thing: a rehearsal reads no history.
      expect(repo.findHistoryFacts).not.toHaveBeenCalled();
      expect(repo.findPreviousEventCounts).toHaveBeenCalledWith(past, 5);
      expect(repo.findEventSegments).toHaveBeenCalledWith('ev');
      expect(repo.findStreakAttendances).not.toHaveBeenCalled();
      expect(stats.event).toEqual({ ...past, isPast: true });
      expect(stats.attended).toBe(1);
      expect(stats.declined).toBe(1);
      expect(stats).not.toHaveProperty('silentAbsences');
      expect(stats).not.toHaveProperty('withoutPlace');
      expect(stats).not.toHaveProperty('isLatestOfType');
    });

    it('a performance reads the history of the persons who came, for the first times', async () => {
      repo.findEvent.mockResolvedValue({ ...past, type: EventType.ACTUACIO });
      repo.findEventStatuses.mockResolvedValue([
        status('came', AttendanceStatus.ASSISTIT),
      ]);
      repo.findEventFacts.mockResolvedValue([
        fact({ personId: 'came', eventId: 'ev' }),
      ]);
      await service.getEventStatistics('ev');
      expect(repo.findHistoryFacts).toHaveBeenCalledWith(['came']);
    });

    it('groups the figures of the event by segment', async () => {
      repo.findEvent.mockResolvedValue(past);
      repo.findEventStatuses.mockResolvedValue([
        status('came', AttendanceStatus.ASSISTIT),
      ]);
      repo.findEventFacts.mockResolvedValue([
        fact({
          personId: 'came',
          eventId: 'ev',
          instanceId: 'i1',
          segmentId: 's1',
          templateId: 't1',
        }),
      ]);
      repo.findEventNodes.mockResolvedValue([
        {
          instanceId: 'i1',
          templateId: 't1',
          templateName: 'Pilar',
          zone: FigureZone.PINYA,
          positionType: null,
          renglaPosition: null,
          figureMode: FigureMode.COMPLETA,
          numberOfCordons: null,
          cordonsObertsEnabled: true,
        },
      ]);
      repo.findEventSegments.mockResolvedValue([
        {
          segmentId: 's1',
          name: null,
          instances: [
            {
              instanceId: 'i1',
              label: null,
              figureMode: FigureMode.COMPLETA,
              templateName: 'Pilar',
            },
          ],
        },
      ]);
      const stats = await service.getEventStatistics('ev');
      expect(stats.rounds).toEqual([
        {
          segmentId: 's1',
          name: null,
          figures: [
            {
              instanceId: 'i1',
              templateId: 't1',
              templateName: 'Pilar',
              label: 'Pilar',
            },
          ],
        },
      ]);
    });

    it('an event dated today is not past: upcoming only, no history read', async () => {
      repo.findEvent.mockResolvedValue({ ...past, date: '2026-12-14' });
      repo.findEventStatuses.mockResolvedValue([
        status('a', AttendanceStatus.ANIRE),
        status('b', AttendanceStatus.NO_VAIG),
        status('c', AttendanceStatus.PENDENT),
      ]);
      const stats = await service.getEventStatistics('ev');
      expect(stats.event.isPast).toBe(false);
      expect(stats.upcoming).toEqual({
        coming: 1,
        notComing: 1,
        noResponse: 1,
      });
      expect(stats.attended).toBe(0);
      expect(repo.findStreakAttendances).not.toHaveBeenCalled();
      expect(repo.findEventFacts).not.toHaveBeenCalled();
    });
  });
});
