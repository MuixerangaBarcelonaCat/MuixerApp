import { TroncViewComponent, TroncNodeItem, SegmentNodeRef, targetTabForZone, computeFigureBoundingBoxes, FigureBoundingBox, getFigureColor, getFigureBand, FigureBand, PinnedCardComponent, injectCanvasTheme, AssignmentDetail, AttendanceStatus, AvailablePerson, AvailablePersonPosition, ConflictPlacement, NodeLegendComponent, DisplayModeKeyComponent, heightDomain, personDisplayFacts } from '@muixer/pinyes-render';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, HostListener, OnInit, ViewChild, computed, inject, input, output, signal } from '@angular/core';
import { LucideAngularModule, Map as MapIcon, Plus, Undo2, Redo2 } from 'lucide-angular';
import { PersonPanelComponent } from '../../../person-panel/person-panel.component';
import { AlreadyAssignedDialogComponent } from '../../../already-assigned-dialog/already-assigned-dialog.component';
import { EditingNoticeComponent } from '../../../editing-notice/editing-notice.component';
import { MoveBannerComponent } from '../../../move-banner/move-banner.component';
import { DisplayModeSwitcherComponent, displayModeForKey } from '../../../display-mode-switcher/display-mode-switcher.component';
import { FigurePickerModalComponent, InstanceSelection } from '../../../figure-picker-modal/figure-picker-modal.component';
import { SegmentWorkspaceStateService, WorkspaceInstance } from '../../../../services/segment-workspace-state.service';
import { AssignmentStateService } from '../../../../services/assignment-state.service';
import { NodeAssignmentService } from '../../../../services/node-assignment.service';
import { SegmentFigureAddService } from '../../../../services/segment-figure-add.service';
import { SegmentAssignmentActionsService } from '../../../../services/segment-assignment-actions.service';
import { ButtonComponent, ModalComponent, ToastService } from '@muixer/ui';
import { LayoutService } from '../../../../../../core/services/layout.service';
import { UndoRedoService } from '../../../../services/undo-redo.service';
import {
  buildTroncBuckets,
  pickAdjacentNode,
  pickNextAssignableNode,
} from '../../../../utils/assignment-order.util';
import { DIRECTION_NODE_PRESETS, FigureZone, Gender, isNodeVisibleByModeAndCordons, EventPhase } from '@muixer/shared';

interface TroncFigure {
  instance: WorkspaceInstance;
  troncNodes: TroncNodeItem[];
  baseNodes: TroncNodeItem[];
  directionNodes: TroncNodeItem[];
  undrawnSupportNodes: TroncNodeItem[];
  color: string;
  /** The band behind the figure name at the top of its card. */
  band: FigureBand;
}

/**
 * Troncs tab of the segment workspace: one tronc-view per figure that has a
 * tronc, side by side, with a single shared person panel.
 */
/** Shared empty set, so an unmarked tronc view keeps the same input between change detections. */
const NO_NODES = new Set<string>();

@Component({
  selector: 'app-troncs-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NodeLegendComponent, DisplayModeKeyComponent, PinnedCardComponent, LucideAngularModule, TroncViewComponent, PersonPanelComponent, AlreadyAssignedDialogComponent, ButtonComponent, ModalComponent, MoveBannerComponent, EditingNoticeComponent, DisplayModeSwitcherComponent, FigurePickerModalComponent, NgTemplateOutlet],
  templateUrl: './troncs-tab.component.html',
  providers: [SegmentAssignmentActionsService],
})
export class TroncsTabComponent implements OnInit {
  readonly ws = inject(SegmentWorkspaceStateService);
  readonly otherEditorAliases = computed(() => this.ws.otherEditors().map((e) => e.alias));
  readonly state = inject(AssignmentStateService);
  private readonly assignmentService = inject(NodeAssignmentService);
  private readonly actions = inject(SegmentAssignmentActionsService);
  private readonly toast = inject(ToastService);
  private readonly undoRedo = inject(UndoRedoService);
  private readonly figureAdd = inject(SegmentFigureAddService);

  /** Touch devices get no side panel: tapping a node opens the person list in a modal instead. */
  readonly isTouch = inject(LayoutService).isTouch;
  /** Phones get no display-mode switcher: the panels stay in Posició (see `ws.effectiveDisplayMode`). */
  readonly isPhone = inject(LayoutService).isPhone;
  private readonly canvasTheme = injectCanvasTheme();

