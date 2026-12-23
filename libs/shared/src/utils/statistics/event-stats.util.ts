import {
  areaForZone,
  isNodeVisibleByModeAndCordons,
} from '../../constants/assignment-area.constants';
import { AssignmentArea } from '../../enums/assignment-area.enum';
import {
  AttendanceStatus,
  ResolvedAttendanceStatus,
} from '../../enums/attendance-status.enum';
import type { StatisticsFact } from '../../interfaces/statistics/statistics-fact.interface';
import type {
  EventFigure,
  EventFigureSegment,
  EventFirstTime,
  EventRound,
  EventStatistics,
  EventUpcoming,
} from '../../interfaces/statistics/statistics-responses.interface';
import { EventType } from '../../enums/event-type.enum';
import type { FigureMode } from '../../enums/figure-mode.enum';
import type { FigureZone } from '../../enums/figure-zone.enum';
import {
  computeSegmentDisplayName,
  getSegmentInstanceLabel,
} from '../segment-title.util';
import { findFirstPerformances } from './first-performance.util';

/** Computable events of the same type averaged for an event's baseline. */
export const EVENT_BASELINE_EVENTS = 5;

/** A person who existed at the event (NO_REGISTRAT left out), with their resolved status there. */
export interface EventPersonStatus {
  personId: string;
  alias: string;
  isActive: boolean;
  isProvisional: boolean;
  status: ResolvedAttendanceStatus;
}

/** One node of a template figure instance of the event, with what decides whether it is shown. */
export interface EventInstanceNode {
  instanceId: string;
  templateId: string;
  templateName: string;
  zone: FigureZone;
  positionType: string | null;
  renglaPosition: number | null;
  figureMode: FigureMode;
  numberOfCordons: number | null;
  cordonsObertsEnabled: boolean;
}

export interface PreviousEventCount {
  eventId: string;
  eventType: EventType;
  /** 'YYYY-MM-DD' */
  eventDate: string;
  attended: number;
}

/** A segment of the event with its figures, enough to derive its display name. */
export interface EventSegmentInfo {
  segmentId: string;
  name: string | null;
  instances: {
    instanceId: string;
    label: string | null;
    figureMode: FigureMode;
    templateName: string;
  }[];
}

export interface EventStatisticsInput {
  event: EventStatistics['event'];
  /** Everyone who existed at the event. */
  statuses: EventPersonStatus[];
  /** Computable events with their attended count; those before this one feed the baseline. */
  previousEvents: PreviousEventCount[];
  /** Every assignment of this event. */
  facts: StatisticsFact[];
  /** Nodes of the event's template instances; those hidden by mode or cordons are not counted. */
  nodes: EventInstanceNode[];
  /** Segments of the event, in event order. */
  segments: EventSegmentInfo[];
  /** Whole-history facts of the persons placed at this event, this event included. */
  historyFacts: StatisticsFact[];
}

const byAlias = (a: { alias: string }, b: { alias: string }) =>
  a.alias.localeCompare(b.alias, 'ca', { sensitivity: 'base' });

const isAttended = (f: StatisticsFact) =>
  f.attendanceStatus === AttendanceStatus.ASSISTIT;

/** Statistics of one event: who came, the figures and, for a performance, the first times. */
export function buildEventStatistics(
  input: EventStatisticsInput,
): EventStatistics {
  const { event, statuses } = input;
  const { baselineAverage, baselineEvents } = baseline(
    input.previousEvents,
    event,
  );

  if (!event.isPast) {
    return {
      event,
      attended: 0,
      baselineAverage,
      baselineEvents,
      declined: 0,
      figures: [],
      rounds: [],
      firstTimes: [],
      upcoming: upcoming(statuses),
    };
  }

  const aliases = new Map(statuses.map((s) => [s.personId, s.alias]));
  const aliasOf = (personId: string) => aliases.get(personId) ?? personId;

  return {
    event,
    attended: statuses.filter((s) => s.status === AttendanceStatus.ASSISTIT)
      .length,
    baselineAverage,
    baselineEvents,
    declined: statuses.filter((s) => s.status === AttendanceStatus.NO_VAIG)
      .length,
    figures: figures(input.facts, input.nodes),
    rounds: rounds(input.facts, input.nodes, input.segments),
    firstTimes:
      event.type === EventType.ACTUACIO
        ? firstTimes(event.id, input.historyFacts, aliasOf)
        : [],
    upcoming: null,
  };
}

type EventKey = { eventDate: string; eventId: string };

/** Date order, then id for events on the same day (as the SQL window of the «Events» list). */
const compareEvents = (a: EventKey, b: EventKey) =>
  a.eventDate < b.eventDate
    ? -1
    : a.eventDate > b.eventDate
      ? 1
      : a.eventId < b.eventId
        ? -1
        : a.eventId > b.eventId
          ? 1
          : 0;

/** Mean attended of the (up to) 5 computable events of the same type before this one, and how many. */
function baseline(
  events: PreviousEventCount[],
  event: EventStatistics['event'],
): Pick<EventStatistics, 'baselineAverage' | 'baselineEvents'> {
  const previous = events
    .filter(
      (e) =>
        e.eventType === event.type &&
        compareEvents(e, { eventDate: event.date, eventId: event.id }) < 0,
    )
    .sort((a, b) => compareEvents(b, a))
    .slice(0, EVENT_BASELINE_EVENTS);
  return {
    baselineAverage:
      previous.length === 0
        ? null
        : previous.reduce((sum, e) => sum + e.attended, 0) / previous.length,
    baselineEvents: previous.length,
  };
}

