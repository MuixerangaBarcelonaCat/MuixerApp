import { AttendanceStatus } from '../../enums/attendance-status.enum';
import { Gender } from '../../enums/gender.enum';
import { TagCategory } from '../../enums/tag-category.enum';
import { ConflictPlacement } from './segment-conflict.interfaces';

export interface AvailablePersonPosition {
  id: string;
  name: string;
  slug: string;
  color: string | null;
  positionTypes: string[];
  category: TagCategory;
}

/** One person of a segment's staffing roster (`available-persons`, staff only). */
export interface AvailablePerson {
  id: string;
  alias: string;
  name: string;
  firstSurname: string;
  shoulderHeight: number | null;
  /** Staff-only: feeds the workspace's Gènere display mode. Never part of AssignmentDetail (member projection). */
  gender: Gender | null;
  isXicalla: boolean;
  notes: string | null;
  notesEmoji: string | null;
  attendanceStatus: AttendanceStatus;
  nextPerformanceStatus: AttendanceStatus | null;
  assignedPlacements: ConflictPlacement[];
  assignedInTronc: boolean;
  assignedInPinya: boolean;
  conflictInSegment: boolean;
  positions: AvailablePersonPosition[];
}
