import { formatDateOnly, zonedTimeToUtc } from '../../common/utils/date.util';

const LATE_CANCEL_WINDOW_MS = 6 * 60 * 60 * 1000;

/** `H:mm` or `HH:mm`, seconds allowed: the legacy sync stores its start times unvalidated. */
const START_TIME_PATTERN = /^([01]?\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

type EventTiming = { date: Date | string; startTime: string | null };

/**
 * When the event starts: `startTime` is a Europe/Madrid wall-clock time, and an event without one
 * counts until its day ends. `null` when the time can't be read.
 */
export function eventStartInstant(event: EventTiming): Date | null {
  const time = event.startTime || '23:59';
  return START_TIME_PATTERN.test(time) ? zonedTimeToUtc(formatDateOnly(event.date), time) : null;
}

/**
 * A «No vaig» answered inside this window (both ends included) is a late cancel. An event with no
 * readable start time has no window: nothing says how late an answer was.
 */
export function lateCancelWindow(event: EventTiming): { from: Date; to: Date } | null {
  const to = event.startTime ? eventStartInstant(event) : null;
  return to && { from: new Date(to.getTime() - LATE_CANCEL_WINDOW_MS), to };
}
