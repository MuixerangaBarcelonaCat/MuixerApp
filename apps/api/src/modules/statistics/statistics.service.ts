import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AttendanceStatus,
  EventType,
  PaginatedResponse,
  PersonListRow,
  PersonsResponse,
  PersonStatisticsDetail,
  DirectionStatistics,
  FigureZone,
  StatisticsFact,
  GeneralBucket,
  GeneralStatistics,
  StreakThresholds,
  EventsResponse,
  EventStatistics,
  buildEventStatistics,
  buildEventsSummary,
  EVENT_BASELINE_EVENTS,
  FigureDetail,
  FiguresResponse,
  FigureRankingGroup,
  RankingsResponse,
  buildFigureRankings,
  buildPersonRanking,
  buildPersonHistory,
  buildPersonList,
  buildAbsenceStreak,
  exceedsStreakThreshold,
  buildPersonsSummary,
  PERSON_RECENT_EVENTS,
  buildDirectionStatistics,
  directionKindOf,
  buildGeneralStatistics,
  buildFigureDetail,
  buildFigureList,
  buildFiguresSummary,
  monthBuckets,
  streakSeverity,
} from '@muixer/shared';
import { CollaSettingsService } from '../colla-settings/colla-settings.service';
import { addDaysToDateOnly, getLocalToday } from '../../common/utils/date.util';
import { StatisticsFilterDto } from './dto/statistics-filter.dto';
import { StatisticsPersonsQueryDto } from './dto/statistics-persons-query.dto';
import { StatisticsPersonSortField } from './constants/statistics-sort.constants';
import {
  StatisticsFactsRepository,
  StatisticsPersonSummary,
  StatisticsRange,
} from './statistics-facts.repository';

