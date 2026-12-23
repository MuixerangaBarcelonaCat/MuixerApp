import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import {
  AssignmentArea,
  EventFirstTime,
  EventStatistics,
  EventType,
} from '@muixer/shared';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  TabDef,
  TabsComponent,
} from '@muixer/ui';
import { StatisticsApiService } from '../../services/statistics.service';
import { formatStatisticsDate } from '../statistics-format.util';
import { FigurePreviewModalComponent } from '../shared/figure-preview-modal.component';
import { keepLast } from '../shared/keep-last.util';

/** Persons shown in «Primeres vegades» before «Mostra les N restants». */
const VISIBLE_FIRST_TIMES = 12;

type AreaFilter = 'ALL' | AssignmentArea.TRONC | AssignmentArea.PINYA;

const AREA_TABS: TabDef[] = [
  { id: 'ALL', label: 'Totes' },
  { id: AssignmentArea.TRONC, label: 'Troncs' },
  { id: AssignmentArea.PINYA, label: 'Pinyes' },
];

const NO_FIRST_TIMES: Record<AreaFilter, string> = {
  ALL: 'cap posició',
  [AssignmentArea.TRONC]: 'cap posició de tronc',
  [AssignmentArea.PINYA]: 'cap posició de pinya',
};

/** «Mitjana dels 3 assajos anteriors», «Mitjana de l'actuació anterior». */
const PREVIOUS: Record<
  EventType,
  { one: string; many: (n: number) => string }
> = {
  [EventType.ASSAIG]: {
    one: "de l'assaig anterior",
    many: (n) => `dels ${n} assajos anteriors`,
  },
  [EventType.ACTUACIO]: {
    one: "de l'actuació anterior",
    many: (n) => `de les ${n} actuacions anteriors`,
  },
};

const TYPE_LABEL: Record<EventType, string> = {
  [EventType.ASSAIG]: 'Assaig',
  [EventType.ACTUACIO]: 'Actuació',
};

const DIFF_CLASSES = {
  up: 'text-success',
  down: 'text-error',
  same: 'text-base-content/60',
} as const;

const round = (value: number) => Math.round(value * 10) / 10;

/**
 * «Estadístiques» of one event (`/statistics/events/:eventId`): one card with the event and who
 * came against the usual, then the rounds (each figure opens as it was done) and, for a
 * performance, the first times by person. An event that has not happened yet (today included) shows
 * the answers instead of all of it.
 */
@Component({
  selector: 'app-event-statistics-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    TabsComponent,
    FigurePreviewModalComponent,
  ],
  templateUrl: './event-statistics-page.component.html',
})
export class EventStatisticsPageComponent {
  private readonly api = inject(StatisticsApiService);

  protected readonly eventId = toSignal(
    inject(ActivatedRoute).paramMap.pipe(
      map((params) => params.get('eventId') ?? ''),
    ),
    { initialValue: '' },
  );

  protected readonly diffClasses = DIFF_CLASSES;

  /** The figure instance open in the read-only modal. */
  protected readonly previewFigure = signal<{
    id: string;
    name: string;
    segmentId: string;
    instanceId: string;
  } | null>(null);

  protected readonly statsResource = rxResource({
    params: () => (this.eventId() ? { eventId: this.eventId() } : undefined),
    stream: ({ params }) => this.api.eventStatistics(params.eventId),
  });

  private readonly lastStats = keepLast(this.statsResource);
  protected readonly data = computed<EventStatistics | null>(
    () => this.lastStats() ?? null,
  );

  protected readonly notFound = computed(() => {
    const error = this.statsResource.error();
    return error instanceof HttpErrorResponse && error.status === 404;
  });

