import { Component, input, output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { EventListRow, EventType, FigureListRow } from '@muixer/shared';
import { allLucideIconsProvider } from '../../../../../testing/lucide-test-provider';
import { StatisticsApiService } from '../../services/statistics.service';
import { FigureDetailViewComponent } from './figure-detail-view.component';
import { FiguresTabComponent } from './figures-tab.component';

const LIST: FigureListRow[] = [
  {
    templateId: 't1',
    templateName: '3d8',
    timesRehearsal: 14,
    timesPerformance: 6,
    lastDate: '2026-12-05',
    distinctPersons: 31,
  },
  {
    templateId: 't2',
    templateName: 'Pilar de 4',
    timesRehearsal: 1,
    timesPerformance: 0,
    lastDate: '2026-11-12',
    distinctPersons: 1,
  },
];

const response = (data: FigureListRow[]) => ({
  data,
  meta: { total: data.length, page: 1, limit: data.length },
  summary: {
    avgFiguresRehearsal: 4.5,
    avgFiguresPerformance: null,
    distinctFigures: data.length,
  },
});

const EVENTS: EventListRow[] = [
  {
    eventId: 'e2',
    eventDate: '2026-12-05',
    eventType: EventType.ACTUACIO,
    title: 'Actuació',
    attended: 40,
    typeAverage: null,
    figures: 5,
  },
  {
    eventId: 'e1',
    eventDate: '2026-11-20',
    eventType: EventType.ASSAIG,
    title: 'Assaig',
    attended: 30,
    typeAverage: null,
    figures: 3,
  },
];

const SEASONS = [
  { id: 's1', name: '2025-2026' },
  { id: 's2', name: '2026-2027' },
];

@Component({
  selector: 'app-figure-detail-view',
  standalone: true,
  template: '',
})
class DetailStubComponent {
  readonly templateId = input.required<string>();
  readonly seasons = input.required<unknown>();
  readonly currentSeasonId = input<string | null>(null);
  readonly initialScope = input<string | null>(null);
  readonly initialType = input<string>('ALL');
  readonly back = output<void>();
}

describe('FiguresTabComponent', () => {
  let figures: ReturnType<typeof vi.fn>;
  let events: ReturnType<typeof vi.fn>;

  const settle = async (fixture: ComponentFixture<FiguresTabComponent>) => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  let params$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let navigate: ReturnType<typeof vi.fn>;

  const configure = (
    list: FigureListRow[],
    queryParams: Record<string, string>,
    api: object,
  ) => {
    params$ = new BehaviorSubject(convertToParamMap(queryParams));
    // Like the router would: the URL (and so the param map) follows the navigation.
    navigate = vi.fn(
      (
        _commands: unknown[],
        extras: { queryParams: Record<string, string | null> },
      ) => {
        const next = {
          ...Object.fromEntries(
            params$.value.keys.map((k) => [k, params$.value.get(k)!]),
          ),
        };
        for (const [k, v] of Object.entries(extras.queryParams)) {
          if (v === null) delete next[k];
          else next[k] = v;
        }
        params$.next(convertToParamMap(next));
        return Promise.resolve(true);
      },
    );
    TestBed.configureTestingModule({
      imports: [FiguresTabComponent],
      providers: [
        allLucideIconsProvider,
        { provide: StatisticsApiService, useValue: api },
        { provide: ActivatedRoute, useValue: { queryParamMap: params$ } },
        { provide: Router, useValue: { navigate } },
      ],
    });
    TestBed.overrideComponent(FiguresTabComponent, {
      remove: { imports: [FigureDetailViewComponent] },
      add: { imports: [DetailStubComponent] },
    });
  };

  const setup = async (
    list = LIST,
    queryParams: Record<string, string> = {},
  ) => {
    figures = vi.fn(() => of(response(list)));
    events = vi.fn(() =>
      of({
        data: EVENTS,
        meta: { total: 2, page: 1, limit: 2 },
        summary: {},
      }),
    );
    configure(list, queryParams, { figures, events });
    const fixture = TestBed.createComponent(FiguresTabComponent);
    fixture.componentRef.setInput('seasons', SEASONS);
    fixture.componentRef.setInput('currentSeasonId', 's2');
    await settle(fixture);
    return fixture;
  };

  const el = (f: ComponentFixture<FiguresTabComponent>) =>
    f.nativeElement as HTMLElement;
  const figureItems = (f: ComponentFixture<FiguresTabComponent>) =>
    Array.from(
      el(f).querySelectorAll<HTMLButtonElement>(
        '[data-testid="statistics-figure"]',
      ),
    );
  const detail = (f: ComponentFixture<FiguresTabComponent>) =>
    f.debugElement.query(By.directive(DetailStubComponent))
      ?.componentInstance as DetailStubComponent | undefined;

  it('shows the summary cards and the list, without opening any detail', async () => {
    const fixture = await setup();
    const cards = Array.from(
      el(fixture).querySelectorAll(
        '[data-testid="statistics-figures-summary"] lib-card',
      ),
    ).map((c) => c.textContent?.replace(/\s+/g, ' ').trim());
    expect(cards).toHaveLength(3);
    expect(cards[0]).toContain('Figures per assaig');
    expect(cards[0]).toContain('4,5');
    expect(cards[1]).toContain('Figures per actuació');
    expect(cards[1]).toContain('—');
    expect(cards[2]).toContain('Figures diferents');
    expect(cards[2]).toContain('2');
    expect(detail(fixture)).toBeUndefined();
    const items = figureItems(fixture);
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain('3d8');
    expect(items[0].textContent).toContain(
      '14 assajos · 6 actuacions · 31 persones',
    );
    expect(items[1].textContent).toContain(
      '1 assaig · 0 actuacions · 1 persona',
    );
  });

  it('lays the figures out as cards in a grid, not full-width rows', async () => {
    const fixture = await setup();
    const list = figureItems(fixture)[0].closest('ul') as HTMLElement;
    expect(list.classList).toContain('grid');
    expect(list.classList).toContain('sm:grid-cols-2');
  });

  it('shows the figures per event chronology and reloads it with its own season and type', async () => {
    const fixture = await setup();
    expect(events).toHaveBeenLastCalledWith({
      seasonId: null,
      allHistory: false,
      eventType: null,
      tagIds: [],
    });
    expect(
      el(fixture).querySelectorAll('[data-testid="timeline-bar"]'),
    ).toHaveLength(2);
    const tabs = Array.from(
      el(fixture).querySelectorAll<HTMLElement>(
        '[data-testid="figures-timeline"] [role="tab"]',
      ),
    );
    tabs.find((t) => t.textContent?.trim() === 'Actuacions')!.click();
    await settle(fixture);
    expect(events).toHaveBeenLastCalledWith(
      expect.objectContaining({ eventType: EventType.ACTUACIO }),
    );
    // The list is not touched by the chronology filters.
    expect(figures).toHaveBeenCalledTimes(1);
  });

  it('the figures list has its own season and type, and the detail starts with them', async () => {
    const fixture = await setup(LIST, {});
    const card = Array.from(
      el(fixture).querySelectorAll<HTMLElement>('lib-card'),
    ).find((c) => c.textContent?.includes('Figures treballades'))!;
    const tab = Array.from(
      card.querySelectorAll<HTMLElement>('[role="tab"]'),
    ).find((t) => t.textContent?.trim() === 'Assajos')!;
    tab.click();
    await settle(fixture);
    expect(figures).toHaveBeenLastCalledWith(
      expect.objectContaining({ eventType: EventType.ASSAIG }),
    );
    figureItems(fixture)[0].click();
    await settle(fixture);
    expect(detail(fixture)?.initialType()).toBe(EventType.ASSAIG);
  });

  it('clicking a figure opens its detail, and going back returns to the overview', async () => {
    const fixture = await setup();
    figureItems(fixture)[1].click();
    await settle(fixture);
    expect(detail(fixture)?.templateId()).toBe('t2');
    expect(
      el(fixture).querySelector('[data-testid="statistics-figures-search"]'),
    ).toBeNull();
    detail(fixture)!.back.emit();
    await settle(fixture);
    expect(detail(fixture)).toBeUndefined();
    expect(figureItems(fixture)).toHaveLength(2);
  });

  it('keeps the selected figure in the URL: a click sets ?template=, back clears it', async () => {
    const fixture = await setup(LIST, { tab: 'figures' });
    figureItems(fixture)[1].click();
    expect(navigate).toHaveBeenLastCalledWith([], {
      relativeTo: expect.anything(),
      queryParams: { template: 't2' },
      queryParamsHandling: 'merge',
    });
    await settle(fixture);
    detail(fixture)!.back.emit();
    expect(navigate).toHaveBeenLastCalledWith([], {
      relativeTo: expect.anything(),
      queryParams: { template: null },
      queryParamsHandling: 'merge',
    });
  });

  it('follows the URL: the browser back button closes the detail', async () => {
    const fixture = await setup(LIST, { template: 't1' });
    expect(detail(fixture)?.templateId()).toBe('t1');
    params$.next(convertToParamMap({}));
    await settle(fixture);
    expect(detail(fixture)).toBeUndefined();
  });

  it('opens the detail of ?template= straight away, even when it is not in the list', async () => {
    const fixture = await setup(LIST, { template: 'other-season' });
    expect(detail(fixture)?.templateId()).toBe('other-season');
    expect(figureItems(fixture)).toHaveLength(0);
  });

  it('shows an empty state when no figure was done in the period', async () => {
    const fixture = await setup([]);
    expect(figureItems(fixture)).toHaveLength(0);
    expect(el(fixture).textContent).toContain(
      "No s'ha fet cap figura en este període.",
    );
  });

  it('shows an error when the list fails', async () => {
    figures = vi.fn(() => throwError(() => new Error('x')));
    configure([], {}, { figures, events: vi.fn(() => of({ data: [] })) });
    const fixture = TestBed.createComponent(FiguresTabComponent);
    fixture.componentRef.setInput('seasons', SEASONS);
    fixture.componentRef.setInput('currentSeasonId', 's2');
    await settle(fixture);
    expect(el(fixture).textContent).toContain(
      "No s'han pogut carregar les figures.",
    );
  });

  it('the search filters the figure list by name, ignoring case and accents', async () => {
    const fixture = await setup();
    const input = el(fixture).querySelector<HTMLInputElement>(
      '[data-testid="statistics-figures-search"] input',
    )!;
    input.value = 'PILAR';
    input.dispatchEvent(new Event('input'));
    await settle(fixture);
    const names = Array.from(
      el(fixture).querySelectorAll('[data-testid="statistics-figure"] b'),
    ).map((b) => b.textContent?.trim());
    expect(names).toEqual(['Pilar de 4']);

    input.value = 'zzz';
    input.dispatchEvent(new Event('input'));
    await settle(fixture);
    expect(el(fixture).textContent).toContain(
      'Cap figura coincideix amb la cerca.',
    );
  });
});
