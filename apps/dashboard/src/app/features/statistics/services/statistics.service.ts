import { Injectable } from '@angular/core';
import { HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import {
  DirectionStatistics,
  EventsResponse,
  EventStatistics,
  FigureDetail,
  FiguresResponse,
  GeneralStatistics,
  PersonsResponse,
  PersonStatisticsDetail,
  RankingsResponse,
} from '@muixer/shared';
import { ApiService } from '../../../core/services/api.service';
import { SortOrder } from '../../../shared/models/sort.model';
import {
  StatisticsFilters,
  filtersToQueryParams,
} from '../components/statistics-filters.util';

export interface StatisticsPersonsQuery {
  page: number;
  limit: number;
  search?: string;
  sortBy?: string;
  sortOrder?: SortOrder;
  /** Also list inactive persons (those who took part in the period). */
  includeInactive?: boolean;
  /** Only the possible baixes (over the streak threshold), whatever the period. */
  onlyOverStreak?: boolean;
}

/** Read-only client for `/statistics/*` (TECHNICAL/ADMIN). */
@Injectable({ providedIn: 'root' })
export class StatisticsApiService extends ApiService {
  /**
   * General tab: team size per month (one season, with that season's events) or per season
   * (`allHistory`, no events).
   */
  overview(filters: StatisticsFilters): Observable<GeneralStatistics> {
    return this.get<GeneralStatistics>('/statistics/overview', {
      params: filterParams(filters),
    });
  }

  /** General rankings: persons by attendances, most done figures per type and per height. */
  rankings(filters: StatisticsFilters): Observable<RankingsResponse> {
    return this.get<RankingsResponse>('/statistics/rankings', {
      params: filterParams(filters),
    });
  }

  /** «Persones» list: attendances of the period, absence streak, recent dots and the summary. */
  persons(
    filters: StatisticsFilters,
    query: StatisticsPersonsQuery,
  ): Observable<PersonsResponse> {
    let params = filterParams(filters)
      .set('page', query.page)
      .set('limit', query.limit);
    if (query.search) params = params.set('search', query.search);
    if (query.sortBy) params = params.set('sortBy', query.sortBy);
    if (query.sortOrder) params = params.set('sortOrder', query.sortOrder);
    if (query.includeInactive) params = params.set('includeInactive', 'true');
    if (query.onlyOverStreak) params = params.set('onlyOverStreak', 'true');
    return this.get<PersonsResponse>('/statistics/persons', { params });
  }

  /** One person: absence streak and every event of the whole history (no filters). */
  personDetail(personId: string): Observable<PersonStatisticsDetail> {
    return this.get<PersonStatisticsDetail>(`/statistics/persons/${personId}`);
  }

  /** «Figures»: figures done in the period, most times first, plus the figures-per-event summary. */
  figures(filters: StatisticsFilters): Observable<FiguresResponse> {
    return this.get<FiguresResponse>('/statistics/figures', {
      params: filterParams(filters),
    });
  }

  /** One figure: times and its occurrences per event (404 when it was not done in the period). */
  figureDetail(
    templateId: string,
    filters: StatisticsFilters,
  ): Observable<FigureDetail> {
    return this.get<FigureDetail>(`/statistics/figures/${templateId}`, {
      params: filterParams(filters),
    });
  }

  /** «Direccions»: per event (most recent first), who directed what per column. */
  directions(filters: StatisticsFilters): Observable<DirectionStatistics> {
    return this.get<DirectionStatistics>('/statistics/directions', {
      params: filterParams(filters),
    });
  }

  /** «Events»: computable events of the period, newest first, with the summary of that list. */
  events(filters: StatisticsFilters): Observable<EventsResponse> {
    return this.get<EventsResponse>('/statistics/events', {
      params: filterParams(filters),
    });
  }

  /** One event (404 when it does not exist). */
  eventStatistics(eventId: string): Observable<EventStatistics> {
    return this.get<EventStatistics>(`/statistics/events/${eventId}`);
  }
}

/** Same shape as the URL query params: defaults omitted, `tagIds` repeated (`tagIds=a&tagIds=b`). */
function filterParams(filters: StatisticsFilters): HttpParams {
  // `allHistory` is not part of the page URL: only General's «Total» scope sends it to the API.
  const params = filtersToQueryParams(filters);
  if (filters.allHistory) params['allHistory'] = 'true';
  return new HttpParams({ fromObject: params });
}
