import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import {
  EventType,
  FigureFloor,
  FigureFloorGroup,
  FigureOccurrenceInstance,
} from '@muixer/shared';
import { positionTypeColor } from '@muixer/pinyes-render';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  TabsComponent,
  ThemeService,
} from '@muixer/ui';
import { StatisticsApiService } from '../../services/statistics.service';
import { FigurePreviewModalComponent } from '../shared/figure-preview-modal.component';
import {
  FigureLineChartComponent,
  FigureLinePoint,
} from '../charts/figure-line-chart.component';
import { ScopePagerComponent } from '../shared/scope-pager.component';
import {
  TYPE_TABS,
  TypeTabId,
  pagerValue,
  scopeFilters,
  scopeOf,
} from '../shared/scope-filters.util';
import { formatStatisticsDate } from '../statistics-format.util';
import { keepLast } from '../shared/keep-last.util';

const GROUPS: { id: FigureFloorGroup; label: string }[] = [
  { id: 'PINYA', label: 'Pinya' },
  { id: 'TRONC', label: 'Tronc' },
  { id: 'DIRECTION', label: 'Direcció' },
];

const TYPE: Record<
  EventType,
  { label: string; variant: 'primary' | 'accent' }
> = {
  [EventType.ASSAIG]: { label: 'Assaig', variant: 'primary' },
  [EventType.ACTUACIO]: { label: 'Actuació', variant: 'accent' },
};

interface PreviewTarget {
  eventId: string;
  segmentId: string;
  instanceId: string;
}

type Mode = 'light' | 'dark';

/** 'direccio-XICALLA' → the color the canvas gives 'direccio-xicalla'; null off the directions. */
const directionColor = (floor: FigureFloor, mode: Mode) =>
  floor.group === 'DIRECTION'
    ? positionTypeColor(
        `direccio-${floor.key.replace('direccio-', '').toLowerCase()}`,
        mode,
      )
    : null;

const groupsOf = (instance: FigureOccurrenceInstance, mode: Mode) =>
  GROUPS.map((group) => ({
    ...group,
    floors: instance.floors
      .filter((f) => f.group === group.id)
      .map((f) => ({
        key: f.key,
        label: f.label,
        color: directionColor(f, mode),
        persons: f.persons,
      })),
  })).filter((group) => group.floors.length > 0);

/**
 * Detail of one figure: a compact summary, a line chart of the times it was done per event (click
 * a point to pick the event) and, for the picked event, every instance of the figure with who held
 * each floor, grouped as pinya, tronc and direcció. Season and type start as in the list and can
 * be changed here.
 */
@Component({
  selector: 'app-figure-detail-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    FigureLineChartComponent,
    FigurePreviewModalComponent,
    ScopePagerComponent,
    TabsComponent,
  ],
  templateUrl: './figure-detail-view.component.html',
})
export class FigureDetailViewComponent {
  private readonly api = inject(StatisticsApiService);
  private readonly themeMode = inject(ThemeService).mode;

  readonly templateId = input.required<string>();
  /** Every season, oldest first, for the pager. */
  readonly seasons = input.required<{ id: string; name: string }[]>();
  readonly currentSeasonId = input<string | null>(null);
  /** Scope and type the list had: the starting point of this view. */
  readonly initialScope = input<string | null>(null);
  readonly initialType = input<TypeTabId>('ALL');
  readonly back = output<void>();

  protected readonly typeTabs = TYPE_TABS;
  protected readonly scope = linkedSignal(() => this.initialScope());
  protected readonly type = linkedSignal<TypeTabId>(() => this.initialType());
  protected readonly pagerValue = computed(() =>
    pagerValue(this.scope(), this.currentSeasonId()),
  );

  protected setScope(value: string | null): void {
    this.scope.set(scopeOf(value));
  }

  protected readonly detail = rxResource({
    params: () => ({
      templateId: this.templateId(),
      scope: this.scope(),
      type: this.type(),
    }),
    stream: ({ params }) =>
      this.api.figureDetail(
        params.templateId,
        scopeFilters(params.scope, params.type),
      ),
  });

  /** Kept while the next response loads, so a pager or tab click never blanks the view. */
  protected readonly loaded = keepLast(this.detail);

  /** Times per event, oldest first. */
  protected readonly linePoints = computed<FigureLinePoint[]>(() =>
    [...(this.loaded()?.occurrences ?? [])]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((o) => ({
        eventId: o.eventId,
        date: o.date,
        type: o.type,
        times: o.instances.length,
      })),
  );

  /** The event shown below the chart: the newest one until a point is clicked. */
  protected readonly selectedEventId = linkedSignal<
    FigureLinePoint[],
    string | null
  >({
    source: this.linePoints,
    computation: (points, previous) => {
      const kept = previous?.value;
      if (kept && points.some((p) => p.eventId === kept)) return kept;
      return points.length ? points[points.length - 1].eventId : null;
    },
  });

  protected readonly selectedBlock = computed(
    () => this.blocks().find((b) => b.eventId === this.selectedEventId()) ?? null,
  );

  protected readonly notFound = computed(() => {
    // rxResource may wrap the stream's error, keeping the original as `cause`.
    const error = this.detail.error();
    const source = (error as { cause?: unknown } | undefined)?.cause ?? error;
    return source instanceof HttpErrorResponse && source.status === 404;
  });

  protected readonly lastDate = computed(() =>
    this.loaded() ? formatStatisticsDate(this.loaded()!.lastDate) : '',
  );

  /** The occurrences ready to draw: date, badge and the groups of each instance. */
  protected readonly blocks = computed(() => {
    const detail = this.loaded();
    if (!detail) return [];
    return detail.occurrences.map((occurrence) => ({
      eventId: occurrence.eventId,
      date: formatStatisticsDate(occurrence.date),
      type: TYPE[occurrence.type],
      instances: occurrence.instances.map((instance) => ({
        segmentId: instance.segmentId,
        instanceId: instance.instanceId,
        segmentLabel: instance.segmentLabel,
        ariaLabel: instance.segmentLabel
          ? `${detail.templateName} · ${instance.segmentLabel}`
          : detail.templateName,
        groups: groupsOf(instance, this.themeMode()),
      })),
    }));
  });

  protected readonly preview = signal<PreviewTarget | null>(null);

  protected openPreview(
    eventId: string,
    segmentId: string,
    instanceId: string,
  ): void {
    this.preview.set({ eventId, segmentId, instanceId });
  }
}
