import type { AssignmentArea } from '../../enums/assignment-area.enum';
import type { EventType } from '../../enums/event-type.enum';
import type { FigureZone } from '../../enums/figure-zone.enum';
import type { PaginatedResponse } from '../pagination.interface';

export interface FirstPerformance {
  personId: string;
  templateId: string;
  templateName: string;
  /** Identity of the position (`positionKeyOf`). */
  positionKey: string;
  /** «Segona (pis 1)», «Base», «Vent» (`positionDisplayLabel`). */
  label: string;
  /** Tronc (base included) or pinya. */
  area: AssignmentArea;
  eventId: string;
  /** 'YYYY-MM-DD'; may fall before the requested range (callers filter). */
  eventDate: string;
  previousRehearsals: number;
}

/** One figure of the «Figures» tab list. A time is one figure instance with ≥1 attended placement. */
export interface FigureListRow {
  templateId: string;
  templateName: string;
  timesRehearsal: number;
  timesPerformance: number;
  /** 'YYYY-MM-DD' */
  lastDate: string;
  distinctPersons: number;
}

/** Headline numbers of the «Figures» tab over the filtered period. */
export interface FiguresSummary {
  /** Mean figures per computable rehearsal of the period (none done counts 0); null with no rehearsals. */
  avgFiguresRehearsal: number | null;
  /** Mean figures per computable performance of the period (none done counts 0); null with no performances. */
  avgFiguresPerformance: number | null;
  /** Figures (templates) done at least once in the period. */
  distinctFigures: number;
}

/** `GET /statistics/figures`: the list in the usual envelope, whole, plus the headline numbers. */
export interface FiguresResponse extends PaginatedResponse<FigureListRow> {
  summary: FiguresSummary;
}

/** Someone who came and held a floor of a figure instance. */
export interface FigureFloorPerson {
  personId: string;
  alias: string;
  isActive: boolean;
}

/** Where a figure floor belongs: the pinya, the tronc (base included) or the directions. */
export type FigureFloorGroup = 'PINYA' | 'TRONC' | 'DIRECTION';

export interface FigureFloor {
  /** 'pinya:{positionType}' (or 'pinya:sense-tipus'), 'pis-{z}' or 'direccio-{kind}'. */
  key: string;
  group: FigureFloorGroup;
  /** «Laterals», «Vents», «Base» (z 0), «Pis {z}», «Figura», «Pinya», «Xicalla»… */
  label: string;
  /** By alias. */
  persons: FigureFloorPerson[];
}

/** One instance of the figure at an event: where it sits and who held each floor. */
export interface FigureOccurrenceInstance {
  segmentId: string;
  instanceId: string;
  /** The segment's display name; empty if unknown. */
  segmentLabel: string;
  /** Pinya positions, then tronc floors, then directions. */
  floors: FigureFloor[];
}

/** A figure at one event: every instance of the template done there (≥1 attended placement). */
export interface FigureOccurrence {
  eventId: string;
  /** 'YYYY-MM-DD' */
  date: string;
  type: EventType;
  instances: FigureOccurrenceInstance[];
}

/** Detail of one figure in the «Figures» tab; inactive persons included, flagged. */
export interface FigureDetail {
  templateId: string;
  templateName: string;
  timesRehearsal: number;
  timesPerformance: number;
  distinctPersons: number;
  /** 'YYYY-MM-DD' */
  lastDate: string;
  /** Newest event first. */
  occurrences: FigureOccurrence[];
}

/** What a direction node directs: the tronc, the pinya or the xicalla. */
export type DirectionKind = 'TRONC' | 'PINYA' | 'XICALLA';

/** A director or a directed child of the «Direccions» tab. */
export interface DirectionPerson {
  personId: string;
  alias: string;
  isActive: boolean;
}

/** One instance directed in one direction kind. */
export interface DirectionEntry {
  eventId: string;
  /** 'YYYY-MM-DD' */
  date: string;
  type: EventType;
  instanceId: string;
  templateId: string;
  templateName: string;
  kind: DirectionKind;
  directorIds: string[];
  /** Top tronc floor of the instance; empty unless `kind` is XICALLA. */
  childIds: string[];
}

/** Who held the top tronc floor of an instance. */
export interface DirectedChild {
  instanceId: string;
  personId: string;
}

/** «Direccions»: flat entries (oldest first) plus everyone they mention; the dashboard pivots them. */
export interface DirectionStatistics {
  persons: DirectionPerson[];
  entries: DirectionEntry[];
}

