import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  AttendanceStatus,
  DirectedChild,
  EventInstanceNode,
  EventListRow,
  EventPersonStatus,
  EventSegmentInfo,
  EventType,
  FigureZone,
  Gender,
  NOT_REGISTERED_STATUS,
  PreviousEventCount,
  StatisticsAttendance,
  StatisticsFact,
} from '@muixer/shared';
import { addDaysToDateOnly, getLocalToday } from '../../common/utils/date.util';
import { eventDateOnly, personExistedAtEventSql } from '../../common/utils/attendance-status.util';
import { SeasonService } from '../season/season.service';
import { xicallaSql } from '../person/xicalla.sql';
import { StatisticsFilterDto } from './dto/statistics-filter.dto';

/** Inclusive date range ('YYYY-MM-DD') plus the filters every statistics query works with. */
export interface StatisticsRange {
  from: string;
  to: string;
  today: string;
  eventType?: EventType;
  tagIds?: string[];
  /** Keep inactive persons in the population (all-history views). */
  includeInactive?: boolean;
}

export interface StatisticsPopulationRow {
  id: string;
  alias: string;
}

export interface EventResponseRow {
  eventId: string;
  eligible: number;
  responded: number;
}

export interface StatisticsPersonSummary {
  alias: string;
  isActive: boolean;
  /** Never a possible baixa. */
  isProvisional: boolean;
}

/** A person of the «Persones» list, with what its summary groups by. */
export interface StatisticsListPerson extends StatisticsPersonSummary {
  id: string;
  gender: Gender | null;
  /** Derived (`xicallaSql`), never stored. */
  isXicalla: boolean;
}

/** Collects positional parameters so every value reaches Postgres as `$n`, never interpolated. */
class Params {
  readonly values: unknown[] = [];

  add(value: unknown): string {
    this.values.push(value);
    return `$${this.values.length}`;
  }
}

/** Status of a (person, event) pair: the stored answer, else PENDENT if they existed that day. */
const resolvedStatusSql = (personAlias: string, eventAlias: string, attendanceAlias: string) => `
  CASE
    WHEN ${attendanceAlias}.status IS NOT NULL AND ${attendanceAlias}.status <> '${AttendanceStatus.PENDENT}'
      THEN ${attendanceAlias}.status::text
    WHEN ${personExistedAtEventSql(personAlias, `${eventAlias}.date`)} THEN '${AttendanceStatus.PENDENT}'
    ELSE '${NOT_REGISTERED_STATUS}'
  END`;

/** The columns of a {@link StatisticsListPerson}. */
const listPersonColumnsSql = (p: string) => `
  ${p}.id, ${p}.alias, ${p}."isActive" AS "isActive", ${p}."isProvisional" AS "isProvisional",
  ${p}.gender AS gender, (${xicallaSql(p)}) AS "isXicalla"`;

const isEmpty = (range: StatisticsRange) => range.from > range.to;

/** An event as the event view shows it; any event, computable or not. */
export interface StatisticsEvent {
  id: string;
  /** 'YYYY-MM-DD' */
  date: string;
  type: EventType;
  title: string;
}

const TRONC_ZONES = `('${FigureZone.TRONC}', '${FigureZone.BASE}')`;

const PLACE_ZONES = `('${FigureZone.TRONC}', '${FigureZone.BASE}', '${FigureZone.PINYA}')`;

/** ASSISTIT rows per event. */
const ATTENDED_PER_EVENT_SQL = `
  SELECT a."eventId", count(*)::int AS n FROM attendances a
  WHERE a.status = '${AttendanceStatus.ASSISTIT}' GROUP BY a."eventId"`;

/**
 * Raw-SQL reads behind the statistics module. A computable event counts for statistics and is
 * dated before today; every query is scoped to the range and its event type.
 */
@Injectable()
export class StatisticsFactsRepository {
  constructor(
    private readonly dataSource: DataSource,
    private readonly seasonService: SeasonService,
  ) {}

