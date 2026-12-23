import { AttendanceStatus } from '../../enums/attendance-status.enum';
import { EventType } from '../../enums/event-type.enum';
import { FigureZone } from '../../enums/figure-zone.enum';
import type { StatisticsFact } from '../../interfaces/statistics/statistics-fact.interface';
import type {
  DirectionKind,
  FigureDetail,
  FigureFloor,
  FigureFloorGroup,
  FigureFloorPerson,
  FigureListRow,
  FigureOccurrence,
  FigureOccurrenceInstance,
  FiguresSummary,
} from '../../interfaces/statistics/statistics-responses.interface';
import { directionKindOf } from './direction-stats.util';
import { type EventSegmentInfo, segmentsByInstance } from './event-stats.util';
import { filterByArea, positionDisplayLabel } from './participation.util';

type FigureFact = StatisticsFact & { templateId: string };

/** Attended tronc, base or pinya placements in a template; directions and decorations never count. */
function figureFacts(facts: StatisticsFact[]): FigureFact[] {
  return filterByArea(facts).filter(
    (f): f is FigureFact =>
      f.attendanceStatus === AttendanceStatus.ASSISTIT && f.templateId !== null,
  );
}

interface Times {
  rehearsal: Set<string>;
  performance: Set<string>;
}

const emptyTimes = (): Times => ({
  rehearsal: new Set(),
  performance: new Set(),
});

function addTime(times: Times, f: StatisticsFact): void {
  (f.eventType === EventType.ACTUACIO
    ? times.performance
    : times.rehearsal
  ).add(f.instanceId);
}

const DIRECTION_LABELS: Record<DirectionKind, string> = {
  TRONC: 'Figura',
  PINYA: 'Pinya',
  XICALLA: 'Xicalla',
};
const DIRECTION_ORDER: Record<DirectionKind, number> = { TRONC: 0, PINYA: 1, XICALLA: 2 };

interface FloorRef {
  key: string;
  group: FigureFloorGroup;
  label: string;
  order: number;
}

/** Group order in the floor list: the pinya, then the tronc, then the directions. */
const GROUP_ORDER: Record<FigureFloorGroup, number> = { PINYA: 0, TRONC: 1, DIRECTION: 2 };

/**
 * The floor of a placement: a pinya position by its type (laterals, vents…), a tronc floor by `z`
 * (0 = «Base», as in «Persones») or what a direction directs; none for a direction of no kind.
 */
function floorOf(f: StatisticsFact): FloorRef | null {
  if (f.zone === FigureZone.DIRECTION) {
    const kind = directionKindOf(f.positionType);
    return kind
      ? { key: `direccio-${kind}`, group: 'DIRECTION', label: DIRECTION_LABELS[kind], order: DIRECTION_ORDER[kind] }
      : null;
  }
  if (f.zone === FigureZone.PINYA) {
    return f.positionType
      ? { key: `pinya:${f.positionType}`, group: 'PINYA', label: positionDisplayLabel(f), order: 1 }
      : { key: 'pinya:sense-tipus', group: 'PINYA', label: 'Sense tipus', order: 2 };
  }
  return { key: `pis-${f.z}`, group: 'TRONC', label: f.z === 0 ? 'Base' : `Pis ${f.z}`, order: f.z };
}

const byName = (a: string, b: string) =>
  a.localeCompare(b, 'ca', { sensitivity: 'base' });

/** Every figure done in the facts, most times first; a time is one instance of the template. */
export function buildFigureList(facts: StatisticsFact[]): FigureListRow[] {
  const figures = new Map<
    string,
    { name: string; times: Times; lastDate: string; persons: Set<string> }
  >();
  for (const f of figureFacts(facts)) {
    let figure = figures.get(f.templateId);
    if (!figure) {
      figure = {
        name: f.templateName ?? '',
        times: emptyTimes(),
        lastDate: f.eventDate,
        persons: new Set(),
      };
      figures.set(f.templateId, figure);
    }
    addTime(figure.times, f);
    figure.persons.add(f.personId);
    if (f.eventDate > figure.lastDate) figure.lastDate = f.eventDate;
  }
  return [...figures]
    .map(([templateId, figure]) => ({
      templateId,
      templateName: figure.name,
      timesRehearsal: figure.times.rehearsal.size,
      timesPerformance: figure.times.performance.size,
      lastDate: figure.lastDate,
      distinctPersons: figure.persons.size,
    }))
    .sort(
      (a, b) =>
        b.timesRehearsal +
          b.timesPerformance -
          (a.timesRehearsal + a.timesPerformance) ||
        byName(a.templateName, b.templateName),
    );
}

/**
 * Headline numbers: figures per computable event of each type (a template counts once per event,
 * events with none count 0) and the figures done at least once. `events` are the computable
 * events of the period, so the means match the «Events» tab.
 */
