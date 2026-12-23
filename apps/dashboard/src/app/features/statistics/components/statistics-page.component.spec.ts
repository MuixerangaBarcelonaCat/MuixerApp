import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { allLucideIconsProvider } from '../../../../testing/lucide-test-provider';
import { SeasonService } from '../../events/services/season.service';
import { StatisticsApiService } from '../services/statistics.service';
import { StatisticsPageComponent } from './statistics-page.component';

const CURRENT = {
  id: 'season-current',
  name: 'Temporada 2026-2027',
  startDate: '2026-09-01',
};
const PREVIOUS = {
  id: 'season-previous',
  name: 'Temporada 2025-2026',
  startDate: '2025-09-01',
};

describe('StatisticsPageComponent', () => {
  let harness: RouterTestingHarness;
  let router: Router;
  let persons: ReturnType<typeof vi.fn>;
  let directions: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    persons = vi.fn(() =>
      of({ data: [], meta: { total: 0, page: 1, limit: 25 } }),
    );
    directions = vi.fn(() => of({ persons: [], entries: [] }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'statistics', component: StatisticsPageComponent },
        ]),
        allLucideIconsProvider,
        {
          provide: StatisticsApiService,
          useValue: {
            persons,
            directions,
            personDetail: vi.fn(),
            figures: vi.fn(() =>
              of({
                data: [],
                meta: { total: 0, page: 1, limit: 0 },
                summary: {
                  avgFiguresRehearsal: null,
                  avgFiguresPerformance: null,
                  distinctFigures: 0,
                },
              }),
            ),
            figureDetail: vi.fn(),
            events: vi.fn(() =>
              of({
                data: [],
                meta: { total: 0, page: 1, limit: 0 },
                summary: {
                  events: 0,
                  avgAttended: null,
                  avgLast5Rehearsals: null,
                  avgFigures: null,
                },
              }),
            ),
            overview: vi.fn(() => of({ granularity: 'MONTH', points: [] })),
          },
        },
        {
          provide: SeasonService,
          useValue: {
            getAll: () =>
              of({
                data: [CURRENT, PREVIOUS],
                meta: { total: 2, page: 1, limit: 2 },
              }),
            getCurrent: () => of(CURRENT),
          },
        },
      ],
    });
    harness = await RouterTestingHarness.create();
    router = TestBed.inject(Router);
  });

  const open = async (url = '/statistics') => {
    await harness.navigateByUrl(url);
    await settle();
    return harness.routeNativeElement as HTMLElement;
  };

  const settle = async () => {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  };

  const button = (el: HTMLElement, text: string) =>
    Array.from(el.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === text,
    ) as HTMLButtonElement;

  const tabLabels = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('[role="tab"]')).map((t) =>
      t.textContent?.trim(),
    );

  const activeTabLabel = (el: HTMLElement) =>
    el.querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim();

  const queryParams = () => router.parseUrl(router.url).queryParams;

  it('shows the page title and the five tabs in order', async () => {
    const el = await open();
    expect(el.querySelector('h1')?.textContent).toContain('Estadístiques');
    expect(tabLabels(el)).toEqual([
      'General',
      'Figures',
      'Persones',
      'Events',
      'Direccions',
    ]);
  });

  it('opens the General tab by default', async () => {
    const el = await open();
    expect(activeTabLabel(el)).toBe('General');
    expect(el.querySelector('app-statistics-general-tab')).not.toBeNull();
  });

  it('has no area filter, no xicalla checkbox and no KPI cards', async () => {
    const el = await open();
    expect(el.querySelector('[data-testid="statistics-area"]')).toBeNull();
    expect(el.querySelector('[data-testid="statistics-xicalla"]')).toBeNull();
    expect(el.textContent).not.toContain('Àrea');
    expect(el.textContent).not.toContain('Només xicalla');
    expect(el.querySelector('app-stat-card')).toBeNull();
  });

  it('has no data-quality tab, and a retired tab id falls back to General', async () => {
    const el = await open('/statistics?tab=quality');
    expect(el.textContent).not.toContain('Qualitat de dades');
    expect(el.querySelector('app-statistics-data-quality-tab')).toBeNull();
    expect(activeTabLabel(el)).toBe('General');
  });

  it('has no filter bar in General: every chart carries its own selectors', async () => {
    const el = await open();
    expect(el.querySelector('app-filter-bar')).toBeNull();
  });

  it('has no filter bar in «Events»: every chart carries its own selectors', async () => {
    const el = await open('/statistics?tab=events');
    expect(el.querySelector('app-statistics-events-tab')).not.toBeNull();
    expect(el.querySelector('app-filter-bar')).toBeNull();
  });

  it('has no filter bar in Figures (each chart carries its own) and drops the open figure on a tab switch', async () => {
    const el = await open('/statistics?tab=figures&template=t1');
    expect(el.querySelector('app-filter-bar')).toBeNull();

    const page = harness.routeDebugElement
      ?.componentInstance as StatisticsPageComponent;
    page.selectTab('persons');
    await settle();
    expect(queryParams()).toEqual({ tab: 'persons' });
  });

  it('keeps only the tab in the URL', async () => {
    const el = await open('/statistics?eventType=ASSAIG');
    button(el, 'Direccions').click();
    await settle();
    expect(queryParams()).toEqual({ tab: 'directions' });
    expect(activeTabLabel(el)).toBe('Direccions');

    button(el, 'General').click();
    await settle();
    expect(queryParams()).toEqual({});
  });

  it('has no filter bar on «Persones»', async () => {
    const el = await open('/statistics?tab=persons');
    expect(el.querySelector('app-statistics-persons-tab')).not.toBeNull();
    expect(el.querySelector('app-filter-bar')).toBeNull();
  });

  it('«Persones» ignores the page filters left in the URL', async () => {
    await open('/statistics?tab=persons&tagIds=tag-1&eventType=ASSAIG');
    expect(persons).toHaveBeenLastCalledWith(
      { seasonId: null, allHistory: false, eventType: null, tagIds: [] },
      expect.objectContaining({ page: 1 }),
    );
  });

  it('has no filter bar on «Direccions», which ignores the page filters', async () => {
    const el = await open('/statistics?tab=directions&eventType=ACTUACIO');
    expect(el.querySelector('app-statistics-directions-tab')).not.toBeNull();
    expect(el.querySelector('app-filter-bar')).toBeNull();
    expect(directions).toHaveBeenLastCalledWith(
      expect.objectContaining({ eventType: null, tagIds: [] }),
    );
  });

  it('mounts the figures tab and the events tab', async () => {
    let el = await open('/statistics?tab=figures');
    expect(
      el.querySelector('app-statistics-figures-tab')?.textContent,
    ).toContain("No s'ha fet cap figura en este període.");
    el = await open('/statistics?tab=events');
    expect(
      el.querySelector('app-statistics-events-tab')?.textContent,
    ).toContain('No hi ha cap event en este període.');
  });

  it('ignores an unknown tab id', async () => {
    await open('/statistics?tab=directions');
    const page = harness.routeDebugElement
      ?.componentInstance as StatisticsPageComponent;
    page.selectTab('bogus');
    await settle();
    expect(queryParams()).toEqual({ tab: 'directions' });
  });
});
