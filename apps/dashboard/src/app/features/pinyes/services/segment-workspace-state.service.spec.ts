import { SegmentDetail, InstanceDetail, AssignmentDetail, InstanceNodeItem, SegmentConflict, getFigureTint, isRematMarker } from '@muixer/pinyes-render';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { DASHBOARD_REVISION_POLL_MS, SegmentEditor, StaffSegmentRevision } from '@muixer/shared';
import { SegmentWorkspaceStateService } from './segment-workspace-state.service';
import { AssignmentStateService } from './assignment-state.service';
import { EventSegmentService } from './event-segment.service';
import { SegmentDistributionService } from './segment-distribution.service';
import { NodeAssignmentService } from './node-assignment.service';
import { EventService } from '../../events/services/event.service';
import { ToastService } from '@muixer/ui';
import { LayoutService } from '../../../core/services/layout.service';
import { SegmentDistributionData } from '../models/distribution.model';

const EVENT_ID = 'event-1';
const SEGMENT_ID = 'seg-1';

const makeNode = (id: string, zone: string, overrides: Partial<InstanceNodeItem> = {}): InstanceNodeItem => ({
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
  isSnapshotted: false,
  isAdHoc: false,
  createdById: null, standsOnNodeIds: [],
  ...overrides,
});

const makeInstance = (id: string, overrides: Partial<InstanceDetail> = {}): InstanceDetail => ({
  id,
  label: null,
  sortOrder: 0,
  snapshotted: false,
  assignedCount: 0,
  pinyaAssignedCount: 0,
  totalCordons: null,
  numberOfCordons: null,
  cordonsObertsEnabled: true,
  hasCordonsOberts: false,
  projectionX: null,
  projectionY: null,
  projectionScale: 1,
  figureMode: 'COMPLETA',
  figureTemplate: { id: `tpl-${id}`, name: `Figura ${id}`, hasPinya: true },
  ...overrides,
});

const makeSegment = (instances: InstanceDetail[]): SegmentDetail => ({
  id: SEGMENT_ID,
  name: 'Bloc 1',
  sortOrder: 0,
  startTime: null,
  endTime: null,
  notes: null,
  isPublished: true,
  instances,
});

const makeDistributionItem = (
  instanceId: string,
  overrides: Partial<SegmentDistributionData['items'][number]> = {},
): SegmentDistributionData['items'][number] => ({
  instanceId,
  sortOrder: 0,
  label: null,
  figureMode: 'COMPLETA',
  numberOfCordons: null,
  cordonsObertsEnabled: true,
  assignments: [],
  figureTemplate: { id: `tpl-${instanceId}`, name: `Figura ${instanceId}`, nodes: [] },
  troncGridCols: 2,
  troncGridRows: 3,
  projectionX: null,
  projectionY: null,
  projectionAngle: null,
  troncPanelX: null,
  troncPanelY: null,
  troncPanelWidth: null,
  troncPanelHeight: null,
  ...overrides,
});

const revision = (state = 0, structure = 0, attendance = 0, editors: SegmentEditor[] = []): StaffSegmentRevision => ({
  state,
  structure,
  attendance,
  editors,
});

const makeAssignment = (id: string, instanceId: string, nodeId: string, personId = `p-${id}`): AssignmentDetail => ({
  id,
  figureInstanceId: instanceId,
  node: {
    id: nodeId,
    label: nodeId,
    zone: 'PINYA',
    z: 0,
    positionType: null,
    sortOrder: 0,
    climbIndicator: null,
    ringLevel: null,
    originNodeId: null,
    sourceNodeId: null, renglaPosition: null,
  },
  person: {
    id: personId,
    alias: `Alias ${personId}`,
    name: 'Nom',
    firstSurname: 'Cognom',
    shoulderHeight: null,
    notes: null,
    notesEmoji: null,
  },
});