/** One bar of the General tab: a calendar month (one season) or a season (whole history). */
export interface GeneralPoint {
  key: string;
  label: string;
  /** Distinct persons with ≥1 ASSISTIT in the bucket. */
  distinctPersons: number;
  /** Persons whose first-ever ASSISTIT falls in the bucket. */
  entries: number;
  /** Persons who attended the previous bucket (with events) and not this one; 0 for the first. */
  exits: number;
  /** Mean ASSISTIT count per rehearsal of the bucket; null with no rehearsal. */
  avgAttendeesRehearsal: number | null;
  /** Mean ASSISTIT count per performance of the bucket; null with no performance. */
  avgAttendeesPerformance: number | null;
  adults: number;
  xicalla: number;
  /** Answered ÷ eligible summed over the bucket's events (0–1); null with no eligible persons. */
  responseRate: number | null;
  /** Distinct persons with ≥1 ASSISTIT in the bucket, by gender (no gender = `unknown`); sums to `distinctPersons`. */
  genderCounts: GenderCounts<number>;
}

/** One computable event of the General tab, in date order. */
export interface GeneralEventPoint {
  eventId: string;
  /** 'YYYY-MM-DD' */
  date: string;
  type: EventType;
  /** ASSISTIT count. */
  attended: number;
  adults: number;
  xicalla: number;
  /** Persons who answered (ANIRE, NO_VAIG, or ASSISTIT with a `respondedAt`). */
  responded: number;
  /** Persons who could answer: existed at the event date (inactive ones only if they took part). */
  eligible: number;
}

export type GeneralGranularity = 'MONTH' | 'SEASON';

export interface GeneralStatistics {
  granularity: GeneralGranularity;
  points: GeneralPoint[];
  /**
   * Computable events in range, date ascending. Only with month granularity (one season at a
   * time); empty in whole-history mode so the answer does not grow with the years.
   */
  events: GeneralEventPoint[];
}

/** Consecutive unanswered (PENDENT) events, counted per event type from the latest event. */
export interface AbsenceStreak {
  rehearsals: number;
  performances: number;
}

export interface StreakThresholds {
  rehearsals: number;
  performances: number;
}

/** One row of the «Persones» tab. */
export interface PersonListRow {
  personId: string;
  alias: string;
  isActive: boolean;
  /** ASSISTIT in the filtered period. */
  attended: number;
  /** Of `attended`, the actuacions (the rest are assajos). */
  performancesAttended: number;
  /** Attended ÷ held in the filtered period (events from the person's sign-up); null when none held. */
  attendanceRate: number | null;
  /** 'YYYY-MM-DD' of the latest ASSISTIT over the whole history; null if never. Tooltip only. */
  lastAttendedDate: string | null;
  /** Over the whole history and both event types, whatever the filters. */
  streak: AbsenceStreak;
  overThreshold: boolean;
  /** Last 10 computable events of both types after the sign-up, oldest first, whatever the filters. */
  recent: RecentOutcomeDot[];
}

/** Persons who attended in the period, split by age group. */
export interface PersonsDistinct {
  total: number;
  adults: number;
  xicalla: number;
}

/** Persons by gender; a person with no gender reported counts as `unknown`. */
export interface GenderCounts<T = number> {
  male: T;
  female: T;
  other: T;
  unknown: T;
}

/**
 * Headline numbers of the «Persones» tab. `distinct` and `gender` count the persons who attended in
 * the period. Independent of the search and the page.
 */
export interface PersonsSummary {
  distinct: PersonsDistinct;
  gender: GenderCounts<number>;
  /** Possible baixes: active, non-provisional persons over the streak threshold, whatever the filters. */
  overStreakCount: number;
}

/** `GET /statistics/persons`: the page in the usual envelope plus the summary of the whole population. */
export interface PersonsResponse extends PaginatedResponse<PersonListRow> {
  summary: PersonsSummary;
}

/** Detail panel of the «Persones» tab: the whole history and both event types, with no filters. */
export interface PersonStatisticsDetail {
  personId: string;
  alias: string;
  isActive: boolean;
  streak: AbsenceStreak;
  thresholds: StreakThresholds;
  /** Possible baixa: active, non-provisional and over a threshold. */
  overThreshold: boolean;
  /** Every event the person could attend, oldest first. */
  events: PersonEventRecord[];
}

/** NOT_SHOWN: said they would come and did not. */
export type PersonEventOutcome =
  | 'ATTENDED'
  | 'NO_ANSWER'
  | 'NOT_SHOWN'
  | 'DECLINED';

/** One tronc, base or pinya position a person held in one figure instance. */
export interface PersonPlace {
  templateId: string;
  templateName: string;
  segmentId: string;
  instanceId: string;
  zone: FigureZone;
  positionType: string | null;
  z: number;
  /** `positionDisplayLabel`. */
  label: string;
  /** `positionKeyOf`. */
  positionKey: string;
  /** First actuació ever in this position; true on one place only. */
  debut: boolean;
}

/** One event of a person's history. */
export interface PersonEventRecord {
  eventId: string;
  /** 'YYYY-MM-DD' */
  date: string;
  type: EventType;
  outcome: PersonEventOutcome;
  /** Empty unless attended. */
  places: PersonPlace[];
}

