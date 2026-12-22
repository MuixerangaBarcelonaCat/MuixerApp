import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

export type ChartTone =
  | 'primary'
  | 'accent'
  | 'success'
  | 'muted'
  | 'female'
  | 'male'
  | 'other';

interface ChartSegment {
  /** null = no data (grouped mode shows «–» and no bar). */
  value: number | null;
  tone: ChartTone;
  /** What the segment counts («adults»): read out in the tooltip and the aria-label. */
  name?: string;
}

interface ChartNote {
  text: string;
  tone: 'success' | 'error';
}

export interface ChartBar {
  label: string;
  segments: ChartSegment[];
  /** Muted line under the bar. */
  caption?: string;
  /** Coloured lines under the bar (e.g. «+22» / «−15»). */
  notes?: ChartNote[];
  /** Extra sentence for the tooltip and the aria-label (e.g. «3 entrades, 2 eixides»). */
  details?: string;
}

const TONE_CLASSES: Record<ChartTone, string> = {
  primary: 'bg-primary',
  accent: 'bg-accent',
  success: 'bg-success',
  muted: 'bg-base-content/20',
  female: 'bg-gender-female',
  male: 'bg-info',
  other: 'bg-gender-other',
};

/** Ink that stays readable on top of each tone, light and dark. */
const TEXT_CLASSES: Record<ChartTone, string> = {
  primary: 'text-primary-content',
  accent: 'text-accent-content',
  success: 'text-success-content',
  muted: 'text-base-content',
  female: 'text-white',
  male: 'text-info-content',
  other: 'text-white',
};

/** A stacked segment shorter than this share of the chart gets no number inside. */
const MIN_LABEL_HEIGHT = 12;

const NOTE_CLASSES: Record<ChartNote['tone'], string> = {
  success: 'text-success',
  error: 'text-error',
};

interface DrawnSegment {
  text: string;
  height: string;
  class: string;
  /** Number printed inside the segment; empty when it is too short for it. */
  inner: string;
}

interface DrawnBar {
  label: string;
  caption: string | null;
  notes: { text: string; class: string }[];
  total: string;
  segments: DrawnSegment[];
  ariaLabel: string;
  tip: string;
  emphasized: boolean;
}

/** Non-breaking space: keeps an empty line's height. */
const BLANK = '\u00a0';

const format = (value: number | null, unit = '') =>
  value === null ? '–' : `${Math.round(value)}${unit}`;

const named = (bar: ChartBar, unit: string, sep: string) =>
  bar.segments
    .map((s) => (s.name ? `${s.name} ` : '') + format(s.value, unit))
    .join(sep);

/** Total (stacked bars with named segments only) and details, after the segments. */
const summary = (
  bar: ChartBar,
  total: number,
  grouped: boolean,
  sep: string,
) => {
  const named = !grouped && bar.segments.some((s) => s.name);
  return (
    (named ? `${sep}total ${Math.round(total)}` : '') +
    (bar.details ? `${sep}${bar.details}` : '')
  );
};

/**
 * Vertical CSS bar chart (no chart library): stacked segments with their total on top, or
 * `grouped` columns side by side with one value each. Heights scale to the tallest bar (or to `max`); the last
 * bar keeps its colours and the others are muted when `highlightLast` is on.
 */
