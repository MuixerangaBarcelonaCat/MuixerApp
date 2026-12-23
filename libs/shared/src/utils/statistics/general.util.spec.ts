import { AttendanceStatus } from '../../enums/attendance-status.enum';
import { EventType } from '../../enums/event-type.enum';
import type { ResolvedAttendanceStatus } from '../../enums/attendance-status.enum';
import type { StatisticsAttendance } from '../../interfaces/statistics/statistics-fact.interface';
import { Gender } from '../../enums/gender.enum';
import {
  buildGeneralStatistics,
  monthBuckets,
  monthLabel,
  type GeneralBucket,
} from './general.util';

const { ASSISTIT, PENDENT, NO_VAIG } = AttendanceStatus;

/** Event ids encode their date and type so the same id always means the same event. */
const att = (
  personId: string,
  eventDate: string,
  status: ResolvedAttendanceStatus = ASSISTIT,
  eventType: EventType = EventType.ASSAIG,
): StatisticsAttendance => ({
  personId,
  eventId: `${eventType}-${eventDate}`,
  eventType,
  eventDate,
  status,
});

const BUCKETS: GeneralBucket[] = [
  { key: 's1', label: '2024-25', from: '2024-09-01', to: '2025-08-31' },
  { key: 's2', label: '2025-26', from: '2025-09-01', to: '2026-08-31' },
];

const build = (
  attendances: StatisticsAttendance[],
  over: Partial<Parameters<typeof buildGeneralStatistics>[0]> = {},
) =>
  buildGeneralStatistics({
    attendances,
    firstAttendanceByPerson: new Map(),
    xicallaPersonIds: new Set(),
    genderByPerson: new Map(),
    buckets: BUCKETS,
    granularity: 'SEASON',
    ...over,
  });

