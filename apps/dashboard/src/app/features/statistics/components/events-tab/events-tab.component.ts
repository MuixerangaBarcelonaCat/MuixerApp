import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { EventType } from '@muixer/shared';
import {
  AlertComponent,
  BadgeComponent,
  CardComponent,
  EmptyStateComponent,
  TabsComponent,
} from '@muixer/ui';
import { StatisticsApiService } from '../../services/statistics.service';
import { ScopePagerComponent } from '../shared/scope-pager.component';
import {
  TYPE_TABS,
  TypeTabId,
  pagerValue,
  scopeFilters,
  scopeOf,
} from '../shared/scope-filters.util';
import {
  EventTimelineChartComponent,
  EventTimelinePoint,
} from '../charts/event-timeline-chart.component';
import { formatStatisticsDate } from '../statistics-format.util';
import { keepLast } from '../shared/keep-last.util';

const TYPE: Record<
  EventType,
  { label: string; variant: 'primary' | 'accent' }
> = {
  [EventType.ASSAIG]: { label: 'Assaig', variant: 'primary' },
  [EventType.ACTUACIO]: { label: 'Actuació', variant: 'accent' },
};

/** «41,4»; «—» when there is no value. */
const decimal = (value: number | null) =>
  value === null ? '—' : String(Math.round(value * 10) / 10).replace('.', ',');

/** «(−3)», «(+2)», «(=)» */
const difference = (attended: number, average: number) => {
  const diff = Math.round(attended - average);
  return diff > 0 ? `(+${diff})` : diff < 0 ? `(−${-diff})` : '(=)';
};

/**
 * «Events» tab: headline numbers, the chronology (attendees, mean of the previous events of the
 * type, figures) and the list of events, newest first. The chronology and the list each carry
 * their own season and type; the numbers follow the list. A click opens the event view.
 */
@Component({
  selector: 'app-statistics-events-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    AlertComponent,
    BadgeComponent,
    CardComponent,
    EmptyStateComponent,
    EventTimelineChartComponent,
    ScopePagerComponent,
    TabsComponent,
  ],
  templateUrl: './events-tab.component.html',
})
export class EventsTabComponent {
  private readonly api = inject(StatisticsApiService);
  private readonly router = inject(Router);

  /** Every season, oldest first, for the pagers. */
  readonly seasons = input.required<{ id: string; name: string }[]>();
  readonly currentSeasonId = input<string | null>(null);

  protected readonly typeTabs = TYPE_TABS;

  // ---- chronology: one season at a time (never Total), own type ----
  protected readonly timelineScope = signal<string | null>(null);
  protected readonly timelineType = signal<TypeTabId>('ALL');
  protected readonly timelinePagerValue = computed(
    () => this.timelineScope() ?? this.currentSeasonId(),
  );
  protected readonly timeline = rxResource({
    params: () => ({ scope: this.timelineScope(), type: this.timelineType() }),
    stream: ({ params }) =>
      this.api.events(scopeFilters(params.scope, params.type)),
  });
  private readonly timelineResult = keepLast(this.timeline);

  // ---- list and headline numbers: own season (or Total) and type ----
  protected readonly listScope = signal<string | null>(null);
  protected readonly listType = signal<TypeTabId>('ALL');
  protected readonly listPagerValue = computed(() =>
    pagerValue(this.listScope(), this.currentSeasonId()),
  );
  protected readonly list = rxResource({
    params: () => ({ scope: this.listScope(), type: this.listType() }),
    stream: ({ params }) =>
      this.api.events(scopeFilters(params.scope, params.type)),
  });

  protected setTimelineScope(value: string | null): void {
    this.timelineScope.set(value);
  }

  protected setListScope(value: string | null): void {
    this.listScope.set(scopeOf(value));
  }

  protected setTimelineType(tab: string): void {
    this.timelineType.set(tab as TypeTabId);
  }

  protected setListType(tab: string): void {
    this.listType.set(tab as TypeTabId);
  }

  protected readonly kpis = computed(() => {
    const summary = this.listResult()?.summary ?? null;
    return [
      { label: 'Events fets', value: String(summary?.events ?? 0) },
      {
        label: "Mitjana d'assistents",
        value: decimal(summary?.avgAttended ?? null),
      },
      {
        label: 'Mitjana dels últims 5 assajos',
        value: decimal(summary?.avgLast5Rehearsals ?? null),
      },
      {
        label: 'Mitjana de figures per event',
        value: decimal(summary?.avgFigures ?? null),
      },
    ];
  });

  private readonly listResult = keepLast(this.list);
  private readonly events = computed(() => this.listResult()?.data ?? []);

  /** Chronology: oldest first, the mean being the one of the type's previous events. */
  protected readonly points = computed<EventTimelinePoint[]>(() =>
    [...(this.timelineResult()?.data ?? [])].reverse().map((e) => ({
      eventId: e.eventId,
      date: e.eventDate,
      type: e.eventType,
      attended: e.attended,
      average: e.typeAverage,
      figures: e.figures,
    })),
  );

  protected readonly rows = computed(() =>
    this.events().map((e) => ({
      eventId: e.eventId,
      date: formatStatisticsDate(e.eventDate),
      title: e.title,
      type: TYPE[e.eventType],
      attended: e.attended,
      average:
        e.typeAverage === null
          ? '—'
          : `${decimal(e.typeAverage)} ${difference(e.attended, e.typeAverage)}`,
      figures: e.figures,
    })),
  );

  protected open(eventId: string): void {
    this.router.navigate(['/statistics/events', eventId]);
  }
}
