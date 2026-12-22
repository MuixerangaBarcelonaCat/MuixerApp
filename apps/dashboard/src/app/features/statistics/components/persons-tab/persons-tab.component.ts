import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Info, LucideAngularModule, Search } from 'lucide-angular';
import { Observable } from 'rxjs';
import {
  DEFAULT_STREAK_THRESHOLDS,
  PersonListRow,
  PersonsSummary,
} from '@muixer/shared';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  CheckboxComponent,
  InputComponent,
  TabsComponent,
  ToastService,
} from '@muixer/ui';
import { CollaSettingsService } from '../../../../core/services/colla-settings.service';
import { DataTableComponent } from '../../../../shared/components/data/data-table/data-table.component';
import { PaginationComponent } from '../../../../shared/components/data/pagination/pagination.component';
import { ColumnDef } from '../../../../shared/models/column-def.model';
import { SortChange, SortOrder } from '../../../../shared/models/sort.model';
import { PersonService } from '../../../persons/services/person.service';
import { StatisticsApiService } from '../../services/statistics.service';
import { Season } from '../../../events/models/event.model';
import {
  TYPE_TABS,
  TypeTabId,
  pagerValue,
  scopeFilters,
  scopeOf,
} from '../shared/scope-filters.util';
import { ScopePagerComponent } from '../shared/scope-pager.component';
import { AttendanceDotsComponent } from '../shared/attendance-dots.component';
import { PersonActiveConfirmComponent } from './person-active-confirm.component';
import { PersonDetailPanelComponent } from './person-detail-panel.component';
import { keepLast } from '../shared/keep-last.util';

const DEFAULT_SORT: { field: string; order: SortOrder } = {
  field: 'attended',
  order: 'DESC',
};
const STREAK_SORT: { field: string; order: SortOrder } = {
  field: 'streak',
  order: 'DESC',
};
const SEARCH_DEBOUNCE_MS = 300;

type CellTemplate = TemplateRef<{ $implicit: PersonListRow }>;

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/**
 * «Persones» tab: who has stopped coming (absence streak) and what one person does. No page filters:
 * the list carries its own season and type, which also drive the summary cards.
 */
@Component({
  selector: 'app-statistics-persons-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    LucideAngularModule,
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    CheckboxComponent,
    InputComponent,
    DataTableComponent,
    PaginationComponent,
    PersonDetailPanelComponent,
    PersonActiveConfirmComponent,
    AttendanceDotsComponent,
    ScopePagerComponent,
    TabsComponent,
  ],
  templateUrl: './persons-tab.component.html',
})
export class PersonsTabComponent {
  private readonly api = inject(StatisticsApiService);
  private readonly collaSettings = inject(CollaSettingsService);
  private readonly personService = inject(PersonService);
  private readonly toast = inject(ToastService);

  /** Every season, oldest first, for the pager. */
  readonly seasons = input.required<Season[]>();
  readonly currentSeasonId = input<string | null>(null);

  private readonly aliasCell = viewChild.required<CellTemplate>('aliasCell');
  private readonly recentCell = viewChild.required<CellTemplate>('recentCell');
  private readonly actionsCell =
    viewChild.required<CellTemplate>('actionsCell');

  protected readonly SearchIcon = Search;
  protected readonly InfoIcon = Info;

  protected searchInput = '';
  protected readonly search = signal('');
  protected readonly includeInactive = signal(false);
  protected readonly limit = signal(25);
  protected readonly sort = signal(DEFAULT_SORT);
  protected readonly onlyOverStreak = signal(false);

  protected readonly typeTabs = TYPE_TABS;
  private readonly listScope = signal<string | null>(null);
  protected readonly listType = signal<TypeTabId>('ALL');
  /** With no current season the API falls back to the latest one: the pager shows that, not «Total». */
  protected readonly listPagerValue = computed(() =>
    pagerValue(
      this.listScope(),
      this.currentSeasonId() ?? this.seasons().at(-1)?.id ?? null,
    ),
  );
  protected readonly listFilters = computed(() =>
    scopeFilters(this.listScope(), this.listType()),
  );
  /** Back to the first page whenever the season or the type changes. */
  protected readonly page = linkedSignal({
    source: this.listFilters,
    computation: () => 1,
  });

