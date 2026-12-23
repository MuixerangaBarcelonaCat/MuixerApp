import {
  DirectionEntry,
  DirectionKind,
  DirectionStatistics,
  EventType,
} from '@muixer/shared';
import { formatStatisticsDate } from '../statistics-format.util';

export type DirectionGrouping = 'CHILD' | 'FIGURE' | 'EVENT';
export type Recency = 'recent' | 'mid' | 'old';

export interface DirectionGridCell {
  count: number;
  lastDate: string;
  recency: Recency;
  /** Newest first. */
  entries: DirectionEntry[];
}

export interface DirectionGridRow {
  /** Child id, template id or event id. */
  key: string;
  label: string;
  /** Event grouping only. */
  type: EventType | null;
  /** One per column. */
  cells: (DirectionGridCell | null)[];
}

export interface DirectionGrid {
  columns: { personId: string; alias: string }[];
  rows: DirectionGridRow[];
}

export interface DirectionGridOptions {
  kind: DirectionKind;
  grouping: DirectionGrouping;
  includeInactive: boolean;
  /** Filters rows only (not the event grouping). */
  search: string;
}

/** How many of the newest event dates of the period count as «recent», and as «mid» after them. */
const RECENT_DATES = 2;
const MID_DATES = 3;

interface RowDraft {
  key: string;
  label: string;
  date: string;
  type: EventType | null;
  cells: Map<string, DirectionEntry[]>;
}

const byText = (a: string, b: string) =>
  a.localeCompare(b, 'ca', { sensitivity: 'base' });

/** Lower case without accents, for searching. */
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

/** Pivots the entries of one direction kind into rows (child, figure or event) × directors. */
export function buildDirectionGrid(
  stats: DirectionStatistics,
  options: DirectionGridOptions,
): DirectionGrid {
  const { kind, grouping, includeInactive } = options;
  const people = new Map(stats.persons.map((p) => [p.personId, p]));
  const isShown = (personId: string) =>
    includeInactive || people.get(personId)?.isActive !== false;
  const aliasOf = (personId: string) => people.get(personId)?.alias ?? personId;

  const entries = stats.entries.filter((e) => e.kind === kind);

  const rowsOf = (e: DirectionEntry): Omit<RowDraft, 'cells'>[] => {
    switch (grouping) {
      case 'CHILD':
        return e.childIds.filter(isShown).map((id) => ({
          key: id,
          label: aliasOf(id),
          date: '',
          type: null,
        }));
      case 'FIGURE':
        return [
          { key: e.templateId, label: e.templateName, date: '', type: null },
        ];
      case 'EVENT':
        return [
          {
            key: e.eventId,
            label: formatStatisticsDate(e.date),
            date: e.date,
            type: e.type,
          },
        ];
    }
  };

  const drafts = new Map<string, RowDraft>();
  const totals = new Map<string, number>();
  for (const entry of entries) {
    const directors = entry.directorIds.filter(isShown);
    if (directors.length === 0) continue;
    for (const row of rowsOf(entry)) {
      let draft = drafts.get(row.key);
      if (!draft) {
        draft = { ...row, cells: new Map() };
        drafts.set(row.key, draft);
      }
      for (const id of directors) {
        draft.cells.set(id, [...(draft.cells.get(id) ?? []), entry]);
        totals.set(id, (totals.get(id) ?? 0) + 1);
      }
    }
  }

  const columns = Array.from(totals)
    .sort(
      ([a, totalA], [b, totalB]) =>
        totalB - totalA || byText(aliasOf(a), aliasOf(b)) || a.localeCompare(b),
    )
    .map(([personId]) => ({ personId, alias: aliasOf(personId) }));

  const newestDates = [...new Set(entries.map((e) => e.date))].sort((a, b) =>
    b.localeCompare(a),
  );
  const recencyOf = (date: string): Recency => {
    const rank = newestDates.indexOf(date);
    if (rank < RECENT_DATES) return 'recent';
    return rank < RECENT_DATES + MID_DATES ? 'mid' : 'old';
  };

  const toCell = (list?: DirectionEntry[]): DirectionGridCell | null => {
    if (!list) return null;
    const newest = [...list].sort((a, b) => b.date.localeCompare(a.date));
    return {
      count: newest.length,
      lastDate: newest[0].date,
      recency: recencyOf(newest[0].date),
      entries: newest,
    };
  };

  const term = grouping === 'EVENT' ? '' : normalize(options.search);
  const rows = [...drafts.values()]
    .filter((row) => !term || normalize(row.label).includes(term))
    .sort((a, b) =>
      grouping === 'EVENT'
        ? b.date.localeCompare(a.date) || b.key.localeCompare(a.key)
        : byText(a.label, b.label) || a.key.localeCompare(b.key),
    )
    .map((row) => ({
      key: row.key,
      label: row.label,
      type: row.type,
      cells: columns.map((c) => toCell(row.cells.get(c.personId))),
    }));

  return { columns, rows };
}
