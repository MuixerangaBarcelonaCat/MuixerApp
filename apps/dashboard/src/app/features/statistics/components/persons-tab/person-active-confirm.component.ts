import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonComponent, ModalComponent } from '@muixer/ui';

/**
 * Confirmation before marking a person active or inactive from Estadístiques. Purely
 * presentational: the caller does the update on `confirmed`. Closing the dialog any other way
 * (Escape, backdrop, ✕) is a `cancelled`.
 */
@Component({
  selector: 'app-statistics-person-active-confirm',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, ModalComponent],
  template: `
    <lib-modal [open]="open()" [title]="action()" size="sm" (closed)="cancelled.emit()">
      @if (activate()) {
        <p class="text-sm">
          Voleu marcar <b>{{ alias() }}</b> com a activa? Tornarà a eixir entre les persones que es poden assignar
          a les figures i a les llistes d'estadístiques.
        </p>
      } @else {
        <p class="text-sm">
          Voleu marcar <b>{{ alias() }}</b> com a inactiva? Deixarà d'eixir entre les persones que es poden assignar
          a les figures i a les llistes d'estadístiques. El seu historial es manté i la podeu tornar a activar des
          d'ací o des de la seua fitxa.
        </p>
      }
      <div modalFooter class="flex gap-2">
        <lib-button variant="ghost" size="sm" (clicked)="cancelled.emit()">Cancel·la</lib-button>
        <lib-button [variant]="activate() ? 'primary' : 'error'" size="sm" (clicked)="confirmed.emit()">{{
          action()
        }}</lib-button>
      </div>
    </lib-modal>
  `,
})
export class PersonActiveConfirmComponent {
  readonly open = input(false);
  readonly alias = input('');
  /** true = mark active again; false = mark inactive. */
  readonly activate = input(false);

  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  protected readonly action = computed(() => (this.activate() ? 'Marcar com a activa' : 'Marcar com a inactiva'));
}
