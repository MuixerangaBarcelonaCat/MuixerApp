import { AttendanceStatus } from '../../enums/attendance-status.enum';
import { EventType } from '../../enums/event-type.enum';
import { FigureMode } from '../../enums/figure-mode.enum';
import { FigureZone } from '../../enums/figure-zone.enum';
import type {
  StatisticsAttendance,
  StatisticsFact,
} from '../../interfaces/statistics/statistics-fact.interface';
import { buildFigureRankings, buildPersonRanking } from './ranking.util';

function fact(over: Partial<StatisticsFact> = {}): StatisticsFact {
  return {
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
  };
}

function att(
  personId: string,
  eventDate: string,
  status = AttendanceStatus.ASSISTIT,
  eventId = eventDate,
): StatisticsAttendance {
  return { personId, eventId, eventType: EventType.ASSAIG, eventDate, status };
}

const alias = (...names: string[]) =>
  new Map(names.map((n) => [n, { alias: n.toUpperCase() }]));

describe('buildPersonRanking', () => {
  it('ranks persons by ASSISTIT count, ignoring other statuses', () => {
    const rows = buildPersonRanking(
      [
        att('a', '2026-10-01'),
        att('b', '2026-10-01'),
        att('b', '2026-10-02'),
        att('c', '2026-10-01', AttendanceStatus.NO_VAIG),
        att('c', '2026-10-02', AttendanceStatus.ANIRE),
      ],
      alias('a', 'b', 'c'),
    );
    expect(rows).toEqual([
      { personId: 'b', alias: 'B', attended: 2 },
      { personId: 'a', alias: 'A', attended: 1 },
    ]);
  });

  it('breaks ties by latest attendance, then alias', () => {
    const rows = buildPersonRanking(
      [att('a', '2026-10-01'), att('b', '2026-10-05'), att('c', '2026-10-05')],
      alias('a', 'b', 'c'),
    );
    expect(rows.map((r) => r.personId)).toEqual(['b', 'c', 'a']);
  });

  it('skips persons without a known alias and returns every other person', () => {
    const ids = Array.from(
      { length: 12 },
      (_, i) => `p${String(i).padStart(2, '0')}`,
    );
    const rows = buildPersonRanking(
      [...ids.map((id) => att(id, '2026-10-01')), att('ghost', '2026-10-01')],
      alias(...ids),
    );
    expect(rows).toHaveLength(12);
    expect(rows.some((r) => r.personId === 'ghost')).toBe(false);
  });
});