const normalize = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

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
   * «Persones» list. Attended and the rate follow the filters; the last attendance, the absence
   * streak and the recent dots are read over the whole history and both types, so they say how
   * the person is doing today. The summary covers everyone who attended in the period: not the
   * search term, not the page. Its `overStreakCount` is the exception: every active,
   * non-provisional person over the threshold, which `onlyOverStreak` turns into the rows.
   */
  async getPersons(query: StatisticsPersonsQueryDto): Promise<PersonsResponse> {
    const range: StatisticsRange = {
      ...(await this.repository.resolveRange(query)),
      includeInactive: query.includeInactive ?? false,
    };
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const [everyone, candidates, settings] = await Promise.all([
      this.repository.findListPersons(range),
      this.repository.findStreakCandidates(),
      this.collaSettings.get(),
    ]);
    const thresholds = settings.absenceStreakThresholds;
    // Possible baixes say how the colla is doing today: no season, type or tag applies.
    const candidateHistory = candidates.length
      ? await this.repository.findStreakAttendances(candidates.map((p) => p.id))
      : [];
    const overIds = new Set(
      buildPersonList({
        persons: candidates,
        attendances: [],
        history: candidateHistory,
        lastAttendedDates: new Map(),
        recent: [],
        thresholds,
      })
        .filter((row) => row.overThreshold)
        .map((row) => row.personId),
    );
    const listed = query.onlyOverStreak
      ? candidates.filter((p) => overIds.has(p.id))
      : everyone;

    // A possible baixa may be outside the season list: its row needs its attendance too.
    const readIds = [...new Set([...everyone, ...listed].map((p) => p.id))];
    const attendances = readIds.length
      ? await this.repository.findAttendances(range, readIds)
      : [];
    const summary = {
      ...buildPersonsSummary(everyone, attendances),
      overStreakCount: overIds.size,
    };
    const needle = query.search ? normalize(query.search.trim()) : '';
    const matched = listed.filter(
      (p) => !needle || normalize(p.alias).includes(needle),
    );

    const sortBy = query.sortBy ?? 'attended';
    const direction = (query.sortOrder ?? 'DESC') === 'ASC' ? 1 : -1;
    // Streak and last date are read for every match only when they decide the order.
    const sortNeedsHistory =
      sortBy === 'streak' || sortBy === 'lastAttendedDate';
    const matchedIds = matched.map((p) => p.id);
    const [sortHistory, sortLastDates] = sortNeedsHistory
      ? await Promise.all([
          this.repository.findStreakAttendances(matchedIds),
          this.repository.findLastAttendanceDates(matchedIds),
        ])
      : [[], new Map<string, string>()];
    const rows = buildPersonList({
      persons: matched,
      attendances,
      history: sortHistory,
      lastAttendedDates: sortLastDates,
      recent: [],
      thresholds,
    });
    const value = sortValue(sortBy, thresholds);
    rows.sort((a, b) => {
      const diff = sortBy === 'alias' ? 0 : compareNullable(value(a), value(b));
      if (diff !== 0) return diff * direction;
      const byAlias = a.alias.localeCompare(b.alias, 'ca', {
        sensitivity: 'base',
      });
      return sortBy === 'alias' ? byAlias * direction : byAlias;
    });

    // Only the page needs the full row: its streak, last date and recent dots.
    const pageRows = rows.slice((page - 1) * limit, page * limit);
    if (pageRows.length === 0)
      return { data: [], meta: { total: rows.length, page, limit }, summary };
    const pageIds = pageRows.map((r) => r.personId);
    const [history, lastAttendedDates, recent] = await Promise.all([
      sortNeedsHistory
        ? Promise.resolve(
            sortHistory.filter((h) => pageIds.includes(h.personId)),
          )
        : this.repository.findStreakAttendances(pageIds),
      sortNeedsHistory
        ? Promise.resolve(sortLastDates)
        : this.repository.findLastAttendanceDates(pageIds),
      this.repository.findRecentAttendances(pageIds, PERSON_RECENT_EVENTS),
    ]);
    const byId = new Map(matched.map((p) => [p.id, p]));
    const data = buildPersonList({
      persons: pageIds.map((id) => byId.get(id)!),
      attendances,
      history,
      lastAttendedDates,
      recent,
      thresholds,
    });

    return { data, meta: { total: rows.length, page, limit }, summary };
  }

  /** Detail panel: the streak and every event of the person, whole history and both types. */
  async getPersonDetail(personId: string): Promise<PersonStatisticsDetail> {
    const person = (await this.repository.findPersonSummaries([personId])).get(
      personId,
    );
    if (!person) throw new NotFoundException('Persona no trobada');
    const range = await this.repository.resolveRange({ allHistory: true });
    const [attendances, facts, streakAttendances, settings] = await Promise.all(
      [
        this.repository.findAttendances(range, [personId]),
        this.repository.findHistoryFacts([personId]),
        this.repository.findStreakAttendances([personId]),
        this.collaSettings.get(),
      ],
    );
    const streak = buildAbsenceStreak(streakAttendances);
    const thresholds = settings.absenceStreakThresholds;

    return {
      personId,
      alias: person.alias,
      isActive: person.isActive,
      streak,
      thresholds,
      overThreshold:
        person.isActive &&
        !person.isProvisional &&
        exceedsStreakThreshold(streak, thresholds),
      events: buildPersonHistory(attendances, facts),
    };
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

  /**
   * «Direccions»: one entry per directed instance and kind, with the top-floor children of the
   * xicalla ones. The period only: event type and tags are ignored.
   */
  async getDirections(
    filter: StatisticsFilterDto,
  ): Promise<DirectionStatistics> {
    const facts = (
      await this.figureFacts({
        seasonId: filter.seasonId,
        allHistory: filter.allHistory,
      })
    ).filter(
      (f) =>
        f.zone === FigureZone.DIRECTION &&
        f.attendanceStatus === AttendanceStatus.ASSISTIT,
    );
    if (facts.length === 0) return { persons: [], entries: [] };

    const children = await this.repository.findTopFloorChildren([
      ...new Set(
        facts
          .filter((f) => directionKindOf(f.positionType) === 'XICALLA')
          .map((f) => f.instanceId),
      ),
    ]);
    const people = await this.repository.findPersonSummaries([
      ...new Set([...facts, ...children].map((x) => x.personId)),
    ]);
    return buildDirectionStatistics(facts, children, people);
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

function sortValue(
  field: StatisticsPersonSortField,
  thresholds: StreakThresholds,
): (row: PersonListRow) => number | string | null {
  switch (field) {
    case 'streak':
      return (row) => streakSeverity(row.streak, thresholds);
    case 'lastAttendedDate':
      return (row) => row.lastAttendedDate;
    case 'attended':
      return (row) => row.attended;
    default:
      return () => null;
  }
}

/** Nulls sort lowest. */
function compareNullable(
  a: number | string | null,
  b: number | string | null,
): number {
  if (a === b) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  return a < b ? -1 : 1;
}
