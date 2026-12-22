import { AttendanceStatus } from '../../enums/attendance-status.enum';
import { EventType } from '../../enums/event-type.enum';
import type { StatisticsAttendance } from '../../interfaces/statistics/statistics-fact.interface';
import {
  buildPersonHistory,
  buildPersonList,
  buildPersonsSummary,
  streakSeverity,
} from './person-list.util';
import type { StatisticsFact } from '../../interfaces/statistics/statistics-fact.interface';
import { FigureMode } from '../../enums/figure-mode.enum';
import { FigureZone } from '../../enums/figure-zone.enum';
import { Gender } from '../../enums/gender.enum';

let n = 0;
function att(over: Partial<StatisticsAttendance> = {}): StatisticsAttendance {
  n += 1;
  return {
    personId: 'a',
    eventId: `e${n}`,
    eventType: EventType.ASSAIG,
    eventDate: '2026-09-01',
    status: AttendanceStatus.ASSISTIT,
    ...over,
  };
}

const thresholds = { rehearsals: 5, performances: 2 };

describe('buildPersonList', () => {
  const persons = [
    { id: 'a', alias: 'Anna', isActive: true },
    { id: 'b', alias: 'Bru', isActive: false },
  ];

  it('counts ASSISTIT in range and builds the streak per person from the history rows', () => {
    const rows = buildPersonList({
      persons,
      attendances: [
        att({ personId: 'a' }),
        att({ personId: 'a', status: AttendanceStatus.NO_VAIG }),
        att({ personId: 'b', eventType: EventType.ACTUACIO }),
      ],
      history: [
        att({ personId: 'a', eventDate: '2026-10-01' }),
        att({
          personId: 'a',
          eventDate: '2026-10-08',
          status: AttendanceStatus.PENDENT,
        }),
        att({
          personId: 'b',
          eventDate: '2026-10-01',
          eventType: EventType.ACTUACIO,
          status: AttendanceStatus.PENDENT,
        }),
      ],
      lastAttendedDates: new Map([
        ['a', '2026-10-01'],
        ['b', '2026-06-14'],
      ]),
      recent: [],
      thresholds,
    });
    expect(rows).toEqual([
      {
        personId: 'a',
        alias: 'Anna',
        isActive: true,
        attended: 1,
        performancesAttended: 0,
        attendanceRate: 0.5,
        lastAttendedDate: '2026-10-01',
        streak: { rehearsals: 1, performances: 0 },
        overThreshold: false,
        recent: [],
      },
      {
        personId: 'b',
        alias: 'Bru',
        isActive: false,
        attended: 1,
        performancesAttended: 1,
        attendanceRate: 1,
        lastAttendedDate: '2026-06-14',
        streak: { rehearsals: 0, performances: 1 },
        overThreshold: false,
        recent: [],
      },
    ]);
  });

  it('is over the threshold exactly at it, for either type', () => {
    const pending = (type: EventType, count: number) =>
      Array.from({ length: count }, (_, i) =>
        att({
          eventType: type,
          eventDate: `2026-10-${String(i + 10)}`,
          status: AttendanceStatus.PENDENT,
        }),
      );
    const over = (history: StatisticsAttendance[]) =>
      buildPersonList({
        persons: [persons[0]],
        attendances: [],
        history,
        lastAttendedDates: new Map(),
        recent: [],
        thresholds,
      })[0].overThreshold;

    expect(over(pending(EventType.ASSAIG, 4))).toBe(false);
    expect(over(pending(EventType.ASSAIG, 5))).toBe(true);
    expect(over(pending(EventType.ACTUACIO, 1))).toBe(false);
    expect(over(pending(EventType.ACTUACIO, 2))).toBe(true);
  });

  it('a provisional person is never over the threshold, whatever the streak', () => {
    const [row] = buildPersonList({
      persons: [{ ...persons[0], isProvisional: true }],
      attendances: [],
      history: Array.from({ length: 9 }, (_, i) =>
        att({
          eventDate: `2026-10-${10 + i}`,
          status: AttendanceStatus.PENDENT,
        }),
      ),
      lastAttendedDates: new Map(),
      recent: [],
      thresholds,
    });
    expect(row.streak.rehearsals).toBe(9);
    expect(row.overThreshold).toBe(false);
  });

  it('never flags an inactive person as a possible baixa, but still reports the streak', () => {
    const [row] = buildPersonList({
      persons: [persons[1]],
      attendances: [],
      history: Array.from({ length: 9 }, (_, i) =>
        att({
          personId: 'b',
          eventDate: `2026-10-${10 + i}`,
          status: AttendanceStatus.PENDENT,
        }),
      ),
      lastAttendedDates: new Map(),
      recent: [],
      thresholds,
    });
    expect(row.streak.rehearsals).toBe(9);
    expect(row.overThreshold).toBe(false);
  });

  it('a person with no attendance rows: streak 0, null last date, 0 attended', () => {
    const [row] = buildPersonList({
      persons: [persons[0]],
      attendances: [],
      history: [],
      lastAttendedDates: new Map(),
      recent: [],
      thresholds,
    });
    expect(row).toMatchObject({
      attended: 0,
      attendanceRate: null,
      lastAttendedDate: null,
      streak: { rehearsals: 0, performances: 0 },
      overThreshold: false,
    });
  });
});