describe('buildFigureRankings', () => {
  const heights = new Map([
    ['t1', 3],
    ['t2', 4],
    ['t3', 5],
    ['t4', 3],
    ['t5', 3],
    ['t6', 3],
    ['t7', 6],
  ]);

  it('ranks figures per event type, dropping figures never done in that type', () => {
    const r = buildFigureRankings(
      [
        fact({ instanceId: 'a', templateId: 't1', templateName: 'Pilar' }),
        fact({
          instanceId: 'b',
          templateId: 't1',
          templateName: 'Pilar',
          eventDate: '2026-10-02',
        }),
        fact({
          instanceId: 'c',
          templateId: 't2',
          templateName: 'Torre',
          eventType: EventType.ACTUACIO,
        }),
      ],
      heights,
    );
    expect(r.figures.ASSAIG.all).toEqual([
      { templateId: 't1', templateName: 'Pilar', times: 2 },
    ]);
    expect(r.figures.ACTUACIO.all).toEqual([
      { templateId: 't2', templateName: 'Torre', times: 1 },
    ]);
  });

  it('counts a figure once per instance, not per placement', () => {
    const r = buildFigureRankings(
      [
        fact({ personId: 'p1' }),
        fact({ personId: 'p2' }),
        fact({ personId: 'p3' }),
      ],
      heights,
    );
    expect(r.figures.ASSAIG.all[0].times).toBe(1);
  });

  it('ignores absent persons, directions and template-less instances', () => {
    const r = buildFigureRankings(
      [
        fact({ attendanceStatus: AttendanceStatus.NO_VAIG }),
        fact({ instanceId: 'd', zone: FigureZone.DIRECTION }),
        fact({ instanceId: 'c', templateId: null, templateName: null }),
      ],
      heights,
    );
    expect(r.figures.ASSAIG.all).toEqual([]);
    expect(r.figures.ALL.byHeight[3]).toEqual([]);
  });

  it('keeps heights 3-5 only, every figure per height, both event types together', () => {
    const times = (
      templateId: string,
      n: number,
      eventType = EventType.ASSAIG,
    ) =>
      Array.from({ length: n }, (_, i) =>
        fact({
          templateId,
          templateName: templateId,
          instanceId: `${templateId}-${eventType}-${i}`,
          eventType,
        }),
      );
    const r = buildFigureRankings(
      [
        ...times('t1', 2),
        ...times('t1', 2, EventType.ACTUACIO),
        ...times('t4', 3),
        ...times('t5', 2),
        ...times('t6', 1),
        ...times('t2', 1),
        ...times('t7', 9),
      ],
      heights,
    );
    expect(
      r.figures.ALL.byHeight[3].map((x) => [x.templateId, x.times]),
    ).toEqual([
      ['t1', 4],
      ['t4', 3],
      ['t5', 2],
      ['t6', 1],
    ]);
    expect(r.figures.ALL.byHeight[4].map((x) => x.templateId)).toEqual(['t2']);
    expect(r.figures.ALL.byHeight[5]).toEqual([]);
    expect(JSON.stringify(r.figures.ALL.byHeight)).not.toContain('t7');
  });

  it('leaves a template of unknown height out of every height list', () => {
    const r = buildFigureRankings([fact({ templateId: 'tx' })], heights);
    for (const key of ['ASSAIG', 'ACTUACIO', 'ALL'] as const) {
      expect(r.figures[key].byHeight).toEqual({ 3: [], 4: [], 5: [] });
    }
    expect(r.figures.ASSAIG.all).toHaveLength(1);
    expect(r.figures.ALL.all).toHaveLength(1);
  });

  it('splits every height by event type, and ALL sums both', () => {
    const times = (templateId: string, n: number, eventType: EventType) =>
      Array.from({ length: n }, (_, i) =>
        fact({
          templateId,
          templateName: templateId,
          instanceId: `${templateId}-${eventType}-${i}`,
          eventType,
        }),
      );
    const r = buildFigureRankings(
      [
        ...times('t1', 2, EventType.ASSAIG),
        ...times('t1', 1, EventType.ACTUACIO),
        ...times('t2', 3, EventType.ACTUACIO),
        ...times('t4', 1, EventType.ASSAIG),
      ],
      heights,
    );
    expect(
      r.figures.ASSAIG.byHeight[3].map((x) => [x.templateId, x.times]),
    ).toEqual([
      ['t1', 2],
      ['t4', 1],
    ]);
    expect(r.figures.ASSAIG.byHeight[4]).toEqual([]);
    expect(
      r.figures.ACTUACIO.byHeight[3].map((x) => [x.templateId, x.times]),
    ).toEqual([['t1', 1]]);
    expect(
      r.figures.ACTUACIO.byHeight[4].map((x) => [x.templateId, x.times]),
    ).toEqual([['t2', 3]]);
    expect(
      r.figures.ALL.byHeight[3].map((x) => [x.templateId, x.times]),
    ).toEqual([
      ['t1', 3],
      ['t4', 1],
    ]);
    expect(r.figures.ALL.all.map((x) => [x.templateId, x.times])).toEqual([
      ['t1', 3],
      ['t2', 3],
      ['t4', 1],
    ]);
  });

  it('breaks ties by the latest time within the event type of the list', () => {
    const r = buildFigureRankings(
      [
        fact({
          instanceId: 'a',
          templateId: 't1',
          templateName: 'A',
          eventDate: '2026-10-01',
        }),
        fact({
          instanceId: 'b',
          templateId: 't1',
          templateName: 'A',
          eventType: EventType.ACTUACIO,
          eventDate: '2026-12-01',
        }),
        fact({
          instanceId: 'c',
          templateId: 't4',
          templateName: 'B',
          eventDate: '2026-11-01',
        }),
      ],
      heights,
    );
    expect(r.figures.ASSAIG.all.map((x) => x.templateId)).toEqual(['t4', 't1']);
  });
});
