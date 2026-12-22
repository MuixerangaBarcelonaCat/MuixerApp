import { EventType, PersonEventRecord } from '@muixer/shared';
import { TOTAL_SCOPE } from '../shared/scope-filters.util';
import { eventsInScope, gridColumns } from './person-scope.util';

const season = (id: string, startDate: string, endDate: string) => ({
  id,
  name: `Temporada ${id}`,
  startDate,
  endDate,
});
const event = (
  eventId: string,
  date: string,
  type = EventType.ASSAIG,
): PersonEventRecord => ({
  eventId,
  date,
  type,
  outcome: 'ATTENDED',
  places: [],
});

// Newest first, with timestamp bounds, as the API may send them.
const SEASONS = [
  season('26', '2026-09-01T00:00:00.000Z', '2027-08-31T00:00:00.000Z'),
  season('25', '2025-09-01T00:00:00.000Z', '2026-07-31T00:00:00.000Z'),
];
const ids = (events: PersonEventRecord[]) => events.map((e) => e.eventId);

describe('eventsInScope', () => {
  const events = [
    event('old', '2025-10-01'),
    event('off', '2026-08-10'),
    event('a', '2026-10-01'),
    event('p', '2026-10-02', EventType.ACTUACIO),
  ];

  it('drops other seasons and the other type', () => {
    expect(ids(eventsInScope(events, SEASONS, '26', 'ALL'))).toEqual([
      'a',
      'p',
    ]);
    expect(
      ids(eventsInScope(events, SEASONS, '26', EventType.ACTUACIO)),
    ).toEqual(['p']);
  });

  it('keeps every season and off-season events in Total', () => {
    expect(ids(eventsInScope(events, SEASONS, TOTAL_SCOPE, 'ALL'))).toEqual([
      'old',
      'off',
      'a',
      'p',
    ]);
  });

  it('keeps the events on the first and last day of the season', () => {
    const edges = [
      event('before', '2025-08-31'),
      event('first', '2025-09-01'),
      event('last', '2026-07-31'),
      event('after', '2026-08-01'),
    ];

    expect(ids(eventsInScope(edges, SEASONS, '25', 'ALL'))).toEqual([
      'first',
      'last',
    ]);
  });

  it('takes the newest season for a null or unknown scope', () => {
    expect(ids(eventsInScope(events, SEASONS, null, 'ALL'))).toEqual([
      'a',
      'p',
    ]);
    expect(eventsInScope(events, [], null, 'ALL')).toEqual([]);
  });
});

describe('gridColumns', () => {
  it('gives a season its months up to its last event, over a year change', () => {
    const { columns, columnOf } = gridColumns(
      [event('a', '2025-09-10'), event('b', '2026-01-20')],
      SEASONS,
      '25',
    );

    expect(columns).toEqual([
      { key: '2025-09', label: 'set' },
      { key: '2025-10', label: 'oct' },
      { key: '2025-11', label: 'nov' },
      { key: '2025-12', label: 'des' },
      { key: '2026-01', label: 'gen' },
    ]);
    expect(columnOf('2026-01-20')).toBe('2026-01');
    expect(columnOf('2026-08-10')).toBe('');
  });

  it('adds the year to the months a season repeats', () => {
    const long = [
      { id: 'long', name: 'Llarga', startDate: '2025-09-15', endDate: '2026-09-14' },
    ];
    const { columns } = gridColumns(
      [event('a', '2026-09-10')],
      long,
      'long',
    );
    const labels = columns.map((c) => c.label);

    expect(labels[0]).toBe('set 2025');
    expect(labels[1]).toBe('oct');
    expect(labels.at(-1)).toBe('set 2026');
  });

  it('has no columns for a season without events', () => {
    expect(
      gridColumns([event('a', '2025-10-01')], SEASONS, '26').columns,
    ).toEqual([]);
  });

  it('gives Total one column per season with events, oldest first', () => {
    const { columns, columnOf } = gridColumns(
      [event('a', '2025-10-01'), event('b', '2026-10-01')],
      SEASONS,
      TOTAL_SCOPE,
    );

    expect(columns).toEqual([
      { key: '25', label: 'Temporada 25' },
      { key: '26', label: 'Temporada 26' },
    ]);
    expect(columnOf('2026-10-01')).toBe('26');
  });

  it('adds a «—» column last in Total for off-season events', () => {
    const { columns, columnOf } = gridColumns(
      [event('off', '2026-08-10'), event('b', '2026-10-01')],
      SEASONS,
      TOTAL_SCOPE,
    );

    expect(columns).toEqual([
      { key: '26', label: 'Temporada 26' },
      { key: '—', label: '—' },
    ]);
    expect(columnOf('2026-08-10')).toBe('—');
  });
});
