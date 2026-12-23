import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { EventType } from '@muixer/shared';
import { formatStatisticsDate } from '../statistics-format.util';

/** One computable event of the chronology. `average` is null until there are earlier events. */
export interface EventTimelinePoint {
  eventId: string;
  date: string;
  type: EventType;
  attended: number;
  average: number | null;
  /** Omitted where the number of figures isn't known (General): the tooltip leaves it out. */
  figures?: number;
}

/** Static class maps: a rehearsal is primary, a performance accent. */
const TYPE_CLASSES: Record<EventType, string> = {
  [EventType.ASSAIG]: 'bg-primary',
  [EventType.ACTUACIO]: 'bg-accent',
};

/**
 * The average lines sit over the bars, so they use a tone that contrasts with both bar colours
 * (never primary/accent); the types are told apart by the dash: solid for assajos, dashed for
 * actuacions. The two types are never joined.
 */
const AVERAGE_STROKE_CLASS = 'stroke-base-content';
const AVERAGE_DOT_CLASS = 'bg-base-content';
const ACTUACIO_DASH = '6 4';

const TYPE_TEXT: Record<EventType, string> = {
  [EventType.ASSAIG]: 'Assaig',
  [EventType.ACTUACIO]: 'Actuació',
};

interface DrawnPoint {
  eventId: string;
  label: string;
  /** The «dd/mm» text is only shown on every `labelStep`-th column so dense charts don't clip. */
  showLabel: boolean;
  barClass: string;
  barStyle: string;
  dotClass: string;
  type: EventType;
  title: string;
  /** Centre of the column, in % of the width. */
  x: number;
  /** Height of the average, in % of the chart; null when there is none. */
  y: number | null;
}

/**
 * Chronology of the events (no chart library): bars are the attendees, the line is the average
 * of the previous events of the same type. The tooltip of each column gives the date, the
 * attendees, the average and the number of figures.
 */
@Component({
  selector: 'app-event-timeline-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (drawn().length === 0) {
      <p class="text-sm text-base-content/60" data-testid="timeline-empty">
        Encara no hi ha events per mostrar.
      </p>
    } @else {
      <div class="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-base-content/60">
        <span class="inline-flex items-center gap-1"
          ><span class="inline-block size-3 rounded-sm bg-primary"></span>assaig</span
        >
        <span class="inline-flex items-center gap-1"
          ><span class="inline-block size-3 rounded-sm bg-accent"></span>actuació</span
        >
        @for (line of lineKeys; track line.type) {
          <span class="inline-flex items-center gap-1"
            ><span
              class="inline-block w-4 border-t-2 border-base-content"
              [class.border-dashed]="line.dashed"
            ></span
            >{{ averageLabel() }} ({{ line.label }})</span
          >
        }
      </div>
      <div class="overflow-x-auto">
        <div class="relative h-48" [style.min-width.rem]="minWidth()">
          <div class="flex h-full items-end" role="list">
            @for (point of drawn(); track point.eventId) {
              <div
                class="flex h-full min-w-6 flex-1 items-end justify-center"
                role="listitem"
                tabindex="0"
                data-testid="timeline-bar"
                [attr.title]="point.title"
                [attr.aria-label]="point.title"
              >
                <div
                  data-bar
                  class="w-3/4 rounded-t-sm"
                  [class]="point.barClass"
                  [attr.style]="point.barStyle"
                ></div>
              </div>
            }
          </div>
          <svg
            class="pointer-events-none absolute inset-0 size-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            @for (line of lines(); track line.type) {
              <polyline
                data-testid="timeline-line"
                class="fill-none"
                [class]="AVERAGE_STROKE_CLASS"
                [attr.stroke-dasharray]="line.dash"
                [attr.data-type]="line.type"
                stroke-width="2"
                vector-effect="non-scaling-stroke"
                [attr.points]="line.points"
              />
            }
          </svg>
          @for (point of withAverage(); track point.eventId) {
            <span
              data-testid="timeline-dot"
              class="pointer-events-none absolute size-2 -translate-x-1/2 translate-y-1/2 rounded-full"
              [class]="point.dotClass"
              [style.left.%]="point.x"
              [style.bottom.%]="point.y"
            ></span>
          }
        </div>
        <div class="flex" [style.min-width.rem]="minWidth()">
          @for (point of drawn(); track point.eventId) {
            <span
              class="min-w-6 flex-1 overflow-visible whitespace-nowrap text-center text-xs text-base-content/60"
            >{{ point.showLabel ? point.label : '' }}</span
            >
          }
        </div>
      </div>
    }
  `,
})
export class EventTimelineChartComponent {
  protected readonly AVERAGE_STROKE_CLASS = AVERAGE_STROKE_CLASS;
  readonly points = input.required<EventTimelinePoint[]>();
  /** What the lines are, in the legend and the tooltip: it differs per tab. */
  readonly averageLabel = input('Mitjana');
  /** What the bars count, in the tooltip. */
  readonly valueLabel = input('Assistents');

  protected readonly minWidth = computed(() => this.points().length * 1.5);

  protected readonly drawn = computed<DrawnPoint[]>(() => {
    const points = this.points();
    const max = Math.max(
      0,
      ...points.flatMap((p) => [p.attended, p.average ?? 0]),
    );
    const percent = (value: number) =>
      max > 0 ? Math.round((value / max) * 1000) / 10 : 0;
    const step = Math.max(1, Math.ceil(points.length / 10));
    return points.map((p, index) => {
      const [, month, day] = p.date.split('-');
      return {
        eventId: p.eventId,
        label: `${day}/${month}`,
        showLabel: index % step === 0,
        barClass: TYPE_CLASSES[p.type],
        barStyle: `height: ${percent(p.attended)}%`,
        dotClass: AVERAGE_DOT_CLASS,
        type: p.type,
        title:
          `${TYPE_TEXT[p.type]} ${formatStatisticsDate(p.date)}\n` +
          `${this.valueLabel()}: ${p.attended}\n` +
          `${this.averageLabel()}: ${p.average === null ? 'sense mitjana' : Math.round(p.average * 10) / 10}` +
          (p.figures === undefined ? '' : `\nFigures: ${p.figures}`),
        x: ((index + 0.5) / points.length) * 100,
        y: p.average === null ? null : percent(p.average),
      };
    });
  });

  protected readonly withAverage = computed(() =>
    this.drawn().filter((p): p is DrawnPoint & { y: number } => p.y !== null),
  );

  /** Legend entries: one line per event type. */
  protected readonly lineKeys = [
    { type: EventType.ASSAIG, label: 'assajos', dashed: false },
    { type: EventType.ACTUACIO, label: 'actuacions', dashed: true },
  ];

  /** One polyline per event type through its own averages; a type with a single average has none. */
  protected readonly lines = computed(() =>
    this.lineKeys
      .map(({ type }) => {
        const own = this.withAverage().filter((p) => p.type === type);
        return {
          type,
          count: own.length,
          dash: type === EventType.ACTUACIO ? ACTUACIO_DASH : null,
          points: own.map((p) => `${p.x},${100 - p.y}`).join(' '),
        };
      })
      .filter((line) => line.count >= 2),
  );
}
