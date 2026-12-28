export type {
  EventFigureSummary,
  FigureAreaCount,
} from '@muixer/shared';

import { FigureZone, Gender, ImportScope, TagCategory } from '@muixer/shared';
import type * as Shared from '@muixer/shared';
import type { AssignmentDetail, InstanceNodeItem } from '@muixer/shared';

export type {
  AssignmentNodeDetail,
  AssignmentPersonDetail,
  AssignmentDetail,
  InstanceNodeItem,
} from '@muixer/shared';
import type { EventSegmentSummary as SharedEventSegmentSummary } from '@muixer/shared';

export type AttendanceStatus = 'PENDENT' | 'ANIRE' | 'NO_VAIG' | 'ASSISTIT';
export type HeightMode = 'relative' | 'absolute';

/** Adults confirmed for the event (pre- or post-attendance). */
export function isConfirmedAttendance(status: AttendanceStatus): boolean {
  return status === 'ANIRE' || status === 'ASSISTIT';
}

/** Minimal person data needed to render the hover card shown across person-panel, tronc-view and figure-canvas. */
export interface PersonHoverInfo {
  alias: string;
  attendanceStatus: AttendanceStatus | null;
  isXicalla: boolean;
  shoulderHeight: number | null;
  /** Tronc/base only: rounded cm of the person's shoulders once the figure is built (null while unknown). */
  cumulativeHeight?: number | null;
  notes: string | null;
  notesEmoji: string | null;
  positions: AvailablePersonPosition[];
}

/**
 * Conflict/area types, declared locally (mirroring `@muixer/shared`) following the same
 * convention as the rest of this file — the dashboard keeps its own string-union models so it
 * stays cast-free when interoperating with `PersonHoverInfo`/`AttendanceStatus`.
 * BASE maps to TRONC for conflict/dotació purposes (D10).
 */
export type AssignmentArea = 'TRONC' | 'PINYA' | 'DIRECTION';

/** Ordered TRONC_TRONC → TRONC_PINYA → PINYA_PINYA. No severity: all three render identically. */
export type SegmentConflictKind = 'TRONC_TRONC' | 'TRONC_PINYA' | 'PINYA_PINYA';

/** The shared summary, with `conflictList` in this library's string-union conflict types. */
export type EventSegmentSummary = Omit<SharedEventSegmentSummary, 'conflictList'> & {
  conflictList: SegmentConflict[];
};

export interface EventAssignmentSummary {
  segments: EventSegmentSummary[];
}

/** The shared types with string unions where the API sends an enum, as templates and fixtures use them. */
export type ConflictPlacement = Omit<Shared.ConflictPlacement, 'zone' | 'positionType' | 'area'> & {
  zone: string;
  positionType?: string | null;
  area: AssignmentArea;
};

export type SegmentConflict = Omit<Shared.SegmentConflict, 'placements' | 'kind'> & {
  placements: ConflictPlacement[];
  kind: SegmentConflictKind;
};

export type SegmentPeopleCounters = Omit<Shared.SegmentPeopleCounters, 'conflictsByKind'> & {
  conflictsByKind: Record<SegmentConflictKind, number>;
};

export type TroncChangeImpact = Omit<Shared.TroncChangeImpact, 'newConflicts'> & {
  newConflicts: SegmentConflict[];
};

export type SegmentConflictsResponse = {
  data: SegmentConflict[];
  meta: SegmentPeopleCounters;
};

export type AvailablePersonPosition = Shared.AvailablePersonPosition;

export type AvailablePerson = Omit<
  Shared.AvailablePerson,
  'attendanceStatus' | 'nextPerformanceStatus' | 'assignedPlacements'
> & {
  attendanceStatus: AttendanceStatus;
  nextPerformanceStatus: AttendanceStatus | null;
  assignedPlacements: ConflictPlacement[];
};

export interface FigureHistoryEntry {
  eventId: string;
  eventTitle: string;
  eventDate: string;
  eventType: string;
  segmentId: string;
  segmentName: string | null;
  /** Figure name shown under the event title: the instance label, or the mode-derived name
   *  («Peu de …», «Remat de …», «… net») when the mode isn't COMPLETA; null for a plain default. */
  figureName: string | null;
  instanceId: string;
  snapshotted: boolean;
  assignmentCount: number;
  totalNodes: number;
  /** One-line tronc, base → top («Pepet - ? // Maria»), as the segment list's Troncs mode shows
   *  it; null when the figure has no tronc nodes or nothing left to show for its mode. */
  troncSummary: string | null;
  assignments: {
    nodeId: string;
    nodeLabel: string;
    zone: FigureZone;
    personId: string;
    personAlias: string;
  }[];
}

export interface BulkImportConflict {
  nodeId: string;
  nodeLabel: string;
  personAlias: string;
  reason: string;
}

export interface BulkImportResult {
  created: AssignmentDetail[];
  conflicts: BulkImportConflict[];
  clonedAdHocNodes: number;
  conflictsByKind: Record<SegmentConflictKind, number>;
}

export interface CreateAssignmentPayload {
  nodeId: string;
  personId: string;
}

export interface BulkImportPayload {
  sourceInstanceId: string;
  scope?: ImportScope;
}

export interface AvailablePersonsQuery {
  search?: string;
  height?: number;
  isXicalla?: boolean;
  excludeAssigned?: boolean;
  positionId?: string;
}

/** Tracks an optimistic UI operation that has been applied locally but not yet confirmed by the server */
export interface PendingOp {
  id: string;
  type: 'assign' | 'unassign' | 'create-adhoc' | 'delete-adhoc' | 'update-adhoc';
  instanceId: string;
  nodeId: string;
  personId: string | null;
  /** Snapshot to revert to on failure */
  previousAssignments: AssignmentDetail[];
}

export interface CreateAdHocNodePayload {
  zone: string;
  positionType?: string;
  label: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  rotation?: number;
  shape?: string;
  color?: string;
}

export interface UpdateAdHocNodePayload {
  label?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  rotation?: number;
  color?: string | null;
  shape?: string;
}

export interface UpdateInstanceCordonsPayload {
  numberOfCordons?: number | null;
  cordonsObertsEnabled?: boolean;
}

export interface CordonsResponse {
  numberOfCordons: number | null;
  cordonsObertsEnabled: boolean;
  /** How many assignments were unassigned by this change (nodes that fell outside the new cordon count). */
  removedAssignments: number;
}

export interface SwapAssignmentsPayload {
  assignmentIdA: string;
  assignmentIdB: string;
}

// ─── F3 History interfaces ────────────────────────────────────────────────

export interface HistoryQuery {
  page?: number;
  limit?: number;
  seasonId?: string;
}

export interface HistoryMeta {
  total: number;
  page: number;
  limit: number;
}

export interface PersonAssignmentEntry {
  eventId: string;
  eventTitle: string;
  eventDate: string;
  eventType: string;
  segmentName: string;
  instanceId: string;
  figureName: string;
  figureSlug: string;
  nodeLabel: string;
  positionType: string | null;
  zone: string;
  z: number;
  renglaPosition: number | null;
}

export interface PersonAssignmentHistory {
  data: PersonAssignmentEntry[];
  meta: HistoryMeta;
}

