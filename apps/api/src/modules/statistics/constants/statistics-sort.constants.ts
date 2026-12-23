/** `streak` sorts by how far the streak is from the colla thresholds (`streakSeverity`). */
export const STATISTICS_PERSON_SORT_FIELDS = ['alias', 'attended', 'lastAttendedDate', 'streak'] as const;

export type StatisticsPersonSortField = (typeof STATISTICS_PERSON_SORT_FIELDS)[number];

export const STATISTICS_SORT_ORDER_VALUES = ['ASC', 'DESC'] as const;
export type StatisticsSortOrder = (typeof STATISTICS_SORT_ORDER_VALUES)[number];
