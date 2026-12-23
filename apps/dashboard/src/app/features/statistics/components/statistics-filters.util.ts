import { ParamMap, Params } from '@angular/router';
import { EventType } from '@muixer/shared';

/**
 * Filters of one statistics request; every chart and list builds its own. `seasonId: null` means
 * the current season, `allHistory` every computable event up to yesterday.
 */
export interface StatisticsFilters {
  seasonId: string | null;
  allHistory: boolean;
  eventType: EventType | null;
  tagIds: string[];
}

export type StatisticsTabId =
  | 'general'
  | 'figures'
  | 'persons'
  | 'events'
  | 'directions';

export const STATISTICS_TAB_IDS: readonly StatisticsTabId[] = [
  'general',
  'figures',
  'persons',
  'events',
  'directions',
];

export const DEFAULT_STATISTICS_TAB: StatisticsTabId = 'general';

export const DEFAULT_STATISTICS_FILTERS: StatisticsFilters = {
  seasonId: null,
  allHistory: false,
  eventType: null,
  tagIds: [],
};

/** Only the non-default filters. */
export function filtersToQueryParams(filters: StatisticsFilters): Params {
  const params: Params = {};
  if (filters.seasonId) params['seasonId'] = filters.seasonId;
  if (filters.eventType) params['eventType'] = filters.eventType;
  if (filters.tagIds.length > 0) params['tagIds'] = [...filters.tagIds];
  return params;
}

export function tabFromQueryParams(params: ParamMap): StatisticsTabId {
  const tab = params.get('tab');
  return STATISTICS_TAB_IDS.find((id) => id === tab) ?? DEFAULT_STATISTICS_TAB;
}