  readonly phase = input<EventPhase>('before');

  /** Emitted when "Anar-hi" targets a node that only exists in the Pinyes tab. */
  readonly crossTabSelect = output<{ tab: 'pinyes' | 'troncs'; ref: SegmentNodeRef }>();

  constructor() {
    this.actions.attach({
      select: (ref) => this.select(ref),
      clearSelection: () => this.clearSelection(),
      advanceToNextEmptyNode: (instanceId, nodeId) => this.advanceToNextEmptyNode(instanceId, nodeId),
    });
  }

  ngOnInit(): void {
    // Positions/cordons/mode may have changed in another tab (e.g. Distribució)
    // since the workspace's one-time load(); pull the latest on activation.
    this.ws.refresh();

    const pending = this.ws.pendingSelection();
    if (pending) {
      this.ws.pendingSelection.set(null);
      this.select(pending);
    }
  }

  @ViewChild('personPanel') private personPanel?: PersonPanelComponent;

  /**
   * The tronc view has no full-bleed canvas that swallows background clicks, so
   * clicks on the empty area around the figures fall through to the tab host.
   * Mirror the Pinyes canvas: deselect the current node and pull focus back to
   * the person search box, so the box is never left "orphaned" after an outside
   * click. Clicks on a tronc view, the person panel, or a control are ignored.
   */
  @HostListener('click', ['$event'])
  onBackgroundClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    // Moving a person: any press that isn't on a node (or the banner / person panel) cancels — even
    // inside a tronc view, whose own background click doesn't tell the tab anything.
    if (
      this.actions.movingAssignment() &&
      !target?.closest('[data-tronc-node-id], app-move-banner, app-person-panel')
    ) {
      this.actions.cancelMove();
    }
    if (target?.closest('app-tronc-view, app-person-panel, button, a, [role="button"], input')) {
      return;
    }
    this.clearSelection();
    this.personPanel?.focusSearch();
  }

  readonly MapIcon = MapIcon;
  readonly Plus = Plus;
  readonly Undo2 = Undo2;
  readonly Redo2 = Redo2;

  readonly canUndo = this.undoRedo.canUndo;
  readonly canRedo = this.undoRedo.canRedo;
  readonly undoDescription = this.undoRedo.undoDescription;
  readonly redoDescription = this.undoRedo.redoDescription;

  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    const isEditing =
      !!target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable);
    if (isEditing) return;

    const displayMode = this.isPhone() ? null : displayModeForKey(event);
    if (displayMode) {
      event.preventDefault();
      this.ws.setDisplayMode(displayMode);
      return;
    }

    if (event.key === 'Escape' && this.actions.movingAssignment()) {
      event.preventDefault();
      this.actions.cancelMove();
      return;
    }

    const isMod = event.ctrlKey || event.metaKey;
    if (isMod && event.key.toLowerCase() === 'z' && !event.shiftKey) {
      event.preventDefault();
      this.performUndo();
      return;
    }

    if (isMod && event.key.toLowerCase() === 'z' && event.shiftKey) {
      event.preventDefault();
      this.performRedo();
      return;
    }

    if (event.key === 'Tab') {
      event.preventDefault();
      this.navigateAdjacent(event.shiftKey ? -1 : 1);
    }
  }

  /**
   * Steps the selection to the node immediately before (`-1`) or after (`1`)
   * the current one, following the established tronc order and stopping on
   * every visible node (assigned nodes included). Wraps around at both ends.
   */
  navigateAdjacent(direction: 1 | -1): void {
    const ref = this.selectedRef();
    const instanceId = ref?.slotId ?? this.ws.selectedInstanceId() ?? this.ws.instances()[0]?.instanceId;
    if (!instanceId) return;
    const instance = this.instanceFor(instanceId);
    if (!instance) return;

    const visibleIds = new Set(
      this.ws
        .visibleNodesFor(instance)
        .filter((n) => n.zone !== FigureZone.PINYA && n.zone !== FigureZone.DECORATION)
        .map((n) => n.id),
    );
    const buckets = buildTroncBuckets(instance.nodes);
    const currentId = ref?.slotId === instanceId ? ref.nodeId : null;
    const next = pickAdjacentNode(buckets, currentId, direction, visibleIds);
    if (next) {
      this.select({ slotId: instanceId, nodeId: next.id });
    }
  }

  /** Ctrl+Z / undo button: reverses the most recent assign/unassign/move/swap. */
  performUndo(): void {
    this.actions.undo();
  }

  /** Ctrl+Shift+Z / redo button: re-applies the most recently undone action. */
  performRedo(): void {
    this.actions.redo();
  }

  readonly selectedRef = signal<SegmentNodeRef | null>(null);
  /**
   * Marks the node whose person is being moved (right-click / long-press), if any — in its own
   * figure only: pre-snapshot copies of one template share node ids.
   */
  private readonly moveSourceByInstance = computed(() => {
    const moving = this.actions.movingAssignment();
    return moving ? new Map([[moving.figureInstanceId, new Set([moving.node.id])]]) : new Map<string, Set<string>>();
  });

  highlightedNodeIds(instanceId: string): Set<string> {
    return this.moveSourceByInstance().get(instanceId) ?? NO_NODES;
  }

  readonly movingAlias = this.actions.movingAlias;

  cancelMove(): void {
    this.actions.cancelMove();
  }

  /**
   * Right-click (long press on touch) on a node: starts moving the person placed there, or — when a
   * move is already in progress — picks this node as the destination.
   */
  onTroncNodeContextMenu(instanceId: string, nodeId: string): void {
    const ref: SegmentNodeRef = { slotId: instanceId, nodeId };
    if (this.actions.movingAssignment()) {
      this.actions.completeMove(ref);
      return;
    }
    this.personPickerOpen.set(false);
    this.actions.startMove(ref);
  }

  readonly reassignDialog = signal<{
    personId: string;
    personAlias: string;
    oldInstanceId: string;
    oldAssignmentId: string;
    oldNodeId: string;
    oldNodeLabel: string;
    figureName: string;
    targetInstanceId: string;
    targetNodeId: string;
    /** All of this person's placements in the segment, for the multi-placement dialog (Phase 3). */
    placements: ConflictPlacement[];
  } | null>(null);

  readonly attendanceMap = computed(
    () => this.state.attendanceRegistry() as Map<string, AttendanceStatus>,
  );

  readonly personDetailsMap = computed(() => {
    const map = new Map<string, { positions: AvailablePersonPosition[]; isXicalla: boolean; notes: string | null; notesEmoji: string | null; gender: Gender | null }>();
    for (const p of this.state.confirmedPersons()) {
      map.set(p.id, { positions: p.positions, isXicalla: p.isXicalla, notes: p.notes, notesEmoji: p.notesEmoji, gender: p.gender });
    }
    return map;
  });

  readonly selectedNode = computed(() => {
    const ref = this.selectedRef();
    if (!ref) return null;
    return this.nodeFor(ref);
  });

  readonly selectedNodePositionType = computed(() => this.selectedNode()?.positionType ?? null);
  readonly selectedNodeZone = computed(() => this.selectedNode()?.zone ?? null);

  /** Touch: the person list modal, opened by tapping a node. */
  readonly personPickerOpen = signal(false);

  readonly personPickerTitle = computed(() => {
    const ref = this.selectedRef();
    return ref && this.actions.assignmentFor(ref) ? 'Canvia la persona' : 'Assigna una persona';
  });

  readonly figures = computed<TroncFigure[]>(() =>
    this.ws
      .instances()
      .map((instance) => {
        const visible = this.ws.visibleNodesFor(instance);
        return {
          instance,
          troncNodes: visible.filter((n) => n.zone === FigureZone.TRONC) as unknown as TroncNodeItem[],
          baseNodes: visible.filter(
            (n) => n.zone === FigureZone.BASE && isNodeVisibleByModeAndCordons(n, instance),
          ) as unknown as TroncNodeItem[],
          // REMAT draws no base, but the tronc's height links still point at it.
          undrawnSupportNodes: instance.nodes.filter(
            (n) => n.zone === FigureZone.BASE && !isNodeVisibleByModeAndCordons(n, instance),
          ) as unknown as TroncNodeItem[],
          directionNodes: visible.filter(
            (n) => n.zone === FigureZone.DIRECTION,
          ) as unknown as TroncNodeItem[],
          color: getFigureColor(instance.sortOrder),
          band: getFigureBand(instance.sortOrder, this.canvasTheme().mode),
        };
      })
      .filter((f) => f.troncNodes.length > 0 || f.baseNodes.length > 0 || f.directionNodes.length > 0),
  );

  /** The assignments on the nodes this tab's panels draw (tronc, base, directions; not the pinya). */
  readonly drawnAssignments = computed(() => {
    const drawn = new Set(
      this.figures().flatMap((f) =>
        [...f.troncNodes, ...f.baseNodes, ...f.directionNodes].map((n) => `${f.instance.instanceId}:${n.id}`),
      ),
    );
    return this.state.assignments().filter((a) => drawn.has(`${a.figureInstanceId}:${a.node.id}`));
  });

  /** Alçada: one ramp for every panel, from the shortest to the tallest person in the troncs. */
  readonly heightDomain = computed(() => heightDomain(this.drawnAssignments().map((a) => a.person.shoulderHeight)));

  /** The key counts what the panels color: one entry per staffed node in them. */
  readonly keyPeople = computed(() => {
    const sources = { attendance: this.attendanceMap(), nextPerformance: this.state.nextPerformanceRegistry(), details: this.personDetailsMap() };
    return this.drawnAssignments().map((a) => personDisplayFacts(a.person, sources));
  });

  // ── Minimap ──────────────────────────────────────────────────────────────

  /** Hidden by default on touch: the map would cover a big part of a small screen. */
  readonly minimapOpen = signal(!this.isTouch());

  readonly minimapBoxes = computed<(FigureBoundingBox & { color: string })[]>(() => {
    // From the pinya slots themselves, not `figures()`: a figure with a pinya but no tronc has a
    // box here and no tronc panel, and must still get its own color.
    const sortOrderBySlot = new Map(this.ws.pinyaSlots().map((slot) => [slot.slotId, slot.sortOrder]));
    return computeFigureBoundingBoxes(this.ws.pinyaSlots()).map((box) => ({
      ...box,
      color: getFigureColor(sortOrderBySlot.get(box.slotId) ?? 0),
    }));
  });

  readonly minimapViewBox = computed(() => {
    const boxes = this.minimapBoxes();
    if (boxes.length === 0) return '0 0 100 100';

    const padding = 20;
    const minX = Math.min(...boxes.map((b) => b.x)) - padding;
    const minY = Math.min(...boxes.map((b) => b.y)) - padding;
    const maxX = Math.max(...boxes.map((b) => b.x + b.width)) + padding;
    const maxY = Math.max(...boxes.map((b) => b.y + b.height)) + padding;
    return `${minX} ${minY} ${maxX - minX} ${maxY - minY}`;
  });

  toggleMinimap(): void {
    this.minimapOpen.update((v) => !v);
  }

  onTroncNodeSelected(instanceId: string, nodeId: string | null): void {
    // Moving a person: the next press is the destination (empty area cancels).
    if (this.actions.movingAssignment()) {
      if (nodeId) this.actions.completeMove({ slotId: instanceId, nodeId });
      else this.actions.cancelMove();
      return;
    }

    if (this.ws.isLocked()) return;

    if (!nodeId) {
      this.personPickerOpen.set(false);
      this.clearSelection();
      return;
    }
    const ref: SegmentNodeRef = { slotId: instanceId, nodeId };

    const clickedAssignment = this.assignmentFor(ref);

    if (clickedAssignment) {
      this.select(ref);
      this.openPersonPickerIfTouch();
      return;
    }

    const pendingPersonId = this.state.selectedPersonId();
    this.select(ref);
    if (pendingPersonId) {
      this.actions.assign(ref, pendingPersonId);
      return;
    }
    this.openPersonPickerIfTouch();
  }

  /** Touch: the person list modal opens on the tapped node. */
  private openPersonPickerIfTouch(): void {
    if (this.isTouch() && this.selectedRef()) this.personPickerOpen.set(true);
  }

  /** The modal was dismissed (close button, backdrop, Escape) or closed after a choice. */
  onPersonPickerClosed(): void {
    this.personPickerOpen.set(false);
    this.clearSelection();
  }

  /** Drag-and-drop: a person was dragged from `source` and dropped on `target`. */
  onNodeDropped(source: SegmentNodeRef, target: SegmentNodeRef): void {
    this.actions.drop(source, target);
  }

  onPersonSelected(person: AvailablePerson): void {
    if (this.ws.isLocked()) return;
    this.personPickerOpen.set(false);
    const ref = this.selectedRef();

    if (!ref) {
      this.state.setSelectedPersonId(person.id);
      return;
    }

    const existing = this.assignmentFor(ref);
    if (existing) {
      this.actions.unassignThenAssign(existing, ref, person.id);
    } else {
      this.actions.assign(ref, person.id);
    }
  }

  onAssignedPersonSelected(event: { personId: string; instanceId: string }): void {
    this.personPickerOpen.set(false);
    // Collect every placement of this person in this instance instead of a single
    // arbitrary `.find()` (§2). Today the per-instance unique constraint means at most
    // one, so `[0]` matches the old behaviour; from Fase 4 on the full list is consumed.
    const matches = this.state
      .assignments()
      .filter((a) => a.figureInstanceId === event.instanceId && a.person.id === event.personId);
    const assignment = matches[0];
    if (!assignment) return;

    const targetRef = this.selectedRef();
    if (targetRef) {
      if (!this.actions.wouldConflict(event.personId, targetRef)) {
        // Domain rule (D-«direcció pinya»): a direcció-pinya placement never conflicts with a
        // pinya placement of the same figure instance — assign directly, no dialog.
        this.actions.assign(targetRef, event.personId);
        return;
      }

      // figureName is shown as "X ja és <node> a <figureName>" — the figure the
      // person is CURRENTLY in, not the one they'd move to (that's targetInstanceId).
      const currentInstance = this.instanceFor(event.instanceId);
      this.reassignDialog.set({
        personId: event.personId,
        personAlias:
          assignment.person.alias || `${assignment.person.name} ${assignment.person.firstSurname}`,
        oldInstanceId: event.instanceId,
        oldAssignmentId: assignment.id,
        oldNodeId: assignment.node.id,
        oldNodeLabel: assignment.node.label,
        figureName: currentInstance?.label ?? '',
        targetInstanceId: targetRef.slotId,
        targetNodeId: targetRef.nodeId,
        placements: this.actions.placementsForPerson(event.personId),
      });
      return;
    }

    this.navigateToAssignment(assignment);
  }

  onReassignDialogClosed(): void {
    this.reassignDialog.set(null);
  }

  onReassignDialogView(): void {
    const dialog = this.reassignDialog();
    if (!dialog) return;
    this.reassignDialog.set(null);
    const assignment = this.state.assignments().find((a) => a.id === dialog.oldAssignmentId);
    if (assignment) this.navigateToAssignment(assignment);
  }

  /** D8 (Fase 5): keep both placements — the deliberate-friction path out of the dialog. */
  onReassignDialogAssignAnyway(): void {
    const dialog = this.reassignDialog();
    if (!dialog) return;
    this.reassignDialog.set(null);
    this.actions.assign({ slotId: dialog.targetInstanceId, nodeId: dialog.targetNodeId }, dialog.personId);
  }

  onReassignDialogConfirm(): void {
    const dialog = this.reassignDialog();
    if (!dialog) return;
    this.reassignDialog.set(null);

    this.actions.reassignAll(
      [
        { assignmentId: dialog.oldAssignmentId, instanceId: dialog.oldInstanceId },
        ...dialog.placements.map((p) => ({ assignmentId: p.assignmentId, instanceId: p.figureInstanceId })),
      ],
      { slotId: dialog.targetInstanceId, nodeId: dialog.targetNodeId },
      dialog.personId,
      { instanceId: dialog.oldInstanceId, nodeId: dialog.oldNodeId },
    );
  }

  private navigateToAssignment(assignment: AssignmentDetail): void {
    const ref: SegmentNodeRef = { slotId: assignment.figureInstanceId, nodeId: assignment.node.id };
    const targetTab = targetTabForZone(assignment.node.zone);
    if (targetTab === 'pinyes') {
      this.crossTabSelect.emit({ tab: 'pinyes', ref });
      return;
    }
    this.select(ref);
  }

  onUnassign(assignment: AssignmentDetail): void {
    this.personPickerOpen.set(false);
    this.actions.unassign(assignment);
  }

  onDirectionAdded(instanceId: string, event: { positionType: string }): void {
    if (this.ws.isLocked()) return;
    const preset = DIRECTION_NODE_PRESETS.find((p) => p.positionType === event.positionType);
    if (!preset) return;

    this.state.trackMutation(this.assignmentService
      .createAdHocNode(instanceId, {
        zone: preset.zone,
        positionType: preset.positionType ?? undefined,
        label: preset.label,
        x: 0,
        y: 0,
        width: preset.width,
        height: preset.height,
        shape: preset.shape,
      }))
      .subscribe({
        next: (created) => {
          this.ws.refreshInstance(instanceId);
          // Select the fresh node so it's highlighted and the person panel auto-focuses
          // its "Cerca per nom o àlies" input, ready to assign someone straight away.
          this.select({ slotId: instanceId, nodeId: created.id });
          this.openPersonPickerIfTouch();
        },
        error: () => this.toast.error("No s'ha pogut crear la direcció."),
      });
  }

  onDirectionRemoved(instanceId: string, nodeId: string): void {
    if (this.ws.isLocked()) return;
    const hasAssignment = this.state
      .assignments()
      .some((a) => a.figureInstanceId === instanceId && a.node.id === nodeId);
    if (hasAssignment) {
      this.toast.error("Traieu l'assignació abans d'eliminar la direcció.");
      return;
    }

    this.state.trackMutation(this.assignmentService.deleteAdHocNode(instanceId, nodeId)).subscribe({
      next: () => this.ws.refreshInstance(instanceId),
      error: () => this.toast.error("No s'ha pogut eliminar la direcció."),
    });
  }

  // ── Add figures (same picker as the segment summary's «+ Figura») ────────

  readonly figurePickerOpen = signal(false);

  openFigurePicker(): void {
    this.figurePickerOpen.set(true);
  }

  closeFigurePicker(): void {
    this.figurePickerOpen.set(false);
  }

  onFiguresConfirmed(selections: InstanceSelection[]): void {
    if (selections.length === 0) return;
    this.figureAdd.addFigures(this.ws.eventId(), this.ws.segmentId(), selections).subscribe((created) => {
      if (created.length === 0) return;
      this.ws.reloadInstances();
      this.closeFigurePicker();
    });
  }

  onCompositionSelected(event: { compositionId: string; compositionName: string }): void {
    this.figureAdd.applyComposition(this.ws.eventId(), this.ws.segmentId(), event).subscribe(() => {
      this.ws.reloadInstances();
      this.closeFigurePicker();
    });
  }

  getAttendanceStatus(assignment: AssignmentDetail): string | null {
    return this.attendanceMap().get(assignment.person.id) ?? null;
  }

  // ── Internals ────────────────────────────────────────────────────────────

  private select(ref: SegmentNodeRef): void {
    this.selectedRef.set(ref);
    this.ws.selectedInstanceId.set(ref.slotId);
    this.state.setSelectedNodeId(ref.nodeId);
  }

  private clearSelection(): void {
    this.selectedRef.set(null);
    this.state.setSelectedNodeId(null);
  }

  private instanceFor(instanceId: string): WorkspaceInstance | null {
    return this.actions.instanceFor(instanceId);
  }

  private nodeFor(ref: SegmentNodeRef) {
    return this.actions.nodeFor(ref);
  }

  private assignmentFor(ref: SegmentNodeRef): AssignmentDetail | null {
    return this.actions.assignmentFor(ref);
  }

  private advanceToNextEmptyNode(instanceId: string, justAssignedNodeId: string): void {
    // Touch has no list to keep filling from: each assignment is its own tap → modal → pick.
    if (this.isTouch()) {
      this.clearSelection();
      return;
    }
    const instance = this.instanceFor(instanceId);
    if (!instance) return;

    const visibleIds = new Set(
      this.ws
        .visibleNodesFor(instance)
        .filter((n) => n.zone !== FigureZone.PINYA && n.zone !== FigureZone.DECORATION)
        .map((n) => n.id),
    );
    const assignedIds = new Set(
      this.state
        .assignments()
        .filter((a) => a.figureInstanceId === instanceId)
        .map((a) => a.node.id),
    );

    const buckets = buildTroncBuckets(instance.nodes);
    const next = pickNextAssignableNode(buckets, justAssignedNodeId, assignedIds, visibleIds);
    if (next) {
      this.select({ slotId: instanceId, nodeId: next.id });
    } else {
      this.clearSelection();
    }
  }
}
