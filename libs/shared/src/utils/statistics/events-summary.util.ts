import { EventType } from '../../enums/event-type.enum';
import type {
  EventListRow,
  EventsSummary,
} from '../../interfaces/statistics/statistics-responses.interface';

/** Assajos averaged for «mitjana dels últims assajos». */
const SUMMARY_LAST_REHEARSALS = 5;

const mean = (values: number[]): number | null =>
  values.length === 0
    ? null
    : values.reduce((sum, v) => sum + v, 0) / values.length;

/** Headline numbers of the event list; every average is null when there is nothing to average. */
export function buildEventsSummary(rows: EventListRow[]): EventsSummary {
  const latestRehearsals = rows
    .filter((r) => r.eventType === EventType.ASSAIG)
    .sort((a, b) =>
      a.eventDate === b.eventDate
        ? b.eventId.localeCompare(a.eventId)
        : b.eventDate.localeCompare(a.eventDate),
    )
    .slice(0, SUMMARY_LAST_REHEARSALS);
  return {
    events: rows.length,
    avgAttended: mean(rows.map((r) => r.attended)),
    avgLast5Rehearsals: mean(latestRehearsals.map((r) => r.attended)),
    avgFigures: mean(rows.map((r) => r.figures)),
  };
}
