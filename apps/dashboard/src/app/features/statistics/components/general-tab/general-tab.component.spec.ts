import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import {
  EventType,
  GeneralPoint,
  GeneralStatistics,
  RankingsResponse,
} from '@muixer/shared';
import { allLucideIconsProvider } from '../../../../../testing/lucide-test-provider';
import { StatisticsApiService } from '../../services/statistics.service';
import { DEFAULT_STATISTICS_FILTERS } from '../statistics-filters.util';
import { GeneralTabComponent } from './general-tab.component';

const point = (
  key: string,
  over: Partial<GeneralPoint> = {},
): GeneralPoint => ({
  key,
  label: key,
  distinctPersons: 81,
  entries: 17,
  exits: 14,
  avgAttendeesRehearsal: 39.4,
  avgAttendeesPerformance: 47,
  adults: 69,
  xicalla: 12,
  responseRate: null,
  genderCounts: { female: 50, male: 25, other: 0, unknown: 6 },
  ...over,
});

const ev = (id: string, date: string, type: EventType, attended: number) => ({
  eventId: id,
  date,
  type,
  attended,
  adults: attended - 2,
  xicalla: 2,
  responded: 50,
  eligible: 80,
});

const SEASONS: GeneralStatistics = {
  granularity: 'SEASON',
  events: [
    ev('e1', '2025-10-01', EventType.ASSAIG, 30),
    ev('e2', '2025-10-08', EventType.ASSAIG, 40),
    ev('e3', '2025-10-15', EventType.ACTUACIO, 50),
  ],
  points: [
    point('2024-25', { entries: 0, exits: 0 }),
    point('2025-26', {
      responseRate: 0.625,
      distinctPersons: 88,
      adults: 74,
      xicalla: 14,
      entries: 22,
      exits: 15,
      avgAttendeesPerformance: null,
    }),
  ],
};

const RANKINGS: RankingsResponse = {
  persons: [
    { personId: 'p1', alias: 'Joan', attended: 40 },
    { personId: 'p2', alias: 'Marta', attended: 35 },
  ],
  figures: {
    ASSAIG: {
      all: [{ templateId: 't1', templateName: 'Pilar de 4', times: 12 }],
      byHeight: {
        3: [{ templateId: 't1', templateName: 'Pilar de 4', times: 12 }],
        4: [],
        5: [],
      },
    },
    ACTUACIO: {
      all: [{ templateId: 't2', templateName: 'Torre de 7', times: 3 }],
      byHeight: {
        3: [],
        4: [{ templateId: 't2', templateName: 'Torre de 7', times: 3 }],
        5: [],
      },
    },
    ALL: {
      all: [
        { templateId: 't1', templateName: 'Pilar de 4', times: 12 },
        { templateId: 't2', templateName: 'Torre de 7', times: 3 },
      ],
      byHeight: {
        3: [{ templateId: 't1', templateName: 'Pilar de 4', times: 12 }],
        4: [{ templateId: 't2', templateName: 'Torre de 7', times: 3 }],
        5: [],
      },
    },
  },
};

const SEASON_LIST = [
  { id: 's1', name: '2024-25' },
  { id: 's2', name: '2025-26' },
];

