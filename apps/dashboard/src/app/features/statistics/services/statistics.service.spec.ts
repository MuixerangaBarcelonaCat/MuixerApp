import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { EventType } from '@muixer/shared';
import { environment } from '../../../../environments/environment';
import { DEFAULT_STATISTICS_FILTERS, StatisticsFilters } from '../components/statistics-filters.util';
import { StatisticsApiService } from './statistics.service';

const api = environment.apiUrl;
const SEASON = '0b7f6a4e-3f0c-4a39-9d36-5a8e2c1b7d10';
const TAG_A = '5d6c7b8a-1111-4a39-9d36-5a8e2c1b7d10';
const TAG_B = '5d6c7b8a-2222-4a39-9d36-5a8e2c1b7d10';

const FULL: StatisticsFilters = {
  seasonId: SEASON,
  allHistory: true,
  eventType: EventType.ASSAIG,
  tagIds: [TAG_A, TAG_B],
};

describe('StatisticsApiService', () => {
  let service: StatisticsApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(StatisticsApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('sends no query params for the default filters', () => {
    service.overview(DEFAULT_STATISTICS_FILTERS).subscribe();
    const req = httpMock.expectOne(`${api}/statistics/overview`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.keys()).toEqual([]);
    req.flush({});
  });

  it('sends tagIds as repeated params next to the other filters', () => {
    service.overview(FULL).subscribe();
    const req = httpMock.expectOne((r) => r.url === `${api}/statistics/overview`);
    expect(req.request.params.getAll('tagIds')).toEqual([TAG_A, TAG_B]);
    expect(req.request.urlWithParams).toContain(`tagIds=${TAG_A}&tagIds=${TAG_B}`);
    expect(req.request.params.get('seasonId')).toBe(SEASON);
    expect(req.request.params.get('eventType')).toBe('ASSAIG');
    expect(req.request.params.get('allHistory')).toBe('true');
    expect(req.request.params.has('area')).toBe(false);
    expect(req.request.params.has('xicalla')).toBe(false);
    req.flush({});
  });

  it('loads the rankings with the page filters', () => {
    service.rankings(FULL).subscribe();
    const req = httpMock.expectOne((r) => r.url === `${api}/statistics/rankings`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('seasonId')).toBe(SEASON);
    expect(req.request.params.getAll('tagIds')).toEqual([TAG_A, TAG_B]);
    req.flush({});
  });

  it('adds paging, search and sort to the persons list', () => {
    service
      .persons(DEFAULT_STATISTICS_FILTERS, {
        page: 2,
        limit: 25,
        search: 'pep',
        sortBy: 'streak',
        sortOrder: 'ASC',
        includeInactive: true,
      })
      .subscribe();
    const req = httpMock.expectOne((r) => r.url === `${api}/statistics/persons`);
    const p = req.request.params;
    expect([p.get('page'), p.get('limit'), p.get('search'), p.get('sortBy'), p.get('sortOrder'), p.get('includeInactive')])
      .toEqual(['2', '25', 'pep', 'streak', 'ASC', 'true']);
    req.flush({ data: [], meta: { total: 0, page: 2, limit: 25 } });
  });

  it('asks for the possible baixes only when the filter is on', () => {
    service.persons(DEFAULT_STATISTICS_FILTERS, { page: 1, limit: 25, onlyOverStreak: true }).subscribe();
    service.persons(DEFAULT_STATISTICS_FILTERS, { page: 2, limit: 25, onlyOverStreak: false }).subscribe();
    const [on, off] = httpMock.match((r) => r.url === `${api}/statistics/persons`);
    expect(on.request.params.get('onlyOverStreak')).toBe('true');
    expect(off.request.params.has('onlyOverStreak')).toBe(false);
    on.flush({ data: [] });
    off.flush({ data: [] });
  });

  it('omits empty optional persons params', () => {
    service.persons(DEFAULT_STATISTICS_FILTERS, { page: 1, limit: 25, search: '', includeInactive: false }).subscribe();
    const req = httpMock.expectOne((r) => r.url === `${api}/statistics/persons`);
    expect(req.request.params.keys().sort()).toEqual(['limit', 'page']);
    req.flush({ data: [], meta: { total: 0, page: 1, limit: 25 } });
  });

  it('hits the detail, figures and directions endpoints', () => {
    service.personDetail('p1').subscribe();
    service.figures(DEFAULT_STATISTICS_FILTERS).subscribe();
    service.figureDetail('t1', DEFAULT_STATISTICS_FILTERS).subscribe();
    service.directions(DEFAULT_STATISTICS_FILTERS).subscribe();
    for (const path of ['persons/p1', 'figures/t1', 'directions']) {
      httpMock.expectOne(`${api}/statistics/${path}`).flush({});
    }
    httpMock.expectOne(`${api}/statistics/figures`).flush({ data: [], meta: { total: 0, page: 1, limit: 0 } });
  });

  it('lists the events of the period with the page filters and the summary', () => {
    let rows: unknown;
    service.events(FULL).subscribe((r) => (rows = r));
    const req = httpMock.expectOne((r) => r.url === `${api}/statistics/events`);
    expect(req.request.params.get('eventType')).toBe('ASSAIG');
    expect(req.request.params.get('allHistory')).toBe('true');
    const summary = { events: 1, avgAttended: 10, avgLast5Rehearsals: 10, avgFigures: 2 };
    req.flush({ data: [{ eventId: 'e1' }], meta: { total: 1, page: 1, limit: 1 }, summary });
    expect(rows).toEqual({ data: [{ eventId: 'e1' }], meta: { total: 1, page: 1, limit: 1 }, summary });
  });

  it('reads the figures list with its summary', () => {
    let response: unknown;
    service.figures(DEFAULT_STATISTICS_FILTERS).subscribe((r) => (response = r));
    const body = {
      data: [{ templateId: 't1' }],
      meta: { total: 1, page: 1, limit: 1 },
      summary: { avgFiguresRehearsal: 2, avgFiguresPerformance: null, distinctFigures: 1 },
    };
    httpMock.expectOne(`${api}/statistics/figures`).flush(body);
    expect(response).toEqual(body);
  });

  it('reads one event with no query params', () => {
    service.eventStatistics('e1').subscribe();
    const req = httpMock.expectOne((r) => r.url === `${api}/statistics/events/e1`);
    expect(req.request.params.keys()).toEqual([]);
    req.flush({});
  });
});
