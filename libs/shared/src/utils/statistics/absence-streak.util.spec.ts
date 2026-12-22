import { AttendanceStatus } from '../../enums/attendance-status.enum';
import { EventType } from '../../enums/event-type.enum';
import type { StatisticsAttendance } from '../../interfaces/statistics/statistics-fact.interface';
import {
  buildAbsenceStreak,
  DEFAULT_STREAK_THRESHOLDS,
  exceedsStreakThreshold,
} from './absence-streak.util';

let n = 0;
function att(over: Partial<StatisticsAttendance> = {}): StatisticsAttendance {
  n += 1;
  return {
    personId: 'p1',
    eventId: `e${n}`,
    eventType: EventType.ASSAIG,
    eventDate: '2026-09-01',
    status: AttendanceStatus.PENDENT,
    ...over,
  };
}

describe('buildAbsenceStreak', () => {
  it('counts consecutive PENDENT from the latest event, per type', () => {
    const list = [
      att({ eventDate: '2026-09-01', status: AttendanceStatus.ASSISTIT }),
      att({ eventDate: '2026-09-08' }),
      att({ eventDate: '2026-09-15' }),
      att({ eventDate: '2026-09-10', eventType: EventType.ACTUACIO }),
    ];
    expect(buildAbsenceStreak(list)).toEqual({ rehearsals: 2, performances: 1 });
  });

  it.each([AttendanceStatus.ANIRE, AttendanceStatus.NO_VAIG, AttendanceStatus.ASSISTIT])(
    '%s breaks the streak',
    (status) => {
      const list = [
        att({ eventDate: '2026-09-01' }),
        att({ eventDate: '2026-09-08', status }),
        att({ eventDate: '2026-09-15' }),
      ];
      expect(buildAbsenceStreak(list).rehearsals).toBe(1);
    },
  );

  it('rehearsals and performances are counted independently (interleaved dates)', () => {
    const list = [
      att({ eventDate: '2026-09-01', eventType: EventType.ACTUACIO }),
      att({ eventDate: '2026-09-02' }),
      att({ eventDate: '2026-09-03', eventType: EventType.ACTUACIO, status: AttendanceStatus.ASSISTIT }),
      att({ eventDate: '2026-09-04' }),
    ];
    expect(buildAbsenceStreak(list)).toEqual({ rehearsals: 2, performances: 0 });
  });

  it('empty input gives {0,0}', () => {
    expect(buildAbsenceStreak([])).toEqual({ rehearsals: 0, performances: 0 });
  });
});

describe('exceedsStreakThreshold', () => {
  it('is true at exactly 5 rehearsals and at exactly 2 performances, false at 4 and 1', () => {
    expect(DEFAULT_STREAK_THRESHOLDS).toEqual({ rehearsals: 5, performances: 2 });
    const t = DEFAULT_STREAK_THRESHOLDS;
    expect(exceedsStreakThreshold({ rehearsals: 5, performances: 0 }, t)).toBe(true);
    expect(exceedsStreakThreshold({ rehearsals: 0, performances: 2 }, t)).toBe(true);
    expect(exceedsStreakThreshold({ rehearsals: 4, performances: 1 }, t)).toBe(false);
  });
});
