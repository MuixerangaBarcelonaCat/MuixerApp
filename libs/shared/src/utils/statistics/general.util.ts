import { AttendanceStatus } from '../../enums/attendance-status.enum';
import { EventType } from '../../enums/event-type.enum';
import { genderKey } from './person-list.util';
import type { Gender } from '../../enums/gender.enum';
import type { StatisticsAttendance } from '../../interfaces/statistics/statistics-fact.interface';
import type {
  GeneralEventPoint,
  GeneralGranularity,
  GeneralPoint,
  GenderCounts,
  GeneralStatistics,
} from '../../interfaces/statistics/statistics-responses.interface';

/** A chart bucket: inclusive 'YYYY-MM-DD' bounds. */
export interface GeneralBucket {
  key: string;
  label: string;
  from: string;
  to: string;
}

export interface GeneralStatisticsInput {
  attendances: StatisticsAttendance[];
  /** Person id → first-ever ASSISTIT date ('YYYY-MM-DD'), whole history. */
  firstAttendanceByPerson: Map<string, string>;
  xicallaPersonIds: Set<string>;
  /** Person id → gender; a missing or null entry counts as `unknown`. */
  genderByPerson: Map<string, Gender | null>;
  buckets: GeneralBucket[];
  granularity: GeneralGranularity;
  /** Answered/eligible persons per event; events without an entry count as 0/0. */
  responses?: { eventId: string; eligible: number; responded: number }[];
}

const MONTH_LABELS = [
  'gen.',
  'febr.',
  'març',
  'abr.',
  'maig',
  'juny',
  'jul.',
  'ag.',
  'set.',
  'oct.',
  'nov.',
  'des.',
];

/** Abbreviated Valencian month («set.») of a 'YYYY-MM' (or 'YYYY-MM-DD') key. */
export function monthLabel(key: string): string {
  return MONTH_LABELS[Number(key.slice(5, 7)) - 1];
}

const pad = (n: number) => String(n).padStart(2, '0');

const daysInMonth = (year: number, month: number) =>
  month === 2
    ? year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
      ? 29
      : 28
    : [4, 6, 9, 11].includes(month)
      ? 30
      : 31;

/** Calendar months from `from` to `to` ('YYYY-MM-DD', inclusive), the ends clipped to the range. */
export function monthBuckets(from: string, to: string): GeneralBucket[] {
  const buckets: GeneralBucket[] = [];
  if (from > to) return buckets;
  let year = Number(from.slice(0, 4));
  let month = Number(from.slice(5, 7));
  const lastKey = to.slice(0, 7);
  for (;;) {
    const key = `${year}-${pad(month)}`;
    if (key > lastKey) break;
    const start = `${key}-01`;
    const end = `${key}-${pad(daysInMonth(year, month))}`;
    buckets.push({
      key,
      label: monthLabel(key),
      from: start < from ? from : start,
      to: end > to ? to : end,
    });
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return buckets;
}

const mean = (counts: number[]): number | null =>
  counts.length === 0
    ? null
    : counts.reduce((sum, n) => sum + n, 0) / counts.length;

/**
 * Team size over time. Every attendance row (any status) marks its event as held, so an event with
 * nobody present still lowers the average. Buckets without any event are left out, and exits
 * compare with the previous bucket that had events. Attendances outside every bucket are ignored.
 */
export function buildGeneralStatistics(
  input: GeneralStatisticsInput,
): GeneralStatistics {
  const {
    attendances,
    firstAttendanceByPerson,
    xicallaPersonIds,
    genderByPerson,
    buckets,
    granularity,
  } = input;
  const responseByEvent = new Map(
    (input.responses ?? []).map((r) => [r.eventId, r]),
  );
  const eventPoints = new Map<string, GeneralEventPoint>();
  for (const row of attendances) {
    const point = eventPoints.get(row.eventId) ?? {
      eventId: row.eventId,
      date: row.eventDate,
      type: row.eventType,
      attended: 0,
      adults: 0,
      xicalla: 0,
      responded: responseByEvent.get(row.eventId)?.responded ?? 0,
      eligible: responseByEvent.get(row.eventId)?.eligible ?? 0,
    };
    if (row.status === AttendanceStatus.ASSISTIT) {
      point.attended += 1;
      if (xicallaPersonIds.has(row.personId)) point.xicalla += 1;
      else point.adults += 1;
    }
    eventPoints.set(row.eventId, point);
  }
  const eventList = [...eventPoints.values()].sort(
    (a, b) =>
      a.date.localeCompare(b.date) || a.eventId.localeCompare(b.eventId),
  );
  const points: GeneralPoint[] = [];
  let previous: Set<string> | null = null;

  for (const bucket of buckets) {
    const rows = attendances.filter(
      (a) => a.eventDate >= bucket.from && a.eventDate <= bucket.to,
    );
    if (rows.length === 0) continue;

    const present = new Set<string>();
    const attendeesByEvent = new Map<
      string,
      { type: EventType; count: number }
    >();
    for (const row of rows) {
      const event = attendeesByEvent.get(row.eventId) ?? {
        type: row.eventType,
        count: 0,
      };
      if (row.status === AttendanceStatus.ASSISTIT) {
        present.add(row.personId);
        event.count += 1;
      }
      attendeesByEvent.set(row.eventId, event);
    }
    const events = [...attendeesByEvent.values()];
    const countsOf = (type: EventType) =>
      events.filter((e) => e.type === type).map((e) => e.count);

    const bucketEvents = eventList.filter(
      (e) => e.date >= bucket.from && e.date <= bucket.to,
    );
    const eligible = bucketEvents.reduce((sum, e) => sum + e.eligible, 0);
    const responded = bucketEvents.reduce((sum, e) => sum + e.responded, 0);
    const ids = [...present];
    const genderCounts: GenderCounts = {
      male: 0,
      female: 0,
      other: 0,
      unknown: 0,
    };
    for (const id of ids) {
      genderCounts[genderKey(genderByPerson.get(id) ?? null)] += 1;
    }
    const xicalla = ids.filter((id) => xicallaPersonIds.has(id)).length;
    const exitsFrom: Set<string> = previous ?? new Set<string>();
    points.push({
      key: bucket.key,
      label: bucket.label,
      distinctPersons: ids.length,
      entries: ids.filter((id) => {
        const first = firstAttendanceByPerson.get(id);
        return (
          first !== undefined && first >= bucket.from && first <= bucket.to
        );
      }).length,
      exits: [...exitsFrom].filter((id) => !present.has(id)).length,
      avgAttendeesRehearsal: mean(countsOf(EventType.ASSAIG)),
      avgAttendeesPerformance: mean(countsOf(EventType.ACTUACIO)),
      adults: ids.length - xicalla,
      xicalla,
      responseRate: eligible === 0 ? null : responded / eligible,
      genderCounts,
    });
    previous = present;
  }

  return { granularity, points, events: eventList };
}
