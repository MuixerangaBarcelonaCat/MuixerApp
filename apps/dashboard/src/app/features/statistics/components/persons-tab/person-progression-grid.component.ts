import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import {
  AssignmentArea,
  buildProgression,
  EventType,
  PersonEventRecord,
  ProgressionFigure,
  ProgressionMarker,
} from '@muixer/shared';
import {
  CardComponent,
  EmptyStateComponent,
  TabDef,
  TabsComponent,
} from '@muixer/ui';
import { formatStatisticsDate } from '../statistics-format.util';
import { scopeOf, TOTAL_SCOPE } from '../shared/scope-filters.util';
import { ScopePagerComponent } from '../shared/scope-pager.component';
import {
  eventsInScope,
  gridColumns,
  seasonOf,
  SeasonSpan,
  sortSeasons,
} from './person-scope.util';
import { PositionChipComponent } from './position-chip.component';
import { repeatedOrdinals } from './repeated.util';

/** Directions have their own tab. */
type AreaTabId = Exclude<AssignmentArea, AssignmentArea.DIRECTION> | 'ALL';

const AREA_TABS: TabDef[] = [
  { id: 'ALL', label: 'Tot' },
  { id: AssignmentArea.PINYA, label: 'Pinya' },
  { id: AssignmentArea.TRONC, label: 'Tronc' },
];

const EMPTY_TEXT: Record<AreaTabId, string> = {
  ALL: 'No ha ocupat cap posició en este període.',
  [AssignmentArea.PINYA]: 'No ha ocupat cap posició de pinya en este període.',
  [AssignmentArea.TRONC]: 'No ha ocupat cap posició de tronc en este període.',
};

const TYPE_TEXT: Record<EventType, string> = {
  [EventType.ASSAIG]: 'Assaig',
  [EventType.ACTUACIO]: 'Actuació',
};

/** Same colours as the chronology chart; the shape tells the type without them. */
const TYPE_MARKS: Record<EventType, { glyph: string; class: string }> = {
  [EventType.ASSAIG]: { glyph: '●', class: 'text-primary' },
  [EventType.ACTUACIO]: { glyph: '◆', class: 'text-accent' },
};

const DEBUT_MARK = { glyph: '★', class: 'text-base-content' };

export interface ProgressionSelection {
  eventId: string;
  templateId: string;
  templateName: string;
  segmentId: string;
  instanceId: string;
}

/**
 * «Posicions i progressió»: figure × position over the months of a season (or the seasons, in
 * Total), over one person's tronc and pinya places.
 */
@Component({
  selector: 'app-person-progression-grid',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CardComponent,
    EmptyStateComponent,
    TabsComponent,
    ScopePagerComponent,
    PositionChipComponent,
  ],
  templateUrl: './person-progression-grid.component.html',
  host: { class: 'block' },
})
export class PersonProgressionGridComponent {
  /** The whole history: the grid filters by season itself. */
  readonly events = input.required<PersonEventRecord[]>();
  readonly seasons = input.required<SeasonSpan[]>();
  readonly currentSeasonId = input.required<string | null>();
  readonly markerSelected = output<ProgressionSelection>();

  protected readonly areaTabs = AREA_TABS;
  protected readonly area = signal<AreaTabId>('ALL');
  protected readonly emptyText = computed(() => EMPTY_TEXT[this.area()]);
  /** Null until the user picks one: the default follows the inputs. */
  private readonly chosenScope = signal<string | null>(null);

  protected readonly orderedSeasons = computed(() =>
    sortSeasons(this.seasons()),
  );
  private readonly scope = computed(
    () =>
      this.chosenScope() ??
      seasonOf(this.seasons(), this.currentSeasonId())?.id ??
      TOTAL_SCOPE,
  );
  protected readonly isTotal = computed(() => this.scope() === TOTAL_SCOPE);
  protected readonly pagerValue = computed(() =>
    this.isTotal() ? null : this.scope(),
  );

  private readonly grid = computed(() => {
    const events = eventsInScope(
      this.events(),
      this.seasons(),
      this.scope(),
      'ALL',
    );
    const { columns, columnOf } = gridColumns(
      events,
      this.seasons(),
      this.scope(),
    );
    const progression = buildProgression(
      events,
      columns.map((c) => c.key),
      columnOf,
      this.area(),
    );
    return { columns, ...progression };
  });

  protected readonly columns = computed(() => this.grid().columns);
  protected readonly summary = computed(() => this.grid().summary);

  protected readonly figures = computed(() =>
    this.grid().figures.map((figure) => ({
      templateId: figure.templateId,
      templateName: figure.templateName,
      rows: figure.rows.map((row) => ({
        ...row,
        cells: row.cells.map((markers) => {
          const ordinals = repeatedOrdinals(markers, (m) => m.eventId);
          return {
            count: markers.length,
            debut: markers.some((m) => m.debut),
            markers: markers.map((m, index) =>
              this.toMarker(figure, row.label, m, ordinals[index]),
            ),
          };
        }),
      })),
    })),
  );

  protected setScope(value: string | null): void {
    this.chosenScope.set(scopeOf(value));
  }

  protected setArea(id: string): void {
    this.area.set(id as AreaTabId);
  }

  private toMarker(
    figure: ProgressionFigure,
    position: string,
    marker: ProgressionMarker,
    /** «1 de 2» when the position was held more than once at the event. */
    ordinal: string | null,
  ) {
    const parts = [
      formatStatisticsDate(marker.date),
      TYPE_TEXT[marker.type],
      figure.templateName,
      position,
    ];
    if (ordinal) parts.push(ordinal);
    if (marker.debut) parts.push('estrena');
    const selection: ProgressionSelection = {
      eventId: marker.eventId,
      templateId: figure.templateId,
      templateName: figure.templateName,
      segmentId: marker.segmentId,
      instanceId: marker.instanceId,
    };
    return {
      ...(marker.debut ? DEBUT_MARK : TYPE_MARKS[marker.type]),
      name: parts.join(' · '),
      selection,
    };
  }
}