describe('SegmentWorkspaceStateService', () => {
  let service: SegmentWorkspaceStateService;
  let state: AssignmentStateService;
  let segmentService: { getByEvent: ReturnType<typeof vi.fn>; getRevision: ReturnType<typeof vi.fn> };
  let distributionService: { getDistribution: ReturnType<typeof vi.fn> };
  let assignmentService: {
    getInstanceNodes: ReturnType<typeof vi.fn>;
    getByInstance: ReturnType<typeof vi.fn>;
    getSegmentAssignmentState: ReturnType<typeof vi.fn>;
    getAvailablePersons: ReturnType<typeof vi.fn>;
    getLockStatus: ReturnType<typeof vi.fn>;
    getSegmentConflicts: ReturnType<typeof vi.fn>;
  };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn>; info: ReturnType<typeof vi.fn> };
  let eventService: { getOne: ReturnType<typeof vi.fn> };
  let layout: { isPhone: ReturnType<typeof signal<boolean>> };

  const configure = (opts: {
    segment?: SegmentDetail;
    distribution?: SegmentDistributionData;
    nodesByInstance?: Record<string, InstanceNodeItem[]>;
    assignmentsByInstance?: Record<string, AssignmentDetail[]>;
    conflicts?: SegmentConflict[];
  } = {}) => {
    const segment = opts.segment ?? makeSegment([makeInstance('inst-a')]);
    const distribution = opts.distribution ?? {
      segment: { id: SEGMENT_ID, name: 'Bloc 1' },
      items: segment.instances.map((i) => makeDistributionItem(i.id)),
    };

    segmentService = {
      getByEvent: vi.fn().mockReturnValue(of({ data: [segment] })),
      getRevision: vi.fn().mockReturnValue(of(revision())),
    };
    distributionService = { getDistribution: vi.fn().mockReturnValue(of(distribution)) };
    assignmentService = {
      getInstanceNodes: vi.fn((instanceId: string) =>
        of({ data: opts.nodesByInstance?.[instanceId] ?? [] }),
      ),
      getByInstance: vi.fn((instanceId: string) =>
        of({ data: opts.assignmentsByInstance?.[instanceId] ?? [] }),
      ),
      getSegmentAssignmentState: vi.fn(() =>
        of({
          data: segment.instances.map((i) => ({
            instanceId: i.id,
            nodes: opts.nodesByInstance?.[i.id] ?? [],
            assignments: opts.assignmentsByInstance?.[i.id] ?? [],
          })),
        }),
      ),
      getAvailablePersons: vi.fn().mockReturnValue(of({ data: [] })),
      getLockStatus: vi.fn().mockReturnValue(of({ locked: false, lockDate: null, lockDays: 3 })),
      getSegmentConflicts: vi.fn().mockReturnValue(
        of({
          data: opts.conflicts ?? [],
          meta: {
            assignmentCount: 0,
            distinctPersonCount: 0,
            tronc: { distinctPersonCount: 0 },
            pinya: { distinctPersonCount: 0 },
            conflictPersonCount: opts.conflicts?.length ?? 0,
            conflictsByKind: { TRONC_TRONC: 0, TRONC_PINYA: 0, PINYA_PINYA: 0 },
          },
        }),
      ),
    };
    toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
    layout = { isPhone: signal(false) };
    eventService = { getOne: vi.fn().mockReturnValue(of({ id: EVENT_ID, date: '2026-07-22', startTime: '18:00' })) };

    TestBed.configureTestingModule({
      providers: [
        SegmentWorkspaceStateService,
        AssignmentStateService,
        { provide: EventSegmentService, useValue: segmentService },
        { provide: SegmentDistributionService, useValue: distributionService },
        { provide: NodeAssignmentService, useValue: assignmentService },
        { provide: ToastService, useValue: toast },
        { provide: EventService, useValue: eventService },
        { provide: LayoutService, useValue: layout },
      ],
    });
    service = TestBed.inject(SegmentWorkspaceStateService);
    state = TestBed.inject(AssignmentStateService);
  };

  describe('reloadAssignmentState', () => {
    const respond = (instanceId: string, nodes: InstanceNodeItem[], assignments: AssignmentDetail[]) =>
      assignmentService.getSegmentAssignmentState.mockReturnValue(of({ data: [{ instanceId, nodes, assignments }] }));

    it('replaces nodes and assignments of every instance and reloads conflicts', () => {
      configure();
      service.load(EVENT_ID, SEGMENT_ID);
      assignmentService.getSegmentConflicts.mockClear();
      const nodes = [makeNode('n1', 'PINYA')];
      const assignments = [makeAssignment('as-9', 'inst-a', 'n1')];
      respond('inst-a', nodes, assignments);
      let result: boolean | undefined;

      service.reloadAssignmentState().subscribe((r) => (result = r));

      expect(result).toBe(true);
      expect(state.assignments()).toEqual(assignments);
      expect(service.instances()[0].nodes).toEqual(nodes);
      expect(assignmentService.getSegmentConflicts).toHaveBeenCalledTimes(1);
    });

    it('discards the response while a mutation is in flight', () => {
      configure();
      service.load(EVENT_ID, SEGMENT_ID);
      const before = state.assignments();
      respond('inst-a', [], [makeAssignment('as-9', 'inst-a', 'n1')]);
      state.trackMutation(new Subject<void>()).subscribe();
      let result: boolean | undefined;

      service.reloadAssignmentState().subscribe((r) => (result = r));

      expect(result).toBe(false);
      expect(state.assignments()).toBe(before);
    });

    it('discards a response requested before a mutation that already finished', () => {
      configure();
      service.load(EVENT_ID, SEGMENT_ID);
      const before = state.assignments();
      const response = new Subject<{ data: unknown[] }>();
      assignmentService.getSegmentAssignmentState.mockReturnValue(response);
      let result: boolean | undefined;
      service.reloadAssignmentState().subscribe((r) => (result = r));

      state.trackMutation(of(null)).subscribe();
      response.next({ data: [{ instanceId: 'inst-a', nodes: [], assignments: [makeAssignment('as-9', 'inst-a', 'n1')] }] });
      response.complete();

      expect(result).toBe(false);
      expect(state.assignments()).toBe(before);
    });

    it('emits false and shows no toast on error', () => {
      configure();
      service.load(EVENT_ID, SEGMENT_ID);
      assignmentService.getSegmentAssignmentState.mockReturnValue(throwError(() => new Error('offline')));
      let result: boolean | undefined;

      service.reloadAssignmentState().subscribe((r) => (result = r));

      expect(result).toBe(false);
      expect(toast.error).not.toHaveBeenCalled();
    });
  });

  describe('display mode', () => {
    it('starts in Posició', () => {
      configure();
      expect(service.displayMode()).toBe('position');
    });

    it('keeps the chosen mode across loads (prev/next segment reuses the workspace)', () => {
      configure({ segment: makeSegment([makeInstance('inst-a')]) });
      service.setDisplayMode('gender');

      service.load(EVENT_ID, SEGMENT_ID);

      expect(service.displayMode()).toBe('gender');
    });

    it('draws Posició on a phone whatever was chosen, and the choice again once wide', () => {
      configure();
      service.setDisplayMode('attendance');

      layout.isPhone.set(true);
      expect(service.effectiveDisplayMode()).toBe('position');

      layout.isPhone.set(false);
      expect(service.effectiveDisplayMode()).toBe('attendance');
    });
  });

  describe('load', () => {
    it('sets the segment name and builds one instance per segment instance with a template', () => {
      configure({
        segment: makeSegment([
          makeInstance('inst-a'),
          makeInstance('inst-b', { figureTemplate: null }),
        ]),
      });

      service.load(EVENT_ID, SEGMENT_ID);

      expect(service.segmentName()).toBe('Bloc 1');
      expect(service.instances().map((i) => i.instanceId)).toEqual(['inst-a']);
      expect(service.loading()).toBe(false);
    });

    it('auto-generates the segment name from its figures when it has no custom name', () => {
      configure({
        segment: {
          ...makeSegment([
            makeInstance('inst-a', { figureTemplate: { id: 'tpl-a', name: 'Piló', hasPinya: true } }),
          ]),
          name: null,
        },
      });

      service.load(EVENT_ID, SEGMENT_ID);

      expect(service.segmentName()).toBe('Piló');
    });

    it('returns null before a segment has loaded', () => {
      configure();

      expect(service.segmentName()).toBeNull();
    });

    it('flags notFound when the segment does not exist', () => {
      configure();
      segmentService.getByEvent.mockReturnValue(of({ data: [] }));

      service.load(EVENT_ID, SEGMENT_ID);

      expect(service.notFound()).toBe(true);
    });

    it('computes display labels from figureMode', () => {
      configure({
        segment: makeSegment([
          makeInstance('inst-a', { figureMode: 'PEU' }),
          makeInstance('inst-b', { figureMode: 'REMAT' }),
          makeInstance('inst-c', { figureMode: 'NETA', figureTemplate: { id: 't', name: 'Torreta', hasPinya: true } }),
        ]),
      });

      service.load(EVENT_ID, SEGMENT_ID);

      const labels = service.instances().map((i) => i.label);
      expect(labels[0]).toBe('Peu de Figura inst-a');
      expect(labels[1]).toBe('Remat de Figura inst-b');
      expect(labels[2]).toBe('Torreta neta');
    });

    it('numbers instances that share a display label, in order', () => {
      configure({
        segment: makeSegment([
          makeInstance('inst-a', { figureTemplate: { id: 't', name: 'Pilar', hasPinya: true } }),
          makeInstance('inst-b', { figureTemplate: { id: 't', name: 'Pilar', hasPinya: true } }),
          makeInstance('inst-c', { figureTemplate: { id: 'u', name: 'Vano', hasPinya: true } }),
        ]),
      });

      service.load(EVENT_ID, SEGMENT_ID);

      expect(service.instances().map((i) => i.label)).toEqual(['Pilar 1', 'Pilar 2', 'Vano']);
    });

    it('loads nodes for every instance and computes totalCount excluding decorations and cordons-hidden nodes', () => {
      configure({
        segment: makeSegment([makeInstance('inst-a', { numberOfCordons: 1 })]),
        nodesByInstance: {
          'inst-a': [
            makeNode('n1', 'PINYA', { renglaId: 'r1', renglaPosition: 1 }),
            makeNode('n2', 'PINYA', { renglaId: 'r1', renglaPosition: 2 }),
            makeNode('d1', 'DECORATION'),
            makeNode('b1', 'BASE'),
          ],
        },
      });

      service.load(EVENT_ID, SEGMENT_ID);

      const inst = service.instances()[0];
      expect(inst.nodes).toHaveLength(4);
      expect(inst.totalCount).toBe(2); // n1 + b1 (n2 hidden by cordons, d1 decoration)
    });

    it('flattens assignments of all instances into the shared assignment state', () => {
      configure({
        segment: makeSegment([makeInstance('inst-a'), makeInstance('inst-b')]),
        assignmentsByInstance: {
          'inst-a': [makeAssignment('as-1', 'inst-a', 'n1')],
          'inst-b': [makeAssignment('as-2', 'inst-b', 'n2')],
        },
      });

      service.load(EVENT_ID, SEGMENT_ID);

      expect(state.assignments().map((a) => a.id).sort()).toEqual(['as-1', 'as-2']);
      expect(service.instances().find((i) => i.instanceId === 'inst-a')?.assignedCount).toBe(1);
    });

    it('hydrates every instance with one segment-level request: no per-instance fetches, one conflicts call, no roster fetch (the person panel owns it)', () => {
      configure({ segment: makeSegment([makeInstance('inst-a'), makeInstance('inst-b'), makeInstance('inst-c')]) });

      service.load(EVENT_ID, SEGMENT_ID);

      expect(assignmentService.getSegmentAssignmentState).toHaveBeenCalledTimes(1);
      expect(assignmentService.getSegmentAssignmentState).toHaveBeenCalledWith(EVENT_ID, SEGMENT_ID);
      expect(assignmentService.getInstanceNodes).not.toHaveBeenCalled();
      expect(assignmentService.getByInstance).not.toHaveBeenCalled();
      expect(assignmentService.getSegmentConflicts).toHaveBeenCalledTimes(1);
      expect(assignmentService.getAvailablePersons).not.toHaveBeenCalled();
    });

    it('loads the lock status', () => {
      configure();
      assignmentService.getLockStatus.mockReturnValue(of({ locked: true, lockDate: '2026-07-01', lockDays: 3 }));

      service.load(EVENT_ID, SEGMENT_ID);

      expect(service.isLocked()).toBe(true);
    });

    describe('event phase', () => {
      afterEach(() => vi.useRealTimers());

      it("is 'before' until the event has loaded", () => {
        configure();
        eventService.getOne.mockReturnValue(new Subject());
        service.load(EVENT_ID, SEGMENT_ID);
        expect(service.phase()).toBe('before');
      });

      it('works out the phase from the event when the page opens', () => {
        configure();
        vi.useFakeTimers({ toFake: ['Date'] });
        // 16:30 UTC = 18:30 in Valencia, after the 18:00 start.
        vi.setSystemTime(new Date('2026-07-22T16:30:00Z'));

        service.load(EVENT_ID, SEGMENT_ID);

        expect(eventService.getOne).toHaveBeenCalledWith(EVENT_ID);
        expect(service.phase()).toBe('started');
      });

      it("tells the user when the event fails to load, keeping 'before'", () => {
        configure();
        eventService.getOne.mockReturnValue(throwError(() => new Error('boom')));

        service.load(EVENT_ID, SEGMENT_ID);

        expect(service.phase()).toBe('before');
        expect(toast.error).toHaveBeenCalledWith(
          "No s'ha pogut carregar l'esdeveniment. Torneu a carregar la pàgina per a veure bé l'assistència.",
        );
      });

      it('does not refetch the event when switching segments within it', () => {
        configure();
        service.load(EVENT_ID, SEGMENT_ID);
        service.load(EVENT_ID, 'seg-other');
        expect(eventService.getOne).toHaveBeenCalledTimes(1);
      });
    });

    it('resets shared assignment state on load', () => {
      configure();
      state.assignments.set([makeAssignment('stale', 'old-inst', 'n-old')]);
      state.selectedNodeId.set('n-old');

      service.load(EVENT_ID, SEGMENT_ID);

      expect(state.assignments().every((a) => a.id !== 'stale')).toBe(true);
      expect(state.selectedNodeId()).toBeNull();
    });
  });

  describe('instancesHydrated', () => {
    it('is true immediately when the segment has no instances', () => {
      configure({ segment: makeSegment([]) });

      service.load(EVENT_ID, SEGMENT_ID);

      expect(service.instancesHydrated()).toBe(true);
    });

    it('stays false until the nodes of every instance have arrived (so a camera fit does not run on a partial layout)', () => {
      configure({ segment: makeSegment([makeInstance('inst-a'), makeInstance('inst-b')]) });
      const instanceState = new Subject<{ data: { instanceId: string; nodes: InstanceNodeItem[]; assignments: AssignmentDetail[] }[] }>();
      assignmentService.getSegmentAssignmentState.mockReturnValue(instanceState);

      service.load(EVENT_ID, SEGMENT_ID);
      expect(service.instancesHydrated()).toBe(false);

      instanceState.next({
        data: [
          { instanceId: 'inst-a', nodes: [makeNode('n1', 'PINYA')], assignments: [] },
          { instanceId: 'inst-b', nodes: [makeNode('n2', 'PINYA')], assignments: [] },
        ],
      });
      instanceState.complete();

      expect(service.instancesHydrated()).toBe(true);
      expect(service.instances().map((i) => i.nodes.length)).toEqual([1, 1]);
    });

    it('is released when the load fails', () => {
      configure({ segment: makeSegment([makeInstance('inst-a')]) });
      const instanceState = new Subject<never>();
      assignmentService.getSegmentAssignmentState.mockReturnValue(instanceState);

      service.load(EVENT_ID, SEGMENT_ID);
      expect(service.instancesHydrated()).toBe(false);

      instanceState.error(new Error('boom'));

      expect(service.instancesHydrated()).toBe(true);
      expect(toast.error).toHaveBeenCalled();
    });
  });

  describe('conflicts / conflictPersonIds', () => {
    const makeConflict = (personId: string): SegmentConflict => ({
      personId,
      personAlias: personId,
      placements: [
        {
          assignmentId: `a-${personId}-1`,
          figureInstanceId: 'inst-a',
          figureName: 'pd4',
          nodeId: 'n1',
          nodeLabel: 'MANS',
          zone: 'TRONC',
          area: 'TRONC',
          z: 0,
          renglaPosition: null,
          cordon: null,
        },
        {
          assignmentId: `a-${personId}-2`,
          figureInstanceId: 'inst-a',
          figureName: 'pd4',
          nodeId: 'n2',
          nodeLabel: ' escala',
          zone: 'PINYA',
          area: 'PINYA',
          z: 0,
          renglaPosition: 1,
          cordon: 1,
        },
      ],
      kind: 'TRONC_PINYA',
      suggestedRemovalAssignmentIds: [`a-${personId}-2`],
    });

    it('conflictPersonIds is empty when the segment has no conflicts (production)', () => {
      configure({ conflicts: [] });

      service.load(EVENT_ID, SEGMENT_ID);

      expect(service.conflicts()).toEqual([]);
      expect(service.conflictPersonIds().size).toBe(0);
    });

    it('conflictPersonIds derives one entry per conflicted person', () => {
      configure({ conflicts: [makeConflict('p1'), makeConflict('p2')] });

      service.load(EVENT_ID, SEGMENT_ID);

      expect(service.conflicts()).toHaveLength(2);
      expect(service.conflictPersonIds()).toEqual(new Set(['p1', 'p2']));
    });

    it('conflictCounters is saved from the response meta on every reload (Fase 4)', () => {
      configure({ conflicts: [makeConflict('p1')] });

      service.load(EVENT_ID, SEGMENT_ID);

      expect(service.conflictCounters()?.conflictPersonCount).toBe(1);
    });
  });

  describe('pinyaSlots', () => {
    it('uses stored distribution positions when present', () => {
      const seg = makeSegment([makeInstance('inst-a')]);
      configure({
        segment: seg,
        distribution: {
          segment: { id: SEGMENT_ID, name: 'Bloc 1' },
          items: [makeDistributionItem('inst-a', { projectionX: 150, projectionY: 250, projectionAngle: 30 })],
        },
        nodesByInstance: { 'inst-a': [makeNode('n1', 'PINYA')] },
      });

      service.load(EVENT_ID, SEGMENT_ID);

      const slot = service.pinyaSlots()[0];
      expect(slot.offsetX).toBe(150);
      expect(slot.offsetY).toBe(250);
      expect(slot.angle).toBe(30);
    });

    it('auto-places all figures in a horizontal line when no positions are stored', () => {
      configure({
        segment: makeSegment([makeInstance('inst-a'), makeInstance('inst-b')]),
        nodesByInstance: {
          'inst-a': [makeNode('n1', 'PINYA', { width: 100, height: 40 })],
          'inst-b': [makeNode('n2', 'PINYA', { width: 100, height: 40 })],
        },
      });

      service.load(EVENT_ID, SEGMENT_ID);

      const [a, b] = service.pinyaSlots();
      expect(a.offsetY).toBe(0);
      expect(b.offsetY).toBe(0);
      expect(b.offsetX).toBeGreaterThan(a.offsetX);
      expect(a.angle).toBe(0);
    });

    it('wraps auto-placed figures into multiple rows when one row would limit the fit-to-screen zoom', () => {
      const ids = ['inst-a', 'inst-b', 'inst-c', 'inst-d', 'inst-e', 'inst-f'];
      configure({
        segment: makeSegment(ids.map((id) => makeInstance(id))),
        nodesByInstance: Object.fromEntries(
          ids.map((id) => [id, [makeNode(`n-${id}`, 'PINYA', { width: 400, height: 300 })]]),
        ),
      });

      service.load(EVENT_ID, SEGMENT_ID);

      const ys = new Set(service.pinyaSlots().map((s) => s.offsetY));
      expect(ys.size).toBeGreaterThan(1);
    });

    it('auto-places unpositioned figures to the right of positioned ones', () => {
      configure({
        segment: makeSegment([makeInstance('inst-a'), makeInstance('inst-b')]),
        distribution: {
          segment: { id: SEGMENT_ID, name: 'Bloc 1' },
          items: [
            makeDistributionItem('inst-a', { projectionX: 400, projectionY: 100, projectionAngle: 0 }),
            makeDistributionItem('inst-b'),
          ],
        },
        nodesByInstance: {
          'inst-a': [makeNode('n1', 'PINYA', { width: 100, height: 40 })],
          'inst-b': [makeNode('n2', 'PINYA', { width: 100, height: 40 })],
        },
      });

      service.load(EVENT_ID, SEGMENT_ID);

      const slotB = service.pinyaSlots().find((s) => s.slotId === 'inst-b');
      expect(slotB?.offsetX).toBeGreaterThan(400 + 50);
    });

    it('keeps each figure\'s own sortOrder (its color index) when an earlier figure draws nothing on the pinya canvas', () => {
      configure({
        segment: makeSegment([
          makeInstance('inst-a', { sortOrder: 0, figureMode: 'REMAT' }),
          makeInstance('inst-b', { sortOrder: 1 }),
        ]),
        nodesByInstance: {
          'inst-a': [makeNode('p1', 'PINYA')],
          'inst-b': [makeNode('p2', 'PINYA')],
        },
      });

      service.load(EVENT_ID, SEGMENT_ID);

      expect(service.pinyaSlots().map((s) => [s.slotId, s.sortOrder])).toEqual([
        ['inst-a', 0],
        ['inst-b', 1],
      ]);
    });

    it('includes PINYA, BASE and DECORATION nodes but never TRONC nodes', () => {
      configure({
        nodesByInstance: {
          'inst-a': [
            makeNode('p1', 'PINYA'),
            makeNode('b1', 'BASE'),
            makeNode('d1', 'DECORATION'),
            makeNode('t1', 'TRONC'),
          ],
        },
      });

      service.load(EVENT_ID, SEGMENT_ID);

      const ids = service.pinyaSlots()[0].figureTemplate.nodes.map((n) => n.id).sort();
      expect(ids).toEqual(['b1', 'd1', 'p1']);
    });

    it('hides PINYA and BASE nodes for REMAT instances, drawing the REMAT marker instead (first, so behind its decorations)', () => {
      configure({
        segment: makeSegment([makeInstance('inst-a', { figureMode: 'REMAT' })]),
        nodesByInstance: {
          'inst-a': [makeNode('p1', 'PINYA'), makeNode('b1', 'BASE'), makeNode('d1', 'DECORATION')],
        },
      });

      service.load(EVENT_ID, SEGMENT_ID);

      const ids = service.pinyaSlots()[0].figureTemplate.nodes.map((n) => (isRematMarker(n) ? 'marker' : n.id));
      expect(ids).toEqual(['marker', 'd1']);
    });

    it('draws the REMAT marker in the figure tint, with no text, centered where its hidden pinya was', () => {
      configure({
        segment: makeSegment([makeInstance('inst-a', { figureMode: 'REMAT', sortOrder: 2 })]),
        nodesByInstance: {
          'inst-a': [
            makeNode('p1', 'PINYA', { x: 100, y: 100, width: 100, height: 100 }),
            makeNode('b1', 'BASE', { x: 300, y: 300, width: 100, height: 100 }),
          ],
        },
      });

      service.load(EVENT_ID, SEGMENT_ID);

      const marker = service.pinyaSlots()[0].figureTemplate.nodes.find(isRematMarker)!;
      expect(marker).toMatchObject({
        x: 200,
        y: 200,
        width: 240,
        height: 240,
        color: getFigureTint(2),
        label: '',
      });
    });

    it('never counts the REMAT marker as a node to fill', () => {
      configure({
        segment: makeSegment([makeInstance('inst-a', { figureMode: 'REMAT' })]),
        nodesByInstance: { 'inst-a': [makeNode('p1', 'PINYA'), makeNode('t1', 'TRONC')] },
      });

      service.load(EVENT_ID, SEGMENT_ID);

      expect(service.instances()[0].nodes.some(isRematMarker)).toBe(false);
      expect(service.instances()[0].totalCount).toBe(1);
    });

    it('hides PINYA nodes but keeps BASE nodes for NETA instances', () => {
      configure({
        segment: makeSegment([makeInstance('inst-a', { figureMode: 'NETA' })]),
        nodesByInstance: {
          'inst-a': [makeNode('p1', 'PINYA'), makeNode('b1', 'BASE')],
        },
      });

      service.load(EVENT_ID, SEGMENT_ID);

      const ids = service.pinyaSlots()[0].figureTemplate.nodes.map((n) => n.id);
      expect(ids).toEqual(['b1']);
    });

    it('gives a REMAT instance with only PINYA/BASE nodes a slot holding just its marker', () => {
      configure({
        segment: makeSegment([makeInstance('inst-a', { figureMode: 'REMAT' })]),
        nodesByInstance: {
          'inst-a': [makeNode('p1', 'PINYA'), makeNode('b1', 'BASE')],
        },
      });

      service.load(EVENT_ID, SEGMENT_ID);

      const slots = service.pinyaSlots();
      expect(slots.map((s) => s.slotId)).toEqual(['inst-a']);
      expect(slots[0].figureTemplate.nodes.every(isRematMarker)).toBe(true);
      expect(slots[0].figureTemplate.nodes).toHaveLength(1);
    });

    it('hides PINYA nodes beyond the instance numberOfCordons and repositions cordo-obert nodes', () => {
      configure({
        segment: makeSegment([makeInstance('inst-a', { numberOfCordons: 1 })]),
        nodesByInstance: {
          'inst-a': [
            makeNode('n1', 'PINYA', { renglaId: 'r1', renglaPosition: 1, x: 10, y: 10 }),
            makeNode('n2', 'PINYA', { renglaId: 'r1', renglaPosition: 2, x: 20, y: 20 }),
            makeNode('co', 'PINYA', { renglaId: 'r1', renglaPosition: 3, positionType: 'cordo-obert', x: 30, y: 30 }),
          ],
        },
      });

      service.load(EVENT_ID, SEGMENT_ID);

      const nodes = service.pinyaSlots()[0].figureTemplate.nodes;
      expect(nodes.map((n) => n.id).sort()).toEqual(['co', 'n1']);
      const cordoObert = nodes.find((n) => n.id === 'co');
      expect(cordoObert?.x).toBe(20);
      expect(cordoObert?.y).toBe(20);
    });

    it('excludes cordo-obert nodes entirely when cordonsObertsEnabled is false', () => {
      configure({
        segment: makeSegment([makeInstance('inst-a', { numberOfCordons: null, cordonsObertsEnabled: false })]),
        nodesByInstance: {
          'inst-a': [
            makeNode('n1', 'PINYA', { renglaId: 'r1', renglaPosition: 1 }),
            makeNode('co', 'PINYA', { renglaId: 'r1', renglaPosition: 2, positionType: 'cordo-obert' }),
          ],
        },
      });

      service.load(EVENT_ID, SEGMENT_ID);

      const ids = service.pinyaSlots()[0].figureTemplate.nodes.map((n) => n.id);
      expect(ids).toEqual(['n1']);
    });

    it('keeps an auto-placed figure position stable when its nodes change later (e.g. adding an ad-hoc node)', () => {
      configure({
        segment: makeSegment([makeInstance('inst-a'), makeInstance('inst-b')]),
        nodesByInstance: {
          'inst-a': [makeNode('n1', 'PINYA', { width: 100, height: 40 })],
          'inst-b': [makeNode('n2', 'PINYA', { width: 100, height: 40 })],
        },
      });
      service.load(EVENT_ID, SEGMENT_ID);
      const initialOffsetX = service.pinyaSlots().find((s) => s.slotId === 'inst-b')?.offsetX;

      assignmentService.getInstanceNodes.mockImplementation((instanceId: string) =>
        of({
          data:
            instanceId === 'inst-a'
              ? [
                  makeNode('n1', 'PINYA', { width: 100, height: 40 }),
                  makeNode('adhoc-1', 'PINYA', { x: 600, width: 40, height: 40, isAdHoc: true }),
                ]
              : [makeNode('n2', 'PINYA', { width: 100, height: 40 })],
        }),
      );
      service.refreshInstance('inst-a');

      const offsetXAfter = service.pinyaSlots().find((s) => s.slotId === 'inst-b')?.offsetX;
      expect(offsetXAfter).toBe(initialOffsetX);
    });

    it('keeps a slot for every instance, even one with no pinya-canvas nodes (like Distribució does)', () => {
      configure({
        segment: makeSegment([makeInstance('inst-a'), makeInstance('inst-b')]),
        nodesByInstance: {
          'inst-a': [makeNode('t1', 'TRONC')],
          'inst-b': [makeNode('p1', 'PINYA')],
        },
      });

      service.load(EVENT_ID, SEGMENT_ID);

      expect(service.pinyaSlots().map((s) => [s.slotId, s.figureTemplate.nodes.length])).toEqual([
        ['inst-a', 0],
        ['inst-b', 1],
      ]);
    });

    it('matches the Distribució tab layout for a fully-unplaced segment that includes a REMAT figure', async () => {
      const { mapDistributionItemsToSlots } = await import('../utils/distribution-slot-mapping.util');

      const figNodes = (idPrefix: string) => [
        makeNode(`${idPrefix}-p1`, 'PINYA', { x: 200, y: 150, width: 400, height: 300 }),
        makeNode(`${idPrefix}-b1`, 'BASE', { x: 200, y: 320, width: 100, height: 40 }),
      ];
      const modes: Record<string, 'COMPLETA' | 'REMAT'> = { a: 'COMPLETA', b: 'REMAT', c: 'COMPLETA' };
      const ids = Object.keys(modes);
      configure({
        segment: makeSegment(ids.map((id, index) => makeInstance(id, { sortOrder: index, figureMode: modes[id] }))),
        nodesByInstance: Object.fromEntries(ids.map((id) => [id, figNodes(id)])),
      });

      service.load(EVENT_ID, SEGMENT_ID);
      const slots = mapDistributionItemsToSlots(
        ids.map((id, index) =>
          makeDistributionItem(id, {
            sortOrder: index,
            figureMode: modes[id],
            troncGridRows: 1,
            figureTemplate: { id: `tpl-${id}`, name: `Figura ${id}`, nodes: figNodes(id) },
          }),
        ),
      );

      const pinyaSlots = service.pinyaSlots();
      for (const slot of slots) {
        const pinyaSlot = pinyaSlots.find((s) => s.slotId === slot.slotId)!;
        expect(pinyaSlot.offsetX).toBe(slot.offsetX);
        expect(pinyaSlot.offsetY).toBe(slot.offsetY);
      }
    });
  });

  describe('hasPinyaCanvasNodes', () => {
    it('is false when no figure draws anything on the pinya canvas (a figure with only tronc nodes)', () => {
      configure({
        segment: makeSegment([makeInstance('inst-a')]),
        nodesByInstance: { 'inst-a': [makeNode('t1', 'TRONC')] },
      });

      service.load(EVENT_ID, SEGMENT_ID);

      expect(service.hasPinyaCanvasNodes()).toBe(false);
    });

    it('is true for a lone REMAT figure — its marker is drawn', () => {
      configure({
        segment: makeSegment([makeInstance('inst-a', { figureMode: 'REMAT' })]),
        nodesByInstance: { 'inst-a': [makeNode('p1', 'PINYA'), makeNode('t1', 'TRONC')] },
      });

      service.load(EVENT_ID, SEGMENT_ID);

      expect(service.hasPinyaCanvasNodes()).toBe(true);
    });

    it('matches the Distribució tab layout exactly for a fully-unplaced segment (same pivot/occupancy, same cordons/mode filtering)', async () => {
      const { mapDistributionItemsToSlots } = await import('../utils/distribution-slot-mapping.util');

      const figNodes = (idPrefix: string) => [
        makeNode(`${idPrefix}-p1`, 'PINYA', { x: 200, y: 150, width: 400, height: 300, renglaId: 'r1', renglaPosition: 1 }),
        makeNode(`${idPrefix}-p2`, 'PINYA', { x: 200, y: 250, width: 400, height: 300, renglaId: 'r1', renglaPosition: 2 }),
        makeNode(`${idPrefix}-b1`, 'BASE', { x: 200, y: 320, width: 100, height: 40 }),
        makeNode(`${idPrefix}-d1`, 'DECORATION', { x: -900, y: -900, width: 10, height: 10 }),
      ];
      const ids = ['a', 'b', 'c'];
      configure({
        segment: makeSegment(ids.map((id) => makeInstance(id, { numberOfCordons: 1 }))),
        nodesByInstance: Object.fromEntries(ids.map((id) => [id, figNodes(id)])),
      });

      service.load(EVENT_ID, SEGMENT_ID);
      const slots = mapDistributionItemsToSlots(
        ids.map((id, index) => ({
          instanceId: id,
          sortOrder: index,
          label: null,
          figureMode: 'COMPLETA',
          numberOfCordons: 1,
          cordonsObertsEnabled: true,
          assignments: [],
          figureTemplate: { id: `tpl-${id}`, name: `Figura ${id}`, nodes: figNodes(id) },
          troncGridCols: 2,
          troncGridRows: 1,
          projectionX: null,
          projectionY: null,
          projectionAngle: null,
          troncPanelX: null,
          troncPanelY: null,
          troncPanelWidth: null,
          troncPanelHeight: null,
        })),
      );

      const pinyaSlots = service.pinyaSlots();
      for (const slot of slots) {
        const pinyaSlot = pinyaSlots.find((s) => s.slotId === slot.slotId)!;
        expect(pinyaSlot.offsetX).toBe(slot.offsetX);
        expect(pinyaSlot.offsetY).toBe(slot.offsetY);
      }
    });
  });

  describe('refreshInstance', () => {
    it('marks the instance snapshotted when the refreshed nodes are snapshotted', () => {
      configure({ nodesByInstance: { 'inst-a': [makeNode('n1', 'PINYA')] } });
      service.load(EVENT_ID, SEGMENT_ID);
      expect(service.instances()[0].snapshotted).toBe(false);

      assignmentService.getInstanceNodes.mockReturnValue(
        of({ data: [makeNode('n1', 'PINYA', { isSnapshotted: true })] }),
      );
      service.refreshInstance('inst-a');

      expect(service.instances()[0].snapshotted).toBe(true);
    });
  });

  describe('selection', () => {
    it('selectInstance sets selectedInstanceId and clears the node selection', () => {
      configure();
      service.load(EVENT_ID, SEGMENT_ID);
      state.selectedNodeId.set('n1');

      service.selectInstance('inst-a');

      expect(service.selectedInstanceId()).toBe('inst-a');
      expect(state.selectedNodeId()).toBeNull();
    });
  });

  describe('refresh', () => {
    it('re-fetches numberOfCordons, figureMode and label for existing instances, keeping their loaded nodes', () => {
      configure({
        segment: makeSegment([makeInstance('inst-a', { numberOfCordons: 1, figureMode: 'COMPLETA' })]),
        nodesByInstance: { 'inst-a': [makeNode('n1', 'PINYA')] },
      });
      service.load(EVENT_ID, SEGMENT_ID);
      expect(service.instances()[0].nodes).toHaveLength(1);

      segmentService.getByEvent.mockReturnValue(
        of({
          data: [makeSegment([makeInstance('inst-a', { numberOfCordons: 3, figureMode: 'PEU' })])],
        }),
      );
      service.markTabSwitched();
      service.refresh();

      const inst = service.instances()[0];
      expect(inst.numberOfCordons).toBe(3);
      expect(inst.figureMode).toBe('PEU');
      expect(inst.nodes).toHaveLength(1);
    });

    it('re-fetches sortOrder, so a reorder made elsewhere recolors the figures', () => {
      configure({
        segment: makeSegment([makeInstance('inst-a', { sortOrder: 0 }), makeInstance('inst-b', { sortOrder: 1 })]),
      });
      service.load(EVENT_ID, SEGMENT_ID);

      segmentService.getByEvent.mockReturnValue(
        of({
          data: [makeSegment([makeInstance('inst-b', { sortOrder: 0 }), makeInstance('inst-a', { sortOrder: 1 })])],
        }),
      );
      service.markTabSwitched();
      service.refresh();

      expect(service.instances().map((i) => [i.instanceId, i.sortOrder])).toEqual([
        ['inst-a', 1],
        ['inst-b', 0],
      ]);
    });

    it('re-fetches distribution positions', () => {
      configure();
      service.load(EVENT_ID, SEGMENT_ID);

      distributionService.getDistribution.mockReturnValue(
        of({
          segment: { id: SEGMENT_ID, name: 'Bloc 1' },
          items: [makeDistributionItem('inst-a', { projectionX: 999, projectionY: 111, projectionAngle: 0 })],
        }),
      );
      service.markTabSwitched();
      service.refresh();

      expect(service.distributionByInstance().get('inst-a')?.projectionX).toBe(999);
    });

    it('is a no-op for the first tab mounted after load — that data was just fetched', () => {
      configure();
      service.load(EVENT_ID, SEGMENT_ID);
      segmentService.getByEvent.mockClear();
      distributionService.getDistribution.mockClear();
      assignmentService.getSegmentConflicts.mockClear();

      service.refresh();

      expect(segmentService.getByEvent).not.toHaveBeenCalled();
      expect(distributionService.getDistribution).not.toHaveBeenCalled();
      expect(assignmentService.getSegmentConflicts).not.toHaveBeenCalled();
    });

    it('does nothing when called before load (no event/segment id yet)', () => {
      configure();

      expect(() => service.refresh()).not.toThrow();
      expect(segmentService.getByEvent).not.toHaveBeenCalled();
    });
  });

  describe('reloadInstances', () => {
    const addInstanceToSegment = () => {
      const segment = makeSegment([makeInstance('inst-a'), makeInstance('inst-b')]);
      segmentService.getByEvent.mockReturnValue(of({ data: [segment] }));
      assignmentService.getSegmentAssignmentState.mockReturnValue(
        of({
          data: [
            { instanceId: 'inst-a', nodes: [makeNode('n1', 'TRONC')], assignments: [makeAssignment('as-1', 'inst-a', 'n1')] },
            { instanceId: 'inst-b', nodes: [makeNode('m1', 'TRONC'), makeNode('m2', 'TRONC')], assignments: [] },
          ],
        }),
      );
    };

    it('picks up figures added to the segment since load, with their nodes', () => {
      configure({ nodesByInstance: { 'inst-a': [makeNode('n1', 'TRONC')] } });
      service.load(EVENT_ID, SEGMENT_ID);
      addInstanceToSegment();

      service.reloadInstances();

      expect(service.instances().map((i) => i.instanceId)).toEqual(['inst-a', 'inst-b']);
      expect(service.instances()[1].nodes).toHaveLength(2);
      expect(state.assignments().map((a) => a.id)).toEqual(['as-1']);
    });

    it('keeps the workspace on screen: no loading spinner, selection kept', () => {
      configure({ nodesByInstance: { 'inst-a': [makeNode('n1', 'TRONC')] } });
      service.load(EVENT_ID, SEGMENT_ID);
      state.setSelectedNodeId('n1');
      addInstanceToSegment();
      const loadingStates: boolean[] = [];
      const original = service.loading.set.bind(service.loading);
      vi.spyOn(service.loading, 'set').mockImplementation((v) => {
        loadingStates.push(v);
        original(v);
      });

      service.reloadInstances();

      expect(loadingStates).not.toContain(true);
      expect(state.selectedNodeId()).toBe('n1');
    });

    it('re-fetches distribution positions and conflicts', () => {
      configure();
      service.load(EVENT_ID, SEGMENT_ID);
      distributionService.getDistribution.mockClear();
      assignmentService.getSegmentConflicts.mockClear();

      service.reloadInstances();

      expect(distributionService.getDistribution).toHaveBeenCalledWith(EVENT_ID, SEGMENT_ID);
      expect(assignmentService.getSegmentConflicts).toHaveBeenCalledWith(EVENT_ID, SEGMENT_ID);
    });

    it('does nothing when called before load (no event/segment id yet)', () => {
      configure();

      service.reloadInstances();

      expect(segmentService.getByEvent).not.toHaveBeenCalled();
    });
  });

  describe('segment navigation (prev/next/position)', () => {
    const makeSegmentWithId = (id: string, sortOrder: number): SegmentDetail => ({
      ...makeSegment([makeInstance(`inst-${id}`)]),
      id,
      sortOrder,
    });

    it('exposes previous/next segment ids and 1-based position among siblings', () => {
      const segments = [
        makeSegmentWithId('seg-a', 0),
        makeSegmentWithId(SEGMENT_ID, 1),
        makeSegmentWithId('seg-c', 2),
      ];
      configure({ segment: segments[1] });
      segmentService.getByEvent.mockReturnValue(of({ data: segments }));

      service.load(EVENT_ID, SEGMENT_ID);

      expect(service.previousSegmentId()).toBe('seg-a');
      expect(service.nextSegmentId()).toBe('seg-c');
      expect(service.segmentPosition()).toEqual({ current: 2, total: 3 });
    });

    it('returns null for previousSegmentId on the first segment and nextSegmentId on the last', () => {
      const segments = [makeSegmentWithId(SEGMENT_ID, 0), makeSegmentWithId('seg-b', 1)];
      configure({ segment: segments[0] });
      segmentService.getByEvent.mockReturnValue(of({ data: segments }));

      service.load(EVENT_ID, SEGMENT_ID);

      expect(service.previousSegmentId()).toBeNull();
      expect(service.nextSegmentId()).toBe('seg-b');
    });

    it('returns null for segmentPosition and both neighbours when the segment is a lone segment', () => {
      configure();

      service.load(EVENT_ID, SEGMENT_ID);

      expect(service.previousSegmentId()).toBeNull();
      expect(service.nextSegmentId()).toBeNull();
      expect(service.segmentPosition()).toEqual({ current: 1, total: 1 });
    });
  });
  describe('applyRemoteRevision', () => {
    it('applyRemoteRevision: a state-only change calls reloadAssignmentState and not reloadInstances', async () => {
      configure();
      service.load(EVENT_ID, SEGMENT_ID);
      const reloadState = vi.spyOn(service, 'reloadAssignmentState').mockReturnValue(of(true));
      const reloadInstances = vi.spyOn(service, 'reloadInstances');

      const applied = await service.applyRemoteRevision(revision(1), revision(0));

      expect(applied).toBe(true);
      expect(reloadState).toHaveBeenCalledTimes(1);
      expect(reloadInstances).not.toHaveBeenCalled();
    });

    it('applyRemoteRevision: a structure change calls reloadInstances once, even if state changed too', async () => {
      configure();
      service.load(EVENT_ID, SEGMENT_ID);
      const reloadState = vi.spyOn(service, 'reloadAssignmentState');
      // The guarded variant of reloadInstances (no toast, discarded under a mutation).
      const reloadInstances = vi.spyOn(service, 'reloadInstancesSilently');

      const applied = await service.applyRemoteRevision(revision(1, 1), revision(0, 0));

      expect(applied).toBe(true);
      expect(reloadInstances).toHaveBeenCalledTimes(1);
      expect(reloadState).not.toHaveBeenCalled();
    });

    it('a structure reload that lands after a mutation started leaves state.assignments unchanged and resolves false', async () => {
      configure();
      service.load(EVENT_ID, SEGMENT_ID);
      const before = state.assignments();
      const pending = new Subject<{ data: unknown[] }>();
      assignmentService.getSegmentAssignmentState.mockReturnValueOnce(pending);

      const applied = service.applyRemoteRevision(revision(0, 1), revision(0, 0));
      state.trackMutation(of(null)).subscribe();
      pending.next({ data: [{ instanceId: 'inst-a', nodes: [], assignments: [makeAssignment('as-9', 'inst-a', 'n1')] }] });
      pending.complete();

      expect(await applied).toBe(false);
      expect(state.assignments()).toBe(before);
    });

    it('applyRemoteRevision: an attendance change refreshes the person list and reloads no figures', async () => {
      configure();
      service.load(EVENT_ID, SEGMENT_ID);
      const reloadState = vi.spyOn(service, 'reloadAssignmentState');
      const reloadInstances = vi.spyOn(service, 'reloadInstances');
      const trigger = state.personListRefreshTrigger();

      const applied = await service.applyRemoteRevision(revision(0, 0, 1), revision(0, 0, 0));

      expect(applied).toBe(true);
      expect(state.personListRefreshTrigger()).toBe(trigger + 1);
      expect(reloadState).not.toHaveBeenCalled();
      expect(reloadInstances).not.toHaveBeenCalled();
    });

    it('applyRemoteRevision resolves false when reloadAssignmentState discarded the response', async () => {
      configure();
      service.load(EVENT_ID, SEGMENT_ID);
      state.trackMutation(new Subject<void>()).subscribe();

      const applied = await service.applyRemoteRevision(revision(1), revision(0));

      expect(applied).toBe(false);
    });
  });

  describe('live sync', () => {
    const tick = (ms = DASHBOARD_REVISION_POLL_MS) => vi.advanceTimersByTimeAsync(ms);
    const loadAndSettle = async (segmentId = SEGMENT_ID) => {
      service.load(EVENT_ID, segmentId);
      await vi.advanceTimersByTimeAsync(0);
    };

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('polls getRevision every DASHBOARD_REVISION_POLL_MS after load()', async () => {
      configure();
      await loadAndSettle();
      expect(segmentService.getRevision).toHaveBeenCalledTimes(1);
      expect(segmentService.getRevision).toHaveBeenCalledWith(EVENT_ID, SEGMENT_ID, { editing: false });

      await tick(DASHBOARD_REVISION_POLL_MS - 1);
      expect(segmentService.getRevision).toHaveBeenCalledTimes(1);
      await tick(1);
      expect(segmentService.getRevision).toHaveBeenCalledTimes(2);
      await tick();
      expect(segmentService.getRevision).toHaveBeenCalledTimes(3);
    });

    it('does not poll while a mutation is in flight (assign, unassign, swap, undo)', async () => {
      // Every assignment action (assign, unassign, swap, undo/redo) runs through trackMutation.
      configure();
      await loadAndSettle();
      const mutation = new Subject<void>();
      state.trackMutation(mutation).subscribe();

      await tick();
      await tick();
      expect(segmentService.getRevision).toHaveBeenCalledTimes(1);

      mutation.complete();
      await tick();
      expect(segmentService.getRevision).toHaveBeenCalledTimes(2);
    });

    it('a reload requested before a mutation that finished meanwhile is discarded and retried on the next tick', async () => {
      configure();
      await loadAndSettle();
      const before = state.assignments();
      const remote = [makeAssignment('as-9', 'inst-a', 'n1')];
      const pending = new Subject<{ data: unknown[] }>();
      assignmentService.getSegmentAssignmentState.mockReturnValueOnce(pending);
      segmentService.getRevision.mockReturnValue(of(revision(1)));

      await tick();
      state.trackMutation(of(null)).subscribe();
      pending.next({ data: [{ instanceId: 'inst-a', nodes: [], assignments: remote }] });
      pending.complete();
      await vi.advanceTimersByTimeAsync(0);
      expect(state.assignments()).toBe(before);

      assignmentService.getSegmentAssignmentState.mockReturnValue(
        of({ data: [{ instanceId: 'inst-a', nodes: [], assignments: remote }] }),
      );
      await tick();
      expect(state.assignments()).toEqual(remote);
    });

    it('keeps polling but applies no revision while liveSyncPaused is true, and catches up when it turns false', async () => {
      configure();
      await loadAndSettle();
      const reloadState = vi.spyOn(service, 'reloadAssignmentState').mockReturnValue(of(true));
      service.liveSyncPaused.set(true);
      segmentService.getRevision.mockReturnValue(of(revision(1)));

      await tick();
      await tick();
      expect(segmentService.getRevision).toHaveBeenCalledTimes(3);
      expect(reloadState).not.toHaveBeenCalled();

      service.liveSyncPaused.set(false);
      await tick();
      expect(reloadState).toHaveBeenCalledTimes(1);
      await tick();
      expect(reloadState).toHaveBeenCalledTimes(1);
    });

    it('load() for another segment restarts the baseline: no reload for the first revision of the new segment', async () => {
      configure();
      await loadAndSettle();
      segmentService.getRevision.mockReturnValue(of(revision(5, 5, 5)));
      const reloadState = vi.spyOn(service, 'reloadAssignmentState');
      const reloadInstances = vi.spyOn(service, 'reloadInstances');
      const trigger = state.personListRefreshTrigger();

      await loadAndSettle('seg-2');
      await tick();

      expect(segmentService.getRevision).toHaveBeenLastCalledWith(EVENT_ID, 'seg-2', { editing: false });
      expect(reloadState).not.toHaveBeenCalled();
      expect(reloadInstances).not.toHaveBeenCalled();
      expect(state.personListRefreshTrigger()).toBe(trigger);
    });

    it('stops polling when the service is destroyed', async () => {
      configure();
      await loadAndSettle();
      expect(segmentService.getRevision).toHaveBeenCalledTimes(1);

      TestBed.resetTestingModule();
      await tick();
      await tick();

      expect(segmentService.getRevision).toHaveBeenCalledTimes(1);
    });

    it('a failed structure reload shows no toast, resolves false, and is retried on the next tick', async () => {
      configure();
      await loadAndSettle();
      segmentService.getByEvent.mockReturnValueOnce(throwError(() => new Error('offline')));
      segmentService.getRevision.mockReturnValue(of(revision(0, 1)));
      const applied = vi.spyOn(service, 'applyRemoteRevision');

      await tick();
      expect(await applied.mock.results[0].value).toBe(false);
      expect(toast.error).not.toHaveBeenCalled();
      expect(segmentService.getByEvent).toHaveBeenCalledTimes(2);

      await tick();
      expect(segmentService.getByEvent).toHaveBeenCalledTimes(3);
      await tick();
      expect(segmentService.getByEvent).toHaveBeenCalledTimes(3);
    });

    it('sends editing=1 only when mutationSeq advanced since the last poll', async () => {
      configure();
      await loadAndSettle();
      expect(segmentService.getRevision).toHaveBeenLastCalledWith(EVENT_ID, SEGMENT_ID, { editing: false });

      state.trackMutation(of(null)).subscribe();
      await tick();
      expect(segmentService.getRevision).toHaveBeenLastCalledWith(EVENT_ID, SEGMENT_ID, { editing: true });

      await tick();
      expect(segmentService.getRevision).toHaveBeenLastCalledWith(EVENT_ID, SEGMENT_ID, { editing: false });
    });

    it('stores editors in otherEditors and triggers no reload when only editors change', async () => {
      configure();
      await loadAndSettle();
      const applied = vi.spyOn(service, 'applyRemoteRevision');
      const pere = { userId: 'u2', alias: 'Pere' };
      segmentService.getRevision.mockReturnValue(of(revision(0, 0, 0, [pere])));

      await tick();
      expect(service.otherEditors()).toEqual([pere]);
      segmentService.getRevision.mockReturnValue(of(revision()));
      await tick();
      expect(service.otherEditors()).toEqual([]);
      expect(applied).not.toHaveBeenCalled();
    });

    it('a failing getRevision shows no toast and keeps polling', async () => {
      configure();
      segmentService.getRevision.mockReturnValue(throwError(() => new Error('offline')));
      await loadAndSettle();

      await tick();
      await tick();

      expect(segmentService.getRevision).toHaveBeenCalledTimes(3);
      expect(toast.error).not.toHaveBeenCalled();
    });
  });
});
