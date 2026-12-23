import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { FigureZone } from '@muixer/shared';
import {
  injectCanvasTheme,
  NodeDrawingComponent,
  resolveNodeAppearance,
} from '@muixer/pinyes-render';

/** A position drawn as its node on the canvas, in the colours of its type. */
@Component({
  selector: 'app-position-chip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NodeDrawingComponent],
  host: { class: 'inline-flex items-center gap-1' },
  template: `
    <span class="relative block h-9 w-28 shrink-0">
      <app-node-drawing
        aria-hidden="true"
        [appearance]="appearance()"
        [sketchKey]="label()"
      />
    </span>
    <span class="sr-only">{{ label() }}</span>
    @if (count() !== null) {
      <span class="text-sm font-medium tabular-nums">×{{ count() }}</span>
    }
  `,
})
export class PositionChipComponent {
  readonly zone = input.required<FigureZone>();
  readonly positionType = input.required<string | null>();
  readonly label = input.required<string>();
  readonly count = input<number | null>(null);

  private readonly theme = injectCanvasTheme();

  protected readonly appearance = computed(() =>
    resolveNodeAppearance(
      {
        zone: this.zone(),
        positionType: this.positionType(),
        color: null,
        label: this.label(),
        mode: 'template',
      },
      this.theme(),
    ),
  );
}
