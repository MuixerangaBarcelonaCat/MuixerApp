import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { EventListRow, EventType } from '@muixer/shared';
import { allLucideIconsProvider } from '../../../../../testing/lucide-test-provider';
import { StatisticsApiService } from '../../services/statistics.service';
import { EventTimelineChartComponent } from '../charts/event-timeline-chart.component';
import { ScopePagerComponent } from '../shared/scope-pager.component';
import { EventsTabComponent } from './events-tab.component';

const ROWS: EventListRow[] = [
  {
    eventId: 'e2',
    eventDate: '2026-12-12',
    eventType: EventType.ASSAIG,
    title: 'Assaig de dijous',
    attended: 38,
    typeAverage: 41.4,
    figures: 4,
  },
  {
    eventId: 'e1',
    eventDate: '2026-11-30',
    eventType: EventType.ACTUACIO,
    title: 'Diada',
    attended: 52,
    typeAverage: null,
    figures: 1,
  },
];

const SUMMARY = {
  events: 2,
  avgAttended: 45,
  avgLast5Rehearsals: 40.5,
  avgFigures: 2.5,
};

describe('EventsTabComponent', () => {
  let events: ReturnType<typeof vi.fn>;

  const setup = async (response: EventListRow[] | Error = ROWS) => {
    events = vi.fn(() =>
      response instanceof Error
        ? throwError(() => response)
        : of({
            data: response,
            meta: { total: response.length, page: 1, limit: response.length },
            summary: SUMMARY,
          }),
    );
    TestBed.configureTestingModule({
      imports: [EventsTabComponent],
      providers: [
        provideRouter([]),
        allLucideIconsProvider,
        { provide: StatisticsApiService, useValue: { events } },
      ],
    });
    const fixture = TestBed.createComponent(EventsTabComponent);
    fixture.componentRef.setInput('seasons', [
      { id: 's0', name: 'Temporada 2025-2026' },
      { id: 's1', name: 'Temporada 2026-2027' },
    ]);
    fixture.componentRef.setInput('currentSeasonId', 's1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  const el = (f: ComponentFixture<EventsTabComponent>) =>
    f.nativeElement as HTMLElement;
  const rows = (f: ComponentFixture<EventsTabComponent>) =>
    Array.from(
      el(f).querySelectorAll<HTMLElement>('[data-testid="statistics-event"]'),
    );

  const filters = (over = {}) => ({
    seasonId: null,
    allHistory: false,
    eventType: null,
    tagIds: [],
    ...over,
  });
  const settle = async (f: ComponentFixture<EventsTabComponent>) => {
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
  };
  const pagers = (f: ComponentFixture<EventsTabComponent>) =>
    f.debugElement
      .queryAll(By.directive(ScopePagerComponent))
      .map((d) => d.componentInstance as ScopePagerComponent);
  const tab = (
    f: ComponentFixture<EventsTabComponent>,
    card: string,
    label: string,
  ) =>
    Array.from(
      el(f).querySelectorAll<HTMLButtonElement>(
        `[data-testid="${card}"] [role="tab"]`,
      ),
    ).find((b) => b.textContent?.trim() === label) as HTMLButtonElement;

  it('loads the current season, of every type, for the chronology and the list', async () => {
    await setup();
    expect(events.mock.calls).toEqual([[filters()], [filters()]]);
  });

  it('gives the chronology and the list their own season and type', async () => {
    const fixture = await setup();
    events.mockClear();
    tab(fixture, 'events-timeline', 'Actuacions').click();
    await settle(fixture);
    expect(events.mock.calls).toEqual([
      [filters({ eventType: EventType.ACTUACIO })],
    ]);

    events.mockClear();
    pagers(fixture)[1].valueChange.emit(null);
    await settle(fixture);
    expect(events.mock.calls).toEqual([[filters({ allHistory: true })]]);

    events.mockClear();
    pagers(fixture)[0].valueChange.emit('s0');
    await settle(fixture);
    expect(events.mock.calls).toEqual([
      [filters({ seasonId: 's0', eventType: EventType.ACTUACIO })],
    ]);
  });

  it('offers Total on the list only, and keeps the selectors on an empty period', async () => {
    const fixture = await setup([]);
    expect(pagers(fixture).map((p) => p.showTotal())).toEqual([false, true]);
    expect(tab(fixture, 'events-list', 'Assajos')).toBeTruthy();
  });

  it('shows each event with attended against the type average and the figures done', async () => {
    const fixture = await setup();
    const [rehearsal, performance] = rows(fixture);
    expect(rehearsal.textContent).toContain('12/12/2026');
    expect(rehearsal.textContent).toContain('Assaig de dijous');
    const cells = (row: HTMLElement) =>
      Array.from(row.querySelectorAll('td')).map((c) =>
        c.textContent?.replace(/\s+/g, ' ').trim(),
      );
    expect(cells(rehearsal)).toEqual([
      '12/12/2026',
      'Assaig',
      'Assaig de dijous',
      '38',
      '41,4 (−3)',
      '4',
    ]);
    expect(cells(performance).slice(3)).toEqual(['52', '—', '1']);
  });

  it('shows the summary numbers in the header', async () => {
    const fixture = await setup();
    const kpi = el(fixture).querySelector('[data-testid="events-kpis"]');
    const text = kpi?.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toContain('Events fets');
    expect(text).toContain('2');
    expect(text).toContain("Mitjana d'assistents");
    expect(text).toContain('45');
    expect(text).toContain('Mitjana dels últims 5 assajos');
    expect(text).toContain('40,5');
    expect(text).toContain('Mitjana de figures per event');
    expect(text).toContain('2,5');
  });

  it('draws the chronology oldest first with the type average and the figures', async () => {
    const fixture = await setup();
    const chart = fixture.debugElement.query(
      By.directive(EventTimelineChartComponent),
    );
    expect(chart).toBeTruthy();
    const points = (
      chart.componentInstance as EventTimelineChartComponent
    ).points();
    expect(points.map((p) => p.eventId)).toEqual(['e1', 'e2']);
    expect(points[1]).toEqual({
      eventId: 'e2',
      date: '2026-12-12',
      type: EventType.ASSAIG,
      attended: 38,
      average: 41.4,
      figures: 4,
    });
    expect(
      el(fixture).querySelector('[data-testid="statistics-event-average"]'),
    ).toBeNull();
  });

  it('opens the event view on click', async () => {
    const fixture = await setup();
    expect(rows(fixture)[0].querySelector('a')?.getAttribute('href')).toBe(
      '/statistics/events/e2',
    );
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    rows(fixture)[0].click();
    expect(navigate).toHaveBeenCalledWith(['/statistics/events', 'e2']);
  });

  it('says so when the period has no events', async () => {
    const fixture = await setup([]);
    expect(el(fixture).textContent).toContain(
      'No hi ha cap event en este període.',
    );
  });

  it('shows an error when the list fails', async () => {
    const fixture = await setup(new Error('500'));
    expect(el(fixture).textContent).toContain(
      "No s'han pogut carregar els events.",
    );
  });
});
