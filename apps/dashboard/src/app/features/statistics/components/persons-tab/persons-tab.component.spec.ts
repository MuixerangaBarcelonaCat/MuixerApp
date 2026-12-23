import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component, input, output, signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { NEVER, Observable, Subject, of } from 'rxjs';
import { vi } from 'vitest';
import {
  CollaSettings,
  DEFAULT_COLLA_SETTINGS,
  EventType,
  PersonListRow,
  PersonsSummary,
} from '@muixer/shared';
import { ToastService } from '@muixer/ui';
import { allLucideIconsProvider } from '../../../../../testing/lucide-test-provider';
import { CollaSettingsService } from '../../../../core/services/colla-settings.service';
import { DataTableComponent } from '../../../../shared/components/data/data-table/data-table.component';
import { PaginationComponent } from '../../../../shared/components/data/pagination/pagination.component';
import { PersonService } from '../../../persons/services/person.service';
import { StatisticsApiService } from '../../services/statistics.service';
import { StatisticsFilters } from '../statistics-filters.util';
import { PersonActiveConfirmComponent } from './person-active-confirm.component';
import { PersonDetailPanelComponent } from './person-detail-panel.component';
import { SeasonSpan } from './person-scope.util';
import { PersonsTabComponent } from './persons-tab.component';
import { ScopePagerComponent } from '../shared/scope-pager.component';

@Component({
  selector: 'app-statistics-person-detail-panel',
  standalone: true,
  template: '',
})
class PersonDetailPanelStubComponent {
  readonly personId = input.required<string>();
  readonly seasons = input.required<SeasonSpan[]>();
  readonly currentSeasonId = input<string | null>(null);
  readonly activeChanging = output<Observable<void>>();
  readonly back = output<void>();
}

const ROW: PersonListRow = {
  personId: 'p1',
  alias: 'Roger',
  isActive: true,
  attended: 11,
  performancesAttended: 3,
  attendanceRate: null,
  lastAttendedDate: '2026-12-12',
  streak: { rehearsals: 0, performances: 0 },
  overThreshold: false,
  recent: [],
};

const OVER: PersonListRow = {
  personId: 'p2',
  alias: 'Carla',
  isActive: true,
  attended: 4,
  performancesAttended: 0,
  attendanceRate: null,
  lastAttendedDate: '2026-10-28',
  streak: { rehearsals: 6, performances: 2 },
  overThreshold: true,
  recent: [],
};

const INACTIVE: PersonListRow = {
  personId: 'p3',
  alias: 'Sergi',
  isActive: false,
  attended: 2,
  performancesAttended: 1,
  attendanceRate: null,
  lastAttendedDate: null,
  streak: { rehearsals: 3, performances: 1 },
  overThreshold: false,
  recent: [],
};

const SUMMARY: PersonsSummary = {
  distinct: { total: 20, adults: 15, xicalla: 5 },
  gender: { male: 10, female: 6, other: 1, unknown: 3 },
  overStreakCount: 2,
};

const SEASONS = [
  { id: 's1', name: '2025-26', startDate: '2025-09-01', endDate: '2026-08-31' },
  { id: 's2', name: '2026-27', startDate: '2026-09-01', endDate: '2027-08-31' },
];

const DEFAULT_LIST_FILTERS: StatisticsFilters = {
  seasonId: null,
  allHistory: false,
  eventType: null,
  tagIds: [],
};

const page = (
  data: PersonListRow[],
  total = data.length,
  summary: PersonsSummary = SUMMARY,
) => of({ data, meta: { total, page: 1, limit: 25 }, summary });

