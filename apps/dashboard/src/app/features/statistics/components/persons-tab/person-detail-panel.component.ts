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
import { rxResource } from '@angular/core/rxjs-interop';
import { Observable, Subject } from 'rxjs';
import {
  buildPersonChronology,
  EventType,
  PersonEventRecord,
  PersonStatisticsDetail,
} from '@muixer/shared';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  TabsComponent,
  ToastService,
} from '@muixer/ui';
import { PersonService } from '../../../persons/services/person.service';
import { StatisticsApiService } from '../../services/statistics.service';
import { FigurePreviewModalComponent } from '../shared/figure-preview-modal.component';
import { keepLast } from '../shared/keep-last.util';
import {
  TOTAL_SCOPE,
  TYPE_TABS,
  TypeTabId,
} from '../shared/scope-filters.util';
import { ScopePagerComponent } from '../shared/scope-pager.component';
import { formatStatisticsDate } from '../statistics-format.util';
import { outcomeSentence } from './outcome-text.util';
import { PersonActiveConfirmComponent } from './person-active-confirm.component';
import { PersonChronologyChartComponent } from './person-chronology-chart.component';
import {
  PersonProgressionGridComponent,
  ProgressionSelection,
} from './person-progression-grid.component';
import {
  eventsInScope,
  seasonOf,
  SeasonSpan,
  sortSeasons,
} from './person-scope.util';
import { repeatedOrdinals } from './repeated.util';

const TYPE_TEXT: Record<EventType, string> = {
  [EventType.ASSAIG]: 'Assaig',
  [EventType.ACTUACIO]: 'Actuació',
};

/** The selected event ready to draw: one button per place, equal names told apart. */
function toSelectedEvent(event: PersonEventRecord) {
  const ordinals = repeatedOrdinals(event.places, (p) => p.positionKey);
  return {
    date: formatStatisticsDate(event.date),
    isPerformance: event.type === EventType.ACTUACIO,
    typeText: TYPE_TEXT[event.type],
    outcomeText: outcomeSentence(event.outcome),
    attended: event.outcome === 'ATTENDED',
    places: event.places.map((place, index) => {
      const selection: ProgressionSelection = {
        eventId: event.eventId,
        templateId: place.templateId,
        templateName: place.templateName,
        segmentId: place.segmentId,
        instanceId: place.instanceId,
      };
      return {
        id: `${place.instanceId}:${place.positionKey}`,
        text: [place.templateName, place.label, ordinals[index]]
          .filter(Boolean)
          .join(' · '),
        debut: place.debut,
        selection,
      };
    }),
  };
}

/**
 * Full-width detail of one person in the «Persones» tab: absence streak, chronology of their events
 * and progression by figure and position. The whole history comes at once: each block filters by
 * season and type itself. Activating or deactivating always goes behind a confirmation.
 */
@Component({
  selector: 'app-statistics-person-detail-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    TabsComponent,
    ScopePagerComponent,
    PersonActiveConfirmComponent,
    PersonChronologyChartComponent,
    PersonProgressionGridComponent,
    FigurePreviewModalComponent,
  ],
  templateUrl: './person-detail-panel.component.html',
})
export class PersonDetailPanelComponent {
  private readonly api = inject(StatisticsApiService);
  private readonly personService = inject(PersonService);
  private readonly toast = inject(ToastService);

  readonly personId = input.required<string>();
  readonly seasons = input.required<SeasonSpan[]>();
  readonly currentSeasonId = input<string | null>(null);
  /**
   * The person is being marked active or inactive: emits once if the update succeeds. Handed out
   * before the request, so the list hears of it even if this panel is closed by then.
   */
  readonly activeChanging = output<Observable<void>>();
  /** «Torna al llistat». */
  readonly back = output<void>();

  readonly detail = rxResource({
    params: () => this.personId(),
    stream: ({ params }) => this.api.personDetail(params),
  });

  private readonly lastDetail = keepLast(this.detail);
  /** Kept while the same person reloads; never the previous person while another one loads. */
  protected readonly data = computed<PersonStatisticsDetail | null>(() => {
    const last = this.lastDetail();
    return last?.personId === this.personId() ? last : null;
  });

  protected readonly streakText = computed(() => {
    const data = this.data();
    if (!data) return '';
    const { streak, thresholds } = data;
    return `Ratxa: ${streak.rehearsals}/${thresholds.rehearsals} assajos · ${streak.performances}/${thresholds.performances} actuacions`;
  });

  protected readonly typeTabs = TYPE_TABS;
  protected readonly orderedSeasons = computed(() =>
    sortSeasons(this.seasons()),
  );
  /** Null until the user picks one: the default follows the inputs. */
  private readonly chosenSeasonId = linkedSignal<string, string | null>({
    source: this.personId,
    computation: () => null,
  });
  protected readonly chartSeasonId = computed(
    () =>
      seasonOf(this.seasons(), this.chosenSeasonId() ?? this.currentSeasonId())
        ?.id ?? null,
  );
  protected readonly chartType = linkedSignal<string, TypeTabId>({
    source: this.personId,
    computation: () => 'ALL',
  });

  private readonly chartEvents = computed(() =>
    eventsInScope(
      this.data()?.events ?? [],
      this.seasons(),
      // Without any season there is nothing to page through: every event is shown.
      this.chartSeasonId() ?? TOTAL_SCOPE,
      this.chartType(),
    ),
  );
  protected readonly chronology = computed(() =>
    buildPersonChronology(this.chartEvents()),
  );

  /** Cleared by another person, season or type. */
  protected readonly selectedEventId = linkedSignal<unknown, string | null>({
    source: () => [this.personId(), this.chartSeasonId(), this.chartType()],
    computation: () => null,
  });
  protected readonly selectedEvent = computed(() => {
    const id = this.selectedEventId();
    const event = this.chartEvents().find((e) => e.eventId === id);
    return event ? toSelectedEvent(event) : null;
  });

  /** The figure open in the shared preview modal (null = closed). */
  protected readonly preview = linkedSignal<
    string,
    ProgressionSelection | null
  >({
    source: this.personId,
    computation: () => null,
  });

  protected readonly confirmOpen = linkedSignal<string, boolean>({
    source: this.personId,
    computation: () => false,
  });
  protected readonly saving = signal(false);

  protected setSeason(id: string | null): void {
    this.chosenSeasonId.set(id);
  }

  protected setType(id: string): void {
    this.chartType.set(id as TypeTabId);
  }

  confirmToggle(): void {
    const data = this.data();
    if (!data) return;
    this.confirmOpen.set(false);
    const isActive = !data.isActive;
    this.saving.set(true);
    const changed = new Subject<void>();
    this.activeChanging.emit(changed);
    this.personService.update(data.personId, { isActive }).subscribe({
      next: () => {
        this.saving.set(false);
        this.toast.success(
          isActive ? `${data.alias} és activa.` : `${data.alias} és inactiva.`,
        );
        this.detail.reload();
        changed.next();
        changed.complete();
      },
      error: () => {
        changed.complete();
        this.saving.set(false);
        this.toast.error("No s'ha pogut canviar l'estat de la persona.");
      },
    });
  }
}
