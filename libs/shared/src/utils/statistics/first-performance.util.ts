import { areaForZone } from '../../constants/assignment-area.constants';
import type { AssignmentArea } from '../../enums/assignment-area.enum';
import { AttendanceStatus } from '../../enums/attendance-status.enum';
import { EventType } from '../../enums/event-type.enum';
import type { StatisticsFact } from '../../interfaces/statistics/statistics-fact.interface';
import type { FirstPerformance } from '../../interfaces/statistics/statistics-responses.interface';
import { filterByArea, positionDisplayLabel, positionKeyOf } from './participation.util';

/**
 * First actuació of each person in each template position, with the number of earlier
 * rehearsals in that same position. Takes facts across all seasons: the returned date may
 * fall before the range a caller is showing, and callers filter afterwards.
 */
export function findFirstPerformances(allFacts: StatisticsFact[]): FirstPerformance[] {
  const byKey = new Map<string, StatisticsFact[]>();
  for (const f of filterByArea(allFacts)) {
    if (f.attendanceStatus !== AttendanceStatus.ASSISTIT || f.templateId === null) {
      continue;
    }
    const key = `${f.personId}|${positionKeyOf(f)}`;
    const list = byKey.get(key) ?? [];
    list.push(f);
    byKey.set(key, list);
  }

  const result: FirstPerformance[] = [];
  for (const facts of byKey.values()) {
    const performances = facts.filter((f) => f.eventType === EventType.ACTUACIO);
    if (performances.length === 0) continue;
    const first = performances.reduce((a, b) =>
      b.eventDate < a.eventDate || (b.eventDate === a.eventDate && b.eventId < a.eventId) ? b : a,
    );
    const previous = new Set(
      facts
        .filter((f) => f.eventType === EventType.ASSAIG && f.eventDate < first.eventDate)
        .map((f) => f.eventId),
    );
    result.push({
      personId: first.personId,
      templateId: first.templateId as string,
      templateName: first.templateName ?? '',
      positionKey: positionKeyOf(first),
      label: positionDisplayLabel(first),
      // `filterByArea` above leaves only tronc and pinya facts.
      area: areaForZone(first.zone) as AssignmentArea,
      eventId: first.eventId,
      eventDate: first.eventDate,
      previousRehearsals: previous.size,
    });
  }
  return result;
}
