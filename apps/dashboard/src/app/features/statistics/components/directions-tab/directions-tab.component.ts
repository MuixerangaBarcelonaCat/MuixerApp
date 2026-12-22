import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { DirectionKind, EventType } from '@muixer/shared';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  ButtonGroupComponent,
  CardComponent,
  CheckboxComponent,
  DOMAIN_ICONS,
  EmptyStateComponent,
  InputComponent,
  TabDef,
  TabsComponent,
} from '@muixer/ui';
import { Search } from 'lucide-angular';
import { StatisticsApiService } from '../../services/statistics.service';
import { keepLast } from '../shared/keep-last.util';
import {
  pagerValue,
  scopeFilters,
  scopeOf,
} from '../shared/scope-filters.util';
import { ScopePagerComponent } from '../shared/scope-pager.component';
import { formatStatisticsDate } from '../statistics-format.util';
import { DirectionCellModalComponent } from './direction-cell-modal.component';
import {
  DirectionGridCell,
  DirectionGrouping,
  Recency,
  buildDirectionGrid,
} from './direction-grid.util';

/** Xicalla first: it is the direction that carries the most value. */
const KIND_TABS: TabDef[] = [
  { id: 'XICALLA', label: 'Xicalla' },
  { id: 'TRONC', label: 'Figura' },
  { id: 'PINYA', label: 'Pinya' },
];

const GROUPINGS: { value: DirectionGrouping; label: string }[] = [
  { value: 'CHILD', label: 'Per infant' },
  { value: 'FIGURE', label: 'Per figura' },
  { value: 'EVENT', label: 'Per event' },
];

const ROW_HEADERS: Record<DirectionGrouping, string> = {
  CHILD: 'Infant',
  FIGURE: 'Figura',
  EVENT: 'Event',
};

const RECENCY_CLASSES: Record<Recency, string> = {
  recent: 'bg-primary/30',
  mid: 'bg-primary/15',
  old: 'bg-base-200',
};

const TYPE: Record<
  EventType,
  { label: string; variant: 'primary' | 'accent' }
> = {
  [EventType.ASSAIG]: { label: 'Assaig', variant: 'primary' },
  [EventType.ACTUACIO]: { label: 'Actuació', variant: 'accent' },
};

const times = (n: number) => `${n} ${n === 1 ? 'vegada' : 'vegades'}`;

/**
 * «Direccions» tab: who directed what, as a grid of rows (child, figure or event) × directors,
 * so whoever prepares a rehearsal sees who did it last. Carries its own period; the kind, the
 * grouping, the search and the inactive toggle only re-pivot the loaded entries.
 */
@Component({
  selector: 'app-statistics-directions-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    ButtonGroupComponent,
    CardComponent,
    CheckboxComponent,
    DirectionCellModalComponent,
    EmptyStateComponent,
    InputComponent,
    ScopePagerComponent,
    TabsComponent,
  ],
  templateUrl: './directions-tab.component.html',
})
export class DirectionsTabComponent {
  private readonly api = inject(StatisticsApiService);

  /** Every season, oldest first, for the pager. */
  readonly seasons = input.required<{ id: string; name: string }[]>();
  readonly currentSeasonId = input<string | null>(null);

  protected readonly SearchIcon = Search;
  protected readonly emptyIcon = DOMAIN_ICONS.FIGURA;
  protected readonly kindTabs = KIND_TABS;

  private readonly scope = signal<string | null>(null);
  protected readonly pagerValue = computed(() =>
    pagerValue(this.scope(), this.currentSeasonId()),
  );

  protected readonly kind = signal<DirectionKind>('XICALLA');
  private readonly chosenGrouping = signal<DirectionGrouping>('CHILD');
  protected readonly search = signal('');
  protected readonly includeInactive = signal(false);

  /** Only xicalla has children: the other kinds show figures instead. */
  protected readonly grouping = computed<DirectionGrouping>(() =>
    this.kind() !== 'XICALLA' && this.chosenGrouping() === 'CHILD'
      ? 'FIGURE'
      : this.chosenGrouping(),
  );
  protected readonly groupings = computed(() =>
    GROUPINGS.filter((g) => this.kind() === 'XICALLA' || g.value !== 'CHILD'),
  );
  protected readonly rowHeader = computed(() => ROW_HEADERS[this.grouping()]);
  protected readonly isPerEvent = computed(() => this.grouping() === 'EVENT');

  readonly directions = rxResource({
    params: () => this.scope(),
    stream: ({ params }) => this.api.directions(scopeFilters(params, 'ALL')),
  });

  /** Kept while the next period loads, so the pager doesn't blank the grid. */
  protected readonly stats = keepLast(this.directions);

  private readonly grid = computed(() => {
    const stats = this.stats();
    return stats
      ? buildDirectionGrid(stats, {
          kind: this.kind(),
          grouping: this.grouping(),
          includeInactive: this.includeInactive(),
          search: this.search(),
        })
      : { columns: [], rows: [] };
  });

  /** The period has directions of this kind, shown or not by the current view. */
  protected readonly hasDirections = computed(
    () => this.stats()?.entries.some((e) => e.kind === this.kind()) ?? false,
  );

  protected readonly columns = computed(() => this.grid().columns);

  protected readonly rows = computed(() => {
    const perEvent = this.isPerEvent();
    const columns = this.columns();
    return this.grid().rows.map((row) => ({
      key: row.key,
      label: row.label,
      type: row.type ? TYPE[row.type] : null,
      cells: row.cells.map((cell, i) => ({
        personId: columns[i].personId,
        value: cell
          ? this.cellView(row.label, columns[i].alias, cell, perEvent)
          : null,
      })),
    }));
  });

  protected readonly selected = signal<{
    title: string;
    cell: DirectionGridCell;
  } | null>(null);

  protected readonly aliases = computed(
    () =>
      new Map((this.stats()?.persons ?? []).map((p) => [p.personId, p.alias])),
  );

  protected setScope(value: string | null): void {
    this.scope.set(scopeOf(value));
  }

  protected setKind(kind: string): void {
    this.kind.set(kind as DirectionKind);
  }

  protected setGrouping(grouping: DirectionGrouping): void {
    this.chosenGrouping.set(grouping);
  }

  private cellView(
    row: string,
    director: string,
    cell: DirectionGridCell,
    perEvent: boolean,
  ) {
    const date = formatStatisticsDate(cell.lastDate);
    const name = `${row}, ${director}: ${times(cell.count)}`;
    return {
      count: `×${cell.count}`,
      date: perEvent ? null : date,
      name: perEvent ? name : `${name}, l'última el ${date}`,
      class: perEvent ? 'bg-base-200' : RECENCY_CLASSES[cell.recency],
      select: () => this.selected.set({ title: `${row} · ${director}`, cell }),
    };
  }
}
