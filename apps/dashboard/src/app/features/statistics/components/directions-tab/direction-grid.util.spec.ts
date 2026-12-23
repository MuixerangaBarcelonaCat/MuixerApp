import { DirectionEntry, DirectionStatistics, EventType } from '@muixer/shared';
import { DirectionGrid, buildDirectionGrid } from './direction-grid.util';

const person = (personId: string, alias: string, isActive = true) => ({
  personId,
  alias,
  isActive,
});

const PERSONS = [
  person('d1', 'Aina'),
  person('d2', 'Pere'),
  person('gone', 'Vell', false),
  person('k1', 'Júlia'),
  person('k2', 'Laia'),
  person('kx', 'Antiga', false),
];

let seq = 0;
const entry = (over: Partial<DirectionEntry> = {}): DirectionEntry => ({
  eventId: 'e1',
  date: '2026-12-12',
  type: EventType.ASSAIG,
  instanceId: `i${++seq}`,
  templateId: 't1',
  templateName: 'Pinet',
  kind: 'XICALLA',
  directorIds: ['d1'],
  childIds: ['k1'],
  ...over,
});

const build = (
  entries: DirectionEntry[],
  over: Partial<Parameters<typeof buildDirectionGrid>[1]> = {},
) => {
  const stats: DirectionStatistics = { persons: PERSONS, entries };
  return buildDirectionGrid(stats, {
    kind: 'XICALLA',
    grouping: 'CHILD',
    includeInactive: false,
    search: '',
    ...over,
  });
};

const counts = (grid: DirectionGrid) =>
  grid.rows.map((r) => [r.label, ...r.cells.map((c) => c?.count ?? 0)]);
const columns = (grid: DirectionGrid) => grid.columns.map((c) => c.alias);

describe('buildDirectionGrid', () => {
  it('counts every director × child pair of an instance', () => {
    const grid = build([
      entry({ directorIds: ['d1', 'd2'], childIds: ['k1', 'k2'] }),
    ]);
    expect(columns(grid)).toEqual(['Aina', 'Pere']);
    expect(counts(grid)).toEqual([
      ['Júlia', 1, 1],
      ['Laia', 1, 1],
    ]);
  });

  it('counts each directed instance of a figure', () => {
    const grid = build([entry(), entry(), entry()], { grouping: 'FIGURE' });
    expect(counts(grid)).toEqual([['Pinet', 3]]);
  });

  it('counts once per director on a figure with two children', () => {
    const grid = build(
      [entry({ directorIds: ['d1', 'd2'], childIds: ['k1', 'k2'] })],
      { grouping: 'FIGURE' },
    );
    expect(counts(grid)).toEqual([['Pinet', 1, 1]]);
  });

  it('lists events newest first with the instances of each director', () => {
    const grid = build(
      [
        entry({ eventId: 'e0', date: '2026-12-05', type: EventType.ACTUACIO }),
        entry(),
        entry(),
      ],
      { grouping: 'EVENT' },
    );
    expect(counts(grid)).toEqual([
      ['12/12/2026', 2],
      ['05/12/2026', 1],
    ]);
    expect(grid.rows.map((r) => r.type)).toEqual([
      EventType.ASSAIG,
      EventType.ACTUACIO,
    ]);
  });

  it('carries the last date and the entries newest first in a cell', () => {
    const [row] = build([
      entry({ eventId: 'e0', date: '2026-12-05' }),
      entry(),
    ]).rows;
    expect(row.cells[0]?.lastDate).toBe('2026-12-12');
    expect(row.cells[0]?.entries.map((e) => e.date)).toEqual([
      '2026-12-12',
      '2026-12-05',
    ]);
    expect(row.type).toBeNull();
  });

  it('orders columns by total count, then alias', () => {
    const grid = build([
      entry({ directorIds: ['d2'] }),
      entry({ directorIds: ['d2'] }),
      entry({ directorIds: ['d1'] }),
    ]);
    expect(columns(grid)).toEqual(['Pere', 'Aina']);
  });

  it('gives no column to a director without a child or with only hidden ones', () => {
    const grid = build([
      entry(),
      entry({ directorIds: ['d2'], childIds: [] }),
      entry({ directorIds: ['d2'], childIds: ['kx'] }),
    ]);
    expect(columns(grid)).toEqual(['Aina']);
  });

  it('hides inactive directors, children and emptied rows unless asked', () => {
    const entries = [
      entry(),
      entry({ directorIds: ['gone'], childIds: ['k2'] }),
      entry({ childIds: ['kx'] }),
    ];
    const hidden = build(entries);
    expect(columns(hidden)).toEqual(['Aina']);
    expect(counts(hidden)).toEqual([['Júlia', 1]]);

    const all = build(entries, { includeInactive: true });
    expect(columns(all)).toEqual(['Aina', 'Vell']);
    expect(all.rows.map((r) => r.label)).toEqual(['Antiga', 'Júlia', 'Laia']);
  });

  it('keeps a figure without children in the figure grouping only', () => {
    const entries = [entry({ childIds: [] })];
    expect(build(entries).rows).toEqual([]);
    expect(build(entries, { grouping: 'FIGURE' }).rows).toHaveLength(1);
  });

  it('searches rows ignoring accents and case without moving the columns', () => {
    const grid = build(
      [entry(), entry({ directorIds: ['d2'], childIds: ['k2'] })],
      { search: 'julia' },
    );
    expect(grid.rows.map((r) => r.label)).toEqual(['Júlia']);
    expect(columns(grid)).toEqual(['Aina', 'Pere']);
  });

  it('does not search the event grouping', () => {
    const grid = build([entry()], { grouping: 'EVENT', search: 'zzz' });
    expect(grid.rows).toHaveLength(1);
  });

  it('ranks recency among the event dates of the kind', () => {
    const entries = [1, 2, 3, 4, 5, 6, 7].map((n) =>
      entry({
        eventId: `e${n}`,
        date: `2026-12-0${n}`,
        templateId: `t${n}`,
        templateName: `F${n}`,
      }),
    );
    const grid = build(entries, { grouping: 'FIGURE' });
    expect(grid.rows.map((r) => r.cells[0]?.recency)).toEqual([
      'old',
      'old',
      'mid',
      'mid',
      'mid',
      'recent',
      'recent',
    ]);
  });

  it('counts only the entries of the chosen kind', () => {
    expect(build([entry({ kind: 'TRONC' })])).toEqual({
      columns: [],
      rows: [],
    });
  });
});