  /**
   * The requested season (404 if unknown) or the current one, cut at yesterday; with `allHistory`,
   * from the first computable event to yesterday (season ignored). With no season (or no computable
   * event) the range is empty (`from > to`) and every query returns nothing.
   */
  async resolveRange(filter: StatisticsFilterDto): Promise<StatisticsRange> {
    const today = getLocalToday();
    const yesterday = addDaysToDateOnly(today, -1);
    const filters = {
      eventType: filter.eventType,
      tagIds: filter.tagIds,
    };
    if (filter.allHistory) {
      const [row] = (await this.dataSource.query(
        `SELECT to_char(min(date), 'YYYY-MM-DD') AS "first" FROM events WHERE "countsForStatistics"`,
      )) as { first: string | null }[];
      return { from: row?.first ?? today, to: yesterday, today, ...filters };
    }
    const season = filter.seasonId
      ? await this.seasonService.findOne(filter.seasonId)
      : await this.seasonService.findCurrentEntity();
    if (!season) return { from: today, to: yesterday, today, ...filters };

    const seasonEnd = eventDateOnly(season.endDate);
    return {
      from: eventDateOnly(season.startDate),
      to: seasonEnd < yesterday ? seasonEnd : yesterday,
      today,
      ...filters,
    };
  }

  /**
   * One row per assignment in a computable event; persons are not filtered by population. Zones
   * are not filtered here: the service picks tronc/pinya or directions where the rules say so.
   */
  async findFacts(range: StatisticsRange, opts: { personIds?: string[] } = {}): Promise<StatisticsFact[]> {
    if (isEmpty(range)) return [];
    const params = new Params();
    const conditions = [this.computableEventSql('e', range, params)];
    if (opts.personIds) conditions.push(`na."personId" = ANY(${params.add(opts.personIds)}::uuid[])`);

    return this.queryFacts(conditions.join(' AND '), params);
  }

  /**
   * Resolved attendance of the population (or `personIds`) at every computable event in range.
   * Events a person did not exist at and never answered (NO_REGISTRAT; a PENDENT row is no answer)
   * are left out.
   */
  async findAttendances(range: StatisticsRange, personIds?: string[]): Promise<StatisticsAttendance[]> {
    if (isEmpty(range)) return [];
    const params = new Params();
    const personCondition = personIds
      ? `p.id = ANY(${params.add(personIds)}::uuid[])`
      : this.populationSql('p', range, params);

    return this.dataSource.query(
      `SELECT p.id AS "personId", e.id AS "eventId", e."eventType" AS "eventType", e.date::text AS "eventDate",
              CASE WHEN a.status IS NULL THEN '${AttendanceStatus.PENDENT}' ELSE a.status::text END AS status
       FROM persons p
       CROSS JOIN events e
       LEFT JOIN attendances a ON a."personId" = p.id AND a."eventId" = e.id
       WHERE ${this.computableEventSql('e', range, params)}
         AND ${personCondition}
         AND (${personExistedAtEventSql('p', 'e.date')}
              OR (a.id IS NOT NULL AND a.status <> '${AttendanceStatus.PENDENT}'))
       ORDER BY p.alias, e.date, e.id`,
      params.values,
    );
  }

