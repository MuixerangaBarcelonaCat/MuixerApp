import { EventType } from '@muixer/shared';
import { TabDef } from '@muixer/ui';
import { StatisticsFilters } from '../statistics-filters.util';

/** Scope value of the whole history (a season id otherwise; null = current season). */
export const TOTAL_SCOPE = 'TOTAL';

/** «Tots · Assajos · Actuacions» tab ids: `ALL` is no filter. */
export type TypeTabId = 'ALL' | EventType;

export const TYPE_TABS: TabDef[] = [
  { id: 'ALL', label: 'Tots' },
  { id: EventType.ASSAIG, label: 'Assajos' },
  { id: EventType.ACTUACIO, label: 'Actuacions' },
];

/** Filters of one chart or list: its own season (or the whole history) and event type. */
export function scopeFilters(
  scope: string | null,
  type: TypeTabId,
): StatisticsFilters {
  const total = scope === TOTAL_SCOPE;
  return {
    seasonId: total ? null : scope,
    allHistory: total,
    eventType: type === 'ALL' ? null : type,
    tagIds: [],
  };
}

/** Value the pager wants: null = Total; a null scope is the current season. */
export function pagerValue(
  scope: string | null,
  currentSeasonId: string | null,
): string | null {
  return scope === TOTAL_SCOPE ? null : (scope ?? currentSeasonId);
}

/** The scope a pager value stands for (null = Total). */
export function scopeOf(value: string | null): string {
  return value === null ? TOTAL_SCOPE : value;
}
