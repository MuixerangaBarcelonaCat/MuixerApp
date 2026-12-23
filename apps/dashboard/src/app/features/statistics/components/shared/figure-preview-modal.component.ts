import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  AssignmentDetail,
  PinyaProjectionComponent,
  ProjectionSegmentData,
  TroncNodeItem,
  TroncViewComponent,
} from '@muixer/pinyes-render';
import {
  computeSegmentDisplayName,
  FigureZone,
  ImportScope,
  isNodeVisibleByModeAndCordons,
} from '@muixer/shared';
import {
  AlertComponent,
  ButtonComponent,
  ButtonGroupComponent,
  ModalComponent,
} from '@muixer/ui';
import { EventSegmentService } from '../../../pinyes/services/event-segment.service';
import { ProjectionService } from '../../../pinyes/services/projection.service';

/** One place of the event where the figure was done: its segment and instance. */
interface FigureOccurrence {
  segmentId: string;
  instanceId: string;
  label: string;
}

const SCOPES: { scope: ImportScope; label: string }[] = [
  { scope: ImportScope.ALL, label: 'Figura' },
  { scope: ImportScope.PINYA, label: 'Pinya' },
  { scope: ImportScope.TRONC, label: 'Tronc' },
];

/**
 * Read-only look at a figure as it was done in an event: pinya and tronc, like the preview of
 * «Importar pinya». A figure done more than once (several segments) offers each one.
 */
@Component({
  selector: 'app-figure-preview-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    ButtonComponent,
    ButtonGroupComponent,
    ModalComponent,
    PinyaProjectionComponent,
    TroncViewComponent,
  ],
  template: `
    <lib-modal
      size="full"
      [title]="templateName()"
      [open]="open()"
      (closed)="closed.emit()"
    >
      <div class="flex h-full min-h-[60vh] flex-col gap-2" data-testid="figure-preview">
        @if (error()) {
          <lib-alert variant="error">{{ error() }}</lib-alert>
        } @else if (loading()) {
          <div
            class="flex flex-1 items-center justify-center"
            role="status"
            aria-label="S'està carregant la figura"
          >
            <span class="loading loading-spinner loading-md text-primary"></span>
          </div>
        } @else if (occurrences().length === 0) {
          <p class="text-sm text-base-content/60" data-testid="figure-preview-empty">
            Esta figura encara no té la distribució guardada en l'event.
          </p>
        } @else {
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div data-testid="figure-preview-scope">
              <lib-button-group>
                @for (option of scopes; track option.scope) {
                  <lib-button
                    joinItem
                    outlineMode
                    variant="primary"
                    size="xs"
                    [active]="scope() === option.scope"
                    [ariaPressed]="scope() === option.scope"
                    (clicked)="scope.set(option.scope)"
                    >{{ option.label }}</lib-button
                  >
                }
              </lib-button-group>
            </div>
            @if (occurrences().length > 1) {
              <div data-testid="figure-preview-occurrences">
                <lib-button-group>
                  @for (occurrence of occurrences(); track occurrence.instanceId) {
                    <lib-button
                      joinItem
                      outlineMode
                      variant="neutral"
                      size="xs"
                      [active]="occurrence.instanceId === selected()?.instanceId"
                      (clicked)="select(occurrence)"
                      >{{ occurrence.label }}</lib-button
                    >
                  }
                </lib-button-group>
              </div>
            }
          </div>

          <div class="relative flex min-h-[50vh] flex-1 flex-col overflow-hidden rounded-box bg-base-200/40">
            @if (projectionLoading()) {
              <div class="absolute inset-0 flex items-center justify-center">
                <span class="loading loading-spinner loading-md text-primary"></span>
              </div>
            } @else if (projection(); as data) {
              @if (scope() === ImportScope.TRONC) {
                <app-tronc-view
                  class="block h-full w-full"
                  mode="projection"
                  [troncNodes]="troncNodes()"
                  [baseNodes]="baseNodes()"
                  [directionNodes]="directionNodes()"
                  [assignments]="assignments()"
                />
              } @else {
                <lib-pinya-projection
                  class="block h-full w-full"
                  [data]="data"
                  [instanceId]="selected()!.instanceId"
                  [scope]="scope()"
                />
              }
            }
          </div>
        }
      </div>
      <div modalFooter>
        <lib-button variant="ghost" size="sm" (clicked)="closed.emit()"
          >Tanca</lib-button
        >
      </div>
    </lib-modal>
  `,
})
export class FigurePreviewModalComponent {
  private readonly segments = inject(EventSegmentService);
  private readonly projections = inject(ProjectionService);

