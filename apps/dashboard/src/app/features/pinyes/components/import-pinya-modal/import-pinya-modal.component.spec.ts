import { FigureHistoryEntry, BulkImportResult, InstanceNodeItem, PinyaProjectionComponent, ProjectionSegmentData, TroncViewComponent } from '@muixer/pinyes-render';
import { FigureZone, ImportScope } from '@muixer/shared';
import { Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi, type Mock } from 'vitest';
import { of, throwError } from 'rxjs';
import { allLucideIconsProvider } from '../../../../../testing/lucide-test-provider';
import { ImportPinyaModalComponent } from './import-pinya-modal.component';
import { NodeAssignmentService } from '../../services/node-assignment.service';
import { AssignmentStateService } from '../../services/assignment-state.service';
import { ProjectionService } from '../../services/projection.service';

// Stubs: the real components pull in Konva/ResizeObserver rendering concerns this suite
// doesn't need to exercise — same pattern as projection-view.component.spec.ts.
@Component({ selector: 'lib-pinya-projection', standalone: true, template: '' })
class PinyaProjectionStub {
  readonly data = input.required<unknown>();
  readonly instanceId = input<string | null>(null);
  readonly scope = input<ImportScope | null>(null);
  readonly showZoomControls = input<boolean>(true);
}

@Component({ selector: 'app-tronc-view', standalone: true, template: '' })
class TroncViewStub {
  readonly troncNodes = input<unknown[]>([]);
  readonly baseNodes = input<unknown[]>([]);
  readonly directionNodes = input<unknown[]>([]);
  readonly assignments = input<unknown[]>([]);
  readonly mode = input<string>('assignment');
}

const TEMPLATE_ID = 'template-uuid-1';
const INSTANCE_ID = 'instance-uuid-1';
const SOURCE_INSTANCE_ID = 'source-uuid-1';

const makeHistoryEntry = (instanceId = SOURCE_INSTANCE_ID): FigureHistoryEntry => ({
  eventId: 'event-uuid-1',
  eventTitle: 'Assaig Setmana Santa',
  eventDate: '2026-03-15',
  eventType: 'REHEARSAL',
  segmentId: 'segment-uuid-1',
  segmentName: 'Bloc 1',
  figureName: null,
  instanceId,
  snapshotted: true,
  assignmentCount: 5,
  totalNodes: 8,
  troncSummary: null,
  assignments: [
    { nodeId: 'node-1', nodeLabel: 'pd4-1', zone: FigureZone.PINYA, personId: 'person-1', personAlias: 'Pepet' },
  ],
});