@Component({
  selector: 'app-statistics-bar-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <div class="flex items-end gap-1.5 overflow-x-auto" role="list">
      @for (bar of drawn(); track $index) {
        <div
          class="flex min-w-10 flex-1 flex-col items-center gap-0.5"
          role="listitem"
          data-testid="chart-bar"
          [attr.aria-label]="bar.ariaLabel"
        >
          <div
            class="tooltip tooltip-bottom flex h-48 w-full items-end justify-center gap-1 pt-5 before:z-10"
            tabindex="0"
            [attr.data-tip]="bar.tip"
          >
            @if (grouped()) {
              @for (segment of bar.segments; track $index) {
                <div
                  class="flex h-full w-4 flex-col items-center justify-end gap-0.5"
                >
                  <span
                    class="text-xs tabular-nums"
                    data-testid="chart-value"
                    >{{ segment.text }}</span
                  >
                  <div
                    data-segment
                    class="w-full rounded-t-sm"
                    [class]="segment.class"
                    [style.height]="segment.height"
                  ></div>
                </div>
              }
            } @else {
              <!-- column-reverse: the first segment sits at the bottom, the total above the last one. -->
              <div
                class="flex h-full w-3/4 flex-col-reverse items-center justify-start"
              >
                @for (segment of bar.segments; track $index; let last = $last) {
                  <div
                    data-segment
                    class="flex w-full shrink-0 items-center justify-center overflow-hidden text-xs tabular-nums"
                    [class]="segment.class + (last ? ' rounded-t' : '')"
                    [style.height]="segment.height"
                  >
                    {{ segment.inner }}
                  </div>
                }
                <span
                  class="mb-0.5 text-xs font-bold tabular-nums"
                  data-testid="chart-value"
                  >{{ bar.total }}</span
                >
              </div>
            }
          </div>
          <!-- Notes and caption are padded to the same number of lines on every bar (baseline). -->
          @for (note of bar.notes; track $index) {
            <span
              class="text-xs tabular-nums"
              data-testid="chart-line"
              [class]="note.class"
              >{{ note.text }}</span
            >
          }
          @if (bar.caption !== null) {
            <span
              class="text-xs text-base-content/60"
              data-testid="chart-line"
              >{{ bar.caption }}</span
            >
          }
          <span
            class="truncate text-xs"
            data-testid="chart-label"
            [class]="
              bar.emphasized
                ? 'font-bold text-base-content'
                : 'text-base-content/60'
            "
            >{{ bar.label }}</span
          >
        </div>
      }
    </div>
  `,
})
export class StatisticsBarChartComponent {
  readonly bars = input.required<ChartBar[]>();
  readonly highlightLast = input(true);
  /** Bold label on the last bar (keeps every bar coloured, unlike `highlightLast`). */
  readonly emphasizeLast = input(false);
  readonly grouped = input(false);
  /** Suffix of every value (e.g. «%»). */
  readonly unit = input('');
  /** Fixed value of a full-height bar (e.g. 100 for percentages); null = the tallest bar. */
  readonly max = input<number | null>(null);

  protected readonly drawn = computed<DrawnBar[]>(() => {
    const bars = this.bars();
    const grouped = this.grouped();
    const totals = bars.map((bar) =>
      bar.segments.reduce((sum, s) => sum + (s.value ?? 0), 0),
    );
    const peaks = grouped
      ? bars.flatMap((bar) => bar.segments.map((s) => s.value ?? 0))
      : totals;
    const max = this.max() ?? Math.max(0, ...peaks);
    const unit = this.unit();
    const percent = (value: number | null) =>
      `${max > 0 ? Math.round(((value ?? 0) / max) * 1000) / 10 : 0}%`;

    const noteSlots = Math.max(0, ...bars.map((bar) => bar.notes?.length ?? 0));
    const hasCaption = bars.some((bar) => bar.caption !== undefined);

    return bars.map((bar, index) => {
      const muted = this.highlightLast() && index < bars.length - 1;
      const total = totals[index];
      return {
        label: bar.label,
        caption: hasCaption ? (bar.caption ?? BLANK) : null,
        notes: Array.from({ length: noteSlots }, (_, i) => {
          const note = bar.notes?.[i];
          return note
            ? { text: note.text, class: NOTE_CLASSES[note.tone] }
            : { text: BLANK, class: '' };
        }),
        total: bar.segments.every((s) => s.value === null)
          ? '–'
          : format(total, unit),
        segments: bar.segments.map((s) => ({
          text: format(s.value, unit),
          height: percent(s.value),
          class:
            TONE_CLASSES[muted ? 'muted' : s.tone] +
            ' ' +
            TEXT_CLASSES[muted ? 'muted' : s.tone],
          inner:
            !grouped &&
            (s.value ?? 0) > 0 &&
            max > 0 &&
            ((s.value ?? 0) / max) * 100 >= MIN_LABEL_HEIGHT
              ? format(s.value, unit)
              : '',
        })),
        emphasized: this.emphasizeLast() && index === bars.length - 1,
        ariaLabel: `${bar.label}: ${named(bar, unit, ', ')}${summary(bar, totals[index], grouped, '; ')}`,
        tip: `${bar.label}: ${named(bar, unit, ' · ')}${summary(bar, totals[index], grouped, ' · ')}`,
      };
    });
  });
}