  /**
   * Per computable event in range: how many persons could answer (`eligible`) and how many did
   * (`responded`). A response is ANIRE, NO_VAIG, or ASSISTIT with a `respondedAt` (an ASSISTIT from
   * the roll call or the sweep has none: nobody answered). Eligible = persons who existed on the
   * event day and are active, plus inactive ones who took part in that event (any non-PENDENT row),
   * so the rate never exceeds 1 and a person who left does not weigh on later events. Tag filter
   * applies like everywhere else.
   */
  async findEventResponses(range: StatisticsRange): Promise<EventResponseRow[]> {
    if (isEmpty(range)) return [];
    const params = new Params();
    const eligible = ['NOT p."isProvisional"', personExistedAtEventSql('p', 'e.date')];
    if (!range.includeInactive) eligible.push('p."isActive"');
    else eligible.push(`(p."isActive" OR (a.id IS NOT NULL AND a.status <> '${AttendanceStatus.PENDENT}'))`);
    if (range.tagIds?.length) eligible.push(this.taggedSql('p', range.tagIds, params));
    const responded =
      `(a.status IN ('${AttendanceStatus.ANIRE}', '${AttendanceStatus.NO_VAIG}') ` +
      `OR (a.status = '${AttendanceStatus.ASSISTIT}' AND a."respondedAt" IS NOT NULL))`;
    return this.dataSource.query(
      `SELECT e.id AS "eventId",
              count(*)::int AS eligible,
              count(*) FILTER (WHERE ${responded})::int AS responded
       FROM events e
       CROSS JOIN persons p
       LEFT JOIN attendances a ON a."personId" = p.id AND a."eventId" = e.id
       WHERE ${this.computableEventSql('e', range, params)}
         AND ${eligible.join(' AND ')}
       GROUP BY e.id`,
      params.values,
    );
  }

  /** Active persons matching the tag filter with ≥1 computable ASSISTIT or assignment in range. */
  async findPopulation(range: StatisticsRange): Promise<StatisticsPopulationRow[]> {
    if (isEmpty(range)) return [];
    const params = new Params();
    return this.dataSource.query(
      `SELECT p.id, p.alias
       FROM persons p
       WHERE ${this.populationSql('p', range, params)}
       ORDER BY p.alias`,
      params.values,
    );
  }

  /** Gender per person id (null when not reported); unknown ids are absent. */
  async findPersonGenders(personIds: string[]): Promise<Map<string, Gender | null>> {
    if (personIds.length === 0) return new Map();
    const rows: { id: string; gender: Gender | null }[] = await this.dataSource.query(
      `SELECT id, gender FROM persons WHERE id = ANY($1::uuid[])`,
      [personIds],
    );
    return new Map(rows.map((r) => [r.id, r.gender]));
  }

  /** Alias, active and provisional flags per id, active or not; unknown ids are simply absent. */
  async findPersonSummaries(personIds: string[]): Promise<Map<string, StatisticsPersonSummary>> {
    if (personIds.length === 0) return new Map();
    const rows: ({ id: string } & StatisticsPersonSummary)[] = await this.dataSource.query(
      `SELECT id, alias, "isActive", "isProvisional" FROM persons WHERE id = ANY($1::uuid[])`,
      [personIds],
    );
    return new Map(
      rows.map((r) => [r.id, { alias: r.alias, isActive: r.isActive, isProvisional: r.isProvisional }]),
    );
  }

  /**
   * Who the «Persones» list shows: the population (took part in range; inactive persons only with
   * `includeInactive`) plus every active, non-provisional person who already existed at the end
   * of the range, even without taking part — someone who stopped coming is the point of the list.
   */
  async findListPersons(range: StatisticsRange): Promise<StatisticsListPerson[]> {
    if (isEmpty(range)) return [];
    const params = new Params();
    const idle = [
      'p."isActive"',
      'NOT p."isProvisional"',
      personExistedAtEventSql('p', `${params.add(range.to)}::date`),
    ];
    if (range.tagIds?.length) idle.push(this.taggedSql('p', range.tagIds, params));
    return this.dataSource.query(
      `SELECT ${listPersonColumnsSql('p')}
       FROM persons p
       WHERE ${this.populationSql('p', range, params)} OR (${idle.join(' AND ')})
       ORDER BY p.alias`,
      params.values,
    );
  }

  /**
   * Who can be a possible baixa: every active, non-provisional person, whatever the season, type
   * or tags.
   */
  async findStreakCandidates(): Promise<StatisticsListPerson[]> {
    return this.dataSource.query(
      `SELECT ${listPersonColumnsSql('p')}
       FROM persons p
       WHERE p."isActive" AND NOT p."isProvisional"
       ORDER BY p.alias`,
    );
  }

