import { AttendanceStatus } from '../../enums/attendance-status.enum';
import { EventType } from '../../enums/event-type.enum';
import { Gender } from '../../enums/gender.enum';
import type {
  StatisticsAttendance,
  StatisticsFact,
} from '../../interfaces/statistics/statistics-fact.interface';
import type {
  AbsenceStreak,
  GenderCounts,
  PersonEventOutcome,
  PersonEventRecord,
  PersonPlace,
  PersonListRow,
  PersonsSummary,
  RecentOutcome,
  RecentOutcomeDot,
  StreakThresholds,
} from '../../interfaces/statistics/statistics-responses.interface';
import {
  buildAbsenceStreak,
  exceedsStreakThreshold,
} from './absence-streak.util';
import { findFirstPerformances } from './first-performance.util';
import {
  filterByArea,
  positionDisplayLabel,
  positionKeyOf,
} from './participation.util';

/** Latest events shown as dots per person. */
export const PERSON_RECENT_EVENTS = 10;

/** A past ANIRE that did not become ASSISTIT, or no answer at all, is MISSED. */
function outcomeOf(status: StatisticsAttendance['status']): RecentOutcome {
  if (status === AttendanceStatus.ASSISTIT) return 'ATTENDED';
  if (status === AttendanceStatus.NO_VAIG) return 'DECLINED';
  return 'MISSED';
}

const byDateThenEvent = (a: StatisticsAttendance, b: StatisticsAttendance) =>
  a.eventDate.localeCompare(b.eventDate) || a.eventId.localeCompare(b.eventId);

/** Person id → their last {@link PERSON_RECENT_EVENTS} events as dots, oldest first. */
function buildRecentDots(
  recent: StatisticsAttendance[],
): Map<string, RecentOutcomeDot[]> {
  const dots = new Map<string, RecentOutcomeDot[]>();
  for (const [personId, rows] of groupByPerson(recent)) {
    dots.set(
      personId,
      rows
        .sort(byDateThenEvent)
        .slice(-PERSON_RECENT_EVENTS)
        .map((a) => ({
          eventId: a.eventId,
          eventType: a.eventType,
          eventDate: a.eventDate,
          outcome: outcomeOf(a.status),
        })),
    );
  }
  return dots;
}

const rateOf = (attended: number, held: number): number | null =>
  held > 0 ? attended / held : null;

export interface PersonListInput {
  persons: {
    id: string;
    alias: string;
    isActive: boolean;
    isProvisional?: boolean;
  }[];
  /** Resolved attendances in the filtered period (any person, any order). */
  attendances: StatisticsAttendance[];
  /** Attendances over the whole history, both types: enough rows to build each streak. */
  history: StatisticsAttendance[];
  /** Person id → 'YYYY-MM-DD' of their latest ASSISTIT (whole history). */
  lastAttendedDates: Map<string, string>;
  /** Last events per person over the whole history, both types (any order). */
  recent: StatisticsAttendance[];
  thresholds: StreakThresholds;
}

function groupByPerson(
  attendances: StatisticsAttendance[],
): Map<string, StatisticsAttendance[]> {
  const map = new Map<string, StatisticsAttendance[]>();
  for (const a of attendances) {
    const list = map.get(a.personId);
    if (list) list.push(a);
    else map.set(a.personId, [a]);
  }
  return map;
}

/** One row per person, in the order given. */
export function buildPersonList(input: PersonListInput): PersonListRow[] {
  const attendedByPerson = new Map<string, number>();
  const performancesByPerson = new Map<string, number>();
  for (const a of input.attendances) {
    if (a.status === AttendanceStatus.ASSISTIT) {
      attendedByPerson.set(
        a.personId,
        (attendedByPerson.get(a.personId) ?? 0) + 1,
      );
      if (a.eventType === EventType.ACTUACIO) {
        performancesByPerson.set(
          a.personId,
          (performancesByPerson.get(a.personId) ?? 0) + 1,
        );
      }
    }
  }
  const heldByPerson = new Map<string, number>();
  for (const a of input.attendances)
    heldByPerson.set(a.personId, (heldByPerson.get(a.personId) ?? 0) + 1);
  const historyByPerson = groupByPerson(input.history);
  const dotsByPerson = buildRecentDots(input.recent);
  return input.persons.map((p) => {
    const streak = buildAbsenceStreak(historyByPerson.get(p.id) ?? []);
    return {
      personId: p.id,
      alias: p.alias,
      isActive: p.isActive,
      attended: attendedByPerson.get(p.id) ?? 0,
      performancesAttended: performancesByPerson.get(p.id) ?? 0,
      attendanceRate: rateOf(
        attendedByPerson.get(p.id) ?? 0,
        heldByPerson.get(p.id) ?? 0,
      ),
      lastAttendedDate: input.lastAttendedDates.get(p.id) ?? null,
      streak,
      overThreshold:
        p.isActive &&
        !p.isProvisional &&
        exceedsStreakThreshold(streak, input.thresholds),
      recent: dotsByPerson.get(p.id) ?? [],
    };
  });
}