export function buildFiguresSummary(
  facts: StatisticsFact[],
  events: { eventId: string; eventType: EventType }[],
): FiguresSummary {
  const perEvent = new Map<string, Set<string>>();
  const distinct = new Set<string>();
  for (const f of figureFacts(facts)) {
    distinct.add(f.templateId);
    const set = perEvent.get(f.eventId) ?? new Set<string>();
    set.add(f.templateId);
    perEvent.set(f.eventId, set);
  }
  const meanOf = (type: EventType): number | null => {
    const own = events.filter((e) => e.eventType === type);
    if (own.length === 0) return null;
    return own.reduce((sum, e) => sum + (perEvent.get(e.eventId)?.size ?? 0), 0) / own.length;
  };
  return {
    avgFiguresRehearsal: meanOf(EventType.ASSAIG),
    avgFiguresPerformance: meanOf(EventType.ACTUACIO),
    distinctFigures: distinct.size,
  };
}

/**
 * One figure: its times and, per event (newest first), each instance with who held every floor
 * (pinya by position, tronc by floor, directions). Null when the template has no attended
 * placement in the facts. `segments` label the instances.
 */
export function buildFigureDetail(
  templateId: string,
  facts: StatisticsFact[],
  people: Map<string, { alias: string; isActive: boolean }>,
  segments: EventSegmentInfo[],
): FigureDetail | null {
  const own = figureFacts(facts).filter((f) => f.templateId === templateId);
  if (own.length === 0) return null;
  const instanceIds = new Set(own.map((f) => f.instanceId));
  // Directions are not placements: they feed the floors of an instance already done, nothing else.
  const directions = facts.filter(
    (f) =>
      f.templateId === templateId &&
      f.zone === FigureZone.DIRECTION &&
      f.attendanceStatus === AttendanceStatus.ASSISTIT &&
      instanceIds.has(f.instanceId),
  );

  const times = emptyTimes();
  let lastDate = own[0].eventDate;
  for (const f of own) {
    addTime(times, f);
    if (f.eventDate > lastDate) lastDate = f.eventDate;
  }

  const segmentOf = segmentsByInstance(segments);
  const toPerson = (personId: string): FigureFloorPerson => {
    const person = people.get(personId);
    return { personId, alias: person?.alias ?? personId, isActive: person?.isActive ?? true };
  };

  const instances = new Map<string, { fact: StatisticsFact; floors: Map<string, FloorRef & { persons: Set<string> }> }>();
  for (const f of [...own, ...directions]) {
    const ref = floorOf(f);
    if (!ref) continue;
    let instance = instances.get(f.instanceId);
    if (!instance) {
      instance = { fact: f, floors: new Map() };
      instances.set(f.instanceId, instance);
    }
    let floor = instance.floors.get(ref.key);
    if (!floor) {
      floor = { ...ref, persons: new Set() };
      instance.floors.set(ref.key, floor);
    }
    floor.persons.add(f.personId);
  }

  // Instances follow the segments' order (unknown ones last), not the order of the facts.
  const position = new Map<string, number>();
  for (const segment of segments) for (const i of segment.instances) position.set(i.instanceId, position.size);
  const ordered = [...instances].sort(
    ([a], [b]) => (position.get(a) ?? Infinity) - (position.get(b) ?? Infinity) || a.localeCompare(b),
  );

  const occurrences = new Map<string, FigureOccurrence>();
  for (const [instanceId, { fact: f, floors }] of ordered) {
    const built: FigureOccurrenceInstance = {
      segmentId: f.segmentId,
      instanceId,
      segmentLabel: segmentOf.get(instanceId)?.label ?? '',
      floors: [...floors.values()]
        .sort((a, b) => GROUP_ORDER[a.group] - GROUP_ORDER[b.group] || a.order - b.order || byName(a.label, b.label))
        .map((floor) => ({
          key: floor.key,
          group: floor.group,
          label: floor.label,
          persons: [...floor.persons].map(toPerson).sort((a, b) => byName(a.alias, b.alias)),
        })),
    };
    const occurrence = occurrences.get(f.eventId) ?? {
      eventId: f.eventId,
      date: f.eventDate,
      type: f.eventType,
      instances: [],
    };
    occurrence.instances.push(built);
    occurrences.set(f.eventId, occurrence);
  }

  return {
    templateId,
    templateName: own[0].templateName ?? '',
    timesRehearsal: times.rehearsal.size,
    timesPerformance: times.performance.size,
    distinctPersons: new Set(own.map((f) => f.personId)).size,
    lastDate,
    occurrences: [...occurrences.values()].sort(
      (a, b) => b.date.localeCompare(a.date) || a.eventId.localeCompare(b.eventId),
    ),
  };
}
