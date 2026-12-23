import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { EventListRow, FigureListRow } from '@muixer/shared';
import {
  AlertComponent,
  CardComponent,
  EmptyStateComponent,
  InputComponent,
  TabsComponent,
} from '@muixer/ui';
import { Info, LucideAngularModule, Search } from 'lucide-angular';
import { StatisticsApiService } from '../../services/statistics.service';
import { EventTimelineChartComponent } from '../charts/event-timeline-chart.component';
import { buildTimelinePoints } from '../charts/event-timeline.util';
import { ScopePagerComponent } from '../shared/scope-pager.component';
import {
  TYPE_TABS,
  TypeTabId,
  pagerValue,
  scopeFilters,
  scopeOf,
} from '../shared/scope-filters.util';
import { FigureDetailViewComponent } from './figure-detail-view.component';
import { formatStatisticsDate } from '../statistics-format.util';
import { keepLast } from '../shared/keep-last.util';

type FigureTimelineRows = EventListRow[];

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** 'YYYY-MM-DD' → «05/12». */
const shortDate = (isoDay: string) => formatStatisticsDate(isoDay).slice(0, 5);

const percent = (value: number, max: number) =>
  `${max > 0 ? Math.round((value / max) * 1000) / 10 : 0}%`;

/**
 * «Figures» tab, two views: the overview (figures per event chronology, averages, and the figures
 * worked as cards with a search) and, on choosing one, the detail of that figure
 * (`app-figure-detail-view`). The chronology and the list each carry their own season and type;
 * the tab has no page filters.
 */
@Component({
  selector: 'app-statistics-figures-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    AlertComponent,
    CardComponent,
    EmptyStateComponent,
    InputComponent,
    LucideAngularModule,
    EventTimelineChartComponent,
    FigureDetailViewComponent,
    ScopePagerComponent,
    TabsComponent,
  ],
  templateUrl: './figures-tab.component.html',
})
export class FiguresTabComponent {
  private readonly api = inject(StatisticsApiService);

  /** Every season, oldest first, for the pagers. */
  readonly seasons = input.required<{ id: string; name: string }[]>();
  readonly currentSeasonId = input<string | null>(null);

  protected readonly SearchIcon = Search;
  protected readonly InfoIcon = Info;
  protected readonly typeTabs = TYPE_TABS;

  // ---- chronology: one season at a time (never Total), own type ----
  protected readonly timelineScope = signal<string | null>(null);
  protected readonly timelineType = signal<TypeTabId>('ALL');
  protected readonly timelinePagerValue = computed(
    () => this.timelineScope() ?? this.currentSeasonId(),
  );

  protected readonly timelineEvents = rxResource({
    params: () => ({
      scope: this.timelineScope(),
      type: this.timelineType(),
    }),
    stream: ({ params }) =>
      this.api.events(scopeFilters(params.scope, params.type)),
  });

  /** Kept while the next response loads, so a pager click never blanks the chart. */
  private readonly timelineRows = linkedSignal<
    FigureTimelineRows | null,
    FigureTimelineRows | null
  >({
    source: () =>
      this.timelineEvents.hasValue() ? this.timelineEvents.value().data : null,
    computation: (value, previous) => value ?? previous?.value ?? null,
  });

  protected readonly timelineLoading = computed(() =>
    this.timelineEvents.isLoading(),
  );
  protected readonly hasTimeline = computed(
    () => (this.timelineRows()?.length ?? 0) > 0,
  );
  protected readonly timeline = computed(() =>
    buildTimelinePoints(
      (this.timelineRows() ?? []).map((e) => ({
        eventId: e.eventId,
        date: e.eventDate,
        type: e.eventType,
        value: e.figures,
      })),
    ),
  );

  // ---- «Figures treballades»: own season (or Total) and type ----
  protected readonly listScope = signal<string | null>(null);
  protected readonly listType = signal<TypeTabId>('ALL');
  protected readonly listPagerValue = computed(() =>
    pagerValue(this.listScope(), this.currentSeasonId()),
  );

  /** Free text filter on the figure list (name, accents and case ignored). */
  protected readonly search = signal('');

  protected readonly list = rxResource({
    params: () => ({ scope: this.listScope(), type: this.listType() }),
    stream: ({ params }) =>
      this.api.figures(scopeFilters(params.scope, params.type)),
  });

  protected setListScope(value: string | null): void {
    this.listScope.set(scopeOf(value));
  }

  protected setTimelineScope(value: string | null): void {
    this.timelineScope.set(value);
  }

  protected setListType(tab: string): void {
    this.listType.set(tab as TypeTabId);
  }

  protected setTimelineType(tab: string): void {
    this.timelineType.set(tab as TypeTabId);
  }

  private readonly listResult = keepLast(this.list);
  private readonly figures = computed(() => this.listResult()?.data ?? []);

  protected readonly hasFigures = computed(() => this.figures().length > 0);

  /** Figures matching the search; the bars still scale to the most done one of the whole list. */
  private readonly matchingFigures = computed(() => {
    const term = normalize(this.search());
    const figures = this.figures();
    return term
      ? figures.filter((f) => normalize(f.templateName).includes(term))
      : figures;
  });

  protected readonly figureRows = computed(() => {
    const figures = this.matchingFigures();
    const max = Math.max(0, ...this.figures().map(total));
    return figures.map((figure) => ({
      templateId: figure.templateId,
      name: figure.templateName,
      last: `últ. ${shortDate(figure.lastDate)}`,
      // The bar is as long as the figure's share of the most done one, split by type.
      width: percent(total(figure), max),
      rehearsalWidth: percent(figure.timesRehearsal, total(figure)),
      performanceWidth: percent(figure.timesPerformance, total(figure)),
      caption: [
        plural(figure.timesRehearsal, 'assaig', 'assajos'),
        plural(figure.timesPerformance, 'actuació', 'actuacions'),
        plural(figure.distinctPersons, 'persona', 'persones'),
      ].join(' · '),
    }));
  });

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  /** The figure whose detail is open: `?template=` of the URL, so it survives a reload and a share. */
  protected readonly selectedTemplateId = toSignal(
    this.route.queryParamMap.pipe(map((params) => params.get('template'))),
    { initialValue: null },
  );

  protected readonly summaryCards = computed(() => {
    const summary = this.listResult()?.summary ?? null;
    return [
      {
        label: 'Figures per assaig',
        value: formatAverage(summary?.avgFiguresRehearsal ?? null),
      },
      {
        label: 'Figures per actuació',
        value: formatAverage(summary?.avgFiguresPerformance ?? null),
      },
      {
        label: 'Figures diferents',
        value: String(summary?.distinctFigures ?? 0),
      },
    ];
  });

  protected selectFigure(templateId: string): void {
    this.setTemplate(templateId);
  }

  protected closeDetail(): void {
    this.setTemplate(null);
  }

  private setTemplate(template: string | null): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { template },
      queryParamsHandling: 'merge',
    });
  }
}

const formatAverage = (value: number | null) =>
  value === null
    ? '—'
    : value.toLocaleString('ca', { maximumFractionDigits: 1 });

const total = (figure: FigureListRow) =>
  figure.timesRehearsal + figure.timesPerformance;

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
