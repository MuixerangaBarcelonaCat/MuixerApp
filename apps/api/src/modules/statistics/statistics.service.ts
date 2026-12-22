import { Injectable } from '@nestjs/common';
import { AttendanceStatus, StatisticsFact, GeneralBucket, GeneralStatistics, FigureRankingGroup, RankingsResponse, buildFigureRankings, buildPersonRanking, buildGeneralStatistics, monthBuckets } from '@muixer/shared';
import { CollaSettingsService } from '../colla-settings/colla-settings.service';
import { addDaysToDateOnly } from '../../common/utils/date.util';
import { StatisticsFilterDto } from './dto/statistics-filter.dto';
import {
  StatisticsFactsRepository,
  StatisticsPersonSummary,
  StatisticsRange,
} from './statistics-facts.repository';

/** A tag filter limits what is shown to the matching population. */
const isPopulationFiltered = (range: StatisticsRange) => !!range.tagIds?.length;

const restrictToPopulation = (
  facts: StatisticsFact[],
  population: { id: string }[] | null,
) => {
  if (!population) return facts;
  const ids = new Set(population.map((p) => p.id));
  return facts.filter((f) => ids.has(f.personId));
};

@Injectable()
export class StatisticsService {
  constructor(
    private readonly repository: StatisticsFactsRepository,
    private readonly collaSettings: CollaSettingsService,
  ) {}

  /**
   * General tab: team size over time. One season → calendar months; whole history → seasons
   * overlapping the range (clipped to it), or one «Tot l'historial» bucket if none does. Events
   * outside every season are left out. Inactive persons count: they were part of the team then.
   */
  async getOverview(filter: StatisticsFilterDto): Promise<GeneralStatistics> {
    const range: StatisticsRange = {
      ...(await this.repository.resolveRange(filter)),
      includeInactive: true,
    };
    const granularity = filter.allHistory ? 'SEASON' : 'MONTH';
    if (range.from > range.to) return { granularity, points: [], events: [] };

    const [
      attendances,
      firstAttendanceByPerson,
      xicallaPersonIds,
      buckets,
      responses,
    ] = await Promise.all([
      this.repository.findAttendances(range),
      this.repository.findFirstAttendanceDates(),
      this.repository.findXicallaPersonIds(range),
      granularity === 'SEASON'
        ? this.seasonBuckets(range)
        : monthBuckets(range.from, range.to),
      this.repository.findEventResponses(range),
    ]);
    const genderByPerson = await this.repository.findPersonGenders([
      ...new Set(attendances.map((a) => a.personId)),
    ]);
    const overview = buildGeneralStatistics({
      attendances,
      firstAttendanceByPerson,
      xicallaPersonIds,
      genderByPerson,
      buckets,
      granularity,
      responses,
    });
    // Whole history grows with the years: the events come one season at a time (month granularity).
    return granularity === 'SEASON' ? { ...overview, events: [] } : overview;
  }

  /**
   * Seasons overlapping the range, stretched so they tile it with no hole: the first starts at
   * `range.from`, the last ends at `range.to`, and each one runs until the day before the next, so
   * events before the first season, in a gap or after the last are never lost.
   */
  private async seasonBuckets(
    range: StatisticsRange,
  ): Promise<GeneralBucket[]> {
    const seasons = (await this.repository.findSeasonBuckets()).filter(
      (s) => s.to >= range.from && s.from <= range.to,
    );
    if (seasons.length === 0)
      return [
        {
          key: 'all',
          label: "Tot l'historial",
          from: range.from,
          to: range.to,
        },
      ];
    return seasons.map((s, i) => ({
      ...s,
      from: i === 0 ? range.from : s.from,
      to:
        i === seasons.length - 1
          ? range.to
          : addDaysToDateOnly(seasons[i + 1].from, -1),
    }));
  }

  /**
   * «General» rankings, every list already cut to its top N. Persons follow every filter (inactive
   * ones included: they were part of the team then). Figures ignore the event type — each list is
   * fixed to a type or to both — and a tag filter keeps only the tagged persons' placements.
   */
  async getRankings(filter: StatisticsFilterDto): Promise<RankingsResponse> {
    const resolved = await this.repository.resolveRange(filter);
    const emptyGroup: FigureRankingGroup = {
      all: [],
      byHeight: { 3: [], 4: [], 5: [] },
    };
    const empty: RankingsResponse = {
      persons: [],
      figures: { ASSAIG: emptyGroup, ACTUACIO: emptyGroup, ALL: emptyGroup },
    };
    if (resolved.from > resolved.to) return empty;
    const range: StatisticsRange = { ...resolved, includeInactive: true };

    const attendances = await this.repository.findAttendances(range);
    const attendedIds = [
      ...new Set(
        attendances
          .filter((a) => a.status === AttendanceStatus.ASSISTIT)
          .map((a) => a.personId),
      ),
    ];
    const people = attendedIds.length
      ? await this.repository.findPersonSummaries(attendedIds)
      : new Map<string, StatisticsPersonSummary>();

    const figureRange: StatisticsRange = { ...range, eventType: undefined };
    const facts = await this.repository.findFacts(figureRange);
    const population = isPopulationFiltered(figureRange)
      ? await this.repository.findPopulation(figureRange)
      : null;
    const figureFacts = restrictToPopulation(facts, population);
    const templateIds = [
      ...new Set(
        figureFacts
          .map((f) => f.templateId)
          .filter((id): id is string => id !== null),
      ),
    ];
    const heights = await this.repository.findTemplateHeights(templateIds);

    return {
      persons: buildPersonRanking(attendances, people),
      ...buildFigureRankings(figureFacts, heights),
    };
  }
}