describe('PersonsTabComponent', () => {
  let persons: ReturnType<typeof vi.fn>;
  let settings: ReturnType<typeof signal<CollaSettings>>;
  let update: ReturnType<typeof vi.fn>;

  const settle = async (fixture: ComponentFixture<PersonsTabComponent>) => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const setup = async (
    data: PersonListRow[] = [ROW, OVER, INACTIVE],
    total = data.length,
    summary: PersonsSummary = SUMMARY,
  ) => {
    persons = vi.fn(() => page(data, total, summary));
    settings = signal<CollaSettings>(DEFAULT_COLLA_SETTINGS);
    update = vi.fn(() => of({}));
    TestBed.configureTestingModule({
      imports: [PersonsTabComponent],
      providers: [
        provideRouter([]),
        allLucideIconsProvider,
        {
          provide: StatisticsApiService,
          useValue: { persons, personDetail: vi.fn(() => of(null)) },
        },
        { provide: CollaSettingsService, useValue: { settings } },
        { provide: PersonService, useValue: { update } },
        {
          provide: ToastService,
          useValue: { success: vi.fn(), error: vi.fn() },
        },
      ],
    });
    // The detail panel has its own spec: keep it out of the list tests.
    TestBed.overrideComponent(PersonsTabComponent, {
      remove: { imports: [PersonDetailPanelComponent] },
      add: { imports: [PersonDetailPanelStubComponent] },
    });
    const fixture = TestBed.createComponent(PersonsTabComponent);
    fixture.componentRef.setInput('seasons', SEASONS);
    fixture.componentRef.setInput('currentSeasonId', 's2');
    await settle(fixture);
    return fixture;
  };

  const el = (fixture: { nativeElement: unknown }) =>
    fixture.nativeElement as HTMLElement;
  const lastQuery = () => persons.mock.calls.at(-1)?.[1];
  const table = (fixture: ComponentFixture<PersonsTabComponent>) =>
    fixture.debugElement.query(By.directive(DataTableComponent))
      .componentInstance as DataTableComponent<PersonListRow>;
  const pagination = (fixture: ComponentFixture<PersonsTabComponent>) =>
    fixture.debugElement.query(By.directive(PaginationComponent))
      .componentInstance as PaginationComponent;
  const panel = (fixture: ComponentFixture<PersonsTabComponent>) =>
    fixture.debugElement.query(By.directive(PersonDetailPanelStubComponent))
      ?.componentInstance as PersonDetailPanelStubComponent | undefined;
  const rowOf = (
    fixture: ComponentFixture<PersonsTabComponent>,
    alias: string,
  ) =>
    Array.from(el(fixture).querySelectorAll('tbody tr')).find((tr) =>
      tr.textContent?.includes(alias),
    ) as HTMLElement;
  const cell = (row: HTMLElement, key: string) =>
    row.querySelector(`td[data-col="${key}"]`) as HTMLElement;

  afterEach(() => vi.useRealTimers());

  it('asks for the first page of 25, sorted by attendances descending, inactive persons hidden', async () => {
    await setup();
    expect(persons).toHaveBeenCalledWith(DEFAULT_LIST_FILTERS, {
      page: 1,
      limit: 25,
      search: '',
      sortBy: 'attended',
      sortOrder: 'DESC',
      includeInactive: false,
      onlyOverStreak: false,
    });
  });

  it('shows the columns: no «Última assist.» nor «Ratxa», one dots column instead', async () => {
    const fixture = await setup();
    const headers = Array.from(
      el(fixture).querySelectorAll('app-data-table th'),
    ).map((th) => th.textContent?.trim());
    expect(headers).toEqual([
      'Persona',
      'Assist.',
      'Assaj.',
      'Actuac.',
      'Últimes assistències',
      'Accions',
    ]);
    expect(
      cell(rowOf(fixture, 'Roger'), 'rehearsals').textContent?.trim(),
    ).toBe('8');
    expect(
      cell(rowOf(fixture, 'Roger'), 'performances').textContent?.trim(),
    ).toBe('3');
  });

  it('draws the recent dots of each row with the shared strip', async () => {
    const recent = [
      {
        eventId: 'e1',
        eventType: EventType.ASSAIG,
        eventDate: '2026-10-05',
        outcome: 'MISSED' as const,
      },
    ];
    const fixture = await setup([{ ...ROW, recent }, OVER]);
    const dots = cell(rowOf(fixture, 'Roger'), 'recent').querySelectorAll(
      '[data-testid="attendance-dot"]',
    );
    expect(dots).toHaveLength(1);
    expect(dots[0].getAttribute('title')).toContain('05/10/2026');
  });

  it('tints the dots red only over the threshold, and says the streak in their tooltip', async () => {
    const fixture = await setup();
    const strip = (alias: string) =>
      cell(rowOf(fixture, alias), 'recent').querySelector(
        '[data-testid="statistics-person-recent"]',
      ) as HTMLElement;
    expect(strip('Carla').classList).toContain('bg-error/10');
    expect(strip('Carla').getAttribute('title')).toContain(
      'Ratxa: 6 assajos i 2 actuacions',
    );
    expect(strip('Carla').querySelector('.sr-only')?.textContent).toContain(
      'Ratxa: 6 assajos i 2 actuacions',
    );
    expect(strip('Sergi').querySelector('.sr-only')).toBeNull();
    expect(strip('Sergi').classList).not.toContain('bg-error/10');
    expect(strip('Roger').getAttribute('title') ?? '').not.toContain('Ratxa');
  });

  it('an inactive row shows an «inactiva» tag and is dimmed', async () => {
    const fixture = await setup();
    const alias = cell(rowOf(fixture, 'Sergi'), 'alias');
    expect(
      alias
        .querySelector('[data-testid="statistics-person-inactive"]')
        ?.textContent?.trim(),
    ).toBe('inactiva');
    expect(
      alias.querySelector('[data-testid="statistics-person-alias"]')?.classList,
    ).toContain('opacity-50');
    expect(
      cell(rowOf(fixture, 'Roger'), 'alias').querySelector(
        '[data-testid="statistics-person-inactive"]',
      ),
    ).toBeNull();
  });

  const header = (fixture: Awaited<ReturnType<typeof setup>>, label: string) =>
    Array.from(el(fixture).querySelectorAll('th')).find((th) =>
      th.textContent?.includes(label),
    );

  it('header «Últimes assistències» sorts the worst streaks first, then the best', async () => {
    const fixture = await setup();
    header(fixture, 'Últimes assistències')?.click();
    await settle(fixture);
    expect(lastQuery()).toMatchObject({
      sortBy: 'streak',
      sortOrder: 'DESC',
      page: 1,
    });
    header(fixture, 'Últimes assistències')?.click();
    await settle(fixture);
    expect(lastQuery()).toMatchObject({ sortBy: 'streak', sortOrder: 'ASC' });
  });

  it('«Persona» sorts ascending first', async () => {
    const fixture = await setup();
    header(fixture, 'Persona')?.click();
    await settle(fixture);
    expect(lastQuery()).toMatchObject({ sortBy: 'alias', sortOrder: 'ASC' });
  });

  it('«Assist.», already the default descending sort, flips to ascending on the first click', async () => {
    const fixture = await setup();
    header(fixture, 'Assist.')?.click();
    await settle(fixture);
    expect(lastQuery()).toMatchObject({ sortBy: 'attended', sortOrder: 'ASC' });
  });

  it('falls back to the default sort when the table clears it', async () => {
    const fixture = await setup();
    table(fixture).sortChange.emit({ field: 'streak', order: undefined });
    await settle(fixture);
    expect(lastQuery()).toMatchObject({
      sortBy: 'attended',
      sortOrder: 'DESC',
    });
  });

  it('«Mostra inactives» asks for inactive persons too and goes back to the first page', async () => {
    const fixture = await setup([ROW], 60);
    pagination(fixture).pageChange.emit(2);
    await settle(fixture);
    const checkbox = el(fixture).querySelector(
      '[data-testid="statistics-persons-inactive"] input[type="checkbox"]',
    ) as HTMLInputElement;
    expect(checkbox.closest('label')?.textContent).toContain(
      'Mostra inactives',
    );
    checkbox.click();
    await settle(fixture);
    expect(lastQuery()).toMatchObject({ includeInactive: true, page: 1 });
  });

  const actionButtons = (row: HTMLElement) =>
    Array.from(
      row.querySelectorAll(
        '[data-testid="statistics-person-actions"] button, [data-testid="statistics-person-actions"] a',
      ),
    ).map((b) => b.textContent?.trim());
  const confirm = (fixture: ComponentFixture<PersonsTabComponent>) =>
    fixture.debugElement.query(By.directive(PersonActiveConfirmComponent))
      .componentInstance as PersonActiveConfirmComponent;

  it('every row has a «Perfil» link; «Marcar inactiva» only past the threshold, «Activar» when inactive', async () => {
    const fixture = await setup();
    expect(actionButtons(rowOf(fixture, 'Roger'))).toEqual(['Perfil']);
    expect(actionButtons(rowOf(fixture, 'Carla'))).toEqual([
      'Perfil',
      'Marcar inactiva',
    ]);
    expect(actionButtons(rowOf(fixture, 'Sergi'))).toEqual([
      'Perfil',
      'Activar',
    ]);
    expect(
      rowOf(fixture, 'Roger').querySelector('a')?.getAttribute('href'),
    ).toBe('/persons/p1');
  });

  it('«Marcar inactiva» asks first; cancelling changes nothing, confirming updates and reloads', async () => {
    const fixture = await setup();
    const toggle = () =>
      rowOf(fixture, 'Carla').querySelector<HTMLElement>(
        '[data-testid="statistics-person-toggle"] button, button[data-testid="statistics-person-toggle"]',
      );
    toggle()?.click();
    await settle(fixture);
    expect(confirm(fixture).open()).toBe(true);
    expect(confirm(fixture).alias()).toBe('Carla');
    expect(confirm(fixture).activate()).toBe(false);
    expect(panel(fixture)).toBeUndefined();

    confirm(fixture).cancelled.emit();
    await settle(fixture);
    expect(update).not.toHaveBeenCalled();

    toggle()?.click();
    await settle(fixture);
    const calls = persons.mock.calls.length;
    confirm(fixture).confirmed.emit();
    await settle(fixture);
    expect(update).toHaveBeenCalledWith('p2', { isActive: false });
    expect(persons.mock.calls.length).toBe(calls + 1);
  });

  it('«Activar» confirms with the activate wording and sets isActive true', async () => {
    const fixture = await setup();
    rowOf(fixture, 'Sergi')
      .querySelector<HTMLElement>(
        '[data-testid="statistics-person-toggle"] button, button[data-testid="statistics-person-toggle"]',
      )
      ?.click();
    await settle(fixture);
    expect(confirm(fixture).activate()).toBe(true);
    confirm(fixture).confirmed.emit();
    await settle(fixture);
    expect(update).toHaveBeenCalledWith('p3', { isActive: true });
  });

  it('the dots help mentions «5 assajos o 2 actuacions» from the settings and where to change them', async () => {
    const fixture = await setup();
    const help = () =>
      el(fixture).querySelector('[data-testid="statistics-streak-help"]');
    expect(help()?.getAttribute('data-tip')).toContain(
      '5 assajos o 2 actuacions',
    );
    expect(help()?.getAttribute('data-tip')).toContain('Configuració → Colla');
    expect(help()?.getAttribute('data-tip')).toContain(
      'no depén del període triat',
    );

    settings.set({
      ...DEFAULT_COLLA_SETTINGS,
      absenceStreakThresholds: { rehearsals: 1, performances: 3 },
    });
    await settle(fixture);
    expect(help()?.getAttribute('data-tip')).toContain(
      '1 assaig o 3 actuacions',
    );
  });

  it('falls back to the default thresholds when the stored settings lack them (older API)', async () => {
    const fixture = await setup();
    const older: Partial<CollaSettings> = { ...DEFAULT_COLLA_SETTINGS };
    delete older.absenceStreakThresholds;
    settings.set(older as CollaSettings);
    await settle(fixture);
    expect(
      el(fixture)
        .querySelector('[data-testid="statistics-streak-help"]')
        ?.getAttribute('data-tip'),
    ).toContain('5 assajos o 2 actuacions');
  });

  const text = (fixture: ComponentFixture<PersonsTabComponent>, id: string) =>
    el(fixture)
      .querySelector(`[data-testid="${id}"]`)
      ?.textContent?.replace(/\s+/g, ' ')
      .trim() ?? '';

  it('the header shows the distinct persons: total, adults and xicalla', async () => {
    const fixture = await setup();
    const distinct = text(fixture, 'statistics-persons-distinct');
    expect(distinct).toContain('20');
    expect(distinct).toContain('15 adults');
    expect(distinct).toContain('5 xicalla');
  });

  it('the gender card is one line of counts, «No informat» included', async () => {
    const fixture = await setup();
    expect(text(fixture, 'statistics-persons-gender')).toContain(
      '10 H · 6 D · 1 altres · 3 n.i.',
    );
    expect(
      el(fixture).querySelector(
        '[data-testid="statistics-gender-unknown-note"]',
      ),
    ).toBeNull();
    expect(el(fixture).textContent).not.toContain("% d'assistència per gènere");
  });

  it('leaves «altres» out when nobody is, and warns when most are «No informat»', async () => {
    const unknown: PersonsSummary = {
      distinct: { total: 4, adults: 4, xicalla: 0 },
      gender: { male: 0, female: 0, other: 0, unknown: 4 },
      overStreakCount: 0,
    };
    const fixture = await setup([ROW], 1, unknown);
    expect(text(fixture, 'statistics-persons-gender')).toContain(
      '0 H · 0 D · 4 n.i.',
    );
    expect(
      el(fixture).querySelector(
        '[data-testid="statistics-gender-unknown-note"]',
      )?.textContent,
    ).toContain('No informat');
  });

  const baixesCard = (fixture: ComponentFixture<PersonsTabComponent>) =>
    el(fixture).querySelector(
      '[data-testid="statistics-persons-baixes-card"]',
    ) as HTMLButtonElement;
  const baixesButton = (fixture: ComponentFixture<PersonsTabComponent>) =>
    el(fixture).querySelector(
      '[data-testid="statistics-persons-baixes-toggle"] button',
    ) as HTMLButtonElement;

  it('counts the possible baixes from the summary, never from the rows', async () => {
    const fixture = await setup([ROW], 1, { ...SUMMARY, overStreakCount: 7 });
    expect(baixesCard(fixture).textContent).toContain('7');
    expect(baixesButton(fixture).textContent?.trim()).toBe(
      'Possibles baixes (7)',
    );
  });

  it.each([
    ['card', baixesCard],
    ['button', baixesButton],
  ])(
    'the baixes %s filters in the API, worst streak first, and a second click restores',
    async (_, target) => {
      const fixture = await setup([OVER], 60);
      pagination(fixture).pageChange.emit(2);
      await settle(fixture);
      expect(target(fixture).getAttribute('aria-pressed')).toBe('false');

      target(fixture).click();
      await settle(fixture);
      expect(lastQuery()).toMatchObject({
        onlyOverStreak: true,
        sortBy: 'streak',
        sortOrder: 'DESC',
        page: 1,
      });
      expect(baixesCard(fixture).getAttribute('aria-pressed')).toBe('true');
      expect(baixesButton(fixture).getAttribute('aria-pressed')).toBe('true');

      target(fixture).click();
      await settle(fixture);
      expect(lastQuery()).toMatchObject({
        onlyOverStreak: false,
        sortBy: 'attended',
        sortOrder: 'DESC',
        page: 1,
      });
    },
  );

  it('while filtering, a cleared sort goes back to the worst streak first', async () => {
    const fixture = await setup();
    baixesButton(fixture).click();
    await settle(fixture);
    table(fixture).sortChange.emit({ field: 'alias', order: undefined });
    await settle(fixture);
    expect(lastQuery()).toMatchObject({ sortBy: 'streak', sortOrder: 'DESC' });
  });

  it('the season pager and the type tabs drive the list, back on the first page', async () => {
    const fixture = await setup([ROW], 60);
    pagination(fixture).pageChange.emit(3);
    await settle(fixture);

    const pager = fixture.debugElement.query(By.directive(ScopePagerComponent))
      .componentInstance as ScopePagerComponent;
    expect(pager.value()).toBe('s2');
    pager.valueChange.emit('s1');
    await settle(fixture);
    expect(persons).toHaveBeenLastCalledWith(
      { ...DEFAULT_LIST_FILTERS, seasonId: 's1' },
      expect.objectContaining({ page: 1 }),
    );

    pager.valueChange.emit(null);
    await settle(fixture);
    expect(persons).toHaveBeenLastCalledWith(
      { ...DEFAULT_LIST_FILTERS, allHistory: true },
      expect.anything(),
    );

    const tab = Array.from(
      el(fixture).querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    ).find((t) => t.textContent?.trim() === 'Actuacions');
    tab?.click();
    await settle(fixture);
    expect(persons).toHaveBeenLastCalledWith(
      {
        ...DEFAULT_LIST_FILTERS,
        allHistory: true,
        eventType: EventType.ACTUACIO,
      },
      expect.anything(),
    );
  });

  it('shows the newest season, not «Total», when the current one cannot be resolved', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('currentSeasonId', null);
    await settle(fixture);
    const pager = fixture.debugElement.query(By.directive(ScopePagerComponent))
      .componentInstance as ScopePagerComponent;
    expect(pager.value()).toBe('s2');
  });

  it('hands the seasons to the detail panel, not the list scope', async () => {
    const fixture = await setup();
    table(fixture).rowClick.emit(ROW);
    await settle(fixture);
    expect(panel(fixture)?.seasons()).toEqual(SEASONS);
    expect(panel(fixture)?.currentSeasonId()).toBe('s2');
  });

  it.each([
    [25, 'a full first page'],
    [0, 'nothing left'],
  ])(
    'goes back to page 1 when page 2 answers empty with %i in total (%s)',
    async (left) => {
      const fixture = await setup([ROW], 26);
      persons.mockImplementation(
        (_: StatisticsFilters, query: { page: number }) =>
          query.page === 2 ? page([], left) : page([ROW], left),
      );
      pagination(fixture).pageChange.emit(2);
      await settle(fixture);
      await settle(fixture);
      expect(lastQuery()).toMatchObject({ page: 1 });
    },
  );

  it('opens the detail of the clicked row in place of the list, and «Persones» brings the list back', async () => {
    const fixture = await setup();
    expect(panel(fixture)).toBeUndefined();

    table(fixture).rowClick.emit(OVER);
    await settle(fixture);
    expect(panel(fixture)?.personId()).toBe('p2');
    expect(
      el(fixture).querySelector('[data-testid="statistics-persons-list"]'),
    ).toBeNull();

    panel(fixture)?.back.emit();
    await settle(fixture);
    expect(panel(fixture)).toBeUndefined();
    expect(
      el(fixture).querySelector('[data-testid="statistics-persons-list"]'),
    ).not.toBeNull();
  });

  it('reloads the list when the detail marks the person active or inactive', async () => {
    const fixture = await setup();
    table(fixture).rowClick.emit(ROW);
    await settle(fixture);
    const calls = persons.mock.calls.length;
    panel(fixture)?.activeChanging.emit(of(undefined));
    await settle(fixture);
    expect(persons.mock.calls.length).toBe(calls + 1);
  });

  it('reloads the list when the change asked in the detail ends after going back to the list', async () => {
    const fixture = await setup();
    table(fixture).rowClick.emit(ROW);
    await settle(fixture);
    const done = new Subject<void>();
    panel(fixture)?.activeChanging.emit(done);
    panel(fixture)?.back.emit();
    await settle(fixture);
    const calls = persons.mock.calls.length;

    done.next();
    done.complete();
    await settle(fixture);
    expect(persons.mock.calls.length).toBe(calls + 1);
  });

  it('asks again after the change even if a list load is still in flight', async () => {
    const fixture = await setup();
    table(fixture).rowClick.emit(ROW);
    await settle(fixture);
    const done = new Subject<void>();
    panel(fixture)?.activeChanging.emit(done);
    panel(fixture)?.back.emit();
    await settle(fixture);

    // A load started before the change is saved, and not answered yet. No whenStable: it would wait for it.
    persons.mockReturnValue(NEVER);
    table(fixture).sortChange.emit({ field: 'alias', order: 'ASC' });
    fixture.detectChanges();
    const calls = persons.mock.calls.length;

    done.next();
    done.complete();
    fixture.detectChanges();
    expect(persons.mock.calls.length).toBe(calls + 1);
  });

  describe('card mode (< lg)', () => {
    const originalMatchMedia = window.matchMedia;

    beforeEach(() => {
      window.matchMedia = vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })) as unknown as typeof window.matchMedia;
    });

    afterEach(() => {
      window.matchMedia = originalMatchMedia;
    });

    it('marks inactive persons in the card title, only them', async () => {
      const fixture = await setup();
      const titles = Array.from(
        el(fixture).querySelectorAll(
          'app-data-table .card .font-semibold.text-base',
        ),
      ).map((t) => t.textContent?.trim());
      expect(titles).toEqual(['Roger', 'Carla', 'Sergi (inactiva)']);
    });
  });

  it('debounces the search 300 ms and goes back to the first page', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const fixture = await setup([ROW], 60);
    pagination(fixture).pageChange.emit(2);
    await settle(fixture);

    const input = el(fixture).querySelector(
      '[data-testid="statistics-persons-search"] input',
    ) as HTMLInputElement;
    input.value = 'Ro';
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(299);
    await settle(fixture);
    expect(lastQuery()).toMatchObject({ search: '' });

    vi.advanceTimersByTime(1);
    await settle(fixture);
    expect(lastQuery()).toMatchObject({ search: 'Ro', page: 1 });
  });

  it('shows the table empty state and no pagination when nobody matches', async () => {
    const fixture = await setup([]);
    expect(el(fixture).textContent).toContain('No hi ha dades per mostrar');
    expect(
      fixture.debugElement.query(By.directive(PaginationComponent)),
    ).toBeNull();
  });
});
