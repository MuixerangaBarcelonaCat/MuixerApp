import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { EventType } from '@muixer/shared';
import { formatStatisticsDate } from '../statistics-format.util';

/** One event where the figure was done, and how many times (instances) there. */
export interface FigureLinePoint {
  eventId: string;
  /** 'YYYY-MM-DD' */
  date: string;
  type: EventType;
  times: number;
}

const TYPE_TEXT: Record<EventType, string> = {
  [EventType.ASSAIG]: 'Assaig',
  [EventType.ACTUACIO]: 'Actuació',
};

/** Static class maps: a rehearsal is a primary dot, a performance an accent diamond. */
const MARKER_CLASS: Record<EventType, string> = {
  [EventType.ASSAIG]: 'rounded-full bg-primary',
  [EventType.ACTUACIO]: 'rotate-45 rounded-[2px] bg-accent',
};

/**
 * Line chart (no chart library) of the times a figure was done per event, oldest first. Each
 * point is a button that selects the event; rehearsals and performances differ in colour and
 * shape. Events are evenly spaced, labelled with their date.
 */
@Component({
  selector: 'app-figure-line-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div
      class="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-base-content/60"
    >
      <span class="inline-flex items-center gap-1"
        ><span class="inline-block size-2.5 rounded-full bg-primary"></span
        >assaig</span
      >
      <span class="inline-flex items-center gap-1"
        ><span class="inline-block size-2.5 rotate-45 rounded-[2px] bg-accent"></span
        >actuació</span
      >
    </div>
    <div class="overflow-x-auto">
      <div class="flex" [style.min-width.rem]="minWidth()">
        <div
          class="relative mt-3 h-40 w-6 shrink-0 text-right text-xs text-base-content/60"
          aria-hidden="true"
        >
          @for (tick of ticks(); track tick.value) {
            <span
              class="absolute right-1 translate-y-1/2 tabular-nums"
              [style.bottom.%]="tick.y"
              >{{ tick.value }}</span
            >
          }
        </div>
        <div class="min-w-0 flex-1">
          <div class="relative mt-3 h-40 border-b border-base-content/20">
            @for (tick of ticks(); track tick.value) {
              <span
                class="absolute inset-x-0 border-t border-base-content/10"
                aria-hidden="true"
                [style.bottom.%]="tick.y"
              ></span>
            }
            <svg
              class="pointer-events-none absolute inset-0 size-full"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <polyline
                data-testid="figure-line"
                class="fill-none stroke-base-content/40"
                stroke-width="2"
                vector-effect="non-scaling-stroke"
                [attr.points]="line()"
              />
            </svg>
            @for (point of drawn(); track point.eventId) {
              <button
                type="button"
                class="absolute flex size-6 -translate-x-1/2 translate-y-1/2 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                data-testid="figure-point"
                [attr.data-type]="point.type"
                [attr.aria-label]="point.title"
                [attr.aria-pressed]="point.selected"
                [attr.title]="point.title"
                [style.left.%]="point.x"
                [style.bottom.%]="point.y"
                (click)="pointSelect.emit(point.eventId)"
              >
                <span
                  class="block size-3"
                  [class]="point.markerClass"
                  [class.ring-2]="point.selected"
                  [class.ring-base-content]="point.selected"
                  [class.ring-offset-1]="point.selected"
                ></span>
              </button>
            }
          </div>
          <div class="flex">
            @for (point of drawn(); track point.eventId) {
              <span
                class="min-w-6 flex-1 overflow-visible whitespace-nowrap text-center text-xs text-base-content/60"
                >{{ point.showLabel ? point.label : '' }}</span
              >
            }
          </div>
        </div>
      </div>
    </div>
  `,
})
export class FigureLineChartComponent {
  readonly points = input.required<FigureLinePoint[]>();
  readonly selectedEventId = input<string | null>(null);
  readonly pointSelect = output<string>();

  protected readonly minWidth = computed(() => this.points().length * 1.5 + 1.5);

  private readonly yMax = computed(() =>
    Math.max(1, ...this.points().map((p) => p.times)),
  );

  protected readonly ticks = computed(() => {
    const max = this.yMax();
    const values =
      max <= 5
        ? Array.from({ length: max + 1 }, (_, i) => i)
        : [0, Math.round(max / 2), max];
    return values.map((value) => ({ value, y: (value / max) * 100 }));
  });

  protected readonly drawn = computed(() => {
    const points = this.points();
    const max = this.yMax();
    const step = Math.max(1, Math.ceil(points.length / 10));
    return points.map((p, index) => {
      const [, month, day] = p.date.split('-');
      const date = formatStatisticsDate(p.date);
      return {
        eventId: p.eventId,
        type: p.type,
        label: `${day}/${month}`,
        showLabel: index % step === 0,
        markerClass: MARKER_CLASS[p.type],
        selected: p.eventId === this.selectedEventId(),
        title: `${TYPE_TEXT[p.type]} ${date}: ${p.times} ${p.times === 1 ? 'vegada' : 'vegades'}`,
        x: ((index + 0.5) / points.length) * 100,
        y: (p.times / max) * 100,
      };
    });
  });

  protected readonly line = computed(() =>
    this.drawn()
      .map((p) => `${p.x},${100 - p.y}`)
      .join(' '),
  );
}
