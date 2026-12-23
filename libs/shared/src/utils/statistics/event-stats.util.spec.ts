import { AssignmentArea } from '../../enums/assignment-area.enum';
import {
  AttendanceStatus,
  ResolvedAttendanceStatus,
} from '../../enums/attendance-status.enum';
import { EventType } from '../../enums/event-type.enum';
import { FigureMode } from '../../enums/figure-mode.enum';
import { FigureZone } from '../../enums/figure-zone.enum';
import type { StatisticsFact } from '../../interfaces/statistics/statistics-fact.interface';
import {
  buildEventStatistics,
  EventInstanceNode,
  EventPersonStatus,
  EventStatisticsInput,
} from './event-stats.util';

const EVENT_ID = 'ev';
const pastEvent = {
  id: EVENT_ID,
  date: '2026-12-12',
  type: EventType.ASSAIG,
  title: 'Assaig',
  isPast: true,
};

function person(
  personId: string,
  status: ResolvedAttendanceStatus,
  over: Partial<EventPersonStatus> = {},
): EventPersonStatus {
  return {
    personId,
    alias: personId.toUpperCase(),
    isActive: true,
    isProvisional: false,
    status,
    ...over,
  };
}

function fact(over: Partial<StatisticsFact> = {}): StatisticsFact {
  return {
    personId: 'a',
    eventId: EVENT_ID,
    eventType: EventType.ASSAIG,
    eventDate: '2026-12-12',
    segmentId: 's1',
    instanceId: 'i1',
    templateId: 't1',
    templateName: '3d8',
    zone: FigureZone.PINYA,
    positionType: 'vent',
    z: 0,
    isAdHoc: false,
    figureMode: FigureMode.COMPLETA,
    attendanceStatus: AttendanceStatus.ASSISTIT,
    ...over,
  };
}

function input(over: Partial<EventStatisticsInput> = {}): EventStatisticsInput {
  return {
    event: pastEvent,
    statuses: [],
    previousEvents: [],
    facts: [],
    nodes: [],
    segments: [],
    historyFacts: [],
    ...over,
  };
}

function nodes(
  instanceId: string,
  templateId: string,
  templateName: string,
  counts: { tronc?: number; base?: number; pinya?: number },
  over: Partial<EventInstanceNode> = {},
): EventInstanceNode[] {
  const make = (zone: FigureZone, count = 0) =>
    Array.from({ length: count }, () => ({
      instanceId,
      templateId,
      templateName,
      zone,
      positionType: null,
      renglaPosition: null,
      figureMode: FigureMode.COMPLETA,
      numberOfCordons: null,
      cordonsObertsEnabled: true,
      ...over,
    }));
  return [
    ...make(FigureZone.TRONC, counts.tronc),
    ...make(FigureZone.BASE, counts.base),
    ...make(FigureZone.PINYA, counts.pinya),
    // Directions and decorations are never places.
    ...make(FigureZone.DIRECTION, 1),
    ...make(FigureZone.DECORATION, 1),
  ];
}

