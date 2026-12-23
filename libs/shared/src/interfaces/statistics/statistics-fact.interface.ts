import { EventType } from '../../enums/event-type.enum';
import { FigureMode } from '../../enums/figure-mode.enum';
import { FigureZone } from '../../enums/figure-zone.enum';
import type { ResolvedAttendanceStatus } from '../../enums/attendance-status.enum';

/** One person holding one node in one figure instance of a computable event. */
export interface StatisticsFact {
  personId: string;
  eventId: string;
  eventType: EventType;
  /** 'YYYY-MM-DD' */
  eventDate: string;
  eventTitle?: string;
  segmentId: string;
  instanceId: string;
  templateId: string | null;
  templateName: string | null;
  zone: FigureZone;
  positionType: string | null;
  z: number;
  isAdHoc: boolean;
  figureMode: FigureMode;
  attendanceStatus: ResolvedAttendanceStatus;
}

/** One person's resolved attendance at one computable event. */
export interface StatisticsAttendance {
  personId: string;
  eventId: string;
  eventType: EventType;
  /** 'YYYY-MM-DD' */
  eventDate: string;
  status: ResolvedAttendanceStatus;
}
