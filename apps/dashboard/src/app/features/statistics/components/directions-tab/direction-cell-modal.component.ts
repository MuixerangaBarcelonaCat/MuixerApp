import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { DirectionEntry, EventType } from '@muixer/shared';
import { BadgeComponent, ModalComponent } from '@muixer/ui';
import { formatStatisticsDate } from '../statistics-format.util';

/** Instances of one figure with the same directors and children, so nobody is paired wrongly. */
interface FigureLine {
  id: string;
  name: string;
  times: number;
  directorIds: string[];
  childIds: string[];
}

/** The entries behind one cell of the «Direccions» grid: one block per event, newest first. */
@Component({
  selector: 'app-direction-cell-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, BadgeComponent, ModalComponent],
  template: `
    <lib-modal
      size="md"
      [title]="title()"
      [open]="open()"
      (closed)="closed.emit()"
    >
      <ul class="flex flex-col gap-3">
        @for (event of events(); track event.eventId) {
          <li class="flex flex-col gap-1">
            <div class="flex items-center gap-2">
              <a
                class="link link-primary font-semibold"
                [routerLink]="['/statistics/events', event.eventId]"
                >{{ event.date }}</a
              >
              <lib-badge
                size="sm"
                [variant]="event.isRehearsal ? 'primary' : 'accent'"
                >{{ event.isRehearsal ? 'Assaig' : 'Actuació' }}</lib-badge
              >
            </div>
            @for (figure of event.figures; track figure.id) {
              <p class="text-sm">
                <span class="font-medium"
                  >{{ figure.name }} ×{{ figure.times }}:</span
                >
                <span class="text-base-content/70">
                  {{ figure.directors }}</span
                >
                @if (figure.children) {
                  <span class="block text-base-content/70">
                    Infants: {{ figure.children }}</span
                  >
                }
              </p>
            }
          </li>
        }
      </ul>
    </lib-modal>
  `,
})
export class DirectionCellModalComponent {
  readonly open = input.required<boolean>();
  readonly title = input.required<string>();
  /** Newest first. */
  readonly entries = input.required<DirectionEntry[]>();
  readonly aliases = input.required<Map<string, string>>();
  readonly closed = output<void>();

  protected readonly events = computed(() => {
    const events = new Map<
      string,
      { entry: DirectionEntry; figures: Map<string, FigureLine> }
    >();
    for (const entry of this.entries()) {
      let event = events.get(entry.eventId);
      if (!event) {
        event = { entry, figures: new Map() };
        events.set(entry.eventId, event);
      }
      const id = [
        entry.templateId,
        [...entry.directorIds].sort().join(),
        [...entry.childIds].sort().join(),
      ].join('|');
      let line = event.figures.get(id);
      if (!line) {
        line = {
          id,
          name: entry.templateName,
          times: 0,
          directorIds: entry.directorIds,
          childIds: entry.childIds,
        };
        event.figures.set(id, line);
      }
      line.times++;
    }

    const names = (ids: string[]) =>
      ids.map((id) => this.aliases().get(id) ?? id).join(', ');

    return Array.from(events, ([eventId, { entry, figures }]) => ({
      eventId,
      date: formatStatisticsDate(entry.date),
      isRehearsal: entry.type === EventType.ASSAIG,
      figures: Array.from(figures.values(), (f) => ({
        id: f.id,
        name: f.name,
        times: f.times,
        directors: names(f.directorIds),
        children: names(f.childIds),
      })),
    }));
  });
}