  readonly open = input(false);
  readonly eventId = input.required<string>();
  readonly templateId = input.required<string>();
  readonly templateName = input('');
  /** Optional: opens straight at this segment (and instance) instead of the first one. */
  readonly segmentId = input<string | null>(null);
  readonly instanceId = input<string | null>(null);
  readonly closed = output<void>();

  protected readonly ImportScope = ImportScope;
  protected readonly scopes = SCOPES;

  protected readonly scope = signal<ImportScope>(ImportScope.ALL);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly occurrences = signal<FigureOccurrence[]>([]);
  protected readonly selected = signal<FigureOccurrence | null>(null);
  protected readonly projection = signal<ProjectionSegmentData | null>(null);
  protected readonly projectionLoading = signal(false);

  constructor() {
    // Opening (or changing figure) looks the figure up in the event's segments.
    effect(() => {
      if (!this.open()) return;
      const eventId = this.eventId();
      const templateId = this.templateId();
      this.segmentId();
      this.instanceId();
      untracked(() => this.load(eventId, templateId));
    });
  }

  private load(eventId: string, templateId: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.occurrences.set([]);
    this.selected.set(null);
    this.projection.set(null);
    this.scope.set(ImportScope.ALL);
    this.segments.getByEvent(eventId).subscribe({
      next: ({ data }) => {
        const found = data.flatMap((segment) =>
          segment.instances
            .filter((i) => i.figureTemplate?.id === templateId && i.snapshotted)
            .map((instance) => ({
              segmentId: segment.id,
              instanceId: instance.id,
              label: computeSegmentDisplayName(segment.name, segment.instances),
            })),
        );
        this.occurrences.set(numberRepeated(found));
        this.loading.set(false);
        const numbered = this.occurrences();
        const wantedInstance = this.instanceId();
        const wantedSegment = this.segmentId();
        const preferred =
          numbered.find((o) => wantedInstance !== null && o.instanceId === wantedInstance) ??
          numbered.find((o) => wantedSegment !== null && o.segmentId === wantedSegment) ??
          numbered[0];
        if (preferred) this.select(preferred);
      },
      error: () => {
        this.error.set("No s'ha pogut carregar la figura.");
        this.loading.set(false);
      },
    });
  }

  protected select(occurrence: FigureOccurrence): void {
    this.selected.set(occurrence);
    this.projection.set(null);
    this.projectionLoading.set(true);
    this.projections
      .getProjection(this.eventId(), occurrence.segmentId)
      .subscribe({
        next: (data) => {
          this.projection.set(data);
          this.projectionLoading.set(false);
        },
        error: () => {
          this.error.set("No s'ha pogut carregar la figura.");
          this.projectionLoading.set(false);
        },
      });
  }

  private readonly instance = computed(() => {
    const id = this.selected()?.instanceId;
    return this.projection()?.instances.find((i) => i.id === id) ?? null;
  });

  protected readonly troncNodes = computed(
    () =>
      (this.instance()?.nodes.filter((n) => n.zone === FigureZone.TRONC) ??
        []) as TroncNodeItem[],
  );

  protected readonly baseNodes = computed(() => {
    const inst = this.instance();
    if (!inst) return [] as TroncNodeItem[];
    const opts = {
      figureMode: inst.figureMode,
      numberOfCordons: inst.numberOfCordons,
      cordonsObertsEnabled: true,
    };
    return inst.nodes.filter(
      (n) => n.zone === FigureZone.BASE && isNodeVisibleByModeAndCordons(n, opts),
    ) as TroncNodeItem[];
  });

  protected readonly directionNodes = computed(
    () =>
      (this.instance()?.nodes.filter((n) => n.zone === FigureZone.DIRECTION) ??
        []) as TroncNodeItem[],
  );

  protected readonly assignments = computed<AssignmentDetail[]>(
    () => this.instance()?.assignments ?? [],
  );
}

/** Tells apart equal labels by numbering them: «Pinets eixida (1)», «Pinets eixida (2)». */
function numberRepeated(occurrences: FigureOccurrence[]): FigureOccurrence[] {
  const total = new Map<string, number>();
  for (const o of occurrences) total.set(o.label, (total.get(o.label) ?? 0) + 1);
  const seen = new Map<string, number>();
  return occurrences.map((o) => {
    if ((total.get(o.label) ?? 0) < 2) return o;
    const n = (seen.get(o.label) ?? 0) + 1;
    seen.set(o.label, n);
    return { ...o, label: `${o.label} (${n})` };
  });
}
