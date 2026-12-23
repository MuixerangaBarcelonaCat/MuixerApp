import { EventType } from '@muixer/shared';
import { EventTimelinePoint } from './event-timeline-chart.component';

/** One event with the number the bar shows (attendees, figures…). */
export interface TimelineEvent {
  eventId: string;
  /** 'YYYY-MM-DD' */
  date: string;
  type: EventType;
  value: number;
}

/**
 * Date-ordered chart points. The line of each event is the mean of the earlier events of the
 * same type (null for the first of its type).
 */
export function buildTimelinePoints(
  events: TimelineEvent[],
): EventTimelinePoint[] {
  const seen: Record<EventType, number[]> = {
    [EventType.ASSAIG]: [],
    [EventType.ACTUACIO]: [],
  };
  return [...events]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => {
      const earlier = seen[e.type];
      const average = earlier.length
        ? earlier.reduce((sum, n) => sum + n, 0) / earlier.length
        : null;
      earlier.push(e.value);
      return {
        eventId: e.eventId,
        date: e.date,
        type: e.type,
        attended: e.value,
        average,
      };
    });
}
