import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER, Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { DirectionEntry, DirectionStatistics, EventType } from '@muixer/shared';
import { allLucideIconsProvider } from '../../../../../testing/lucide-test-provider';
import { StatisticsApiService } from '../../services/statistics.service';
import { DirectionsTabComponent } from './directions-tab.component';

const entry = (over: Partial<DirectionEntry>): DirectionEntry => ({
  eventId: 'e2',
  date: '2026-12-12',
  type: EventType.ASSAIG,
  instanceId: 'i1',
  templateId: 't1',
  templateName: 'Pinet',
  kind: 'XICALLA',
  directorIds: ['d1'],
  childIds: ['k1'],
  ...over,
});

const STATS: DirectionStatistics = {
  persons: [
    { personId: 'd1', alias: 'Aina', isActive: true },
    { personId: 'd2', alias: 'Pere', isActive: true },
    { personId: 'gone', alias: 'Vell', isActive: false },
    { personId: 'k1', alias: 'Júlia', isActive: true },
    { personId: 'k2', alias: 'Laia', isActive: true },
  ],
  entries: [
    entry({
      eventId: 'e1',
      date: '2026-12-05',
      type: EventType.ACTUACIO,
      instanceId: 'i0',
      directorIds: ['d2'],
      childIds: ['k2'],
    }),
    entry({ instanceId: 'i1' }),
    entry({ instanceId: 'i2' }),
    entry({ instanceId: 'i3' }),
    entry({ instanceId: 'i4', directorIds: ['gone'] }),
    entry({
      instanceId: 'i5',
      kind: 'TRONC',
      templateId: 't2',
      templateName: '3d8',
      childIds: [],
    }),
  ],
};

const SEASONS = [
  { id: 's0', name: '2025-2026' },
  { id: 's1', name: '2026-2027' },
];

