import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  FigureRankingRow,
  FigureRankingType,
  GeneralPoint,
  GeneralStatistics,
  GenderCounts,
  RankedHeight,
  RankingsResponse,
} from '@muixer/shared';
import {
  AlertComponent,
  CardComponent,
  EmptyStateComponent,
  TabDef,
} from '@muixer/ui';
import { Info, LucideAngularModule } from 'lucide-angular';
import { StatisticsApiService } from '../../services/statistics.service';
import {
  ChartBar,
  ChartTone,
  StatisticsBarChartComponent,
} from '../charts/bar-chart.component';
import {
  EventTimelineChartComponent,
  EventTimelinePoint,
} from '../charts/event-timeline-chart.component';
import { buildTimelinePoints } from '../charts/event-timeline.util';
import { StatisticsFilters } from '../statistics-filters.util';
import { ScopePagerComponent } from '../shared/scope-pager.component';
import { RankingCardComponent, RankingRow } from './ranking-card.component';

/** Scope value of the whole history (a season id otherwise; null = current season). */
const TOTAL = 'TOTAL';

type FiguresTypeTab = FigureRankingType;
type FiguresHeightTab = 'all' | '3' | '4' | '5';

const GENDER_SERIES: {
  id: keyof GenderCounts;
  label: string;
  tone: ChartTone;
  dot: string;
}[] = [
  { id: 'female', label: 'dones', tone: 'female', dot: 'bg-gender-female' },
  { id: 'male', label: 'homes', tone: 'male', dot: 'bg-info' },
  { id: 'other', label: 'altres', tone: 'other', dot: 'bg-gender-other' },
  {
    id: 'unknown',
    label: 'no informat',
    tone: 'muted',
    dot: 'bg-base-content/20',
  },
];

/** From this share of «no informat» in a bucket the gender chart warns that it says little. */
export const UNKNOWN_GENDER_HINT_SHARE = 0.5;

const UNKNOWN_GENDER_HINT =
  'Moltes persones no tenen el gènere informat; ompliu-lo a la fitxa de la persona per a veure dades fiables.';

/** Non-breaking space: an empty line that keeps its height. */
const BLANK = '\u00a0';

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** «General» tab: is the colla growing? Absolute numbers of persons, never percentages. */
@Component({
  selector: 'app-statistics-general-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    CardComponent,
    EmptyStateComponent,
    EventTimelineChartComponent,
    LucideAngularModule,
    NgTemplateOutlet,
    RankingCardComponent,
    ScopePagerComponent,
    StatisticsBarChartComponent,
  ],
  templateUrl: './general-tab.component.html',
})
export class GeneralTabComponent {
  protected readonly InfoIcon = Info;
  private readonly api = inject(StatisticsApiService);

  readonly filters = input.required<StatisticsFilters>();
  /** Every season, oldest first, for the pagers. */
  readonly seasons = input.required<{ id: string; name: string }[]>();
  readonly currentSeasonId = input<string | null>(null);

  /**
   * Scope of the four charts: a season id, `TOTAL` (the whole history, one bar per season) or null
   * (the current season, not resolved yet). Seeded from the page season; every filter change
   * re-seeds it.
   */
  protected readonly chartScope = linkedSignal<
    StatisticsFilters,
    string | null
  >({
    source: this.filters,
    computation: (filters) => filters.seasonId,
  });
  /** Season of the timeline (never Total: it lists the events of one season); null = current. */
  protected readonly timelineScope = linkedSignal<
    StatisticsFilters,
    string | null
  >({
    source: this.filters,
    computation: (filters) => filters.seasonId,
  });

  /** The same season in both places: one request feeds charts and timeline. */
  private readonly sameSeason = computed(() => {
    const current = this.currentSeasonId();
    return (this.chartScope() ?? current) === (this.timelineScope() ?? current);
  });

  /** Pager values: null = Total. */
  protected readonly chartPagerValue = computed(() =>
    this.chartScope() === TOTAL
      ? null
      : (this.chartScope() ?? this.currentSeasonId()),
  );
  protected readonly timelinePagerValue = computed(
    () => this.timelineScope() ?? this.currentSeasonId(),
  );

  private query(scope: string | null): StatisticsFilters {
    return scope === TOTAL
      ? { ...this.filters(), seasonId: null, allHistory: true }
      : { ...this.filters(), seasonId: scope, allHistory: false };
  }

  readonly overview = rxResource({
    params: () => ({ filters: this.filters(), scope: this.chartScope() }),
    stream: ({ params }) => this.api.overview(this.query(params.scope)),
  });