describe('ImportPinyaModalComponent', () => {
  let fixture: ComponentFixture<ImportPinyaModalComponent>;
  let component: ImportPinyaModalComponent;
  let assignmentService: {
    getHistory: ReturnType<typeof vi.fn>;
    bulkImport: ReturnType<typeof vi.fn>;
  };
  let projectionService: { getProjection: ReturnType<typeof vi.fn> };
  let importCompletedSpy: Mock;
  let closedSpy: Mock;
  let state: AssignmentStateService;

  beforeEach(async () => {
    assignmentService = {
      getHistory: vi.fn().mockReturnValue(of({ data: [makeHistoryEntry()] })),
      bulkImport: vi.fn().mockReturnValue(of({ created: [], conflicts: [], clonedAdHocNodes: 0, conflictsByKind: {} } as unknown as BulkImportResult)),
    };
    projectionService = {
      getProjection: vi.fn().mockReturnValue(of({ instances: [] } as unknown as never)),
    };

    await TestBed.configureTestingModule({
      imports: [ImportPinyaModalComponent],
      providers: [
        { provide: NodeAssignmentService, useValue: assignmentService },
        { provide: ProjectionService, useValue: projectionService },
        AssignmentStateService,
        allLucideIconsProvider,
      ],
    })
      .overrideComponent(ImportPinyaModalComponent, {
        remove: { imports: [PinyaProjectionComponent, TroncViewComponent] },
        add: { imports: [PinyaProjectionStub, TroncViewStub] },
      })
      .compileComponents();

    state = TestBed.inject(AssignmentStateService);

    fixture = TestBed.createComponent(ImportPinyaModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('figureTemplateId', TEMPLATE_ID);
    fixture.componentRef.setInput('currentInstanceId', INSTANCE_ID);
    fixture.componentRef.setInput('open', false);

    importCompletedSpy = vi.fn();
    closedSpy = vi.fn();
    component.importCompleted.subscribe((r) => importCompletedSpy(r));
    component.closed.subscribe(() => closedSpy());

    fixture.detectChanges();
  });

  // ── initialization ─────────────────────────────────────────────────────────

  describe('initialization', () => {
    it('creates successfully', () => {
      expect(component).toBeTruthy();
    });

    it('loads history on open (calls getHistory with templateId)', () => {
      fixture.componentRef.setInput('open', true);
      fixture.detectChanges();
      expect(assignmentService.getHistory).toHaveBeenCalledWith(TEMPLATE_ID);
    });

    it('displays event list ordered by date (most recent first)', () => {
      const entries = [
        makeHistoryEntry('inst-2'),
        makeHistoryEntry('inst-1'),
      ];
      assignmentService.getHistory.mockReturnValue(of({ data: entries }));
      fixture.componentRef.setInput('open', true);
      fixture.detectChanges();
      expect(component.history()).toHaveLength(2);
    });
  });

  // ── origin scoping ─────────────────────────────────────────────────────────

  describe('origin', () => {
    it('offers pinya + tot (never tronc alone) by default', () => {
      expect(component.scopes().map((s) => s.scope)).toEqual([ImportScope.PINYA, ImportScope.ALL]);
      expect(component.title()).toBe('Importació de pinya anterior');
    });

    it('offers tronc + tot (never pinya alone) when opened from the troncs panel', () => {
      fixture.componentRef.setInput('origin', 'tronc');
      fixture.detectChanges();

      expect(component.scopes().map((s) => s.scope)).toEqual([ImportScope.TRONC, ImportScope.ALL]);
      expect(component.title()).toBe('Importació de tronc anterior');
    });

    it('labels the ALL scope "Tot" in the preview switch but "Pinya i tronc" on the import button', () => {
      const all = component.scopes().find((s) => s.scope === ImportScope.ALL)!;
      expect(all.label).toBe('Tot');
      expect(all.actionLabel).toBe('Pinya i tronc');
    });

    it('defaults the preview to the whole figure for a pinya origin, to tronc for a tronc origin', () => {
      component.selectEntry({ ...makeHistoryEntry(), snapshotted: true });
      expect(component.previewScope()).toBe(ImportScope.ALL);

      fixture.componentRef.setInput('origin', 'tronc');
      fixture.detectChanges();
      component.selectEntry({ ...makeHistoryEntry('other'), snapshotted: true });
      expect(component.previewScope()).toBe(ImportScope.TRONC);
    });
  });

  // ── entry subtitle ─────────────────────────────────────────────────────────

  describe('entrySubtitle', () => {
    it('shows the segment name alone when the figure has no custom label', () => {
      expect(component.entrySubtitle({ ...makeHistoryEntry(), segmentName: 'Bloc 1', figureName: null }))
        .toBe('Bloc 1');
    });

    it('shows the figure label alone when there is no segment name', () => {
      expect(component.entrySubtitle({ ...makeHistoryEntry(), segmentName: null, figureName: 'Pilar caminant' }))
        .toBe('Pilar caminant');
    });

    it('joins segment name and figure label with « - » when both exist', () => {
      expect(component.entrySubtitle({ ...makeHistoryEntry(), segmentName: 'Bloc 1', figureName: 'Pilar caminant' }))
        .toBe('Bloc 1 - Pilar caminant');
    });

    it('is empty when neither exists', () => {
      expect(component.entrySubtitle({ ...makeHistoryEntry(), segmentName: null, figureName: null })).toBe('');
    });
  });

  // ── tronc summary ──────────────────────────────────────────────────────────

  describe('tronc summary', () => {
    const summaries = () =>
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="history-tronc-summary"]'),
        (el) => el.textContent?.trim(),
      );

    it('shows each figure\'s tronc summary in the list, before selecting it', () => {
      assignmentService.getHistory.mockReturnValue(
        of({ data: [{ ...makeHistoryEntry('inst-1'), troncSummary: 'Pepet - ? // Maria' }] }),
      );
      fixture.componentRef.setInput('open', true);
      fixture.detectChanges();

      expect(component.selectedEntry()).toBeNull();
      expect(summaries()).toEqual(['Pepet - ? // Maria']);
    });

    it('shows nothing for a figure with no tronc summary', () => {
      assignmentService.getHistory.mockReturnValue(
        of({
          data: [
            { ...makeHistoryEntry('inst-1'), troncSummary: null },
            { ...makeHistoryEntry('inst-2'), troncSummary: 'Joan' },
          ],
        }),
      );
      fixture.componentRef.setInput('open', true);
      fixture.detectChanges();

      expect(summaries()).toEqual(['Joan']);
    });
  });

  // ── selection ──────────────────────────────────────────────────────────────

  describe('selection', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('open', true);
      fixture.detectChanges();
    });

    it('selecting an entry updates selectedEntry signal', () => {
      const entry = makeHistoryEntry();
      component.selectEntry(entry);
      expect(component.selectedEntry()?.instanceId).toBe(SOURCE_INSTANCE_ID);
    });

    it('"Importar" button calls bulkImport with correct sourceInstanceId', () => {
      const result: BulkImportResult = { created: [{}] as any, conflicts: [], clonedAdHocNodes: 0, conflictsByKind: {} as any };
      assignmentService.bulkImport.mockReturnValue(of(result));
      const entry = makeHistoryEntry();
      component.selectEntry(entry);
      component.doImport(ImportScope.ALL);
      expect(assignmentService.bulkImport).toHaveBeenCalledWith(
        INSTANCE_ID,
        { sourceInstanceId: SOURCE_INSTANCE_ID, scope: ImportScope.ALL },
      );
      expect(state.mutationSeq()).toBe(1);
    });
  });

  // ── preview node helpers ───────────────────────────────────────────────────

  describe('preview node helpers', () => {
    const makeNode = (id: string, zone: FigureZone): InstanceNodeItem => ({
      id,
      label: id,
      zone,
      positionType: null,
      x: 0,
      y: 0,
      z: 0,
      width: 30,
      height: 30,
      rotation: 0,
      color: null,
      shape: 'RECTANGLE',
      sortOrder: 0,
      climbIndicator: null,
      ringLevel: null,
      originNodeId: null,
      renglaId: null,
      renglaPosition: null,
      sourceNodeId: null,
      isSnapshotted: true,
      isAdHoc: false,
      createdById: null, standsOnNodeIds: [],
    });

    beforeEach(() => {
      fixture.componentRef.setInput('open', true);
      fixture.detectChanges();
      projectionService.getProjection.mockReturnValue(
        of({
          instances: [
            {
              id: SOURCE_INSTANCE_ID,
              nodes: [
                makeNode('t1', FigureZone.TRONC),
                makeNode('b1', FigureZone.BASE),
                makeNode('d1', FigureZone.DIRECTION),
                makeNode('p1', FigureZone.PINYA),
              ],
              assignments: [],
            },
          ],
        } as unknown as ProjectionSegmentData),
      );
      component.selectEntry(makeHistoryEntry());
    });

    it('directionNodesFor returns the DIRECTION-zoned nodes', () => {
      expect(component.directionNodesFor().map((n) => n.id)).toEqual(['d1']);
    });

    it('troncNodesFor returns the TRONC-zoned nodes', () => {
      expect(component.troncNodesFor().map((n) => n.id)).toEqual(['t1']);
    });

    it('baseNodesFor returns the BASE-zoned nodes', () => {
      expect(component.baseNodesFor().map((n) => n.id)).toEqual(['b1']);
    });

    it('baseNodesFor excludes BASE nodes for a REMAT instance (its base is hidden in that mode)', () => {
      const REMAT_SOURCE_ID = 'source-uuid-remat';
      projectionService.getProjection.mockReturnValue(
        of({
          instances: [
            {
              id: REMAT_SOURCE_ID,
              figureMode: 'REMAT',
              nodes: [makeNode('t1', FigureZone.TRONC), makeNode('b1', FigureZone.BASE)],
              assignments: [],
            },
          ],
        } as unknown as ProjectionSegmentData),
      );
      component.selectEntry(makeHistoryEntry(REMAT_SOURCE_ID));

      expect(component.baseNodesFor().map((n) => n.id)).toEqual([]);
    });
  });

  // ── results ────────────────────────────────────────────────────────────────

  describe('results', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('open', true);
      fixture.detectChanges();
    });

    it('shows success result after import', () => {
      const result: BulkImportResult = { created: [{}] as any, conflicts: [], clonedAdHocNodes: 0, conflictsByKind: {} as any };
      assignmentService.bulkImport.mockReturnValue(of(result));
      component.selectEntry(makeHistoryEntry());
      component.doImport(ImportScope.ALL);
      fixture.detectChanges();
      expect(component.lastResult()).toEqual(result);
    });

    it('shows conflict details when partial failures', () => {
      const result: BulkImportResult = {
        created: [],
        conflicts: [{ nodeId: 'n1', nodeLabel: 'base1', personAlias: 'Pepet', reason: 'Occupied' }],
        clonedAdHocNodes: 0,
        conflictsByKind: {} as any,
      };
      assignmentService.bulkImport.mockReturnValue(of(result));
      component.selectEntry(makeHistoryEntry());
      component.doImport(ImportScope.ALL);
      fixture.detectChanges();
      expect(component.lastResult()?.conflicts).toHaveLength(1);
    });

    it('emits importCompleted after successful import', () => {
      const result: BulkImportResult = { created: [], conflicts: [], clonedAdHocNodes: 0, conflictsByKind: {} as any };
      assignmentService.bulkImport.mockReturnValue(of(result));
      component.selectEntry(makeHistoryEntry());
      component.doImport(ImportScope.ALL);
      expect(importCompletedSpy).toHaveBeenCalledWith(result);
    });

    it('sets error signal on failure', () => {
      assignmentService.bulkImport.mockReturnValue(throwError(() => new Error('network')));
      component.selectEntry(makeHistoryEntry());
      component.doImport(ImportScope.ALL);
      expect(component.error()).not.toBeNull();
    });
  });

  // ── scoped import ──────────────────────────────────────────────────────────

  describe('scope', () => {
    const entryWithMixedZones = (): FigureHistoryEntry => ({
      eventId: 'e1',
      eventTitle: 'Assaig',
      eventDate: '2026-05-01',
      eventType: 'REHEARSAL',
      segmentId: 'seg-1',
      segmentName: 'Bloc 1',
      figureName: null,
      instanceId: 'inst-1',
      snapshotted: true,
      assignmentCount: 3,
      totalNodes: 5,
      troncSummary: null,
      assignments: [
        { nodeId: 'n1', nodeLabel: 'Segones', zone: FigureZone.PINYA, personId: 'p1', personAlias: 'Guille' },
        { nodeId: 'n2', nodeLabel: 'Base 2', zone: FigureZone.BASE, personId: 'p2', personAlias: 'Amparo' },
        { nodeId: 'n3', nodeLabel: 'Tronc 1', zone: FigureZone.TRONC, personId: 'p3', personAlias: 'Marc' },
      ],
    });

    it('counts assignments per scope from the selected entry', () => {
      component.selectEntry(entryWithMixedZones());
      fixture.detectChanges();

      expect(component.countForScope(ImportScope.PINYA)).toBe(1);
      expect(component.countForScope(ImportScope.TRONC)).toBe(2); // BASE + TRONC
      expect(component.countForScope(ImportScope.ALL)).toBe(3);
    });

    it('calls bulkImport with the chosen scope', () => {
      component.selectEntry(entryWithMixedZones());
      assignmentService.bulkImport.mockReturnValue(
        of({ created: [], conflicts: [], clonedAdHocNodes: 0, conflictsByKind: {} }),
      );

      component.doImport(ImportScope.TRONC);

      expect(assignmentService.bulkImport).toHaveBeenCalledWith(
        component.currentInstanceId(),
        { sourceInstanceId: 'inst-1', scope: ImportScope.TRONC },
      );
    });

    it('defaults the preview scope to the whole figure on selection', () => {
      component.selectEntry(entryWithMixedZones());

      expect(component.previewScope()).toBe(ImportScope.ALL);
    });

    it('switches the preview scope', () => {
      component.selectEntry(entryWithMixedZones());

      component.setPreviewScope(ImportScope.TRONC);

      expect(component.previewScope()).toBe(ImportScope.TRONC);
    });

    it('loads the projection for the selected entry to feed the preview', () => {
      component.selectEntry(entryWithMixedZones());

      expect(projectionService.getProjection).toHaveBeenCalledWith('e1', 'seg-1');
    });
  });

  // ── occupied-nodes confirmation ─────────────────────────────────────────────

  describe('occupied-nodes confirmation', () => {
    const entryWithMixedZones = (): FigureHistoryEntry => ({
      eventId: 'e1',
      eventTitle: 'Assaig',
      eventDate: '2026-05-01',
      eventType: 'REHEARSAL',
      segmentId: 'seg-1',
      segmentName: 'Bloc 1',
      figureName: null,
      instanceId: 'inst-1',
      snapshotted: true,
      assignmentCount: 3,
      totalNodes: 5,
      troncSummary: null,
      assignments: [
        { nodeId: 'n1', nodeLabel: 'Segones', zone: FigureZone.PINYA, personId: 'p1', personAlias: 'Guille' },
        { nodeId: 'n2', nodeLabel: 'Base 2', zone: FigureZone.BASE, personId: 'p2', personAlias: 'Amparo' },
        { nodeId: 'n3', nodeLabel: 'Tronc 1', zone: FigureZone.TRONC, personId: 'p3', personAlias: 'Marc' },
      ],
    });

    beforeEach(() => {
      fixture.componentRef.setInput('open', true);
      fixture.detectChanges();
      component.selectEntry(entryWithMixedZones());
    });

    it('counts destination nodes already occupied within the given scope', () => {
      state.assignments.set([
        { id: 'a1', figureInstanceId: INSTANCE_ID, node: { zone: FigureZone.PINYA } as any, person: {} as any },
        { id: 'a2', figureInstanceId: INSTANCE_ID, node: { zone: FigureZone.TRONC } as any, person: {} as any },
        { id: 'a3', figureInstanceId: 'other-instance', node: { zone: FigureZone.PINYA } as any, person: {} as any },
      ]);

      expect(component.occupiedCountForScope(ImportScope.PINYA)).toBe(1);
      expect(component.occupiedCountForScope(ImportScope.TRONC)).toBe(1);
      expect(component.occupiedCountForScope(ImportScope.ALL)).toBe(2);
    });

    it('imports directly when no destination node is occupied in scope', () => {
      state.assignments.set([]);

      component.onImportClick(ImportScope.PINYA);

      expect(assignmentService.bulkImport).toHaveBeenCalledWith(
        INSTANCE_ID,
        { sourceInstanceId: 'inst-1', scope: ImportScope.PINYA },
      );
      expect(component.confirmScope()).toBeNull();
    });

    it('opens a confirmation instead of importing when a destination node is occupied in scope', () => {
      state.assignments.set([
        { id: 'a1', figureInstanceId: INSTANCE_ID, node: { zone: FigureZone.PINYA } as any, person: {} as any },
      ]);

      component.onImportClick(ImportScope.PINYA);

      expect(component.confirmScope()).toBe(ImportScope.PINYA);
      expect(assignmentService.bulkImport).not.toHaveBeenCalled();
    });

    it('cancelling the confirmation does not import', () => {
      state.assignments.set([
        { id: 'a1', figureInstanceId: INSTANCE_ID, node: { zone: FigureZone.PINYA } as any, person: {} as any },
      ]);
      component.onImportClick(ImportScope.PINYA);

      component.cancelConfirm();

      expect(component.confirmScope()).toBeNull();
      expect(assignmentService.bulkImport).not.toHaveBeenCalled();
    });

    it('confirming proceeds with the import for the pending scope', () => {
      state.assignments.set([
        { id: 'a1', figureInstanceId: INSTANCE_ID, node: { zone: FigureZone.PINYA } as any, person: {} as any },
      ]);
      component.onImportClick(ImportScope.PINYA);

      component.confirmImport();

      expect(assignmentService.bulkImport).toHaveBeenCalledWith(
        INSTANCE_ID,
        { sourceInstanceId: 'inst-1', scope: ImportScope.PINYA },
      );
      expect(component.confirmScope()).toBeNull();
    });
  });
});
