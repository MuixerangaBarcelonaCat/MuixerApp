import { AttendanceStatus } from '../../enums/attendance-status.enum';
import { EventType } from '../../enums/event-type.enum';
import { FigureMode } from '../../enums/figure-mode.enum';
import { FigureZone } from '../../enums/figure-zone.enum';
import type { StatisticsFact } from '../../interfaces/statistics/statistics-fact.interface';
import type { EventSegmentInfo } from './event-stats.util';
import { buildFigureDetail, buildFigureList, buildFiguresSummary } from './figure-stats.util';

function fact(over: Partial<StatisticsFact> = {}): StatisticsFact {
  return {
    personId: 'p1',
    eventId: 'e1',
    eventType: EventType.ASSAIG,
    eventDate: '2026-10-01',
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

const people = new Map([
  ['p1', { alias: 'Joan', isActive: true }],
  ['p2', { alias: 'Marta', isActive: true }],
  ['p3', { alias: 'Sergi', isActive: false }],
]);

describe('buildFigureList', () => {
  it('counts rehearsal and performance instances separately and sorts by total', () => {
    const facts = [
      // t1: 1 rehearsal instance (two persons), 1 performance instance
      fact({ instanceId: 'a', personId: 'p1' }),
      fact({ instanceId: 'a', personId: 'p2' }),
      fact({
        instanceId: 'b',
        personId: 'p1',
        eventType: EventType.ACTUACIO,
        eventDate: '2026-11-02',
      }),
      // t2: 3 rehearsal instances
      ...['c', 'd', 'e'].map((instanceId, i) =>
        fact({
          instanceId,
          templateId: 't2',
          templateName: 'Pilar',
          eventDate: `2026-10-0${i + 3}`,
        }),
      ),
    ];

    expect(buildFigureList(facts)).toEqual([
      {
        templateId: 't2',
        templateName: 'Pilar',
        timesRehearsal: 3,
        timesPerformance: 0,
        lastDate: '2026-10-05',
        distinctPersons: 1,
      },
      {
        templateId: 't1',
        templateName: '3d8',
        timesRehearsal: 1,
        timesPerformance: 1,
        lastDate: '2026-11-02',
        distinctPersons: 2,
      },
    ]);
  });

  it('breaks ties by name', () => {
    const facts = [
      fact({ templateId: 'tb', templateName: 'B', instanceId: 'x' }),
      fact({ templateId: 'ta', templateName: 'A', instanceId: 'y' }),
    ];
    expect(buildFigureList(facts).map((r) => r.templateName)).toEqual([
      'A',
      'B',
    ]);
  });

  it('ignores directions, decorations, template-less and non-attended facts', () => {
    const facts = [
      fact({ zone: FigureZone.DIRECTION, positionType: 'direccio-tronc' }),
      fact({ zone: FigureZone.DECORATION }),
      fact({ templateId: null, templateName: null }),
      fact({ attendanceStatus: AttendanceStatus.ANIRE }),
      fact({ attendanceStatus: AttendanceStatus.PENDENT }),
    ];
    expect(buildFigureList(facts)).toEqual([]);
  });

  it('returns nothing for no facts', () => {
    expect(buildFigureList([])).toEqual([]);
  });
});

describe('buildFiguresSummary', () => {
  const events = [
    { eventId: 'e1', eventType: EventType.ASSAIG },
    { eventId: 'e2', eventType: EventType.ASSAIG },
    { eventId: 'e3', eventType: EventType.ACTUACIO },
    { eventId: 'e4', eventType: EventType.ACTUACIO },
  ];

  it('counts a template once per event, over every event of the type', () => {
    const facts = [
      // e1: t1 in 11 instances still counts as one figure
      ...Array.from({ length: 11 }, (_, i) =>
        fact({ eventId: 'e1', instanceId: `i${i}`, personId: `p${i}` }),
      ),
      // e2: two different figures
      fact({ eventId: 'e2', instanceId: 'x' }),
      fact({ eventId: 'e2', instanceId: 'y', templateId: 't2' }),
      // e3: one figure; e4 has none
      fact({ eventId: 'e3', instanceId: 'z', eventType: EventType.ACTUACIO }),
    ];
    expect(buildFiguresSummary(facts, events)).toEqual({
      avgFiguresRehearsal: 1.5,
      avgFiguresPerformance: 0.5,
      distinctFigures: 2,
    });
  });

  it('is null for a type with no events, and ignores unattended facts and directions', () => {
    const facts = [
      fact({ attendanceStatus: AttendanceStatus.NO_VAIG }),
      fact({ zone: FigureZone.DIRECTION, positionType: 'direccio-tronc' }),
    ];
    expect(
      buildFiguresSummary(facts, [{ eventId: 'e1', eventType: EventType.ASSAIG }]),
    ).toEqual({
      avgFiguresRehearsal: 0,
      avgFiguresPerformance: null,
      distinctFigures: 0,
    });
  });
});

describe('buildFigureDetail', () => {
  const segments: EventSegmentInfo[] = [
    {
      segmentId: 's1',
      name: 'Bloc A',
      instances: [
        { instanceId: 'a', label: null, figureMode: FigureMode.COMPLETA, templateName: '3d8' },
      ],
    },
    {
      segmentId: 's2',
      name: null,
      instances: [
        { instanceId: 'b', label: null, figureMode: FigureMode.COMPLETA, templateName: '3d8' },
      ],
    },
  ];
  const detailOf = (facts: StatisticsFact[]) =>
    buildFigureDetail('t1', facts, people, segments);

  it('gives one occurrence per event, newest first, with the segment label of each instance', () => {
    const detail = detailOf([
      fact({ eventId: 'e1', eventDate: '2026-10-01', instanceId: 'a', segmentId: 's1' }),
      fact({
        eventId: 'e2',
        eventDate: '2026-11-01',
        eventType: EventType.ACTUACIO,
        instanceId: 'b',
        segmentId: 's2',
      }),
    ]);
    expect(detail?.occurrences.map((o) => [o.eventId, o.date, o.type])).toEqual([
      ['e2', '2026-11-01', EventType.ACTUACIO],
      ['e1', '2026-10-01', EventType.ASSAIG],
    ]);
    expect(detail?.occurrences[1].instances).toMatchObject([
      { segmentId: 's1', instanceId: 'a', segmentLabel: 'Bloc A' },
    ]);
    expect(detail).toMatchObject({
      templateId: 't1',
      templateName: '3d8',
      timesRehearsal: 1,
      timesPerformance: 1,
      distinctPersons: 1,
      lastDate: '2026-11-01',
    });
  });

  it('two instances in one event make one occurrence with two instances', () => {
    const detail = detailOf([
      // facts come in the opposite order to the segments: the segment order wins
      fact({ instanceId: 'b', segmentId: 's2', personId: 'p2' }),
      fact({ instanceId: 'a', segmentId: 's1', personId: 'p1' }),
    ]);
    expect(detail?.occurrences).toHaveLength(1);
    expect(detail?.occurrences[0].instances.map((i) => i.instanceId)).toEqual(['a', 'b']);
    expect(detail?.timesRehearsal).toBe(2);
  });

  it('groups the floors of an instance: pinya by position type, then Base and Pis z, then directions', () => {
    const detail = detailOf([
      fact({ zone: FigureZone.TRONC, z: 2, personId: 'p1' }),
      fact({ zone: FigureZone.BASE, z: 0, personId: 'p2' }),
      fact({ zone: FigureZone.PINYA, positionType: 'vents', personId: 'p3' }),
      fact({ zone: FigureZone.PINYA, positionType: 'laterals', personId: 'p1' }),
      fact({ zone: FigureZone.PINYA, positionType: null, personId: 'p2' }),
      fact({ zone: FigureZone.TRONC, z: 1, personId: 'p2' }),
      fact({ personId: 'p2', zone: FigureZone.DIRECTION, positionType: 'direccio-xicalla' }),
      fact({ personId: 'p3', zone: FigureZone.DIRECTION, positionType: 'direccio-tronc' }),
      fact({ personId: 'p1', zone: FigureZone.DIRECTION, positionType: 'direccio-pinya' }),
      fact({ personId: 'p3', zone: FigureZone.DIRECTION, positionType: 'altra-direccio' }),
    ]);
    const floors = detail?.occurrences[0].instances[0].floors ?? [];
    expect(floors.map((f) => [f.group, f.label])).toEqual([
      ['PINYA', 'Laterals'],
      ['PINYA', 'Vents'],
      ['PINYA', 'Sense tipus'],
      ['TRONC', 'Base'],
      ['TRONC', 'Pis 1'],
      ['TRONC', 'Pis 2'],
      ['DIRECTION', 'Figura'],
      ['DIRECTION', 'Pinya'],
      ['DIRECTION', 'Xicalla'],
    ]);
    expect(new Set(floors.map((f) => f.key)).size).toBe(floors.length);
  });

  it('lists a person once per floor of an instance, by alias, flagging inactive ones', () => {
    const floors =
      detailOf([
        fact({ personId: 'p3' }),
        fact({ personId: 'p1' }),
        fact({ personId: 'p1' }),
        fact({ personId: 'ghost' }),
      ])?.occurrences[0].instances[0].floors ?? [];
    expect(floors[0].persons).toEqual([
      { personId: 'ghost', alias: 'ghost', isActive: true },
      { personId: 'p1', alias: 'Joan', isActive: true },
      { personId: 'p3', alias: 'Sergi', isActive: false },
    ]);
  });

  it('excludes other templates and non-attended facts; directions do not count as persons', () => {
    const detail = detailOf([
      fact({ personId: 'p1' }),
      fact({ personId: 'p2', zone: FigureZone.DIRECTION, positionType: 'direccio-pinya' }),
      fact({ personId: 'p2', attendanceStatus: AttendanceStatus.NO_VAIG }),
      fact({ personId: 'p2', templateId: 't2', instanceId: 'z' }),
    ]);
    expect(detail?.distinctPersons).toBe(1);
    expect(detail?.occurrences[0].instances).toHaveLength(1);
    expect(detail?.occurrences[0].instances[0].floors.map((f) => f.key)).toEqual([
      'pinya:vent',
      'direccio-PINYA',
    ]);
  });

  it('falls back to an empty label for an instance without a known segment', () => {
    const detail = buildFigureDetail('t1', [fact()], people, []);
    expect(detail?.occurrences[0].instances[0].segmentLabel).toBe('');
  });

  it('returns null when the template has no attended placement', () => {
    expect(detailOf([])).toBeNull();
    expect(detailOf([fact({ attendanceStatus: AttendanceStatus.PENDENT })])).toBeNull();
    expect(buildFigureDetail('t9', [fact()], people, segments)).toBeNull();
  });
});