  protected readonly selectedPersonId = signal<string | null>(null);

  /** Bumped when a person changes. `reload()` would be ignored while a load is in flight. */
  private readonly listVersion = signal(0);

  readonly persons = rxResource({
    params: () => ({
      version: this.listVersion(),
      filters: this.listFilters(),
      query: {
        page: this.page(),
        limit: this.limit(),
        search: this.search(),
        sortBy: this.sort().field,
        sortOrder: this.sort().order,
        includeInactive: this.includeInactive(),
        onlyOverStreak: this.onlyOverStreak(),
      },
    }),
    stream: ({ params }) => this.api.persons(params.filters, params.query),
  });

  private readonly personsResult = keepLast(this.persons);
  protected readonly rows = computed(() => this.personsResult()?.data ?? []);
  protected readonly total = computed(
    () => this.personsResult()?.meta.total ?? 0,
  );
  protected readonly totalPages = computed(() =>
    Math.ceil(this.total() / this.limit()),
  );

  /** «5 assajos o 2 actuacions», from the colla settings. */
  protected readonly thresholdText = computed(() => {
    // An API older than the thresholds setting sends none: the defaults stand in, as the API's do.
    const { rehearsals, performances } =
      this.collaSettings.settings().absenceStreakThresholds ??
      DEFAULT_STREAK_THRESHOLDS;
    return `${plural(rehearsals, 'assaig', 'assajos')} o ${plural(performances, 'actuació', 'actuacions')}`;
  });

  /** Tooltip of «Últimes assistències»: how to read the dots and what the red tint (the streak) means. */
  protected readonly streakHelp = computed(
    () =>
      `Cada punt és un dels últims events: verd, ha vingut; roig, no ha vingut (sense resposta o havia dit «Vaig»); gris, ha avisat que no venia (quadrat = assaig, cercle amb A = actuació). El fons roig marca la ratxa: assajos · actuacions seguits sense venir ni respondre, comptats des de l'últim event, que arriba al llindar de la colla: ${this.thresholdText()} (es canvia a Configuració → Colla). La ratxa no depén del període triat.`,
  );

  /** Distinct persons and gender block of the whole population (not the page). */
  protected readonly summary = linkedSignal<
    PersonsSummary | null,
    PersonsSummary | null
  >({
    source: () =>
      this.persons.hasValue() ? this.persons.value().summary : null,
    // Keeps the last summary while a page, sort or search reloads, so the header does not blink.
    computation: (next, previous) => next ?? previous?.value ?? null,
  });

  /** Most of the persons have no gender reported: say why the split says little. */
  protected readonly mostUnknown = computed(() => {
    const summary = this.summary();
    return (
      !!summary &&
      summary.distinct.total > 0 &&
      summary.gender.unknown * 2 > summary.distinct.total
    );
  });

  protected readonly columns = computed<ColumnDef<PersonListRow>[]>(() => [
    {
      key: 'alias',
      label: 'Persona',
      defaultVisible: true,
      sortField: 'alias',
      primary: true,
      type: 'custom',
      cellTemplate: this.aliasCell(),
      // The text is only read by the card title, which skips the cell template and its «inactiva» tag.
      value: (r) => (r.isActive ? r.alias : `${r.alias} (inactiva)`),
    },
    {
      key: 'attended',
      label: 'Assist.',
      defaultVisible: true,
      sortField: 'attended',
      firstSortOrder: 'DESC',
    },
    {
      key: 'rehearsals',
      label: 'Assaj.',
      defaultVisible: true,
      value: (r) => String(r.attended - r.performancesAttended),
    },
    {
      key: 'performances',
      label: 'Actuac.',
      defaultVisible: true,
      value: (r) => String(r.performancesAttended),
    },
    {
      key: 'recent',
      label: 'Últimes assistències',
      defaultVisible: true,
      sortField: 'streak',
      firstSortOrder: 'DESC',
      type: 'custom',
      cellTemplate: this.recentCell(),
      value: (r) => streakTitle(r),
    },
    {
      key: 'actions',
      label: 'Accions',
      defaultVisible: true,
      type: 'custom',
      cellTemplate: this.actionsCell(),
      value: () => '',
    },
  ]);