describe('streakSeverity', () => {
  it('is the worst ratio of the two types to their thresholds', () => {
    expect(streakSeverity({ rehearsals: 5, performances: 0 }, thresholds)).toBe(
      1,
    );
    expect(streakSeverity({ rehearsals: 1, performances: 3 }, thresholds)).toBe(
      1.5,
    );
    expect(streakSeverity({ rehearsals: 0, performances: 0 }, thresholds)).toBe(
      0,
    );
  });

  it('never divides by zero (a zero threshold counts as 1)', () => {
    expect(
      streakSeverity(
        { rehearsals: 3, performances: 0 },
        { rehearsals: 0, performances: 0 },
      ),
    ).toBe(3);
  });
});

describe('recent dots', () => {
  const dotsOf = (recent: StatisticsAttendance[]) =>
    buildPersonList({
      persons: [{ id: 'a', alias: 'Anna', isActive: true }],
      attendances: [],
      history: [],
      lastAttendedDates: new Map(),
      recent,
      thresholds,
    })[0].recent;

  it('ASSISTIT attended, NO_VAIG declined, a past ANIRE or PENDENT missed', () => {
    const outcomes = [
      AttendanceStatus.ASSISTIT,
      AttendanceStatus.NO_VAIG,
      AttendanceStatus.ANIRE,
      AttendanceStatus.PENDENT,
    ].map((status, i) =>
      att({ eventId: `ev${i}`, eventDate: `2026-10-0${i + 1}`, status }),
    );
    expect(dotsOf(outcomes).map((d) => d.outcome)).toEqual([
      'ATTENDED',
      'DECLINED',
      'MISSED',
      'MISSED',
    ]);
  });

  it('keeps at most the last 10 events per person, oldest first', () => {
    const rows = Array.from({ length: 12 }, (_, i) =>
      att({ eventId: `ev${i}`, eventDate: `2026-10-${String(i + 10)}` }),
    ).reverse();
    const dots = dotsOf(rows);
    expect(dots).toHaveLength(10);
    expect(dots.map((d) => d.eventId)).toEqual(
      Array.from({ length: 10 }, (_, i) => `ev${i + 2}`),
    );
    expect(dots[0]).toEqual({
      eventId: 'ev2',
      eventType: EventType.ASSAIG,
      eventDate: '2026-10-12',
      outcome: 'ATTENDED',
    });
  });
});

describe('buildPersonList recent and rate', () => {
  it('fills recent from the recent rows, ignoring the period', () => {
    const [row] = buildPersonList({
      persons: [{ id: 'a', alias: 'Anna', isActive: true }],
      attendances: [],
      history: [],
      lastAttendedDates: new Map(),
      recent: [
        att({ status: AttendanceStatus.NO_VAIG, eventDate: '2026-09-02' }),
      ],
      thresholds,
    });
    expect(row.recent.map((d) => d.outcome)).toEqual(['DECLINED']);
    expect(row.attendanceRate).toBeNull();
  });

  it('the rate counts only the events given (those after the sign-up)', () => {
    const [row] = buildPersonList({
      persons: [{ id: 'a', alias: 'Anna', isActive: true }],
      attendances: [
        att({ eventDate: '2026-11-01' }),
        att({ eventDate: '2026-11-08', status: AttendanceStatus.PENDENT }),
      ],
      history: [],
      lastAttendedDates: new Map(),
      recent: [],
      thresholds,
    });
    expect(row.attendanceRate).toBe(0.5);
  });
});

describe('buildPersonsSummary', () => {
  const person = (id: string, gender: Gender | null, isXicalla = false) => ({
    id,
    gender,
    isXicalla,
  });
  const held = (personId: string, attended: number, total: number) =>
    Array.from({ length: total }, (_, i) =>
      att({
        personId,
        eventId: `${personId}${i}`,
        status:
          i < attended ? AttendanceStatus.ASSISTIT : AttendanceStatus.PENDENT,
      }),
    );

  it('all-null genders: unknown equals the total, the rest 0', () => {
    const s = buildPersonsSummary(
      [person('a', null), person('b', null, true)],
      [...held('a', 1, 2), ...held('b', 2, 2)],
    );
    expect(s.distinct).toEqual({ total: 2, adults: 1, xicalla: 1 });
    expect(s.gender).toEqual({ male: 0, female: 0, other: 0, unknown: 2 });
  });

  it('counts only persons who attended, by gender', () => {
    const s = buildPersonsSummary(
      [
        person('m1', Gender.MALE),
        person('m2', Gender.MALE),
        person('f1', Gender.FEMALE),
        person('x', Gender.OTHER),
      ],
      [
        ...held('m1', 1, 4),
        ...held('m2', 0, 4),
        ...held('f1', 3, 4),
        ...held('x', 1, 1),
      ],
    );
    expect(s.distinct.total).toBe(3);
    expect(s.gender).toEqual({ male: 1, female: 1, other: 1, unknown: 0 });
  });

  it('a zero-attender is not counted', () => {
    const s = buildPersonsSummary(
      [person('f1', Gender.FEMALE), person('f2', Gender.FEMALE)],
      [...held('f1', 2, 2), ...held('f2', 0, 2)],
    );
    expect(s.distinct.total).toBe(1);
    expect(s.gender.female).toBe(1);
  });

  it('empty population: zeros, no NaN', () => {
    const s = buildPersonsSummary([], []);
    expect(s.distinct).toEqual({ total: 0, adults: 0, xicalla: 0 });
  });
});