  /**
   * Per person and event type, the computable events from their last answer (any non-PENDENT row)
   * onwards, whole history: exactly the rows `buildAbsenceStreak` needs, not the whole history.
   * Events before the person's sign-up are left out.
   */
  async findStreakAttendances(personIds: string[]): Promise<StatisticsAttendance[]> {
    if (personIds.length === 0) return [];
    const params = new Params();
    const today = params.add(getLocalToday());
    const ids = params.add(personIds);
    // The last answer per (person, type) is computed once: a correlated subquery per row took
    // over a second on ~300 persons × ~100 events.
    return this.dataSource.query(
      `WITH last_answer AS (
         SELECT la."personId", le."eventType", max(le.date) AS date
         FROM attendances la JOIN events le ON le.id = la."eventId"
         WHERE la."personId" = ANY(${ids}::uuid[]) AND la.status <> '${AttendanceStatus.PENDENT}'
           AND le."countsForStatistics" AND le.date < ${today}::date
         GROUP BY la."personId", le."eventType"
       )
       SELECT p.id AS "personId", e.id AS "eventId", e."eventType" AS "eventType", e.date::text AS "eventDate",
              CASE WHEN a.status IS NULL THEN '${AttendanceStatus.PENDENT}' ELSE a.status::text END AS status
       FROM persons p
       CROSS JOIN events e
       LEFT JOIN attendances a ON a."personId" = p.id AND a."eventId" = e.id
       LEFT JOIN last_answer lr ON lr."personId" = p.id AND lr."eventType" = e."eventType"
       WHERE p.id = ANY(${ids}::uuid[])
         AND e."countsForStatistics" AND e.date < ${today}::date
         AND (${personExistedAtEventSql('p', 'e.date')}
              OR (a.id IS NOT NULL AND a.status <> '${AttendanceStatus.PENDENT}'))
         AND e.date >= COALESCE(lr.date, '-infinity'::date)
       ORDER BY p.id, e.date, e.id`,
      params.values,
    );
  }

  /** Person id → date ('YYYY-MM-DD') of their latest computable ASSISTIT, whole history, any type. */
  async findLastAttendanceDates(personIds: string[]): Promise<Map<string, string>> {
    if (personIds.length === 0) return new Map();
    const params = new Params();
    const rows: { personId: string; last: string }[] = await this.dataSource.query(
      `SELECT a."personId" AS "personId", to_char(max(e.date), 'YYYY-MM-DD') AS "last"
       FROM attendances a
       JOIN events e ON e.id = a."eventId"
       WHERE a."personId" = ANY(${params.add(personIds)}::uuid[])
         AND a.status = '${AttendanceStatus.ASSISTIT}'
         AND e."countsForStatistics" AND e.date < ${params.add(getLocalToday())}::date
       GROUP BY a."personId"`,
      params.values,
    );
    return new Map(rows.map((r) => [r.personId, r.last]));
  }

  /**
   * Person id → date ('YYYY-MM-DD') of their first ASSISTIT at a computable event, over the whole
   * history and every event type; inactive persons included.
   */
  async findFirstAttendanceDates(): Promise<Map<string, string>> {
    const params = new Params();
    const rows: { personId: string; first: string }[] = await this.dataSource.query(
      `SELECT a."personId" AS "personId", to_char(min(e.date), 'YYYY-MM-DD') AS "first"
       FROM attendances a
       JOIN events e ON e.id = a."eventId"
       WHERE a.status = '${AttendanceStatus.ASSISTIT}'
         AND e."countsForStatistics" AND e.date < ${params.add(getLocalToday())}::date
       GROUP BY a."personId"`,
      params.values,
    );
    return new Map(rows.map((r) => [r.personId, r.first]));
  }

  /** Persons of the range's population who are xicalla today (`xicallaSql`). */
  async findXicallaPersonIds(range: StatisticsRange): Promise<Set<string>> {
    if (isEmpty(range)) return new Set();
    const params = new Params();
    const rows: { id: string }[] = await this.dataSource.query(
      `SELECT p.id FROM persons p WHERE ${this.populationSql('p', range, params)} AND ${xicallaSql('p')}`,
      params.values,
    );
    return new Set(rows.map((r) => r.id));
  }