  /** The person the open confirmation is about (null = closed). */
  protected readonly confirmRow = signal<PersonListRow | null>(null);
  protected readonly saving = signal(false);

  /** «Marcar inactiva» only past the threshold; «Activar» whenever the person is inactive. */
  protected canToggle(row: PersonListRow): boolean {
    return !row.isActive || row.overThreshold;
  }

  confirmToggle(): void {
    const row = this.confirmRow();
    if (!row) return;
    this.confirmRow.set(null);
    const isActive = !row.isActive;
    this.saving.set(true);
    this.personService.update(row.personId, { isActive }).subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.success(
          isActive ? `${row.alias} és activa.` : `${row.alias} és inactiva.`,
        );
        this.refreshList();
      },
      error: () => {
        this.saving.set(false);
        this.toast.error("No s'ha pogut canviar l'estat de la persona.");
      },
    });
  }

  /** The detail asked for a change: it may answer after the panel is gone, so the list listens itself. */
  protected reloadAfter(change: Observable<void>): void {
    change.subscribe(() => this.refreshList());
  }

  private refreshList(): void {
    this.listVersion.update((v) => v + 1);
  }

  protected readonly streakTitle = streakTitle;

  private searchTimeout: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.searchTimeout));
    // The list can shrink under the current page (someone marked inactive): fall back to the last one.
    effect(() => {
      if (this.persons.isLoading() || !this.persons.hasValue()) return;
      const last = Math.max(
        1,
        Math.ceil(this.persons.value().meta.total / this.limit()),
      );
      if (untracked(this.page) > last) this.page.set(last);
    });
  }

  protected setListScope(value: string | null): void {
    this.listScope.set(scopeOf(value));
  }

  protected setListType(tab: string): void {
    this.listType.set(tab as TypeTabId);
  }

  /** Possible baixes on: worst streak first. Off: the default sort. */
  protected toggleOverStreak(): void {
    const on = !this.onlyOverStreak();
    this.onlyOverStreak.set(on);
    this.sort.set(on ? STREAK_SORT : DEFAULT_SORT);
    this.page.set(1);
  }

  onSearchChange(value: string): void {
    clearTimeout(this.searchTimeout);
    this.searchTimeout = setTimeout(() => {
      this.search.set(value.trim());
      this.page.set(1);
    }, SEARCH_DEBOUNCE_MS);
  }

  onIncludeInactiveChange(value: boolean): void {
    this.includeInactive.set(value);
    this.page.set(1);
  }

  /** Numeric columns cycle DESC → ASC → none (alias ASC → DESC → none); «none» means the default sort. */
  onSortChange(change: SortChange): void {
    const fallback = this.onlyOverStreak() ? STREAK_SORT : DEFAULT_SORT;
    this.sort.set(
      change.order ? { field: change.field, order: change.order } : fallback,
    );
    this.page.set(1);
  }

  onLimitChange(limit: number): void {
    this.limit.set(limit);
    this.page.set(1);
  }
}

/** «Ratxa: 6 assajos i 2 actuacions sense venir» (empty with no streak at all). */
function streakTitle(row: PersonListRow): string {
  const { rehearsals, performances } = row.streak;
  if (rehearsals === 0 && performances === 0) return '';
  return `Ratxa: ${plural(rehearsals, 'assaig', 'assajos')} i ${plural(performances, 'actuació', 'actuacions')} sense venir ni respondre`;
}
