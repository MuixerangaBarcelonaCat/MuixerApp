import { PersonEventRecord } from '@muixer/shared';
import { TOTAL_SCOPE, TypeTabId } from '../shared/scope-filters.util';

export interface SeasonSpan {
  id: string;
  name: string;
  /** 'YYYY-MM-DD', possibly followed by a time. */
  startDate: string;
  endDate: string;
}

export interface GridColumn {
  key: string;
  label: string;
}

const OFF_SEASON = '—';

const MONTH_LABELS = [
  'gen',
  'febr',
  'març',
  'abr',
  'maig',
  'juny',
  'jul',
  'ag',
  'set',
  'oct',
  'nov',
  'des',
];

/** Oldest first. */
export function sortSeasons(seasons: SeasonSpan[]): SeasonSpan[] {
  return [...seasons].sort((a, b) => a.startDate.localeCompare(b.startDate));
}

/** The season a scope stands for: the newest one when null or unknown. */
export function seasonOf(
  seasons: SeasonSpan[],
  scope: string | null,
): SeasonSpan | undefined {
  return seasons.find((s) => s.id === scope) ?? sortSeasons(seasons).at(-1);
}

function inSeason(date: string, season: SeasonSpan): boolean {
  const day = date.slice(0, 10);
  return (
    day >= season.startDate.slice(0, 10) && day <= season.endDate.slice(0, 10)
  );
}

/** Events of one season (or all of them with `TOTAL_SCOPE`) and one event type. */
export function eventsInScope(
  events: PersonEventRecord[],
  seasons: SeasonSpan[],
  scope: string | null,
  type: TypeTabId,
): PersonEventRecord[] {
  const typed = type === 'ALL' ? events : events.filter((e) => e.type === type);
  if (scope === TOTAL_SCOPE) return typed;
  const season = seasonOf(seasons, scope);
  return season ? typed.filter((e) => inSeason(e.date, season)) : [];
}

/** Every month from `from` to `to`, both 'YYYY-MM'. */
function monthColumns(from: string, to: string): GridColumn[] {
  const [year, month] = from.split('-').map(Number);
  const columns: GridColumn[] = [];
  for (let index = year * 12 + month - 1; ; index++) {
    const m = index % 12;
    const id = `${Math.floor(index / 12)}-${String(m + 1).padStart(2, '0')}`;
    if (id > to) return columns;
    columns.push({ key: id, label: MONTH_LABELS[m] });
  }
}

/** A season from September to September has two «set»: those get their year. */
function tellMonthsApart(columns: GridColumn[]): GridColumn[] {
  const labels = columns.map((c) => c.label);
  return columns.map((c) =>
    labels.indexOf(c.label) === labels.lastIndexOf(c.label)
      ? c
      : { ...c, label: `${c.label} ${c.key.slice(0, 4)}` },
  );
}

/**
 * Columns of the progression grid and the column of a date: the months of a season up to its last
 * event, or in Total the seasons with events, then «—» for events outside every season.
 */
export function gridColumns(
  events: PersonEventRecord[],
  seasons: SeasonSpan[],
  scope: string | null,
): { columns: GridColumn[]; columnOf: (date: string) => string } {
  if (scope !== TOTAL_SCOPE) {
    const season = seasonOf(seasons, scope);
    const columnOf = (date: string) =>
      season && inSeason(date, season) ? date.slice(0, 7) : '';
    const last = events
      .map((e) => columnOf(e.date))
      .sort()
      .at(-1);
    const columns =
      season && last
        ? tellMonthsApart(monthColumns(season.startDate.slice(0, 7), last))
        : [];
    return { columns, columnOf };
  }

  const columnOf = (date: string) =>
    seasons.find((s) => inSeason(date, s))?.id ?? OFF_SEASON;
  const used = new Set(events.map((e) => columnOf(e.date)));
  const columns = sortSeasons(seasons)
    .filter((s) => used.has(s.id))
    .map((s) => ({ key: s.id, label: s.name }));
  if (used.has(OFF_SEASON)) {
    columns.push({ key: OFF_SEASON, label: OFF_SEASON });
  }
  return { columns, columnOf };
}
