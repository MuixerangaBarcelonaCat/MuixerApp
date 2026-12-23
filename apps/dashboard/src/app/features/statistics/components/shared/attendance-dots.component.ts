import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { EventType, RecentOutcome, RecentOutcomeDot } from '@muixer/shared';
import { formatStatisticsDate } from '../statistics-format.util';

/** Static class maps: a rehearsal is a square, a performance a circle with an «A». */
const DOT_SHAPE_CLASSES: Record<EventType, string> = {
  [EventType.ASSAIG]: 'inline-block size-3.5 rounded-sm',
  [EventType.ACTUACIO]:
    'inline-flex size-4 items-center justify-center rounded-full text-xs font-bold leading-none',
};

const DOT_OUTCOME_CLASSES: Record<RecentOutcome, string> = {
  ATTENDED: 'bg-success/50 text-success-content',
  MISSED: 'bg-error text-error-content',
  DECLINED: 'bg-base-content/20 text-base-content',
};

const OUTCOME_TEXT: Record<RecentOutcome, string> = {
  ATTENDED: 'va vindre',
  MISSED: 'no va vindre (sense resposta o havia dit «Vaig»)',
  DECLINED: 'va avisar que no venia',
};

const TYPE_TEXT: Record<EventType, string> = {
  [EventType.ASSAIG]: 'Assaig',
  [EventType.ACTUACIO]: 'Actuació',
};

/**
 * Strip of a person's last events, one dot each (green came, red missed with no answer, grey
 * warned). The tooltip gives the date, the type and the outcome.
 */
@Component({
  selector: 'app-attendance-dots',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-wrap items-center gap-1', role: 'list' },
  template: `
    @for (dot of drawn(); track dot.eventId) {
      <span
        role="listitem"
        data-testid="attendance-dot"
        [class]="dot.class"
        [attr.title]="dot.title"
        ><span aria-hidden="true">{{ dot.mark }}</span
        ><span class="sr-only">{{ dot.title }}</span></span
      >
    }
  `,
})
export class AttendanceDotsComponent {
  readonly recent = input.required<RecentOutcomeDot[]>();

  protected readonly drawn = computed(() =>
    this.recent().map((r) => ({
      eventId: r.eventId,
      class: `${DOT_SHAPE_CLASSES[r.eventType]} ${DOT_OUTCOME_CLASSES[r.outcome]}`,
      mark: r.eventType === EventType.ACTUACIO ? 'A' : '',
      title: `${TYPE_TEXT[r.eventType]} ${formatStatisticsDate(r.eventDate)}: ${OUTCOME_TEXT[r.outcome]}`,
    })),
  );
}