  /**
   * Height of each template in tronc floors: highest TRONC/BASE node `z` + 1 (Base is floor 0).
   * Templates without such nodes are absent from the map.
   */
  async findTemplateHeights(templateIds: string[]): Promise<Map<string, number>> {
    if (templateIds.length === 0) return new Map();
    const rows: { templateId: string; height: number }[] = await this.dataSource.query(
      `SELECT "templateId", max(z) + 1 AS height
       FROM figure_nodes
       WHERE "templateId" = ANY($1::uuid[]) AND zone IN ('TRONC', 'BASE')
       GROUP BY "templateId"`,
      [templateIds],
    );
    return new Map(rows.map((r) => [r.templateId, Number(r.height)]));
  }

  /** Seasons ordered by start date, as chart buckets. */
  async findSeasonBuckets(): Promise<{ key: string; label: string; from: string; to: string }[]> {
    return this.dataSource.query(
      `SELECT id AS key, name AS label,
              to_char("startDate", 'YYYY-MM-DD') AS "from", to_char("endDate", 'YYYY-MM-DD') AS "to"
       FROM seasons ORDER BY "startDate" ASC`,
    );
  }

  /**
   * Computable events in range (type filter applied), newest first, with attended, figures (templates
   * with ≥1 attended tronc/pinya placement, as the event view groups them) and the mean attended of the 5 previous computable events
   * of the same type, whole history (null for the first). Tags do not apply: an event is the colla's.
   */
  async findEventsInRange(range: StatisticsRange): Promise<EventListRow[]> {
    if (isEmpty(range)) return [];
    const params = new Params();
    const today = params.add(range.today);
    const to = params.add(range.to);
    const conditions = [`date >= ${params.add(range.from)}::date`];
    if (range.eventType) conditions.push(`"eventType"::text = ${params.add(range.eventType)}`);
    const rows: (Omit<EventListRow, 'typeAverage'> & { typeAverage: string | number | null })[] =
      await this.dataSource.query(
        `WITH counted AS (
           SELECT e.id, e.date, e."eventType", e.title,
                  COALESCE(att.n, 0) AS attended, COALESCE(fig.n, 0) AS figures
           FROM events e
           LEFT JOIN (${ATTENDED_PER_EVENT_SQL}) att ON att."eventId" = e.id
           LEFT JOIN (
             SELECT s."eventId", count(DISTINCT fi."figureTemplateId")::int AS n
             FROM node_assignments na
             JOIN instance_nodes n ON n.id = na."instanceNodeId"
             JOIN figure_instances fi ON fi.id = na."figureInstanceId"
             JOIN event_segments s ON s.id = fi."segmentId"
             JOIN attendances a ON a."personId" = na."personId" AND a."eventId" = s."eventId"
                               AND a.status = '${AttendanceStatus.ASSISTIT}'
             WHERE fi."figureTemplateId" IS NOT NULL AND n.zone IN ${PLACE_ZONES}
             GROUP BY s."eventId"
           ) fig ON fig."eventId" = e.id
           WHERE e."countsForStatistics" AND e.date < ${today}::date AND e.date <= ${to}::date
         ), averaged AS (
           SELECT *, avg(attended) OVER (
             PARTITION BY "eventType" ORDER BY date, id ROWS BETWEEN 5 PRECEDING AND 1 PRECEDING
           ) AS "typeAverage"
           FROM counted
         )
         SELECT id AS "eventId", to_char(date, 'YYYY-MM-DD') AS "eventDate", "eventType", title,
                attended, "typeAverage", figures
         FROM averaged
         WHERE ${conditions.join(' AND ')}
         ORDER BY date DESC, id DESC`,
        params.values,
      );
    // avg() comes back as a numeric string.
    return rows.map((r) => ({ ...r, typeAverage: r.typeAverage === null ? null : Number(r.typeAverage) }));
  }