  /** Only when the timeline shows another season than the charts. */
  private readonly timelineOverview = rxResource({
    params: () =>
      this.sameSeason()
        ? undefined
        : { filters: this.filters(), scope: this.timelineScope() },
    stream: ({ params }) => this.api.overview(this.query(params.scope)),
  });

  /** The last overview received: kept while the next one loads, so a pager click never unmounts the page. */
  protected readonly data = linkedSignal<
    GeneralStatistics | null,
    GeneralStatistics | null
  >({
    source: () => (this.overview.hasValue() ? this.overview.value() : null),
    computation: (value, previous) => value ?? previous?.value ?? null,
  });

  protected readonly timelineData = linkedSignal<
    GeneralStatistics | null,
    GeneralStatistics | null
  >({
    source: () =>
      this.sameSeason()
        ? this.data()
        : this.timelineOverview.hasValue()
          ? this.timelineOverview.value()
          : null,
    computation: (value, previous) => value ?? previous?.value ?? null,
  });

  protected readonly timelineLoading = computed(() =>
    this.sameSeason()
      ? this.overview.isLoading()
      : this.timelineOverview.isLoading(),
  );

  // ---- rankings: each card has its own scope and request ----
  protected readonly personsScope = linkedSignal<
    StatisticsFilters,
    string | null
  >({
    source: this.filters,
    computation: (filters) => filters.seasonId,
  });
  protected readonly figuresScope = linkedSignal<
    StatisticsFilters,
    string | null
  >({
    source: this.filters,
    computation: (filters) => filters.seasonId,
  });
  protected readonly figuresType = signal<FiguresTypeTab>('ASSAIG');
  protected readonly figuresHeight = signal<FiguresHeightTab>('all');
  protected readonly figureTypeTabs: TabDef[] = [
    { id: 'ALL', label: 'Tots' },
    { id: 'ASSAIG', label: 'Assajos' },
    { id: 'ACTUACIO', label: 'Actuacions' },
  ];
  protected readonly figureHeightTabs: TabDef[] = [
    { id: 'all', label: 'Totes les alçades' },
    { id: '3', label: '3 pisos' },
    { id: '4', label: '4 pisos' },
    { id: '5', label: '5 pisos' },
  ];

  protected readonly personsRankings = rxResource({
    params: () => ({ filters: this.filters(), scope: this.personsScope() }),
    stream: ({ params }) => this.api.rankings(this.query(params.scope)),
  });
  protected readonly figuresRankings = rxResource({
    params: () => ({ filters: this.filters(), scope: this.figuresScope() }),
    stream: ({ params }) => this.api.rankings(this.query(params.scope)),
  });
  protected readonly personsData = linkedSignal<
    RankingsResponse | null,
    RankingsResponse | null
  >({
    source: () =>
      this.personsRankings.hasValue() ? this.personsRankings.value() : null,
    computation: (value, previous) => value ?? previous?.value ?? null,
  });
  protected readonly figuresData = linkedSignal<
    RankingsResponse | null,
    RankingsResponse | null
  >({
    source: () =>
      this.figuresRankings.hasValue() ? this.figuresRankings.value() : null,
    computation: (value, previous) => value ?? previous?.value ?? null,
  });

  protected readonly personsPagerValue = computed(() =>
    this.personsScope() === TOTAL
      ? null
      : (this.personsScope() ?? this.currentSeasonId()),
  );
  protected readonly figuresPagerValue = computed(() =>
    this.figuresScope() === TOTAL
      ? null
      : (this.figuresScope() ?? this.currentSeasonId()),
  );

  protected readonly rankingPersons = computed<RankingRow[]>(() =>
    (this.personsData()?.persons ?? []).map((p) => ({
      id: p.personId,
      label: p.alias,
      count: p.attended,
    })),
  );
  protected readonly rankingFigures = computed<RankingRow[]>(() => {
    const data = this.figuresData();
    if (!data) return [];
    const group = data.figures[this.figuresType()];
    const height = this.figuresHeight();
    const rows: FigureRankingRow[] =
      height === 'all'
        ? group.all
        : group.byHeight[Number(height) as RankedHeight];
    return rows.map((r) => ({
      id: r.templateId,
      label: r.templateName,
      count: r.times,
    }));
  });

  protected setScope(
    target: { set(value: string | null): void },
    value: string | null,
  ): void {
    target.set(value === null ? TOTAL : value);
  }

  protected readonly points = computed<GeneralPoint[]>(
    () => this.data()?.points ?? [],
  );
  protected readonly byMonth = computed(
    () => this.data()?.granularity === 'MONTH',
  );

