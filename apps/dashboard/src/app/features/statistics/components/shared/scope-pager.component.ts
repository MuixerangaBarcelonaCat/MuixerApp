import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { ButtonComponent } from '@muixer/ui';
import { ChevronLeft, ChevronRight, LucideAngularModule } from 'lucide-angular';

/**
 * «Total · ◀ season ▶» selector shared by the General charts and rankings. `value` is a season id,
 * or `null` for the whole history; without `showTotal` a null value shows the newest season.
 */
@Component({
  selector: 'app-scope-pager',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, LucideAngularModule],
  template: `
    <div class="flex items-center gap-1" data-testid="scope-pager">
      @if (showTotal()) {
        <span data-testid="scope-total">
          <lib-button
            variant="primary"
            size="sm"
            [outline]="value() !== null"
            [ariaPressed]="value() === null"
            (clicked)="valueChange.emit(null)"
            >Total</lib-button
          >
        </span>
      }
      <span data-testid="scope-prev">
        <lib-button
          variant="neutral"
          ghost
          size="sm"
          shape="square"
          ariaLabel="Temporada anterior"
          [disabled]="previous() === undefined"
          (clicked)="valueChange.emit(previous() ?? null)"
        >
          <lucide-icon [img]="ChevronLeft" [size]="16" aria-hidden="true" />
        </lib-button>
      </span>
      <span
        class="min-w-20 text-center text-sm font-medium"
        aria-live="polite"
        >{{ label() }}</span
      >
      <span data-testid="scope-next">
        <lib-button
          variant="neutral"
          ghost
          size="sm"
          shape="square"
          ariaLabel="Temporada següent"
          [disabled]="next() === undefined"
          (clicked)="valueChange.emit(next() ?? null)"
        >
          <lucide-icon [img]="ChevronRight" [size]="16" aria-hidden="true" />
        </lib-button>
      </span>
    </div>
  `,
})
export class ScopePagerComponent {
  protected readonly ChevronLeft = ChevronLeft;
  protected readonly ChevronRight = ChevronRight;

  /** Oldest first. */
  readonly seasons = input.required<{ id: string; name: string }[]>();
  readonly value = input.required<string | null>();
  readonly showTotal = input(true);
  readonly valueChange = output<string | null>();

  /** Index of the shown season; -1 = Total. Without Total, null/unknown falls to the newest. */
  private readonly index = computed(() => {
    const seasons = this.seasons();
    const found = seasons.findIndex((s) => s.id === this.value());
    if (found >= 0) return found;
    return this.showTotal() ? -1 : seasons.length - 1;
  });

  protected readonly label = computed(() => {
    const i = this.index();
    return i < 0 ? 'Total' : (this.seasons()[i]?.name ?? 'Total');
  });

  protected readonly previous = computed<string | undefined>(() => {
    const seasons = this.seasons();
    const i = this.index();
    if (seasons.length === 0) return undefined;
    if (i < 0) return seasons[seasons.length - 1].id;
    return i > 0 ? seasons[i - 1].id : undefined;
  });

  protected readonly next = computed<string | undefined>(() => {
    const seasons = this.seasons();
    const i = this.index();
    return i >= 0 && i < seasons.length - 1 ? seasons[i + 1].id : undefined;
  });
}
