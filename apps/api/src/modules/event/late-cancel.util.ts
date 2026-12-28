import { formatDateOnly, zonedTimeToUtc } from '../../common/utils/date.util';

const LATE_CANCEL_WINDOW_MS = 6 * 60 * 60 * 1000;

/** A «No vaig» answered inside this window (both ends included) is a late cancel. */
export function lateCancelWindow(event: { date: Date | string; startTime: string | null }): { from: Date; to: Date } {
  // startTime is a Europe/Madrid wall-clock time; an event without one counts until its day ends.
  const to = zonedTimeToUtc(formatDateOnly(event.date), event.startTime || '23:59');
  return { from: new Date(to.getTime() - LATE_CANCEL_WINDOW_MS), to };
}