  /** One event, whatever its date or statistics flag; null when it does not exist. */
  async findEvent(eventId: string): Promise<StatisticsEvent | null> {
    const [row] = (await this.dataSource.query(
      `SELECT id, to_char(date, 'YYYY-MM-DD') AS date, "eventType" AS type, title FROM events WHERE id = $1`,
      [eventId],
    )) as StatisticsEvent[];
    return row ?? null;
  }

  /**
   * Everyone who existed at the event (active or not, as the event's own attendance summary) with
   * their resolved status there; NO_REGISTRAT persons are left out.
   */
  async findEventStatuses(eventId: string): Promise<EventPersonStatus[]> {
    return this.dataSource.query(
      `SELECT * FROM (
         SELECT p.id AS "personId", p.alias, p."isActive" AS "isActive", p."isProvisional" AS "isProvisional",
                ${resolvedStatusSql('p', 'e', 'a')} AS status
         FROM persons p
         JOIN events e ON e.id = $1
         LEFT JOIN attendances a ON a."personId" = p.id AND a."eventId" = e.id
       ) resolved
       WHERE status <> '${NOT_REGISTERED_STATUS}'
       ORDER BY alias`,
      [eventId],
    );
  }

  /** Every assignment of one event, computable or not. */
  async findEventFacts(eventId: string): Promise<StatisticsFact[]> {
    const params = new Params();
    return this.queryFacts(`e.id = ${params.add(eventId)}`, params);
  }

  /** Computable past facts of the persons over the whole history, both types. */
  async findHistoryFacts(personIds: string[]): Promise<StatisticsFact[]> {
    if (personIds.length === 0) return [];
    const params = new Params();
    return this.queryFacts(
      `e."countsForStatistics" AND e.date < ${params.add(getLocalToday())}::date
       AND na."personId" = ANY(${params.add(personIds)}::uuid[])`,
      params,
    );
  }

  /**
   * Tronc, base and pinya nodes of the event's template instances, with the instance setup that
   * hides some of them. Only snapshotted instances have nodes: one with no assignment is not a
   * worked figure anyway.
   */
  async findEventNodes(eventId: string): Promise<EventInstanceNode[]> {
    return this.dataSource.query(
      `SELECT fi.id AS "instanceId", ft.id AS "templateId", ft.name AS "templateName", n.zone,
              n."positionType" AS "positionType", n."renglaPosition" AS "renglaPosition",
              fi."figureMode" AS "figureMode", fi."numberOfCordons" AS "numberOfCordons",
              fi."cordonsObertsEnabled" AS "cordonsObertsEnabled"
       FROM figure_instances fi
       JOIN event_segments s ON s.id = fi."segmentId"
       JOIN figure_templates ft ON ft.id = fi."figureTemplateId"
       JOIN instance_nodes n ON n."figureInstanceId" = fi.id
       WHERE s."eventId" = $1 AND n.zone IN ${PLACE_ZONES}
       ORDER BY s."sortOrder", fi."sortOrder", n."sortOrder"`,
      [eventId],
    );
  }

  /**
   * Segments of the event with their figure instances (template or composition), in order, enough to
   * derive each segment's display name.
   */
  async findEventSegments(eventId: string): Promise<EventSegmentInfo[]> {
    return this.findSegmentsOfEvents([eventId]);
  }

