/** 'YYYY-MM-DD' → «08/03/2026», split by hand so no timezone can shift the day. */
export function formatStatisticsDate(isoDay: string): string {
  const [year, month, day] = isoDay.split('-');
  return `${day}/${month}/${year}`;
}