describe('GeneralTabComponent', () => {
  let overview: ReturnType<typeof vi.fn>;
  let rankings: ReturnType<typeof vi.fn>;

  const setup = async (
    response: Observable<GeneralStatistics>,
    rankingsResponse: Observable<RankingsResponse> = of(RANKINGS),
  ) => {
    overview = vi.fn(() => response);
    rankings = vi.fn(() => rankingsResponse);
    TestBed.configureTestingModule({
      imports: [GeneralTabComponent],
      providers: [
        allLucideIconsProvider,
        { provide: StatisticsApiService, useValue: { overview, rankings } },
      ],
    });
    const fixture = TestBed.createComponent(GeneralTabComponent);
    fixture.componentRef.setInput('filters', DEFAULT_STATISTICS_FILTERS);
    fixture.componentRef.setInput('seasons', SEASON_LIST);
    fixture.componentRef.setInput('currentSeasonId', 's2');
    fixture.detectChanges();
    await settle(fixture);
    return fixture;
  };

  const settle = async (f: ComponentFixture<GeneralTabComponent>) => {
    await f.whenStable();
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
  };

  const el = (f: ComponentFixture<GeneralTabComponent>) =>
    f.nativeElement as HTMLElement;
  const chart = (f: ComponentFixture<GeneralTabComponent>, title: string) =>
    Array.from(
      el(f).querySelectorAll<HTMLElement>('[data-testid="general-chart"]'),
    ).find((c) => c.textContent?.includes(title)) as HTMLElement;
  const barsOf = (card: HTMLElement) =>
    Array.from(card.querySelectorAll<HTMLElement>('[data-testid="chart-bar"]'));
  /** Click an arrow/Total button of a pager inside `root`. */
  const press = async (
    f: ComponentFixture<GeneralTabComponent>,
    root: Element,
    testId: 'scope-prev' | 'scope-next' | 'scope-total',
  ) => {
    root
      .querySelector<HTMLButtonElement>(`[data-testid="${testId}"] button`)!
      .click();
    await settle(f);
  };
  const chartsPager = (f: ComponentFixture<GeneralTabComponent>) =>
    el(f).querySelector('[data-testid="charts-pager"]')!;
  const timelinePager = (f: ComponentFixture<GeneralTabComponent>) =>
    chart(f, 'Assistents per event').querySelector('app-scope-pager')!;

  it('loads the overview and both rankings for the current season, one request feeding charts and timeline', async () => {
    await setup(of(SEASONS));
    expect(overview).toHaveBeenCalledTimes(1);
    expect(overview).toHaveBeenCalledWith({
      ...DEFAULT_STATISTICS_FILTERS,
      seasonId: null,
      allHistory: false,
    });
    expect(rankings).toHaveBeenCalledTimes(2);
  });

  it('puts the timeline before the four charts', async () => {
    const fixture = await setup(of(SEASONS));
    const cards = Array.from(
      el(fixture).querySelectorAll<HTMLElement>(
        '[data-testid="general-chart"]',
      ),
    );
    expect(cards).toHaveLength(5);
    expect(cards[0].textContent).toContain('Assistents per event');
    expect(
      cards
        .slice(1)
        .map((c) => c.querySelector('lib-card')?.getAttribute('title')),
    ).toEqual([
      'Persones diferents que han assistit',
      'Mitjana per assaig i actuació',
      '% de resposta',
      'Gènere',
    ]);
  });

  it('renders the timeline and the four charts', async () => {
    const fixture = await setup(of(SEASONS));
    for (const title of [
      'Persones diferents que han assistit',
      'Mitjana per assaig i actuació',
      '% de resposta',
      'Gènere',
    ]) {
      const card = chart(fixture, title);
      expect(card).toBeTruthy();
      expect(barsOf(card)).toHaveLength(2);
    }
    expect(
      el(fixture).querySelectorAll('[data-testid="timeline-bar"]'),
    ).toHaveLength(3);
  });

  const withGender = (
    genderCounts: GeneralPoint['genderCounts'],
  ): GeneralStatistics => ({
    ...SEASONS,
    points: [point('2025-26', { genderCounts })],
  });
  const values = (bar: HTMLElement) =>
    Array.from(bar.querySelectorAll('[data-testid="chart-value"]')).map((v) =>
      v.textContent?.trim(),
    );

  it('stacks the attending persons by gender with the total on top', async () => {
    const fixture = await setup(of(SEASONS));
    const card = chart(fixture, 'Gènere');
    const bar = barsOf(card)[0];
    expect(barsOf(card)).toHaveLength(2);
    expect(bar.querySelectorAll('[data-segment]')).toHaveLength(3);
    expect(values(bar)).toEqual(['81']);
    for (const label of ['dones', 'homes', 'no informat']) {
      expect(card.textContent).toContain(label);
    }
    expect(card.textContent).not.toContain('altres');
  });

  it('colours the genders apart from the attendance and adults/xicalla tones, women in violet', async () => {
    const fixture = await setup(of(SEASONS));
    const card = chart(fixture, 'Gènere');
    const classes = Array.from(
      barsOf(card)[0].querySelectorAll<HTMLElement>('[data-segment]'),
    ).map((seg) => seg.className);
    expect(classes[0]).toContain('bg-gender-female');
    expect(classes[1]).toContain('bg-info');
    expect(classes.join(' ')).not.toMatch(/bg-(primary|accent|success)/);
    expect(card.innerHTML).not.toMatch(/bg-(primary|accent|success)/);
  });

  it('always draws «no informat», even when nobody has a gender set', async () => {
    const fixture = await setup(
      of(withGender({ female: 0, male: 0, other: 0, unknown: 40 })),
    );
    const card = chart(fixture, 'Gènere');
    expect(barsOf(card)[0].querySelectorAll('[data-segment]')).toHaveLength(1);
    expect(values(barsOf(card)[0])).toEqual(['40']);
    expect(card.textContent).toContain('no informat');
    expect(card.textContent).toContain('fitxa de la persona');
  });

  it('shows the hint from half of «no informat», not under it', async () => {
    const half = await setup(
      of(withGender({ female: 10, male: 10, other: 0, unknown: 20 })),
    );
    expect(chart(half, 'Gènere').textContent).toContain('fitxa de la persona');

    TestBed.resetTestingModule();
    const under = await setup(
      of(withGender({ female: 10, male: 10, other: 0, unknown: 19 })),
    );
    expect(chart(under, 'Gènere').textContent).not.toContain(
      'fitxa de la persona',
    );
  });

  it('stacks by gender per month too', async () => {
    const months: GeneralStatistics = {
      granularity: 'MONTH',
      events: [],
      points: [
        point('oct.', {
          genderCounts: { female: 3, male: 2, other: 1, unknown: 4 },
        }),
        point('nov.'),
        point('des.'),
      ],
    };
    const fixture = await setup(of(months));
    const card = chart(fixture, 'Gènere');
    expect(barsOf(card)).toHaveLength(3);
    expect(barsOf(card)[0].querySelectorAll('[data-segment]')).toHaveLength(4);
    expect(values(barsOf(card)[0])).toEqual(['10']);
  });

  it('has no attendance-percentage view in the gender card', async () => {
    const fixture = await setup(of(SEASONS));
    expect(
      chart(fixture, 'Gènere').querySelectorAll('[role="tab"]'),
    ).toHaveLength(0);
    expect(chart(fixture, 'Gènere').textContent).not.toContain(
      "% d'assistència",
    );
  });

  it('keeps the colours of every bar in the persons and gender charts', async () => {
    const fixture = await setup(of(SEASONS));
    for (const title of ['Persones diferents que han assistit', 'Gènere']) {
      const first = barsOf(chart(fixture, title))[0];
      expect(first.innerHTML).not.toContain('bg-base-content/20"');
      expect(first.querySelector('[data-segment]')!.className).toMatch(
        /bg-(primary|accent|success|gender-female)/,
      );
    }
  });

  it('names adults and xicalla in the aria-label of each persons bar', async () => {
    const fixture = await setup(of(SEASONS));
    const bar = barsOf(
      chart(fixture, 'Persones diferents que han assistit'),
    )[0];
    expect(bar.getAttribute('aria-label')).toContain('adults 69, xicalla 12');
  });

  it('pages the charts alone: previous season requests it, the timeline stays', async () => {
    const fixture = await setup(of(SEASONS));
    const timelineBefore = el(fixture).querySelectorAll(
      '[data-testid="timeline-bar"]',
    ).length;
    await press(fixture, chartsPager(fixture), 'scope-prev');
    expect(overview).toHaveBeenCalledWith({
      ...DEFAULT_STATISTICS_FILTERS,
      seasonId: 's1',
      allHistory: false,
    });
    expect(timelinePager(fixture).textContent).toContain('2025-26');
    expect(
      el(fixture).querySelectorAll('[data-testid="timeline-bar"]').length,
    ).toBe(timelineBefore);
  });

  it('pages the timeline alone: the charts keep their scope', async () => {
    const fixture = await setup(of(SEASONS));
    await press(fixture, timelinePager(fixture), 'scope-prev');
    expect(overview).toHaveBeenCalledWith(
      expect.objectContaining({ seasonId: 's1', allHistory: false }),
    );
    expect(chartsPager(fixture).textContent).toContain('2025-26');
    // charts + timeline now differ: one request each
    expect(overview).toHaveBeenCalledTimes(2);
  });

  it('Total asks for the whole history and the timeline keeps its season', async () => {
    const fixture = await setup(of(SEASONS));
    await press(fixture, chartsPager(fixture), 'scope-total');
    expect(overview).toHaveBeenCalledWith({
      ...DEFAULT_STATISTICS_FILTERS,
      seasonId: null,
      allHistory: true,
    });
    expect(chartsPager(fixture).textContent).toContain('Total');
    expect(timelinePager(fixture).textContent).toContain('2025-26');
    expect(
      el(fixture).querySelectorAll('[data-testid="timeline-bar"]').length,
    ).toBe(3);
  });

  it('a timeline season without events shows an empty state', async () => {
    const fixture = await setup(of({ ...SEASONS, events: [] }));
    expect(chart(fixture, 'Assistents per event').textContent).toContain(
      'No hi ha events en esta temporada.',
    );
  });

  it('a filter change re-seeds both pagers from the page season', async () => {
    const fixture = await setup(of(SEASONS));
    await press(fixture, chartsPager(fixture), 'scope-total');
    fixture.componentRef.setInput('filters', {
      ...DEFAULT_STATISTICS_FILTERS,
      seasonId: 's1',
    });
    await settle(fixture);
    expect(chartsPager(fixture).textContent).toContain('2024-25');
    expect(timelinePager(fixture).textContent).toContain('2024-25');
    expect(overview).toHaveBeenLastCalledWith(
      expect.objectContaining({ seasonId: 's1' }),
    );
  });

  it('stacks adults and xicalla in one chart with the total on top', async () => {
    const fixture = await setup(of(SEASONS));
    const last = barsOf(
      chart(fixture, 'Persones diferents que han assistit'),
    )[1];

    expect(last.querySelectorAll('[data-segment]')).toHaveLength(2);
    expect(last.textContent).toContain('88');
    expect(
      chart(fixture, 'Persones diferents que han assistit').textContent,
    ).toContain('adults');
    expect(
      chart(fixture, 'Persones diferents que han assistit').textContent,
    ).toContain('xicalla');
  });

  it('shows the response rate as a percentage over the whole colla', async () => {
    const fixture = await setup(of(SEASONS));
    const card = chart(fixture, '% de resposta');

    expect(
      card.querySelector('[role="note"]')?.getAttribute('data-tip'),
    ).toContain('tota la colla');
    const values = barsOf(card).map((b) =>
      b.querySelector('[data-testid="chart-value"]')?.textContent?.trim(),
    );
    expect(values).toEqual(['–', '63%']);
  });

  it('compares each event with the mean of the earlier ones of its type', async () => {
    const fixture = await setup(of(SEASONS));
    const tips = Array.from(
      el(fixture).querySelectorAll('[data-testid="timeline-bar"]'),
    ).map((b) => b.getAttribute('title') ?? '');

    expect(tips[0]).toContain('sense mitjana');
    expect(tips[1]).toContain('Mitjana acumulada de la temporada: 30');
    expect(tips[2]).toContain('sense mitjana');
    expect(tips[1]).not.toMatch(/figures/i);
  });

  it('shows entries and exits under the distinct persons, not on the first bar', async () => {
    const fixture = await setup(of(SEASONS));
    const [first, last] = barsOf(
      chart(fixture, 'Persones diferents que han assistit'),
    );

    expect(last.textContent).toContain('88');
    expect(last.textContent).toContain('+22');
    expect(last.textContent).toContain('−15');
    expect(first.textContent).not.toContain('+0');
    expect(el(fixture).textContent).toContain(
      "Creixement net en l'última temporada: +7 persones",
    );
  });

  it('rounds the averages and shows a dash for a type without events', async () => {
    const fixture = await setup(of(SEASONS));
    const last = barsOf(chart(fixture, 'Mitjana per assaig i actuació'))[1];

    const values = Array.from(
      last.querySelectorAll('[data-testid="chart-value"]'),
    ).map((v) => v.textContent?.trim());
    expect(values).toEqual(['39', '–']);
  });

  it('hides a zero entry or exit count', async () => {
    const fixture = await setup(
      of({
        granularity: 'SEASON',
        events: [],
        points: [point('2024-25'), point('2025-26', { entries: 0, exits: 4 })],
      }),
    );
    const last = barsOf(
      chart(fixture, 'Persones diferents que han assistit'),
    )[1];

    expect(last.textContent).not.toContain('+0');
    expect(last.textContent).toContain('−4');
  });

  it('explains entries and exits as «sortides»', async () => {
    const fixture = await setup(of(SEASONS));

    expect(
      chart(fixture, 'Persones diferents que han assistit')
        .querySelector('[role="note"]')
        ?.getAttribute('data-tip'),
    ).toContain('−sortides');
  });

  it('talks about months when the period is one season', async () => {
    const fixture = await setup(
      of({
        granularity: 'MONTH',
        events: [],
        points: [
          point('2025-09', { label: 'set.' }),
          point('2025-10', { label: 'oct.' }),
        ],
      }),
    );

    expect(el(fixture).textContent).toContain("Creixement net en l'últim mes");
    expect(el(fixture).textContent).toContain('set.');
  });

  it('shows the empty state without points', async () => {
    const fixture = await setup(
      of({ granularity: 'MONTH', events: [], points: [] }),
    );

    expect(el(fixture).textContent).toContain(
      'No hi ha assistències en este període.',
    );
    // Only the timeline card is left (with its own empty state).
    expect(
      el(fixture).querySelectorAll('[data-testid="general-chart"]'),
    ).toHaveLength(1);
    expect(
      el(fixture).querySelector('[data-testid="timeline-bar"]'),
    ).toBeNull();
  });

  describe('rankings', () => {
    const card = (f: ComponentFixture<GeneralTabComponent>, title: string) =>
      Array.from(
        el(f).querySelectorAll<HTMLElement>('[data-testid="ranking-card"]'),
      ).find((c) => c.textContent?.includes(title)) as HTMLElement;
    const labels = (c: HTMLElement) =>
      Array.from(c.querySelectorAll('[data-testid="ranking-label"]')).map((n) =>
        n.textContent?.trim(),
      );

    it('lists the persons and the rehearsal figures by default', async () => {
      const fixture = await setup(of(SEASONS));
      expect(labels(card(fixture, 'Persones amb més assistències'))).toEqual([
        'Joan',
        'Marta',
      ]);
      expect(labels(card(fixture, 'Figures més fetes'))).toEqual([
        'Pilar de 4',
      ]);
    });

    it('each card pages on its own and requests only its own rankings', async () => {
      const fixture = await setup(of(SEASONS));
      rankings.mockClear();
      const persons = card(fixture, 'Persones amb més assistències');
      await press(fixture, persons, 'scope-total');
      expect(rankings).toHaveBeenCalledTimes(1);
      expect(rankings).toHaveBeenCalledWith({
        ...DEFAULT_STATISTICS_FILTERS,
        seasonId: null,
        allHistory: true,
      });
      expect(card(fixture, 'Figures més fetes').textContent).toContain(
        '2025-26',
      );
    });

    const tab = (c: HTMLElement, label: string) =>
      Array.from(c.querySelectorAll<HTMLElement>('[role="tab"]')).find(
        (t) => t.textContent?.trim() === label,
      )!;

    it('has two tab rows: type and height, defaulting to Assajos + all heights', async () => {
      const fixture = await setup(of(SEASONS));
      const figures = card(fixture, 'Figures més fetes');
      expect(
        Array.from(figures.querySelectorAll('[role="tab"]')).map((t) =>
          t.textContent?.trim(),
        ),
      ).toEqual([
        'Tots',
        'Assajos',
        'Actuacions',
        'Totes les alçades',
        '3 pisos',
        '4 pisos',
        '5 pisos',
      ]);
      expect(labels(figures)).toEqual(['Pilar de 4']);
    });

    it('any type × height combination shows its own list without a new request', async () => {
      const fixture = await setup(of(SEASONS));
      rankings.mockClear();
      const figures = card(fixture, 'Figures més fetes');
      const pick = async (label: string) => {
        tab(figures, label).click();
        await settle(fixture);
      };

      await pick('Actuacions');
      expect(labels(figures)).toEqual(['Torre de 7']);
      await pick('4 pisos');
      expect(labels(figures)).toEqual(['Torre de 7']);
      await pick('3 pisos');
      expect(figures.textContent).toContain('No hi ha resultats.');
      await pick('Tots');
      expect(labels(figures)).toEqual(['Pilar de 4']);
      await pick('Totes les alçades');
      expect(labels(figures)).toEqual(['Pilar de 4', 'Torre de 7']);
      await pick('Assajos');
      expect(labels(figures)).toEqual(['Pilar de 4']);
      expect(rankings).not.toHaveBeenCalled();
    });

    it('a rankings error shows an alert and keeps the charts', async () => {
      const fixture = await setup(
        of(SEASONS),
        throwError(() => new Error('boom')),
      );
      expect(el(fixture).querySelectorAll('lib-alert').length).toBe(2);
      expect(chart(fixture, '% de resposta')).toBeTruthy();
    });
  });

  it('shows an error when the overview fails', async () => {
    const fixture = await setup(throwError(() => new Error('boom')));

    expect(el(fixture).querySelector('lib-alert')?.textContent).toContain(
      "No s'ha pogut carregar el resum general.",
    );
  });
});