describe('buildGeneralStatistics', () => {
  it('counts distinct attending persons per bucket', () => {
    const result = build([
      att('a', '2024-10-01'),
      att('a', '2024-10-08'),
      att('b', '2024-10-08'),
      att('c', '2024-10-08', PENDENT),
      att('d', '2024-10-08', NO_VAIG),
      att('a', '2025-10-01'),
    ]);

    expect(result.granularity).toBe('SEASON');
    expect(
      result.points.map((p) => [p.key, p.label, p.distinctPersons]),
    ).toEqual([
      ['s1', '2024-25', 2],
      ['s2', '2025-26', 1],
    ]);
  });

  it('entries are first-ever attendance in the bucket', () => {
    const result = build(
      [
        att('a', '2024-10-01'),
        att('a', '2025-10-01'),
        att('b', '2025-10-01'),
        att('c', '2025-10-01', PENDENT),
      ],
      {
        firstAttendanceByPerson: new Map([
          ['a', '2020-01-01'],
          ['b', '2025-10-01'],
          // c's first attendance falls in s2 but c did not attend in s2 within the filtered data.
          ['c', '2025-11-01'],
        ]),
      },
    );

    expect(result.points.map((p) => p.entries)).toEqual([0, 1]);
  });

  it('exits attended previous bucket but not this one', () => {
    const result = build([
      att('a', '2024-10-01'),
      att('b', '2024-10-01'),
      att('c', '2024-10-01'),
      att('a', '2025-10-01'),
      att('b', '2025-10-01', NO_VAIG),
    ]);

    expect(result.points.map((p) => p.exits)).toEqual([0, 2]);
  });

  it('skips buckets without events and compares exits with the previous bucket that had them', () => {
    const result = build(
      [att('a', '2024-09-10'), att('b', '2024-09-10'), att('a', '2024-11-05')],
      {
        buckets: monthBuckets('2024-09-01', '2024-11-30'),
        granularity: 'MONTH',
      },
    );

    expect(
      result.points.map((p) => [p.key, p.distinctPersons, p.exits]),
    ).toEqual([
      ['2024-09', 2, 0],
      ['2024-11', 1, 1],
    ]);
  });

  it('averages are per event and null without events of that type', () => {
    const result = build([
      // Two rehearsals: 2 attendees, then 0 (only a PENDENT row) → mean 1.
      att('a', '2024-10-01'),
      att('b', '2024-10-01'),
      att('a', '2024-10-08', PENDENT),
      // One performance with 1 attendee.
      att('a', '2024-10-12', ASSISTIT, EventType.ACTUACIO),
      // Only rehearsals in s2: 3 attendees over 2 events → 1.5.
      att('a', '2025-10-01'),
      att('b', '2025-10-01'),
      att('a', '2025-10-08'),
    ]);

    expect(
      result.points.map((p) => [
        p.avgAttendeesRehearsal,
        p.avgAttendeesPerformance,
      ]),
    ).toEqual([
      [1, 1],
      [1.5, null],
    ]);
  });

  it('splits adults and xicalla', () => {
    const result = build(
      [
        att('a', '2024-10-01'),
        att('k', '2024-10-01'),
        att('b', '2024-10-01', PENDENT),
      ],
      {
        xicallaPersonIds: new Set(['k', 'b']),
      },
    );

    expect(result.points[0]).toEqual(
      expect.objectContaining({ distinctPersons: 2, adults: 1, xicalla: 1 }),
    );
  });

  it('leaves out events outside every bucket', () => {
    const result = build([att('a', '2023-10-01'), att('b', '2024-10-01')]);

    expect(result.points.map((p) => p.distinctPersons)).toEqual([1]);
  });

  it('empty input gives no points', () => {
    expect(build([])).toEqual({
      granularity: 'SEASON',
      points: [],
      events: [],
    });
    expect(build([att('a', '2024-10-01')], { buckets: [] }).points).toEqual([]);
  });

  describe('attending persons by gender', () => {
    it('counts distinct attenders per gender, no gender = unknown, absentees left out', () => {
      const genderByPerson = new Map<string, Gender | null>([
        ['f1', Gender.FEMALE],
        ['f2', Gender.FEMALE],
        ['m', Gender.MALE],
        ['x', null],
      ]);
      const result = build(
        [
          att('f1', '2024-10-01'),
          att('f1', '2024-10-08'),
          att('f2', '2024-10-01'),
          att('m', '2024-10-01', PENDENT),
          att('x', '2024-10-01'),
          att('ghost', '2024-10-01'),
        ],
        { genderByPerson },
      );
      expect(result.points[0].genderCounts).toEqual({
        female: 2,
        male: 0,
        other: 0,
        unknown: 2,
      });
      expect(result.points[0].distinctPersons).toBe(4);
    });
  });

  describe('per-event points and response rate', () => {
    it('lists every event in date order with attended, adults and xicalla', () => {
      const result = build(
        [
          att('a', '2024-10-08'),
          att('b', '2024-10-08'),
          att('c', '2024-10-08', PENDENT),
          att('a', '2024-10-01'),
        ],
        { xicallaPersonIds: new Set(['b']) },
      );

      expect(
        result.events.map((e) => [e.date, e.attended, e.adults, e.xicalla]),
      ).toEqual([
        ['2024-10-01', 1, 1, 0],
        ['2024-10-08', 2, 1, 1],
      ]);
      expect(result.events[0].type).toBe(EventType.ASSAIG);
    });

    it('response rate is responded over eligible, summed over the bucket', () => {
      const result = build([att('a', '2024-10-01'), att('a', '2024-10-08')], {
        responses: [
          {
            eventId: `${EventType.ASSAIG}-2024-10-01`,
            eligible: 10,
            responded: 5,
          },
          {
            eventId: `${EventType.ASSAIG}-2024-10-08`,
            eligible: 10,
            responded: 5,
          },
        ],
      });

      expect(result.events.map((e) => [e.eligible, e.responded])).toEqual([
        [10, 5],
        [10, 5],
      ]);
      expect(result.points[0].responseRate).toBe(0.5);
    });

    it('response rate is null with nobody eligible, and there are no events without attendances', () => {
      expect(build([att('a', '2024-10-01')]).points[0].responseRate).toBeNull();
      const empty = build([]);
      expect(empty.events).toEqual([]);
      expect(empty.points).toEqual([]);
    });
  });
});

describe('monthBuckets', () => {
  it('lists the calendar months from `from` to `to`, clipped to both ends', () => {
    expect(monthBuckets('2025-09-15', '2026-01-10')).toEqual([
      { key: '2025-09', label: 'set.', from: '2025-09-15', to: '2025-09-30' },
      { key: '2025-10', label: 'oct.', from: '2025-10-01', to: '2025-10-31' },
      { key: '2025-11', label: 'nov.', from: '2025-11-01', to: '2025-11-30' },
      { key: '2025-12', label: 'des.', from: '2025-12-01', to: '2025-12-31' },
      { key: '2026-01', label: 'gen.', from: '2026-01-01', to: '2026-01-10' },
    ]);
  });

  it('knows month lengths, leap years included', () => {
    expect(monthBuckets('2024-02-01', '2024-02-29')).toEqual([
      { key: '2024-02', label: 'febr.', from: '2024-02-01', to: '2024-02-29' },
    ]);
    expect(monthBuckets('2025-02-01', '2025-03-01').map((b) => b.to)).toEqual([
      '2025-02-28',
      '2025-03-01',
    ]);
  });

  it('is empty for an empty range', () => {
    expect(monthBuckets('2026-01-02', '2026-01-01')).toEqual([]);
  });
});

describe('monthLabel', () => {
  it('gives the abbreviated Valencian month of a YYYY-MM key', () => {
    expect(monthLabel('2026-09')).toBe('set.');
    expect(monthLabel('2027-01')).toBe('gen.');
  });
});