  protected readonly personsBars = computed<ChartBar[]>(() =>
    this.points().map((p, index) => ({
      label: p.label,
      segments: [
        { value: p.adults, tone: 'primary', name: 'adults' },
        { value: p.xicalla, tone: 'success', name: 'xicalla' },
      ],
      details:
        index === 0
          ? undefined
          : `${p.entries} ${p.entries === 1 ? 'entrada' : 'entrades'}, ${p.exits} ${p.exits === 1 ? 'eixida' : 'eixides'}`,
      // The first bar has nothing to compare with.
      notes:
        index === 0
          ? []
          : [
              // A zero count is left blank; the line stays so «−n» keeps its row.
              {
                text: p.entries > 0 ? `+${p.entries}` : BLANK,
                tone: 'success',
              },
              { text: p.exits > 0 ? `−${p.exits}` : BLANK, tone: 'error' },
            ],
    })),
  );

  protected readonly attendeesBars = computed<ChartBar[]>(() =>
    this.points().map((p) => ({
      label: p.label,
      segments: [
        { value: p.avgAttendeesRehearsal, tone: 'primary', name: 'assajos' },
        {
          value: p.avgAttendeesPerformance,
          tone: 'accent',
          name: 'actuacions',
        },
      ],
    })),
  );

  protected readonly unknownGenderHintText = UNKNOWN_GENDER_HINT;
  /** «no informat» always, the other genders only when some bucket has someone. */
  protected readonly genderCountSeries = computed(() =>
    GENDER_SERIES.filter(
      (series) =>
        series.id === 'unknown' ||
        this.points().some((p) => p.genderCounts[series.id] > 0),
    ),
  );
  protected readonly genderCountBars = computed<ChartBar[]>(() =>
    this.points().map((p) => ({
      label: p.label,
      segments: this.genderCountSeries().map((series) => ({
        value: p.genderCounts[series.id],
        tone: series.tone,
        name: series.label,
      })),
    })),
  );
  /** Some bucket has at least `UNKNOWN_GENDER_HINT_SHARE` of its persons without gender. */
  protected readonly unknownGenderHint = computed(() =>
    this.points().some((p) => {
      const total = GENDER_SERIES.reduce(
        (sum, series) => sum + p.genderCounts[series.id],
        0,
      );
      return (
        total > 0 && p.genderCounts.unknown / total >= UNKNOWN_GENDER_HINT_SHARE
      );
    }),
  );

  /** Help of the «Persones diferents» chart, by granularity. */
  protected readonly personsHelp = computed(
    () =>
      "Persones amb almenys una assistència (adults i xicalla; xicalla = menors de l'edat de majoria de la colla, a dia de hui). +entrades (primera assistència a la colla) i −sortides (van assistir " +
      (this.byMonth()
        ? 'el mes anterior amb events i este no).'
        : 'la temporada anterior i esta no).'),
  );

  protected onFiguresType(tab: string): void {
    this.figuresType.set(tab as FiguresTypeTab);
  }

  protected onFiguresHeight(tab: string): void {
    this.figuresHeight.set(tab as FiguresHeightTab);
  }

  /** % of the whole colla (everyone who existed and could answer) that answered; null = none. */
  protected readonly responseBars = computed<ChartBar[]>(() =>
    this.points().map((p) => ({
      label: p.label,
      segments: [
        {
          value: p.responseRate === null ? null : p.responseRate * 100,
          tone: 'primary',
        },
      ],
    })),
  );

  /**
   * Chronology of the attended count per event. The line is, for each event, the mean of the
   * earlier events of the same type in the period (null for the first of its type). The number
   * of figures isn't part of General, so it is left out of the tooltip.
   */
  protected readonly timeline = computed<EventTimelinePoint[]>(() =>
    buildTimelinePoints(
      (this.timelineData()?.events ?? []).map((e) => ({
        eventId: e.eventId,
        date: e.date,
        type: e.type,
        value: e.attended,
      })),
    ),
  );

  /** «Creixement net en l'última temporada: +7 persones» — only with something to compare. */
  protected readonly netGrowth = computed(() => {
    const points = this.points();
    if (points.length < 2) return null;
    const net =
      points[points.length - 1].distinctPersons -
      points[points.length - 2].distinctPersons;
    const period = this.byMonth() ? "l'últim mes" : "l'última temporada";
    return `Creixement net en ${period}: ${signed(net)} ${Math.abs(net) === 1 ? 'persona' : 'persones'}`;
  });
}