describe('buildEventStatistics', () => {
  it('counts attended and declined at the event', () => {
    const stats = buildEventStatistics(
      input({
        statuses: [
          person('a', AttendanceStatus.ASSISTIT),
          person('b', AttendanceStatus.ASSISTIT, { isActive: false }),
          person('c', AttendanceStatus.NO_VAIG),
          person('d', AttendanceStatus.PENDENT),
        ],
      }),
    );
    expect(stats.attended).toBe(2);
    expect(stats.declined).toBe(1);
    expect(stats.upcoming).toBeNull();
    expect(stats.event).toEqual(pastEvent);
  });

  it('baselineAverage uses the 5 previous events of the same type', () => {
    const prev = (
      eventType: EventType,
      eventDate: string,
      attended: number,
    ) => ({
      eventId: `${eventType}-${eventDate}`,
      eventType,
      eventDate,
      attended,
    });
    const stats = buildEventStatistics(
      input({
        previousEvents: [
          prev(EventType.ASSAIG, '2026-09-01', 100),
          prev(EventType.ASSAIG, '2026-10-01', 30),
          prev(EventType.ASSAIG, '2026-10-08', 40),
          prev(EventType.ACTUACIO, '2026-10-10', 500),
          prev(EventType.ASSAIG, '2026-10-15', 50),
          prev(EventType.ASSAIG, '2026-10-22', 20),
          prev(EventType.ASSAIG, '2026-11-01', 10),
          // Later, or the same day with a later id, is not «previous».
          { ...prev(EventType.ASSAIG, '2026-12-12', 999), eventId: 'zz' },
          prev(EventType.ASSAIG, '2026-12-19', 999),
        ],
      }),
    );
    expect(stats.baselineAverage).toBe(30);
    expect(stats.baselineEvents).toBe(5);
    expect(buildEventStatistics(input()).baselineAverage).toBeNull();
    expect(buildEventStatistics(input()).baselineEvents).toBe(0);
  });

  it('baselineEvents says how many events fed a short baseline', () => {
    const stats = buildEventStatistics(
      input({
        previousEvents: [
          {
            eventId: 'p1',
            eventType: EventType.ASSAIG,
            eventDate: '2026-11-01',
            attended: 10,
          },
          {
            eventId: 'p2',
            eventType: EventType.ASSAIG,
            eventDate: '2026-11-08',
            attended: 20,
          },
        ],
      }),
    );
    expect(stats.baselineAverage).toBe(15);
    expect(stats.baselineEvents).toBe(2);
  });

  it('figures split tronc/pinya/empty', () => {
    const stats = buildEventStatistics(
      input({
        facts: [
          fact({ instanceId: 'i1', zone: FigureZone.TRONC, personId: 'a' }),
          fact({ instanceId: 'i1', zone: FigureZone.BASE, personId: 'b' }),
          fact({ instanceId: 'i1', zone: FigureZone.PINYA, personId: 'c' }),
          // Held by someone who did not come: an empty node.
          fact({
            instanceId: 'i1',
            zone: FigureZone.PINYA,
            personId: 'd',
            attendanceStatus: AttendanceStatus.NO_VAIG,
          }),
          // Directions are not places.
          fact({ instanceId: 'i1', zone: FigureZone.DIRECTION, personId: 'e' }),
          // A second instance of the same template adds up.
          fact({ instanceId: 'i2', zone: FigureZone.PINYA, personId: 'f' }),
          fact({
            instanceId: 'i3',
            templateId: 't2',
            templateName: 'Pilar de 4',
            zone: FigureZone.TRONC,
            personId: 'g',
          }),
          // Composition instance (no template): left out.
          fact({
            instanceId: 'i4',
            templateId: null,
            templateName: null,
            personId: 'h',
          }),
        ],
        nodes: [
          ...nodes('i1', 't1', '3d8', { tronc: 2, base: 1, pinya: 5 }),
          ...nodes('i2', 't1', '3d8', { tronc: 2, base: 1, pinya: 5 }),
          // NETA: the pinya is not part of the figure, so it is never empty.
          ...nodes(
            'i3',
            't2',
            'Pilar de 4',
            { tronc: 4, pinya: 6 },
            { figureMode: FigureMode.NETA },
          ),
          // Nobody who came held a node here: not a worked figure.
          ...nodes('i5', 't3', 'Buida', { tronc: 3, pinya: 3 }),
        ],
      }),
    );
    expect(stats.figures).toEqual([
      {
        templateId: 't1',
        templateName: '3d8',
        tronc: 2,
        pinya: 2,
        empty: 12,
        emptyTronc: 4,
        emptyPinya: 8,
      },
      {
        templateId: 't2',
        templateName: 'Pilar de 4',
        tronc: 1,
        pinya: 0,
        empty: 3,
        emptyTronc: 3,
        emptyPinya: 0,
      },
    ]);
  });

  it('firstTimes flags alreadyDoneInRehearsal when previousRehearsals > 0', () => {
    const performance = {
      id: EVENT_ID,
      date: '2026-12-12',
      type: EventType.ACTUACIO,
      title: 'Diada',
      isPast: true,
    };
    const here = { eventType: EventType.ACTUACIO, eventDate: '2026-12-12' };
    const stats = buildEventStatistics(
      input({
        event: performance,
        statuses: [
          person('laia', AttendanceStatus.ASSISTIT),
          person('biel', AttendanceStatus.ASSISTIT),
        ],
        historyFacts: [
          fact({
            personId: 'laia',
            eventId: 'r1',
            eventDate: '2026-11-01',
            instanceId: 'x1',
          }),
          fact({ personId: 'laia', ...here }),
          fact({
            personId: 'biel',
            ...here,
            zone: FigureZone.BASE,
            positionType: 'base',
            templateId: 't2',
            templateName: 'Pilar de 4',
          }),
          // Not a first time: already done in an earlier performance.
          fact({
            personId: 'laia',
            eventId: 'old',
            eventType: EventType.ACTUACIO,
            eventDate: '2026-06-01',
            instanceId: 'x2',
            positionType: 'mans',
          }),
          fact({
            personId: 'laia',
            ...here,
            instanceId: 'i9',
            positionType: 'mans',
          }),
        ],
      }),
    );
    expect(stats.firstTimes).toEqual([
      {
        personId: 'biel',
        alias: 'BIEL',
        templateName: 'Pilar de 4',
        positionType: 'Base',
        area: AssignmentArea.TRONC,
        alreadyDoneInRehearsal: false,
      },
      {
        personId: 'laia',
        alias: 'LAIA',
        templateName: '3d8',
        positionType: 'Vent',
        area: AssignmentArea.PINYA,
        alreadyDoneInRehearsal: true,
      },
    ]);
  });

  it('has no withoutPlace, silentAbsences or isLatestOfType', () => {
    const stats = buildEventStatistics(input());
    expect(stats).not.toHaveProperty('withoutPlace');
    expect(stats).not.toHaveProperty('silentAbsences');
    expect(stats).not.toHaveProperty('isLatestOfType');
  });

  it('firstTimes is empty for a rehearsal even with a first time in a position', () => {
    const stats = buildEventStatistics(
      input({
        statuses: [person('laia', AttendanceStatus.ASSISTIT)],
        historyFacts: [fact({ personId: 'laia' })],
      }),
    );
    expect(stats.event.type).toBe(EventType.ASSAIG);
    expect(stats.firstTimes).toEqual([]);
  });

  it('rounds follow the segment order, one entry per instance someone who came was in', () => {
    const instance = (instanceId: string, templateName: string) => ({
      instanceId,
      label: null,
      figureMode: FigureMode.COMPLETA,
      templateName,
    });
    const stats = buildEventStatistics(
      input({
        facts: [
          fact({ instanceId: 'i3', templateId: 't1' }),
          fact({ instanceId: 'i2', templateId: 't2', templateName: 'Pilar' }),
          fact({ instanceId: 'i1', templateId: 't1' }),
          fact({ instanceId: 'i4', templateId: 't1' }),
          fact({
            instanceId: 'i5',
            attendanceStatus: AttendanceStatus.NO_VAIG,
          }),
        ],
        nodes: [
          ...nodes('i1', 't1', '3d8', { pinya: 1 }),
          ...nodes('i2', 't2', 'Pilar', { pinya: 1 }),
          ...nodes('i3', 't1', '3d8', { pinya: 1 }),
          ...nodes('i4', 't1', '3d8', { pinya: 1 }),
          ...nodes('i5', 't1', '3d8', { pinya: 1 }),
        ],
        segments: [
          {
            segmentId: 's1',
            name: null,
            instances: [instance('i1', '3d8'), instance('i2', 'Pilar')],
          },
          { segmentId: 's2', name: 'Buit', instances: [instance('i5', '3d8')] },
          {
            segmentId: 's3',
            name: 'Bloc final',
            instances: [instance('i3', '3d8'), instance('i4', '3d8')],
          },
        ],
      }),
    );
    const figure = (instanceId: string, templateId = 't1', name = '3d8') => ({
      instanceId,
      templateId,
      templateName: name,
      label: name,
    });
    expect(stats.rounds).toEqual([
      {
        segmentId: 's1',
        name: null,
        figures: [figure('i1'), figure('i2', 't2', 'Pilar')],
      },
      {
        segmentId: 's3',
        name: 'Bloc final',
        figures: [figure('i3'), figure('i4')],
      },
    ]);
  });

  it('a round figure carries its label and mode, as the segment title does', () => {
    const stats = buildEventStatistics(
      input({
        facts: [fact({ instanceId: 'i1' }), fact({ instanceId: 'i2' })],
        nodes: [
          ...nodes('i1', 't1', '3d8', { pinya: 1 }),
          ...nodes('i2', 't1', '3d8', { pinya: 1 }),
        ],
        segments: [
          {
            segmentId: 's1',
            name: null,
            instances: [
              { instanceId: 'i1', label: null, figureMode: FigureMode.PEU, templateName: '3d8' },
              { instanceId: 'i2', label: 'La gran', figureMode: FigureMode.COMPLETA, templateName: '3d8' },
            ],
          },
        ],
      }),
    );
    expect(stats.rounds[0].figures.map((f) => f.label)).toEqual(['Peu de 3d8', 'La gran']);
  });

  it('future event fills upcoming only', () => {
    const future = {
      id: EVENT_ID,
      date: '2026-12-20',
      type: EventType.ASSAIG,
      title: 'Assaig',
      isPast: false,
    };
    const stats = buildEventStatistics(
      input({
        event: future,
        statuses: [
          person('a', AttendanceStatus.ANIRE),
          person('b', AttendanceStatus.ANIRE),
          // Checked in on the day: coming.
          person('c', AttendanceStatus.ASSISTIT),
          person('d', AttendanceStatus.NO_VAIG),
          person('e', AttendanceStatus.PENDENT),
          person('f', AttendanceStatus.PENDENT, { isActive: false }),
        ],
        facts: [fact({ personId: 'c' })],
        nodes: nodes('i1', 't1', '3d8', { tronc: 3, pinya: 5 }),
        historyFacts: [fact({ personId: 'c', eventType: EventType.ACTUACIO })],
        previousEvents: [
          {
            eventId: 'p',
            eventType: EventType.ASSAIG,
            eventDate: '2026-12-01',
            attended: 40,
          },
        ],
      }),
    );
    expect(stats).toEqual({
      event: future,
      attended: 0,
      baselineAverage: 40,
      baselineEvents: 1,
      declined: 0,
      figures: [],
      rounds: [],
      firstTimes: [],
      upcoming: { coming: 3, notComing: 1, noResponse: 2 },
    });
  });
});