  protected readonly baseline = computed(() => {
    const data = this.data();
    if (!data || data.baselineAverage === null) return null;
    const average = round(data.baselineAverage);
    const diff = Math.round(data.attended - data.baselineAverage);
    return {
      text: `Mitjana ${
        data.baselineEvents === 1
          ? PREVIOUS[data.event.type].one
          : PREVIOUS[data.event.type].many(data.baselineEvents)
      }: ${String(average).replace('.', ',')}`,
      diff: diff > 0 ? `+${diff}` : diff < 0 ? `−${-diff}` : '=',
      diffClass:
        diff > 0
          ? DIFF_CLASSES.up
          : diff < 0
            ? DIFF_CLASSES.down
            : DIFF_CLASSES.same,
    };
  });

  /** «1 persona va avisar que no venia», «9 persones van avisar…»; empty at 0. */
  protected readonly declinedText = computed(() => {
    const declined = this.data()?.declined ?? 0;
    if (declined === 0) return '';
    return declined === 1
      ? '1 persona va avisar que no venia'
      : `${declined} persones van avisar que no venien`;
  });

  /** «2 figures», «1 figura». */
  protected readonly figuresText = computed(() => {
    const count = this.data()?.figures.length ?? 0;
    return `${count} ${count === 1 ? 'figura' : 'figures'}`;
  });

  /** One row per segment; a figure repeated in it is numbered so its buttons differ. */
  protected readonly rounds = computed(() =>
    (this.data()?.rounds ?? []).map((round, index) => {
      const times = (label: string) =>
        round.figures.filter((f) => f.label === label).length;
      const seen = new Map<string, number>();
      return {
        segmentId: round.segmentId,
        name: round.name ?? `Ronda ${index + 1}`,
        figures: round.figures.map((figure) => {
          const nth = (seen.get(figure.label) ?? 0) + 1;
          seen.set(figure.label, nth);
          return {
            ...figure,
            label:
              times(figure.label) > 1
                ? `${figure.label} (${nth})`
                : figure.label,
          };
        }),
      };
    }),
  );

  protected readonly areaTabs = AREA_TABS;
  protected readonly area = signal<AreaFilter>(AssignmentArea.TRONC);

  protected readonly noFirstTimes = computed(() => NO_FIRST_TIMES[this.area()]);

  /** The first times of the chosen area, grouped by person (they already come sorted by alias). */
  private readonly firstTimePersons = computed(() => {
    const area = this.area();
    const persons = new Map<
      string,
      { personId: string; alias: string; firsts: EventFirstTime[] }
    >();
    for (const first of this.data()?.firstTimes ?? []) {
      if (area !== 'ALL' && first.area !== area) continue;
      const person = persons.get(first.personId) ?? {
        personId: first.personId,
        alias: first.alias,
        firsts: [],
      };
      person.firsts.push(first);
      persons.set(first.personId, person);
    }
    return [...persons.values()];
  });

  protected readonly personCount = computed(
    () => this.firstTimePersons().length,
  );

  private readonly loadedEventId = computed(
    () => this.data()?.event.id ?? null,
  );

  /** Back to the first ones when another event loads or the area changes. */
  protected readonly showAllFirstTimes = linkedSignal({
    source: () => [this.loadedEventId(), this.area()],
    computation: () => false,
  });

  protected readonly firstTimes = computed(() => {
    const all = this.firstTimePersons();
    return this.showAllFirstTimes() ? all : all.slice(0, VISIBLE_FIRST_TIMES);
  });

  protected readonly hiddenFirstTimes = computed(
    () => this.personCount() - this.firstTimes().length,
  );

  protected setArea(tab: string): void {
    this.area.set(tab as AreaFilter);
  }

  /** «12/12/2026» — the event's day, big in the header. */
  protected readonly dateLabel = computed(() => {
    const data = this.data();
    return data ? formatStatisticsDate(data.event.date) : '';
  });

  protected readonly typeLabel = computed(() => {
    const data = this.data();
    return data ? TYPE_LABEL[data.event.type] : '';
  });

  /** Same colours as the charts: assajos primary, actuacions accent. */
  protected readonly typeVariant = computed(() =>
    this.data()?.event.type === EventType.ACTUACIO ? 'accent' : 'primary',
  );

  protected readonly isPerformance = computed(
    () => this.data()?.event.type === EventType.ACTUACIO,
  );
}
