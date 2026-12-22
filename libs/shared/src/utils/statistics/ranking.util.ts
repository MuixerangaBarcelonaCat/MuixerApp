import { AttendanceStatus } from '../../enums/attendance-status.enum';
import type {
  StatisticsAttendance,
  StatisticsFact,
} from '../../interfaces/statistics/statistics-fact.interface';
import { EventType } from '../../enums/event-type.enum';
import type {
  FigureRankingGroup,
  FigureRankingRow,
  PersonRankingRow,
  RankedHeight,
  RankingsResponse,
} from '../../interfaces/statistics/statistics-responses.interface';
import { buildFigureList } from './figure-stats.util';

/** Heights (tronc floors) that get a ranking. */
export const RANKED_HEIGHTS: readonly RankedHeight[] = [3, 4, 5];

const byName = (a: string, b: string) =>
  a.localeCompare(b, 'ca', { sensitivity: 'base' });

/** Persons by ASSISTIT count; ties: latest attendance first, then alias. */
export function buildPersonRanking(
  attendances: StatisticsAttendance[],
  people: Map<string, { alias: string }>,
): PersonRankingRow[] {
  const stats = new Map<string, { attended: number; last: string }>();
  for (const a of attendances) {
    if (a.status !== AttendanceStatus.ASSISTIT) continue;
    const s = stats.get(a.personId) ?? { attended: 0, last: a.eventDate };
    s.attended += 1;
    if (a.eventDate > s.last) s.last = a.eventDate;
    stats.set(a.personId, s);
  }
  return [...stats]
    .filter(([personId]) => people.has(personId))
    .map(([personId, s]) => ({
      personId,
      alias: people.get(personId)!.alias,
      attended: s.attended,
      last: s.last,
    }))
    .sort(
      (a, b) =>
        b.attended - a.attended ||
        b.last.localeCompare(a.last) ||
        byName(a.alias, b.alias),
    )
    .map(({ personId, alias, attended }) => ({ personId, alias, attended }));
}

/**
 * Most done figures per event type level (assaigs, actuacions, both) and, inside each, per ranked height. `heights` maps a template to its
 * number of tronc floors; a template missing from it only appears in the `all` lists. Ties: latest time (within the level) first, then name.
 */
export function buildFigureRankings(
  facts: StatisticsFact[],
  heights: Map<string, number>,
): Pick<RankingsResponse, 'figures'> {
  const group = (level: StatisticsFact[]): FigureRankingGroup => {
    const rows = buildFigureList(level)
      .map((r) => ({
        templateId: r.templateId,
        templateName: r.templateName,
        lastDate: r.lastDate,
        times: r.timesRehearsal + r.timesPerformance,
      }))
      .filter((r) => r.times > 0)
      .sort(
        (a, b) =>
          b.times - a.times ||
          b.lastDate.localeCompare(a.lastDate) ||
          byName(a.templateName, b.templateName),
      );
    const strip = ({
      templateId,
      templateName,
      times,
    }: (typeof rows)[number]): FigureRankingRow => ({
      templateId,
      templateName,
      times,
    });
    const byHeight = {} as Record<RankedHeight, FigureRankingRow[]>;
    for (const height of RANKED_HEIGHTS) {
      byHeight[height] = rows
        .filter((r) => heights.get(r.templateId) === height)
        .map(strip);
    }
    return { all: rows.map(strip), byHeight };
  };
  return {
    figures: {
      ASSAIG: group(facts.filter((f) => f.eventType === EventType.ASSAIG)),
      ACTUACIO: group(facts.filter((f) => f.eventType === EventType.ACTUACIO)),
      ALL: group(facts),
    },
  };
}