/** One row of the «Events» tab: a computable event of the period. */
export interface EventListRow {
  eventId: string;
  /** 'YYYY-MM-DD' */
  eventDate: string;
  eventType: EventType;
  title: string;
  /** ASSISTIT at the event. */
  attended: number;
  /** Mean attended of the 5 previous computable events of the same type; null for the first one. */
  typeAverage: number | null;
  /** Figures (templates) with ≥1 attended tronc/pinya placement; instances of one template count once. */
  figures: number;
}

/** Totals over the events of the period of the «Events» tab. */
export interface EventsSummary {
  events: number;
  /** Mean attended over every event of the list; null with none. */
  avgAttended: number | null;
  /** Mean attended of the 5 most recent assajos of the list (performances ignored); null with none. */
  avgLast5Rehearsals: number | null;
  /** Mean figures over every event of the list; null with none. */
  avgFigures: number | null;
}

/** `GET /statistics/events`: the list in the usual envelope, whole, plus the headline numbers. */
export interface EventsResponse extends PaginatedResponse<EventListRow> {
  summary: EventsSummary;
}

/** How a person answered one of their last events, as a dot. A past ANIRE without coming is MISSED. */
export type RecentOutcome = 'ATTENDED' | 'MISSED' | 'DECLINED';

/** One past event of a person and what happened: a dot of the strip. */
export interface RecentOutcomeDot {
  eventId: string;
  eventType: EventType;
  eventDate: string;
  outcome: RecentOutcome;
}

/** One figure done at the event: nodes held by someone who came, per area, and the rest. */
export interface EventFigure {
  templateId: string;
  templateName: string;
  tronc: number;
  pinya: number;
  /** Tronc/base and pinya nodes nobody who came held (`emptyTronc + emptyPinya`). */
  empty: number;
  emptyTronc: number;
  emptyPinya: number;
}

/** One segment of an event with the figures done in it, one entry per instance. */
export interface EventRound {
  segmentId: string;
  /** The segment's own name; null when it has none. */
  name: string | null;
  figures: {
    instanceId: string;
    templateId: string;
    templateName: string;
    /** As in the segment's title: the instance's own label or the template name, with its mode. */
    label: string;
  }[];
}

/** Where one instance of an event figure sits: its segment and the segment's display name. */
export interface EventFigureSegment {
  segmentId: string;
  instanceId: string;
  label: string;
}

export interface EventFirstTime {
  personId: string;
  alias: string;
  templateName: string;
  positionType: string;
  area: AssignmentArea;
  alreadyDoneInRehearsal: boolean;
}

/** Answers stored for an event that has not happened yet (today included). */
export interface EventUpcoming {
  /** ANIRE, or already checked in (ASSISTIT) on the day. */
  coming: number;
  /** NO_VAIG */
  notComing: number;
  noResponse: number;
}

/** Per-event view. Past-only blocks are empty for an event dated today or later. */
export interface EventStatistics {
  event: {
    id: string;
    date: string;
    type: EventType;
    title: string;
    isPast: boolean;
  };
  attended: number;
  /** Mean attended of the 5 previous computable events of the same type; null with none. */
  baselineAverage: number | null;
  /** Events behind `baselineAverage`: up to 5, 0 with none. */
  baselineEvents: number;
  /** Said they would not come (NO_VAIG). */
  declined: number;
  figures: EventFigure[];
  /** The same figures by segment, in event order. */
  rounds: EventRound[];
  /** Only for a performance; empty for a rehearsal. */
  firstTimes: EventFirstTime[];
  upcoming: EventUpcoming | null;
}

/** One row of the persons ranking of the «General» tab. */
export interface PersonRankingRow {
  personId: string;
  alias: string;
  /** ASSISTIT count in the period. */
  attended: number;
}

/** One row of a figures ranking: `times` = figure instances with ≥1 attended placement. */
export interface FigureRankingRow {
  templateId: string;
  templateName: string;
  times: number;
}

/** Heights (number of tronc floors) that get a ranking. */
export type RankedHeight = 3 | 4 | 5;

/** `GET /statistics/rankings`: complete lists (bounded by the colla's persons and templates). */
export interface RankingsResponse {
  persons: PersonRankingRow[];
  figures: Record<FigureRankingType, FigureRankingGroup>;
}

/** Event type level of the figures ranking: only assajos, only actuacions, or both together. */
export type FigureRankingType = 'ASSAIG' | 'ACTUACIO' | 'ALL';

/** Every figure of one event type level, plus the same list narrowed to each ranked height. */
export interface FigureRankingGroup {
  all: FigureRankingRow[];
  byHeight: Record<RankedHeight, FigureRankingRow[]>;
}