describe('buildPersonHistory', () => {
  const fact = (over: Partial<StatisticsFact> = {}): StatisticsFact => ({
    personId: 'a',
    eventId: 'e1',
    eventType: EventType.ACTUACIO,
    eventDate: '2026-10-01',
    segmentId: 's1',
    instanceId: 'i1',
    templateId: 't1',
    templateName: 'Pilar',
    zone: FigureZone.TRONC,
    positionType: 'segona',
    z: 1,
    isAdHoc: false,
    figureMode: FigureMode.COMPLETA,
    attendanceStatus: AttendanceStatus.ASSISTIT,
    ...over,
  });
  const performance = (
    eventId: string,
    eventDate: string,
    over: Partial<StatisticsAttendance> = {},
  ) => att({ eventId, eventDate, eventType: EventType.ACTUACIO, ...over });

  it('maps the four statuses to the four outcomes, oldest first', () => {
    const history = buildPersonHistory(
      [
        att({
          eventId: 'e4',
          eventDate: '2026-10-22',
          status: AttendanceStatus.NO_VAIG,
        }),
        att({
          eventId: 'e2',
          eventDate: '2026-10-08',
          status: AttendanceStatus.PENDENT,
        }),
        att({ eventId: 'e1', eventDate: '2026-10-01' }),
        att({
          eventId: 'e3',
          eventDate: '2026-10-15',
          status: AttendanceStatus.ANIRE,
        }),
      ],
      [],
    );
    expect(history.map((e) => [e.eventId, e.date, e.outcome])).toEqual([
      ['e1', '2026-10-01', 'ATTENDED'],
      ['e2', '2026-10-08', 'NO_ANSWER'],
      ['e3', '2026-10-15', 'NOT_SHOWN'],
      ['e4', '2026-10-22', 'DECLINED'],
    ]);
  });

  it('describes each place; directions, decorations and template-less figures are not places', () => {
    const [event] = buildPersonHistory(
      [performance('e1', '2026-10-01')],
      [
        fact({
          instanceId: 'd',
          zone: FigureZone.DIRECTION,
          positionType: 'direccio-tronc',
        }),
        fact({
          instanceId: 'x',
          zone: FigureZone.DECORATION,
          positionType: null,
        }),
        fact({ instanceId: 'n', templateId: null, templateName: null }),
        fact({}),
      ],
    );
    expect(event).toEqual({
      eventId: 'e1',
      date: '2026-10-01',
      type: EventType.ACTUACIO,
      outcome: 'ATTENDED',
      places: [
        {
          templateId: 't1',
          templateName: 'Pilar',
          segmentId: 's1',
          instanceId: 'i1',
          zone: FigureZone.TRONC,
          positionType: 'segona',
          z: 1,
          label: 'Segona (pis 1)',
          positionKey: 't1:TRONC:segona:1',
          debut: true,
        },
      ],
    });
  });

  it('a decoration cannot take the debut of a pinya position', () => {
    const [first, second] = buildPersonHistory(
      [performance('e1', '2026-10-01'), performance('e2', '2026-10-08')],
      [
        fact({ zone: FigureZone.DECORATION, positionType: 'vent', z: 0 }),
        fact({
          eventId: 'e2',
          eventDate: '2026-10-08',
          zone: FigureZone.PINYA,
          positionType: 'vent',
          z: 0,
        }),
      ],
    );
    expect(first.places).toEqual([]);
    expect(second.places.map((p) => p.debut)).toEqual([true]);
  });

  it('flags a debut on exactly one place: once per actuació, never again later', () => {
    const history = buildPersonHistory(
      [performance('e1', '2026-10-01'), performance('e2', '2026-10-08')],
      [
        fact({}),
        fact({}),
        fact({ instanceId: 'i2', segmentId: 's2' }),
        fact({ eventId: 'e2', eventDate: '2026-10-08', instanceId: 'i3' }),
      ],
    );
    expect(
      history.map((e) => e.places.map((p) => [p.instanceId, p.debut])),
    ).toEqual([
      [
        ['i1', true],
        ['i2', false],
      ],
      [['i3', false]],
    ]);
  });

  it('places only on attended events: an ANIRE rehearsal with an assignment has none', () => {
    const [event] = buildPersonHistory(
      [att({ eventId: 'e1', status: AttendanceStatus.ANIRE })],
      [
        fact({
          eventType: EventType.ASSAIG,
          attendanceStatus: AttendanceStatus.ANIRE,
        }),
      ],
    );
    expect(event.outcome).toBe('NOT_SHOWN');
    expect(event.places).toEqual([]);
  });
});
