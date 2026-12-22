import { Injectable, NotFoundException } from '@nestjs/common';
import { AttendanceStatus, EventType, PaginatedResponse, StatisticsFact, GeneralBucket, GeneralStatistics, EventsResponse, EventStatistics, buildEventStatistics, buildEventsSummary, EVENT_BASELINE_EVENTS, FigureDetail, FiguresResponse, FigureRankingGroup, RankingsResponse, buildFigureRankings, buildPersonRanking, buildGeneralStatistics, buildFigureDetail, buildFigureList, buildFiguresSummary, monthBuckets } from '@muixer/shared';
import { CollaSettingsService } from '../colla-settings/colla-settings.service';
import { addDaysToDateOnly, getLocalToday } from '../../common/utils/date.util';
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
   * «Figures» list: every figure done in the period, most times first (one page, unpaginated),
   * with the figures per event: a template counts once per event, over every computable event of
   * the period and type (the same events as the «Events» tab, so events with none count 0).
   */
  async getFigures(filter: StatisticsFilterDto): Promise<FiguresResponse> {
    const [facts, events] = await Promise.all([
      this.figureFacts(filter),
      this.repository
        .resolveRange(filter)
        .then((range) => this.repository.findEventsInRange(range)),
    ]);
    return {
      ...wholeList(buildFigureList(facts)),
      summary: buildFiguresSummary(facts, events),
    };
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

  /**
   * One figure: times and, per event, each instance with who held every floor and where it sits.
   * 404 when it has no attended placement in range.
   */
  async getFigureDetail(
    templateId: string,
    filter: StatisticsFilterDto,
  ): Promise<FigureDetail> {
    const facts = (await this.figureFacts(filter)).filter(
      (f) =>
        f.templateId === templateId &&
        f.attendanceStatus === AttendanceStatus.ASSISTIT,
    );
    if (facts.length === 0)
      throw new NotFoundException(
        'Esta figura no té cap participació en el període',
      );
    const [people, segments] = await Promise.all([
      this.repository.findPersonSummaries([
        ...new Set(facts.map((f) => f.personId)),
      ]),
      this.repository.findSegmentsOfEvents([
        ...new Set(facts.map((f) => f.eventId)),
      ]),
    ]);
    const detail = buildFigureDetail(templateId, facts, people, segments);
    if (!detail)
      throw new NotFoundException(
        'Esta figura no té cap participació en el període',
      );
    return detail;
  }

  /**
   * Facts of the period (type filter applied), restricted to the tagged persons when tags are
   * set. Inactive persons count: their places and directions were real.
   */
  private async figureFacts(
    filter: StatisticsFilterDto,
  ): Promise<StatisticsFact[]> {
    const range: StatisticsRange = {
      ...(await this.repository.resolveRange(filter)),
      includeInactive: true,
    };
    if (range.from > range.to) return [];
    const facts = await this.repository.findFacts(range);
    const population = isPopulationFiltered(range)
      ? await this.repository.findPopulation(range)
      : null;
    return restrictToPopulation(facts, population);
  }

  /** «Events»: computable events of the period (type filter applied), newest first (one page, unpaginated), with the summary of that same list. */
  async getEvents(filter: StatisticsFilterDto): Promise<EventsResponse> {
    const rows = await this.repository.findEventsInRange(
      await this.repository.resolveRange(filter),
    );
    return { ...wholeList(rows), summary: buildEventsSummary(rows) };
  }

  /**
   * One event. Past: attended against the baseline, figures (each with its segments) and, for a
   * performance, first times. Today or later: the stored answers only. 404 when it does not exist.
   */
  async getEventStatistics(eventId: string): Promise<EventStatistics> {
    const found = await this.repository.findEvent(eventId);
    if (!found) throw new NotFoundException('Event no trobat');
    const event = { ...found, isPast: found.date < getLocalToday() };
    const [statuses, previousEvents] = await Promise.all([
      this.repository.findEventStatuses(eventId),
      this.repository.findPreviousEventCounts(found, EVENT_BASELINE_EVENTS),
    ]);
    const empty = { facts: [], nodes: [], segments: [], historyFacts: [] };
    if (!event.isPast)
      return buildEventStatistics({
        event,
        statuses,
        previousEvents,
        ...empty,
      });

    const facts = await this.repository.findEventFacts(eventId);
    const placedIds = [
      ...new Set(
        facts
          .filter((f) => f.attendanceStatus === AttendanceStatus.ASSISTIT)
          .map((f) => f.personId),
      ),
    ];
    const [nodes, segments, history] = await Promise.all([
      this.repository.findEventNodes(eventId),
      this.repository.findEventSegments(eventId),
      // First times are for performances only: a rehearsal needs no history.
      event.type === EventType.ACTUACIO
        ? this.repository.findHistoryFacts(placedIds)
        : Promise.resolve([]),
    ]);
    // An event that does not count for statistics is not in the history: add its own facts.
    const historyFacts = [
      ...history.filter((f) => f.eventId !== eventId),
      ...facts,
    ];
    return buildEventStatistics({
      event,
      statuses,
      previousEvents,
      facts,
      nodes,
      segments,
      historyFacts,
    });
  }
}

/** A list served whole, in the usual list envelope: one page holding every row. */
function wholeList<T>(rows: T[]): PaginatedResponse<T> {
  return {
    data: rows,
    meta: { total: rows.length, page: 1, limit: rows.length },
  };
}