  /** Segments (any order across events) of several events, each with its figure instances. */
  async findSegmentsOfEvents(eventIds: string[]): Promise<EventSegmentInfo[]> {
    if (eventIds.length === 0) return [];
    const rows: {
      segmentId: string;
      name: string | null;
      instanceId: string | null;
      label: string | null;
      figureMode: EventSegmentInfo['instances'][number]['figureMode'];
      templateName: string | null;
    }[] = await this.dataSource.query(
      `SELECT s.id AS "segmentId", s.name, fi.id AS "instanceId", fi.label, fi."figureMode" AS "figureMode",
              ft.name AS "templateName"
       FROM event_segments s
       LEFT JOIN figure_instances fi ON fi."segmentId" = s.id
       LEFT JOIN figure_templates ft ON ft.id = fi."figureTemplateId"
       WHERE s."eventId" = ANY($1::uuid[])
       ORDER BY s."eventId", s."sortOrder", s.id, fi."sortOrder", fi.id`,
      [eventIds],
    );
    const segments = new Map<string, EventSegmentInfo>();
    for (const row of rows) {
      const segment = segments.get(row.segmentId) ?? { segmentId: row.segmentId, name: row.name, instances: [] };
      if (row.instanceId)
        segment.instances.push({
          instanceId: row.instanceId,
          label: row.label,
          figureMode: row.figureMode,
          templateName: row.templateName ?? '?',
        });
      segments.set(row.segmentId, segment);
    }
    return [...segments.values()];
  }

  /**
   * The last `limit` computable past events of each person, both types, oldest first; events
   * before the sign-up are left out unless answered (as `findAttendances`).
   */
  async findRecentAttendances(personIds: string[], limit: number): Promise<StatisticsAttendance[]> {
    if (personIds.length === 0) return [];
    const params = new Params();
    return this.dataSource.query(
      `SELECT "personId", "eventId", "eventType", "eventDate", status FROM (
         SELECT p.id AS "personId", e.id AS "eventId", e."eventType" AS "eventType", e.date::text AS "eventDate",
                CASE WHEN a.status IS NULL THEN '${AttendanceStatus.PENDENT}' ELSE a.status::text END AS status,
                row_number() OVER (PARTITION BY p.id ORDER BY e.date DESC, e.id DESC) AS rn
         FROM persons p
         CROSS JOIN events e
         LEFT JOIN attendances a ON a."personId" = p.id AND a."eventId" = e.id
         WHERE p.id = ANY(${params.add(personIds)}::uuid[])
           AND e."countsForStatistics" AND e.date < ${params.add(getLocalToday())}::date
           AND (${personExistedAtEventSql('p', 'e.date')}
                OR (a.id IS NOT NULL AND a.status <> '${AttendanceStatus.PENDENT}'))
       ) ranked
       WHERE rn <= ${params.add(limit)}
       ORDER BY "personId", "eventDate", "eventId"`,
      params.values,
    );
  }

  /**
   * Attended of the last `limit` computable past events of the event's type before it (date, then
   * id on the same day), newest first.
   */
  async findPreviousEventCounts(
    event: Pick<StatisticsEvent, 'id' | 'date' | 'type'>,
    limit: number,
  ): Promise<PreviousEventCount[]> {
    const params = new Params();
    return this.dataSource.query(
      `SELECT e.id AS "eventId", e."eventType" AS "eventType", to_char(e.date, 'YYYY-MM-DD') AS "eventDate",
              COALESCE(att.n, 0) AS attended
       FROM events e
       LEFT JOIN (${ATTENDED_PER_EVENT_SQL}) att ON att."eventId" = e.id
       WHERE e."countsForStatistics" AND e.date < ${params.add(getLocalToday())}::date
         AND e."eventType"::text = ${params.add(event.type)}
         AND (e.date, e.id) < (${params.add(event.date)}::date, ${params.add(event.id)}::uuid)
       ORDER BY e.date DESC, e.id DESC
       LIMIT ${params.add(limit)}`,
      params.values,
    );
  }