describe('DirectionsTabComponent', () => {
  let directions: ReturnType<typeof vi.fn>;

  type Fixture = ComponentFixture<DirectionsTabComponent>;

  const settle = async (fixture: Fixture) => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const setup = async (stats$: Observable<DirectionStatistics> = of(STATS)) => {
    directions = vi.fn(() => stats$);
    TestBed.configureTestingModule({
      imports: [DirectionsTabComponent],
      providers: [
        provideRouter([]),
        allLucideIconsProvider,
        { provide: StatisticsApiService, useValue: { directions } },
      ],
    });
    const fixture = TestBed.createComponent(DirectionsTabComponent);
    fixture.componentRef.setInput('seasons', SEASONS);
    fixture.componentRef.setInput('currentSeasonId', 's1');
    await settle(fixture);
    return fixture;
  };

  const el = (f: Fixture) => f.nativeElement as HTMLElement;
  const text = (node: Element | null | undefined) =>
    node?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const all = (f: Fixture, selector: string) =>
    Array.from(el(f).querySelectorAll<HTMLElement>(selector));
  const rowLabels = (f: Fixture) =>
    all(f, '[data-testid="direction-row"]').map(text);
  const columnLabels = (f: Fixture) =>
    all(f, '[data-testid="direction-column"]').map(text);
  const cells = (f: Fixture) => all(f, '[data-testid="direction-cell"]');
  const button = (f: Fixture, label: string) =>
    all(f, 'button').find((b) => text(b) === label) as HTMLButtonElement;
  const click = async (f: Fixture, label: string) => {
    button(f, label).click();
    await settle(f);
  };

  it('shows the current season, xicalla by child, a column per director', async () => {
    const fixture = await setup();
    expect(directions).toHaveBeenCalledWith(
      expect.objectContaining({ seasonId: null, allHistory: false }),
    );
    expect(rowLabels(fixture)).toEqual(['Júlia', 'Laia']);
    expect(columnLabels(fixture)).toEqual(['Aina', 'Pere']);
    expect(
      el(fixture).querySelector('[data-testid="direction-grid"]'),
    ).not.toBeNull();
  });

  it('puts the count and the date in a cell, with a full accessible name', async () => {
    const fixture = await setup();
    const [julia, laia] = cells(fixture);
    expect(text(julia)).toContain('×3');
    expect(text(julia)).toContain('12/12/2026');
    expect(julia.getAttribute('aria-label')).toBe(
      "Júlia, Aina: 3 vegades, l'última el 12/12/2026",
    );
    expect(laia.getAttribute('aria-label')).toBe(
      "Laia, Pere: 1 vegada, l'última el 05/12/2026",
    );
    expect(text(el(fixture).querySelector('tbody td:nth-child(3)'))).toContain(
      'Cap',
    );
  });

  it('offers the child grouping in xicalla only', async () => {
    const fixture = await setup();
    expect(button(fixture, 'Per infant')).toBeTruthy();

    await click(fixture, 'Figura');

    expect(button(fixture, 'Per infant')).toBeUndefined();
    expect(button(fixture, 'Per figura').getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(rowLabels(fixture)).toEqual(['3d8']);
  });

  it('groups per event with the count alone', async () => {
    const fixture = await setup();
    await click(fixture, 'Per event');

    expect(rowLabels(fixture)[0]).toContain('12/12/2026');
    expect(rowLabels(fixture)[0]).toContain('Assaig');
    expect(text(cells(fixture)[0])).toBe('×3');
    expect(
      el(fixture).querySelector('[data-testid="statistics-directions-search"]'),
    ).toBeNull();
  });

  it('shows inactive directors on request, without asking the API again', async () => {
    const fixture = await setup();
    (
      el(fixture).querySelector(
        '[data-testid="lib-checkbox-native"]',
      ) as HTMLInputElement
    ).click();
    await settle(fixture);

    expect(columnLabels(fixture)).toEqual(['Aina', 'Pere', 'Vell']);
    await click(fixture, 'Figura');
    await click(fixture, 'Per event');
    expect(directions).toHaveBeenCalledTimes(1);
  });

  it('asks the API for another season and for the whole history', async () => {
    const fixture = await setup();
    await click(fixture, 'Total');

    expect(directions).toHaveBeenLastCalledWith(
      expect.objectContaining({ seasonId: null, allHistory: true }),
    );
  });

  it('opens a cell with its figures grouped by event', async () => {
    const fixture = await setup();
    await click(fixture, 'Per event');
    cells(fixture)[0].click();
    await settle(fixture);

    const modal = el(fixture).querySelector('app-direction-cell-modal')!;
    expect(text(modal)).toContain('12/12/2026');
    expect(text(modal)).toContain('Pinet ×3');
    expect(text(modal)).toContain('Júlia');
    expect(modal.querySelector('a')?.getAttribute('href')).toBe(
      '/statistics/events/e2',
    );
  });

  it('does not claim there were no directions when the view only hides them', async () => {
    const fixture = await setup(
      of({ persons: STATS.persons, entries: [entry({ childIds: [] })] }),
    );

    expect(text(el(fixture))).not.toContain('No hi ha direccions');
    expect(text(el(fixture))).toContain(
      'Cap direcció visible en esta vista. Proveu «Mostra inactius» o «Per figura».',
    );
  });

  it('keeps each director with their own child in the modal', async () => {
    const fixture = await setup(
      of({
        persons: STATS.persons,
        entries: [
          entry({ instanceId: 'a' }),
          entry({
            instanceId: 'b',
            directorIds: ['d1', 'd2'],
            childIds: ['k2'],
          }),
        ],
      }),
    );
    await click(fixture, 'Per event');
    cells(fixture)[0].click();
    await settle(fixture);

    const lines = all(fixture, 'app-direction-cell-modal p').map(text);
    expect(lines).toEqual([
      'Pinet ×1: Aina Infants: Júlia',
      'Pinet ×1: Aina, Pere Infants: Laia',
    ]);
  });

  it('says so when nobody directed', async () => {
    const fixture = await setup(of({ persons: [], entries: [] }));
    expect(text(el(fixture))).toContain('No hi ha direccions en este període.');
  });

  it('shows an error when the directions cannot be loaded', async () => {
    const fixture = await setup(throwError(() => new Error('boom')));
    expect(text(el(fixture).querySelector('lib-alert'))).toContain(
      "No s'han pogut carregar les direccions.",
    );
  });

  it('shows a spinner while the first answer loads', async () => {
    directions = vi.fn(() => NEVER);
    TestBed.configureTestingModule({
      imports: [DirectionsTabComponent],
      providers: [
        provideRouter([]),
        allLucideIconsProvider,
        { provide: StatisticsApiService, useValue: { directions } },
      ],
    });
    const fixture = TestBed.createComponent(DirectionsTabComponent);
    fixture.componentRef.setInput('seasons', SEASONS);
    fixture.detectChanges();
    expect(el(fixture).querySelector('[role="status"]')).not.toBeNull();
  });
});
