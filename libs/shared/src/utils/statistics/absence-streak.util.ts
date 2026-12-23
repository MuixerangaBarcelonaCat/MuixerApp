import { AttendanceStatus } from '../../enums/attendance-status.enum';
import { EventType } from '../../enums/event-type.enum';
import type { StatisticsAttendance } from '../../interfaces/statistics/statistics-fact.interface';
import type {
  AbsenceStreak,
  StreakThresholds,
} from '../../interfaces/statistics/statistics-responses.interface';

export const DEFAULT_STREAK_THRESHOLDS: StreakThresholds = { rehearsals: 5, performances: 2 };

function leadingPending(attendances: StatisticsAttendance[], type: EventType): number {
  const sorted = attendances
    .filter((a) => a.eventType === type)
    .sort((a, b) => (a.eventDate < b.eventDate ? 1 : a.eventDate > b.eventDate ? -1 : 0));
  let count = 0;
  for (const a of sorted) {
    if (a.status !== AttendanceStatus.PENDENT) break;
    count += 1;
  }
  return count;
}

/** Consecutive PENDENT events from the latest one, per event type. One person's attendances, any order. */
export function buildAbsenceStreak(attendances: StatisticsAttendance[]): AbsenceStreak {
  return {
    rehearsals: leadingPending(attendances, EventType.ASSAIG),
    performances: leadingPending(attendances, EventType.ACTUACIO),
  };
}

export function exceedsStreakThreshold(streak: AbsenceStreak, thresholds: StreakThresholds): boolean {
  return streak.rehearsals >= thresholds.rehearsals || streak.performances >= thresholds.performances;
}