  /**
   * Attended occupants of the top tronc/base floor of each instance. The floor is the highest of
   * the instance's nodes, staffed or not: an empty top node gives nobody, never the floor below.
   */
  async findTopFloorChildren(instanceIds: string[]): Promise<DirectedChild[]> {
    if (instanceIds.length === 0) return [];
    return this.dataSource.query(
      `SELECT DISTINCT na."figureInstanceId" AS "instanceId", na."personId" AS "personId"
       FROM node_assignments na
       JOIN instance_nodes n ON n.id = na."instanceNodeId"
       JOIN event_segments s ON s.id = na."segmentId"
       JOIN attendances a ON a."personId" = na."personId" AND a."eventId" = s."eventId"
         AND a.status = '${AttendanceStatus.ASSISTIT}'
       WHERE na."figureInstanceId" = ANY($1::uuid[]) AND n.zone IN ${TRONC_ZONES}
         AND n.z = (SELECT max(t.z) FROM instance_nodes t
                    WHERE t."figureInstanceId" = na."figureInstanceId" AND t.zone IN ${TRONC_ZONES})`,
      [instanceIds],
    );
  }

  /** Assignment facts matching `where` (aliases: na, n, fi, ft, s, e, p, a). */
  private queryFacts(where: string, params: Params): Promise<StatisticsFact[]> {
    return this.dataSource.query(
      `SELECT na."personId" AS "personId", e.id AS "eventId", e."eventType" AS "eventType",
              e.date::text AS "eventDate", e.title AS "eventTitle", s.id AS "segmentId", fi.id AS "instanceId",
              ft.id AS "templateId", ft.name AS "templateName", n.zone AS zone,
              n."positionType" AS "positionType", n.z AS z, n."isAdHoc" AS "isAdHoc",
              fi."figureMode" AS "figureMode", ${resolvedStatusSql('p', 'e', 'a')} AS "attendanceStatus"
       FROM node_assignments na
       JOIN instance_nodes n ON n.id = na."instanceNodeId"
       JOIN figure_instances fi ON fi.id = na."figureInstanceId"
       LEFT JOIN figure_templates ft ON ft.id = fi."figureTemplateId"
       JOIN event_segments s ON s.id = fi."segmentId"
       JOIN events e ON e.id = s."eventId"
       JOIN persons p ON p.id = na."personId"
       LEFT JOIN attendances a ON a."personId" = p.id AND a."eventId" = e.id
       WHERE ${where}
       ORDER BY e.date, e.id, s."sortOrder", fi."sortOrder", n."sortOrder", na."personId"`,
      params.values,
    );
  }

  /** Computable event in range, filtered by event type. */
  private computableEventSql(eventAlias: string, range: StatisticsRange, params: Params): string {
    const conditions = [
      `${eventAlias}."countsForStatistics"`,
      `${eventAlias}.date < ${params.add(range.today)}::date`,
      `${eventAlias}.date BETWEEN ${params.add(range.from)}::date AND ${params.add(range.to)}::date`,
    ];
    if (range.eventType) conditions.push(`${eventAlias}."eventType"::text = ${params.add(range.eventType)}`);
    return `(${conditions.join(' AND ')})`;
  }

  private populationSql(personAlias: string, range: StatisticsRange, params: Params): string {
    const p = personAlias;
    const conditions = [
      `(EXISTS (
          SELECT 1 FROM attendances pa JOIN events pe ON pe.id = pa."eventId"
          WHERE pa."personId" = ${p}.id AND pa.status = '${AttendanceStatus.ASSISTIT}'
            AND ${this.computableEventSql('pe', range, params)}
        ) OR EXISTS (
          SELECT 1 FROM node_assignments pna JOIN event_segments ps ON ps.id = pna."segmentId"
          JOIN events pe ON pe.id = ps."eventId"
          WHERE pna."personId" = ${p}.id AND ${this.computableEventSql('pe', range, params)}
        ))`,
    ];
    if (!range.includeInactive) conditions.unshift(`${p}."isActive"`);
    if (range.tagIds?.length) conditions.push(this.taggedSql(p, range.tagIds, params));
    return `(${conditions.join(' AND ')})`;
  }

  private taggedSql(personAlias: string, tagIds: string[], params: Params): string {
    return `EXISTS (SELECT 1 FROM person_positions ptag WHERE ptag."personsId" = ${personAlias}.id
                 AND ptag."positionsId" = ANY(${params.add(tagIds)}::uuid[]))`;
  }
}
