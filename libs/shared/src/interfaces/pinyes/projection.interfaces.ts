import { AttendanceStatus } from '../../enums/attendance-status.enum';
import { FigureMode } from '../../enums/figure-mode.enum';
import { AssignmentDetail, InstanceNodeItem } from './assignment.interfaces';
import { SegmentConflict } from './segment-conflict.interfaces';

export interface ProjectionInstanceData {
  id: string;
  label: string | null;
  sortOrder: number;
  numberOfCordons: number | null;
  projectionX: number | null;
  projectionY: number | null;
  projectionScale: number;
  projectionAngle: number | null;
  troncPanelX: number | null;
  troncPanelY: number | null;
  troncPanelWidth: number | null;
  troncPanelHeight: number | null;
  figureMode: FigureMode;
  figureTemplate: { id: string; name: string; hasPinya: boolean } | null;
  nodes: InstanceNodeItem[];
  assignments: AssignmentDetail[];
}

/** Body of the staff and member segment projection endpoints. */
export interface ProjectionData {
  segment: {
    id: string;
    name: string | null;
    sortOrder: number;
    prevSegmentId: string | null;
    nextSegmentId: string | null;
  };
  /** The event's day and start time: the client derives the attendance phase from them (`getEventPhase`). */
  event: { date: string; startTime: string | null };
  instances: ProjectionInstanceData[];
  /** true if at least one instance has a custom distribution position set */
  hasDistribution: boolean;
  /** personId → AttendanceStatus for all attendances in this event */
  personAttendance: Record<string, AttendanceStatus>;
  /** Canonical conflicts (D13) for the projected segment — last line of defense during assaig. */
  conflicts: SegmentConflict[];
}
