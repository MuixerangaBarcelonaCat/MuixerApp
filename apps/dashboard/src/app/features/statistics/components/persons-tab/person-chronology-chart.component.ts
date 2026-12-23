import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import {
  ChronologyColumn,
  ChronologyMark,
  EventType,
  PersonChronology,
} from '@muixer/shared';
import { formatStatisticsDate } from '../statistics-format.util';
import { OUTCOME_TEXT } from './outcome-text.util';

const TYPE_TEXT: Record<EventType, string> = {
  [EventType.ASSAIG]: 'Assaig',
  [EventType.ACTUACIO]: 'Actuació',
};

/** Static class maps: a rehearsal is primary, a performance accent. */
const TYPE_CLASSES: Record<EventType, string> = {
  [EventType.ASSAIG]: 'bg-primary',
  [EventType.ACTUACIO]: 'bg-accent',
};

type BaselineMark = Exclude<ChronologyMark, 'FIGURES'>;

/** Marks under an empty column differ by shape, not only by colour. */
const SHAPE_CLASSES: Record<ChronologyMark, string> = {
  FIGURES: 'w-3/4 rounded-t-sm',
  NO_PLACE: 'size-2 rounded-full',
  NO_ANSWER: 'size-2 rounded-full border border-base-content/60',
  NOT_SHOWN: 'text-sm font-bold leading-none text-error',
  DECLINED: 'h-0.5 w-3 bg-base-content/60',
};

const MARK_GLYPHS: Partial<Record<ChronologyMark, string>> = { NOT_SHOWN: '×' };

const BASELINE_LEGEND: BaselineMark[] = [
  'NO_PLACE',
  'NO_ANSWER',
  'NOT_SHOWN',
  'DECLINED',
];

/** Only marks of people who came take the colour of the event type. */
function markClass(mark: ChronologyMark, type: EventType): string {
  const colour =
    mark === 'FIGURES' || mark === 'NO_PLACE' ? TYPE_CLASSES[type] : '';
  return [SHAPE_CLASSES[mark], colour].join(' ');
}

function columnName(column: ChronologyColumn): string {
  const parts = [
    formatStatisticsDate(column.date),
    TYPE_TEXT[column.type],
    OUTCOME_TEXT[column.mark],
    `${column.figures} ${column.figures === 1 ? 'figura' : 'figures'}`,
  ];
  if (column.debut) parts.push('estrena');
  return parts.join(' · ');
}

/**
 * Chronology of one person (no chart library): one button per event, oldest first. The bar is
 * the number of figures held, a ★ marks a debut and a baseline mark says why there is no bar.
 */
@Component({
  selector: 'app-person-chronology-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <p
      class="mb-2 text-sm font-medium tabular-nums"
      data-testid="chronology-totals"
    >
      {{ totals() }}
    </p>
    @if (drawn().length === 0) {
      <p class="text-sm text-base-content/60" data-testid="chronology-empty">
        No hi ha events en este període.
      </p>
    } @else {
      <div
        class="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-base-content/60"
        data-testid="chronology-legend"
      >
        <span class="inline-flex items-center gap-1"
          ><span class="inline-block size-3 rounded-sm bg-primary"></span
          >assaig</span
        >
        <span class="inline-flex items-center gap-1"
          ><span class="inline-block size-3 rounded-sm bg-accent"></span
          >actuació</span
        >
        @for (entry of legend; track entry.mark) {
          <span class="inline-flex items-center gap-1"
            ><span
              class="inline-block"
              aria-hidden="true"
              [class]="entry.class"
              >{{ entry.glyph }}</span
            >{{ entry.label }}</span
          >
        }
        <span class="inline-flex items-center gap-1"
          ><span aria-hidden="true">★</span>estrena</span
        >
      </div>
      <div #scroller class="overflow-x-auto" data-testid="chronology-scroll">
        <div class="flex" [style.min-width.rem]="minWidth()">
          @for (column of drawn(); track column.eventId) {
            <button
              type="button"
              class="flex min-w-6 flex-1 flex-col items-center rounded-sm hover:bg-base-200 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
              data-testid="chronology-column"
              [class.bg-base-200]="column.selected"
              [class.ring-2]="column.selected"
              [class.ring-inset]="column.selected"
              [class.ring-base-content]="column.selected"
              [attr.aria-label]="column.name"
              [attr.aria-pressed]="column.selected"
              [attr.title]="column.name"
              (click)="eventSelected.emit(column.eventId)"
            >
              <span class="h-4 text-xs leading-4" aria-hidden="true">{{
                column.debut ? '★' : ''
              }}</span>
              <span
                class="flex h-32 w-full items-end justify-center border-b border-base-content/20"
              >
                <span
                  aria-hidden="true"
                  [attr.data-mark]="column.mark"
                  [class]="column.markClass"
                  [class.mb-1]="column.mark !== 'FIGURES'"
                  [style.height.%]="column.height"
                  >{{ column.glyph }}</span
                >
              </span>
              <span
                class="h-4 w-full whitespace-nowrap text-center text-xs text-base-content/60"
                aria-hidden="true"
                >{{ column.label }}</span
              >
            </button>
          }
        </div>
      </div>
    }
  `,
})
export class PersonChronologyChartComponent {
  readonly chronology = input.required<PersonChronology>();
  readonly selectedEventId = input<string | null>(null);
  readonly eventSelected = output<string>();

  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  constructor() {
    // Columns are oldest first: start at the newest. Selecting an event must not move the scroll.
    afterRenderEffect(() => {
      this.chronology();
      const el = this.scroller()?.nativeElement;
      if (el) el.scrollLeft = el.scrollWidth;
    });
  }

  protected readonly legend = BASELINE_LEGEND.map((mark) => ({
    mark,
    label: OUTCOME_TEXT[mark].replace('ha vingut, ', ''),
    // The legend's NO_PLACE dot is neutral: it stands for both event types.
    class: [
      SHAPE_CLASSES[mark],
      mark === 'NO_PLACE' ? 'bg-base-content/60' : '',
    ].join(' '),
    glyph: MARK_GLYPHS[mark] ?? '',
  }));

  protected readonly totals = computed(() => {
    const { rehearsals, performances, percent } = this.chronology();
    return [
      `Assajos ${rehearsals.attended}/${rehearsals.held}`,
      `Actuacions ${performances.attended}/${performances.held}`,
      percent === null ? '—' : `${percent}%`,
    ].join(' · ');
  });

  protected readonly minWidth = computed(
    () => this.chronology().columns.length * 1.5,
  );

  protected readonly drawn = computed(() => {
    const { columns } = this.chronology();
    const max = Math.max(0, ...columns.map((c) => c.figures));
    const step = Math.max(1, Math.ceil(columns.length / 10));
    return columns.map((column, index) => {
      const [, month, day] = column.date.split('-');
      return {
        eventId: column.eventId,
        mark: column.mark,
        debut: column.debut,
        selected: column.eventId === this.selectedEventId(),
        name: columnName(column),
        label: index % step === 0 ? `${day}/${month}` : '',
        markClass: markClass(column.mark, column.type),
        height:
          column.mark === 'FIGURES' && max > 0
            ? Math.round((column.figures / max) * 100)
            : null,
        glyph: MARK_GLYPHS[column.mark] ?? '',
      };
    });
  });
}
