import { AttendanceStatus } from '../../enums/attendance-status.enum';
import { FigureZone } from '../../enums/figure-zone.enum';
import type { StatisticsFact } from '../../interfaces/statistics/statistics-fact.interface';
import type {
  DirectedChild,
  DirectionEntry,
  DirectionKind,
  DirectionStatistics,
} from '../../interfaces/statistics/statistics-responses.interface';

/**
 * Direction node `positionType` → what it directs. Other direction types are not counted; every
 * `DIRECTION_NODE_PRESETS` entry must be here (the spec checks it).
 */
const DIRECTION_KIND_BY_POSITION: Readonly<Record<string, DirectionKind>> = {
  'direccio-tronc': 'TRONC',
  'direccio-pinya': 'PINYA',
  'direccio-xicalla': 'XICALLA',
};

/** The direction kind of a position type, or null (`Object.hasOwn`: types are free text). */
export function directionKindOf(
  positionType: string | null,
): DirectionKind | null {
  return positionType !== null &&
    Object.hasOwn(DIRECTION_KIND_BY_POSITION, positionType)
    ? DIRECTION_KIND_BY_POSITION[positionType]
    : null;
}

interface Direction {
  fact: StatisticsFact & { templateId: string };
  kind: DirectionKind;
}

const byAlias = (a: string, b: string) =>
  a.localeCompare(b, 'ca', { sensitivity: 'base' });

/** Attended DIRECTION facts of a counted kind, deduped per (person, instance, positionType). */
function directionsOf(facts: StatisticsFact[]): Direction[] {
  const seen = new Set<string>();
  const directions: Direction[] = [];
  for (const fact of facts) {
    const kind = directionKindOf(fact.positionType);
    if (
      fact.attendanceStatus !== AttendanceStatus.ASSISTIT ||
      fact.zone !== FigureZone.DIRECTION ||
      fact.templateId === null ||
      kind === null
    ) {
      continue;
    }
    const key = `${fact.personId}|${fact.instanceId}|${fact.positionType}`;
    if (seen.has(key)) continue;
    seen.add(key);
    directions.push({ fact: fact as Direction['fact'], kind });
  }
  return directions;
}

/**
 * «Direccions» tab: one entry per (instance, kind), in the order of the facts, with its directors
 * and, for xicalla, the top-floor children; `persons` lists everyone mentioned, by alias.
 */
export function buildDirectionStatistics(
  facts: StatisticsFact[],
  children: DirectedChild[],
  people: Map<string, { alias: string; isActive: boolean }>,
): DirectionStatistics {
  const childrenOf = new Map<string, string[]>();
  for (const { instanceId, personId } of children) {
    childrenOf.set(instanceId, [...(childrenOf.get(instanceId) ?? []), personId]);
  }

  const entries = new Map<string, DirectionEntry>();
  for (const { fact, kind } of directionsOf(facts)) {
    const key = `${fact.instanceId}|${kind}`;
    let entry = entries.get(key);
    if (!entry) {
      entry = {
        eventId: fact.eventId,
        date: fact.eventDate,
        type: fact.eventType,
        instanceId: fact.instanceId,
        templateId: fact.templateId,
        templateName: fact.templateName ?? '',
        kind,
        directorIds: [],
        childIds: kind === 'XICALLA' ? (childrenOf.get(fact.instanceId) ?? []) : [],
      };
      entries.set(key, entry);
    }
    entry.directorIds.push(fact.personId);
  }

  const list = [...entries.values()];
  const mentioned = new Set(list.flatMap((e) => [...e.directorIds, ...e.childIds]));
  const persons = [...mentioned]
    .map((personId) => {
      const person = people.get(personId);
      return {
        personId,
        alias: person?.alias ?? personId,
        isActive: person?.isActive ?? true,
      };
    })
    .sort((a, b) => byAlias(a.alias, b.alias) || a.personId.localeCompare(b.personId));

  return { persons, entries: list };
}