function upcoming(statuses: EventPersonStatus[]): EventUpcoming {
  let coming = 0;
  let notComing = 0;
  let noResponse = 0;
  for (const { status } of statuses) {
    if (
      status === AttendanceStatus.ANIRE ||
      status === AttendanceStatus.ASSISTIT
    )
      coming += 1;
    else if (status === AttendanceStatus.NO_VAIG) notComing += 1;
    else noResponse += 1;
  }
  return { coming, notComing, noResponse };
}

/**
 * Figures with ≥1 tronc/pinya node held by someone who came, in event order; instances of the
 * same template add up. A node held by someone who did not come is empty.
 */
function figures(
  facts: StatisticsFact[],
  nodes: EventInstanceNode[],
): EventFigure[] {
  const held = heldByArea(facts);
  const shown = countByArea(
    nodes.filter((n) => isNodeVisibleByModeAndCordons(n, n)),
  );
  const templates = templatesByInstance(nodes);
  const byTemplate = new Map<string, EventFigure>();
  for (const [instanceId, count] of held) {
    const template = templates.get(instanceId);
    if (!template) continue;
    const total = shown.get(instanceId) ?? { tronc: 0, pinya: 0 };
    const figure = byTemplate.get(template.templateId) ?? {
      ...template,
      tronc: 0,
      pinya: 0,
      empty: 0,
      emptyTronc: 0,
      emptyPinya: 0,
    };
    const emptyTronc = Math.max(0, total.tronc - count.tronc);
    const emptyPinya = Math.max(0, total.pinya - count.pinya);
    figure.tronc += count.tronc;
    figure.pinya += count.pinya;
    figure.emptyTronc += emptyTronc;
    figure.emptyPinya += emptyPinya;
    figure.empty += emptyTronc + emptyPinya;
    byTemplate.set(template.templateId, figure);
  }
  return [...byTemplate.values()];
}

/** Tronc/pinya places held by someone who came, per template instance. */
function heldByArea(facts: StatisticsFact[]) {
  return countByArea(
    facts.filter((f) => isAttended(f) && f.templateId !== null),
  );
}

function templatesByInstance(nodes: EventInstanceNode[]) {
  return new Map(
    nodes.map((n) => [
      n.instanceId,
      { templateId: n.templateId, templateName: n.templateName },
    ]),
  );
}

/** The event's segments with the figures someone who came was in; segments with none are left out. */
function rounds(
  facts: StatisticsFact[],
  nodes: EventInstanceNode[],
  segments: EventSegmentInfo[],
): EventRound[] {
  const held = heldByArea(facts);
  const templates = templatesByInstance(nodes);
  return segments
    .map(({ segmentId, name, instances }) => ({
      segmentId,
      name,
      figures: instances.flatMap(({ instanceId, label, figureMode }) => {
        const template = held.has(instanceId) && templates.get(instanceId);
        if (!template) return [];
        const shown = getSegmentInstanceLabel({
          label,
          figureMode,
          figureTemplate: { name: template.templateName, hasPinya: true },
        });
        return [{ instanceId, ...template, label: shown }];
      }),
    }))
    .filter((round) => round.figures.length > 0);
}

/** Segment id and display name (as the rest of the app derives it) of each instance. */
export function segmentsByInstance(
  segments: EventSegmentInfo[],
): Map<string, EventFigureSegment> {
  const map = new Map<string, EventFigureSegment>();
  for (const segment of segments) {
    const label = computeSegmentDisplayName(
      segment.name,
      segment.instances.map((i) => ({
        label: i.label,
        figureMode: i.figureMode,
        figureTemplate: { name: i.templateName, hasPinya: true },
      })),
    );
    for (const i of segment.instances)
      map.set(i.instanceId, {
        segmentId: segment.segmentId,
        instanceId: i.instanceId,
        label,
      });
  }
  return map;
}

/** Tronc (tronc + base) and pinya rows per instance, in first-seen order; other zones ignored. */
function countByArea(
  rows: { instanceId: string; zone: FigureZone }[],
): Map<string, { tronc: number; pinya: number }> {
  const counts = new Map<string, { tronc: number; pinya: number }>();
  for (const row of rows) {
    const area = areaForZone(row.zone);
    if (area !== AssignmentArea.TRONC && area !== AssignmentArea.PINYA)
      continue;
    const count = counts.get(row.instanceId) ?? { tronc: 0, pinya: 0 };
    if (area === AssignmentArea.TRONC) count.tronc += 1;
    else count.pinya += 1;
    counts.set(row.instanceId, count);
  }
  return counts;
}

/** First performance in a position that fell on this event (none for a rehearsal), by alias. */
function firstTimes(
  eventId: string,
  historyFacts: StatisticsFact[],
  aliasOf: (personId: string) => string,
): EventFirstTime[] {
  return findFirstPerformances(historyFacts)
    .filter((first) => first.eventId === eventId)
    .map((first) => ({
      personId: first.personId,
      alias: aliasOf(first.personId),
      templateName: first.templateName,
      positionType: first.label,
      area: first.area,
      alreadyDoneInRehearsal: first.previousRehearsals > 0,
    }))
    .sort(
      (a, b) =>
        byAlias(a, b) || a.templateName.localeCompare(b.templateName, 'ca'),
    );
}
