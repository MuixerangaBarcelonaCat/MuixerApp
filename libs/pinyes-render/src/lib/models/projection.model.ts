import { FigureMode } from './segment.model';
import type { ProjectionData, ProjectionInstanceData } from '@muixer/shared';
import { AttendanceStatus, SegmentConflict } from './assignment.model';

export type ProjectionInstance = Omit<ProjectionInstanceData, 'figureMode'> & {
  figureMode: FigureMode;
};

export type ProjectionSegmentData = Omit<ProjectionData, 'event' | 'instances' | 'personAttendance' | 'conflicts'> & {
  /** Optional: a payload the PWA cached offline before the API sent it has none. */
  event?: ProjectionData['event'];
  instances: ProjectionInstance[];
  personAttendance: Record<string, AttendanceStatus>;
  conflicts: SegmentConflict[];
};