/**
 * How far a streak is from its threshold: the worse of the two types, as a ratio (1 = at the
 * threshold). Sorting by it puts the likeliest baixes first. A zero threshold counts as 1.
 */
export function streakSeverity(
  streak: AbsenceStreak,
  thresholds: StreakThresholds,
): number {
  return Math.max(
    streak.rehearsals / Math.max(1, thresholds.rehearsals),
    streak.performances / Math.max(1, thresholds.performances),
  );
}

export const genderKey = (gender: Gender | null): keyof GenderCounts =>
  gender === Gender.MALE
    ? 'male'
    : gender === Gender.FEMALE
      ? 'female'
      : gender === Gender.OTHER
        ? 'other'
        : 'unknown';

/** `distinct` and `gender` count the persons who attended at least once in the period (`attendances`: those of the period, any person). */
export function buildPersonsSummary(
  persons: { id: string; gender: Gender | null; isXicalla: boolean }[],
  attendances: StatisticsAttendance[],
): Omit<PersonsSummary, 'overStreakCount'> {
  const attended = new Set(
    attendances
      .filter((a) => a.status === AttendanceStatus.ASSISTIT)
      .map((a) => a.personId),
  );
  const gender: GenderCounts = { male: 0, female: 0, other: 0, unknown: 0 };
  let total = 0;
  let xicalla = 0;
  for (const p of persons) {
    if (!attended.has(p.id)) continue;
    total += 1;
    if (p.isXicalla) xicalla += 1;
    gender[genderKey(p.gender)] += 1;
  }
  return { distinct: { total, adults: total - xicalla, xicalla }, gender };
}

function historyOutcomeOf(
  status: StatisticsAttendance['status'],
): PersonEventOutcome {
  if (status === AttendanceStatus.ASSISTIT) return 'ATTENDED';
  if (status === AttendanceStatus.NO_VAIG) return 'DECLINED';
  if (status === AttendanceStatus.ANIRE) return 'NOT_SHOWN';
  return 'NO_ANSWER';
}

/**
 * One person's events, oldest first, with the positions they held at those they attended. `facts`
 * must be their whole history: a debut is the first actuació ever in a position.
 */
export function buildPersonHistory(
  attendances: StatisticsAttendance[],
  facts: StatisticsFact[],
): PersonEventRecord[] {
  const positions = filterByArea(facts);
  const debuts = new Set(
    findFirstPerformances(positions).map(
      (d) => `${d.eventId}|${d.positionKey}`,
    ),
  );
  const placesByEvent = new Map<string, PersonPlace[]>();
  for (const f of positions) {
    if (
      f.attendanceStatus !== AttendanceStatus.ASSISTIT ||
      f.templateId === null
    )
      continue;
    const positionKey = positionKeyOf(f);
    const places = placesByEvent.get(f.eventId) ?? [];
    if (
      places.some(
        (p) => p.instanceId === f.instanceId && p.positionKey === positionKey,
      )
    )
      continue;
    places.push({
      templateId: f.templateId,
      templateName: f.templateName ?? '',
      segmentId: f.segmentId,
      instanceId: f.instanceId,
      zone: f.zone,
      positionType: f.positionType,
      z: f.z,
      label: positionDisplayLabel(f),
      positionKey,
      // Consumed by the first place, so a second instance at the same event is not a debut.
      debut: debuts.delete(`${f.eventId}|${positionKey}`),
    });
    placesByEvent.set(f.eventId, places);
  }
  return [...attendances].sort(byDateThenEvent).map((a) => ({
    eventId: a.eventId,
    date: a.eventDate,
    type: a.eventType,
    outcome: historyOutcomeOf(a.status),
    places:
      a.status === AttendanceStatus.ASSISTIT
        ? (placesByEvent.get(a.eventId) ?? [])
        : [],
  }));
}
