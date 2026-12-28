import { ATTENDANCE_TONES, GENDER_TONES, NODE_TYPE_NEUTRAL, NODE_TYPE_NEUTRAL_DARK, NODE_TYPE_PALETTE, NODE_TYPE_PALETTE_DARK, ThemeService, heightRampTones } from '@muixer/ui';
import { DEFAULT_COLLA_SETTINGS, Gender } from '@muixer/shared';
import { signal } from '@angular/core';
import { PINYES_RENDER_SETTINGS, PinyesRenderSettings } from '../../settings/render-settings';
import { buildCanvasTheme } from '../../theme/canvas-theme';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ButtonComponent } from '@muixer/ui';
import { allLucideIconsProvider } from '../../../testing/lucide-test-provider';
import { TroncViewComponent, TroncNodeItem } from './tronc-view.component';
import { NodeDrawingComponent } from '../node-drawing/node-drawing.component';
import { AssignmentDetail } from '../../models/assignment.model';

function makeNode(overrides: Partial<TroncNodeItem> = {}): TroncNodeItem {
  return {
    id: 'node-1',
    label: 'Segon',
    zone: 'TRONC',
    positionType: 'segon',
    x: 0,
    z: 1,
    width: 1,
    sortOrder: 0,
    color: null,
    climbIndicator: null,
    ...overrides,
  };
}

function makeBaseNode(overrides: Partial<TroncNodeItem> = {}): TroncNodeItem {
  return {
    id: 'base-1',
    label: 'Base',
    zone: 'BASE',
    positionType: 'base',
    x: 500,  // pinya canvas pixel coordinate, ignored in tronc view
    z: 0,
    width: 80, // pinya canvas pixel dimension, treated as 1 in tronc view
    sortOrder: 0,
    color: null,
    climbIndicator: null,
    ...overrides,
  };
}

function makeAssignment(nodeId: string, alias: string, shoulderHeight: number | null = 165): AssignmentDetail {
  return {
    id: `assign-${nodeId}`,
    figureInstanceId: 'instance-1',
    node: {
      id: nodeId,
      label: 'Node',
      zone: 'TRONC',
      z: 1,
      positionType: 'segon',
      sortOrder: 0,
      climbIndicator: null,
      ringLevel: null,
      originNodeId: null,
      sourceNodeId: null,
    },
    person: {
      id: `person-${nodeId}`,
      alias,
      name: 'Test',
      firstSurname: 'User',
      shoulderHeight,
      notes: null,
      notesEmoji: null,
    },
  };
}

describe('TroncViewComponent', () => {
  let component: TroncViewComponent;
  let fixture: ComponentFixture<TroncViewComponent>;
  const renderSettings = signal<PinyesRenderSettings>({
    shoulderHeightBaselineCm: DEFAULT_COLLA_SETTINGS.shoulderHeightBaselineCm,
    troncHeightThresholds: DEFAULT_COLLA_SETTINGS.troncHeightThresholds,
  });

  beforeEach(async () => {
    renderSettings.set({
      shoulderHeightBaselineCm: DEFAULT_COLLA_SETTINGS.shoulderHeightBaselineCm,
      troncHeightThresholds: DEFAULT_COLLA_SETTINGS.troncHeightThresholds,
    });
    await TestBed.configureTestingModule({
      imports: [TroncViewComponent],
      providers: [
        allLucideIconsProvider,
        { provide: PINYES_RENDER_SETTINGS, useValue: renderSettings },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TroncViewComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  // ── Floor grouping ────────────────────────────────────────────────────────

  it('follows the app theme instead of pinning the light one', () => {
    expect(fixture.nativeElement.hasAttribute('data-theme')).toBe(false);
  });


  it('shows no floors when no nodes are provided', () => {
    expect(component.floors().length).toBe(0);
  });

  it('groups TRONC nodes by z into separate floors', () => {
    fixture.componentRef.setInput('troncNodes', [
      makeNode({ id: 'n1', z: 1 }),
      makeNode({ id: 'n2', z: 2 }),
      makeNode({ id: 'n3', z: 2 }),
    ]);
    fixture.detectChanges();

    const nonBaseFloors = component.floors().filter((f) => !f.isBase);
    expect(nonBaseFloors.length).toBe(2);
    expect(nonBaseFloors.find((f) => f.z === 1)?.nodes.length).toBe(1);
    expect(nonBaseFloors.find((f) => f.z === 2)?.nodes.length).toBe(2);
  });

  it('always includes the BASE floor as P1 (z=0)', () => {
    fixture.componentRef.setInput('baseNodes', [makeBaseNode()]);
    fixture.detectChanges();

    const baseFloor = component.floors().find((f) => f.isBase);
    expect(baseFloor).toBeDefined();
    expect(baseFloor!.pisLabel).toBe('P1');
    expect(baseFloor!.nodes.length).toBe(1);
  });

  // ── totalColumns (doubled internally: 0.5u = 1 CSS column) ──────────────

  it('computes totalColumns as 2x max(x+width) across TRONC nodes', () => {
    fixture.componentRef.setInput('troncNodes', [
      makeNode({ x: 0, width: 2 }),
      makeNode({ id: 'n2', x: 2, width: 1 }),
    ]);
    fixture.detectChanges();
    expect(component.totalColumns()).toBe(6); // 3 * 2
  });

  it('computes totalColumns from base count when greater', () => {
    fixture.componentRef.setInput('troncNodes', [makeNode({ x: 0, width: 1 })]);
    fixture.componentRef.setInput('baseNodes', [
      makeBaseNode({ id: 'b1' }),
      makeBaseNode({ id: 'b2' }),
      makeBaseNode({ id: 'b3' }),
      makeBaseNode({ id: 'b4' }),
    ]);
    fixture.detectChanges();
    expect(component.totalColumns()).toBe(8); // 4 bases * 2
  });

  it('defaults totalColumns to 2 when no nodes exist', () => {
    expect(component.totalColumns()).toBe(2);
  });

  // ── Grid column values (doubled grid) ───────────────────────────────────

  it('computes correct grid-column for TRONC node at x=0, width=1', () => {
    const node = makeNode({ x: 0, width: 1 });
    expect(component.getTroncNodeGridColumn(node)).toBe('1 / span 2');
  });

  it('computes correct grid-column for TRONC node at x=2, width=2', () => {
    const node = makeNode({ x: 2, width: 2 });
    expect(component.getTroncNodeGridColumn(node)).toBe('5 / span 4');
  });

  it('computes correct grid-column for TRONC node at x=0.5, width=1.5', () => {
    const node = makeNode({ x: 0.5, width: 1.5 });
    expect(component.getTroncNodeGridColumn(node)).toBe('2 / span 3');
  });

  it('computes correct grid-column for BASE node by index', () => {
    expect(component.getBaseNodeGridColumn(0)).toBe('1 / span 2');
    expect(component.getBaseNodeGridColumn(3)).toBe('7 / span 2');
  });

  it('computes correct grid-column for add-node button', () => {
    // With no nodes, totalColumns = 2, so button at 3 / span 2
    expect(component.getAddNodeButtonGridColumn()).toBe('3 / span 2');
    
    // With nodes at x=0 w=2, x=2 w=2, totalColumns = 8, so button at 9 / span 2
    fixture.componentRef.setInput('troncNodes', [
      makeNode({ x: 0, width: 2 }),
      makeNode({ x: 2, width: 2 }),
    ]);
    fixture.detectChanges();
    expect(component.getAddNodeButtonGridColumn()).toBe('9 / span 2');
  });

  // ── Orientation toggle ────────────────────────────────────────────────────

  it('defaults to not inverted', () => {
    expect(component.inverted()).toBe(false);
  });

  it('toggleOrientation inverts the flag', () => {
    component.toggleOrientation();
    expect(component.inverted()).toBe(true);
    component.toggleOrientation();
    expect(component.inverted()).toBe(false);
  });

  it('floors data order is always descending (CSS handles inversion)', () => {
    fixture.componentRef.setInput('troncNodes', [
      makeNode({ id: 'n1', z: 1 }),
      makeNode({ id: 'n2', z: 2 }),
    ]);
    fixture.detectChanges();

    const order = component.floors().map((f) => f.z);
    expect(order[0]).toBeGreaterThan(order[order.length - 1]);

    component.toggleOrientation();
    const orderAfter = component.floors().map((f) => f.z);
    expect(orderAfter).toEqual(order);
  });

  // ── Assignment info ───────────────────────────────────────────────────────

  it('isAssigned returns false for unassigned node', () => {
    expect(component.isAssigned('node-1')).toBe(false);
  });

  it('isAssigned returns true after assignment', () => {
    fixture.componentRef.setInput('assignments', [makeAssignment('node-1', 'Pepet')]);
    fixture.detectChanges();
    expect(component.isAssigned('node-1')).toBe(true);
  });

  it('getAssignment returns the correct assignment for a node', () => {
    const assignment = makeAssignment('node-1', 'Pepet', 165);
    fixture.componentRef.setInput('assignments', [assignment]);
    fixture.detectChanges();
    expect(component.getAssignment('node-1')).toEqual(assignment);
    expect(component.getAssignment('node-2')).toBeUndefined();
  });

  // ── Conflict style (Phase 3) ──────────────────────────────────────────────

  it('isConflict is false when the node has no assignment', () => {
    fixture.componentRef.setInput('conflictPersonIds', new Set(['person-node-1']));
    fixture.detectChanges();
    expect(component.isConflict('node-1')).toBe(false);
  });

  it('isConflict is false when the assigned person is not in conflict (production default)', () => {
    fixture.componentRef.setInput('assignments', [makeAssignment('node-1', 'Pepet')]);
    fixture.componentRef.setInput('conflictPersonIds', new Set<string>());
    fixture.detectChanges();
    expect(component.isConflict('node-1')).toBe(false);
  });

  it('isConflict is true when the assigned person is in conflict', () => {
    fixture.componentRef.setInput('assignments', [makeAssignment('node-1', 'Pepet')]);
    fixture.componentRef.setInput('conflictPersonIds', new Set(['person-node-1']));
    fixture.detectChanges();
    expect(component.isConflict('node-1')).toBe(true);
  });

  it('renders no .tronc-node.conflict in the DOM with zero conflicts (production default)', () => {
    fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'node-1' })]);
    fixture.componentRef.setInput('assignments', [makeAssignment('node-1', 'Pepet')]);
    fixture.componentRef.setInput('conflictPersonIds', new Set<string>());
    fixture.componentRef.setInput('mode', 'assignment');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.tronc-node.conflict').length).toBe(0);
  });

  it('renders the .conflict class on the DOM node whose assigned person is in conflict', () => {
    fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'node-1' })]);
    fixture.componentRef.setInput('assignments', [makeAssignment('node-1', 'Pepet')]);
    fixture.componentRef.setInput('conflictPersonIds', new Set(['person-node-1']));
    fixture.componentRef.setInput('mode', 'assignment');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.tronc-node.conflict').length).toBe(1);
  });

  // ── Height display ────────────────────────────────────────────────────────

  it('getHeightDisplay returns empty string for null height', () => {
    expect(component.getHeightDisplay(null)).toBe('');
  });

  it('getHeightDisplay returns relative height (positive diff)', () => {
    expect(component.getHeightDisplay(145)).toBe('+5');
  });

  it('getHeightDisplay returns relative height (negative diff)', () => {
    expect(component.getHeightDisplay(135)).toBe('-5');
  });

  it("getHeightDisplay measures from the colla's baseline", () => {
    renderSettings.update((s) => ({ ...s, shoulderHeightBaselineCm: 130 }));
    expect(component.getHeightDisplay(135)).toBe('+5');
  });

  it('getHeightDisplay returns absolute value when heightMode is absolute', () => {
    fixture.componentRef.setInput('heightMode', 'absolute');
    fixture.detectChanges();
    expect(component.getHeightDisplay(165)).toBe('165');
  });

  // ── Cumulative heights ────────────────────────────────────────────────────

  describe('cumulative heights', () => {
    const b1 = () => makeBaseNode({ id: 'b1', sortOrder: 0 });
    const b2 = () => makeBaseNode({ id: 'b2', sortOrder: 1 });
    const b3 = () => makeBaseNode({ id: 'b3', sortOrder: 2 });

    function render(
      tronc: TroncNodeItem[],
      bases: TroncNodeItem[],
      assignments: AssignmentDetail[],
    ): void {
      fixture.componentRef.setInput('troncNodes', tronc);
      fixture.componentRef.setInput('baseNodes', bases);
      fixture.componentRef.setInput('assignments', assignments);
      fixture.detectChanges();
    }

    const column = (z: number): HTMLElement =>
      fixture.nativeElement.querySelector(`.floor-variance[data-floor-z="${z}"]`);
    const floorGap = (z: number): HTMLElement => column(z).querySelector('.floor-gap') as HTMLElement;
    const chips = (z: number): HTMLElement[] => Array.from(column(z).querySelectorAll('.support-gap'));
    const nodeEl = (id: string): HTMLElement =>
      fixture.nativeElement.querySelector(`[data-tronc-node-id="${id}"]`);

    it('no longer shows the old «Δ» indicator', () => {
      render([], [b1(), b2()], [makeAssignment('b1', 'Anna', 140), makeAssignment('b2', 'Bea', 150)]);
      expect(fixture.nativeElement.textContent).not.toContain('Δ');
    });

    it('shows a floor in range as a muted value, naming the lowest and highest person', () => {
      render([], [b1(), b2()], [makeAssignment('b1', 'Anna', 140), makeAssignment('b2', 'Bea', 142)]);
      const gap = floorGap(0);
      expect(gap.textContent?.trim()).toBe('2 cm');
      expect(gap.querySelector('.badge')).toBeNull();
      expect(gap.getAttribute('title')).toBe("La diferència d'alçades és 2 cm, entre Anna i Bea.");
      expect(gap.getAttribute('aria-label')).toBe("La diferència d'alçades és 2 cm, entre Anna i Bea.");
    });

    it('shows a floor over the warning threshold as a warning badge', () => {
      render([], [b1(), b2()], [makeAssignment('b1', 'Anna', 140), makeAssignment('b2', 'Bea', 146)]);
      const badge = floorGap(0).querySelector('.badge') as HTMLElement;
      expect(badge.classList).toContain('badge-warning');
      expect(badge.textContent?.trim()).toBe('6 cm');
    });

    it('shows a floor over the error threshold as an error badge', () => {
      render([], [b1(), b2()], [makeAssignment('b1', 'Anna', 140), makeAssignment('b2', 'Bea', 150)]);
      expect((floorGap(0).querySelector('.badge') as HTMLElement).classList).toContain('badge-error');
    });

    it('compares cumulative heights, not own heights', () => {
      render(
        [
          makeNode({ id: 's1', z: 1, x: 0, standsOnNodeIds: ['b1'] }),
          makeNode({ id: 's2', z: 1, x: 1, standsOnNodeIds: ['b2'] }),
        ],
        [b1(), b2()],
        [
          makeAssignment('b1', 'Anna', 140),
          makeAssignment('b2', 'Bea', 146),
          makeAssignment('s1', 'Pau', 130),
          makeAssignment('s2', 'Quim', 130),
        ],
      );
      expect(floorGap(1).textContent?.trim()).toBe('6 cm');
      expect(floorGap(1).getAttribute('title')).toBe("La diferència d'alçades és 6 cm, entre Pau i Quim.");
    });

    it('shows «?? cm» when an assigned person has no registered height', () => {
      render([], [b1(), b2()], [makeAssignment('b1', 'Anna', 140), makeAssignment('b2', 'Bea', null)]);
      expect(floorGap(0).textContent?.trim()).toBe('?? cm');
      expect(floorGap(0).getAttribute('title')).toBe(
        "No es pot calcular la diferència d'alçades perquè hi ha persones que no la tenen registrada.",
      );
    });

    it('shows «—» when fewer than 2 people are assigned', () => {
      render([], [b1(), b2()], [makeAssignment('b1', 'Anna', 140)]);
      expect(floorGap(0).textContent?.trim()).toBe('—');
      expect(floorGap(0).getAttribute('title')).toBe(
        "Cal assignar almenys dues persones en este pis per a calcular la diferència d'alçades.",
      );
    });

    it('shows «—» when the template does not say who stands on whom', () => {
      render(
        [makeNode({ id: 's1', z: 1, x: 0 }), makeNode({ id: 's2', z: 1, x: 1 })],
        [b1(), b2()],
        [
          makeAssignment('b1', 'Anna', 140),
          makeAssignment('b2', 'Bea', 141),
          makeAssignment('s1', 'Pau', 130),
          makeAssignment('s2', 'Quim', 130),
        ],
      );
      expect(floorGap(1).textContent?.trim()).toBe('—');
      expect(floorGap(1).getAttribute('title')).toBe('Falta indicar a la plantilla damunt de qui va cada persona.');
    });

    it('shows no floor value on a floor with a single node, where there is nothing to compare', () => {
      render(
        [makeNode({ id: 's1', z: 1, standsOnNodeIds: ['b1'] })],
        [b1()],
        [makeAssignment('b1', 'Anna', 140), makeAssignment('s1', 'Pau', 130)],
      );
      expect(column(0).querySelector('.floor-gap')).toBeNull();
      expect(column(1).querySelector('.floor-gap')).toBeNull();
    });

    it('lets keyboard users reach the floor value', () => {
      render([], [b1(), b2()], [makeAssignment('b1', 'Anna', 140), makeAssignment('b2', 'Bea', 142)]);
      expect(floorGap(0).getAttribute('tabindex')).toBe('0');
      expect(floorGap(0).getAttribute('role')).toBe('img');
    });

    describe('uneven supporters', () => {
      const p2 = (standsOnNodeIds: string[]) => makeNode({ id: 's1', z: 1, x: 0, width: 2, standsOnNodeIds });

      it('shows a chip on the floor of the person standing on uneven supporters', () => {
        render(
          [p2(['b1', 'b2'])],
          [b1(), b2()],
          [makeAssignment('b1', 'Anna', 140), makeAssignment('b2', 'Bea', 144), makeAssignment('s1', 'Pau', 130)],
        );
        expect(chips(0)).toHaveLength(0);
        const [chip] = chips(1);
        expect(chip.textContent?.trim()).toBe('4 cm');
        expect(chip.querySelector('.badge')?.classList).toContain('badge-warning');
        expect(chip.getAttribute('title')).toBe("La diferència d'alçades és 4 cm, entre Anna i Bea, que porten Pau.");
        expect(chip.getAttribute('aria-label')).toBe(chip.getAttribute('title'));
        expect(chip.getAttribute('tabindex')).toBe('0');
      });

      it('uses the error badge from the error threshold up', () => {
        render([p2(['b1', 'b2'])], [b1(), b2()], [makeAssignment('b1', 'Anna', 140), makeAssignment('b2', 'Bea', 145)]);
        expect(chips(1)[0].querySelector('.badge')?.classList).toContain('badge-error');
      });

      it('names the node instead of the person while nobody is assigned on top', () => {
        render([p2(['b1', 'b2'])], [b1(), b2()], [makeAssignment('b1', 'Anna', 140), makeAssignment('b2', 'Bea', 145)]);
        expect(chips(1)[0].getAttribute('title')).toBe(
          "La diferència d'alçades és 5 cm, entre Anna i Bea, que porten Segon.",
        );
      });

      it('names the lowest and highest of three supporters', () => {
        render(
          [makeNode({ id: 's1', z: 1, x: 0, width: 3, standsOnNodeIds: ['b1', 'b2', 'b3'] })],
          [b1(), b2(), b3()],
          [
            makeAssignment('b1', 'Anna', 142),
            makeAssignment('b2', 'Bea', 146),
            makeAssignment('b3', 'Carla', 140),
            makeAssignment('s1', 'Pau', 130),
          ],
        );
        expect(chips(1)[0].getAttribute('title')).toBe(
          "La diferència d'alçades és 6 cm, entre Carla i Bea, que porten Pau.",
        );
      });

      it('shows no chip while the supporters are within range', () => {
        render([p2(['b1', 'b2'])], [b1(), b2()], [makeAssignment('b1', 'Anna', 140), makeAssignment('b2', 'Bea', 142)]);
        expect(chips(1)).toHaveLength(0);
      });

      it('shows no chip when a supporter has no registered height', () => {
        render([p2(['b1', 'b2'])], [b1(), b2()], [makeAssignment('b1', 'Anna', 140), makeAssignment('b2', 'Bea', null)]);
        expect(chips(1)).toHaveLength(0);
      });

      it('keeps the outline of the chip just focused when the pointer leaves another chip', () => {
        render(
          [
            makeNode({ id: 's1', z: 1, x: 0, width: 2, standsOnNodeIds: ['b1', 'b2'] }),
            makeNode({ id: 's2', z: 1, x: 2, standsOnNodeIds: ['b3'] }),
            makeNode({ id: 't1', z: 2, x: 0.5, width: 2, standsOnNodeIds: ['s1', 's2'] }),
          ],
          [b1(), b2(), b3()],
          [
            makeAssignment('b1', 'Anna', 140),
            makeAssignment('b2', 'Bea', 146),
            makeAssignment('b3', 'Carla', 141),
            makeAssignment('s1', 'Pau', 130),
            makeAssignment('s2', 'Quim', 128),
          ],
        );
        const [p3Chip] = chips(2);
        const [p2Chip] = chips(1);

        p3Chip.dispatchEvent(new Event('mouseenter'));
        p2Chip.dispatchEvent(new Event('focus'));
        p3Chip.dispatchEvent(new Event('mouseleave'));
        fixture.detectChanges();

        expect(nodeEl('s1').classList).toContain('support-focus');
        expect(nodeEl('b1').classList).toContain('support-focus');
        expect(nodeEl('t1').classList).not.toContain('support-focus');
      });

      it('outlines the person and their supporters, and nobody else, while the chip is hovered or focused', () => {
        render(
          [p2(['b1', 'b2'])],
          [b1(), b2(), b3()],
          [makeAssignment('b1', 'Anna', 140), makeAssignment('b2', 'Bea', 145), makeAssignment('b3', 'Carla', 141)],
        );
        const outlined = () =>
          Array.from(fixture.nativeElement.querySelectorAll('.support-focus') as NodeListOf<HTMLElement>)
            .map((el) => el.dataset['troncNodeId'])
            .sort();

        chips(1)[0].dispatchEvent(new Event('mouseenter'));
        fixture.detectChanges();
        expect(outlined()).toEqual(['b1', 'b2', 's1']);
        expect(nodeEl('s1').classList).toContain('support-focus-error');

        chips(1)[0].dispatchEvent(new Event('mouseleave'));
        fixture.detectChanges();
        expect(outlined()).toEqual([]);

        chips(1)[0].dispatchEvent(new Event('focus'));
        fixture.detectChanges();
        expect(outlined()).toEqual(['b1', 'b2', 's1']);

        chips(1)[0].dispatchEvent(new Event('blur'));
        fixture.detectChanges();
        expect(outlined()).toEqual([]);
      });
    });

    it("uses the colla's thresholds", () => {
      renderSettings.update((s) => ({
        ...s,
        troncHeightThresholds: { floor: { warning: 1, error: 2 }, support: { warning: 3, error: 5 } },
      }));
      render([], [b1(), b2()], [makeAssignment('b1', 'Anna', 140), makeAssignment('b2', 'Bea', 142)]);
      expect((floorGap(0).querySelector('.badge') as HTMLElement).classList).toContain('badge-error');
    });

    it.each(['editor', 'projection'] as const)('shows no height column in %s mode', (mode) => {
      fixture.componentRef.setInput('mode', mode);
      render([], [b1(), b2()], [makeAssignment('b1', 'Anna', 140), makeAssignment('b2', 'Bea', 150)]);
      expect(fixture.nativeElement.querySelector('.floor-variance')).toBeNull();
    });

    it('passes the rounded cumulative height to the hover card', () => {
      render(
        [makeNode({ id: 's1', z: 1, x: 0, width: 2, standsOnNodeIds: ['b1', 'b2'] })],
        [b1(), b2()],
        [makeAssignment('b1', 'Anna', 140), makeAssignment('b2', 'Bea', 141), makeAssignment('s1', 'Pau', 130)],
      );
      component.onNodeHover({ currentTarget: nodeEl('s1') } as unknown as MouseEvent, 's1');
      expect(component.hoveredPerson()?.info.cumulativeHeight).toBe(271);
    });

    it('passes no cumulative height to the hover card while it is unknown', () => {
      render([makeNode({ id: 's1', z: 1 })], [b1()], [makeAssignment('b1', 'Anna', 140), makeAssignment('s1', 'Pau', 130)]);
      component.onNodeHover({ currentTarget: nodeEl('s1') } as unknown as MouseEvent, 's1');
      expect(component.hoveredPerson()?.info.cumulativeHeight).toBeNull();
    });

    it('adds the cumulative height to the node aria label', () => {
      render([makeNode({ id: 's1', z: 1, standsOnNodeIds: ['b1'] })], [b1()], [makeAssignment('b1', 'Anna', 140), makeAssignment('s1', 'Pau', 130)]);
      expect(component.getNodeAriaLabel(component.troncNodes()[0])).toMatch(/, alçada acumulada 270 cm$/);
    });
  });

  // ── Progress ──────────────────────────────────────────────────────────────

  it('progressByFloor reflects assigned/total counts correctly', () => {
    fixture.componentRef.setInput('troncNodes', [
      makeNode({ id: 'n1', z: 1 }),
      makeNode({ id: 'n2', z: 1 }),
    ]);
    fixture.componentRef.setInput('assignments', [makeAssignment('n1', 'P', 160)]);
    fixture.detectChanges();

    const progress = component.progressByFloor().get(1);
    expect(progress?.assigned).toBe(1);
    expect(progress?.total).toBe(2);
  });

  it('getProgressDisplay returns "assigned/total" string', () => {
    fixture.componentRef.setInput('troncNodes', [
      makeNode({ id: 'n1', z: 2 }),
      makeNode({ id: 'n2', z: 2 }),
    ]);
    fixture.componentRef.setInput('assignments', [
      makeAssignment('n1', 'P1'),
      makeAssignment('n2', 'P2'),
    ]);
    fixture.detectChanges();
    expect(component.getProgressDisplay(2)).toBe('2/2');
  });

  // ── Selection ──────────────────────────────────────────────────────────────

  it('isSelected returns false initially', () => {
    expect(component.isSelected('node-1')).toBe(false);
  });

  it('isSelected returns true when input selectedNodeId matches', () => {
    fixture.componentRef.setInput('selectedNodeId', 'node-1');
    fixture.detectChanges();
    expect(component.isSelected('node-1')).toBe(true);
    expect(component.isSelected('node-2')).toBe(false);
  });

  it('selectedTroncNode returns null when BASE is selected', () => {
    fixture.componentRef.setInput('baseNodes', [makeBaseNode({ id: 'base-1' })]);
    fixture.componentRef.setInput('selectedNodeId', 'base-1');
    fixture.detectChanges();
    expect(component.selectedTroncNode()).toBeNull();
  });

  it('selectedTroncNode returns the matching TRONC node when selected', () => {
    const node = makeNode({ id: 'tronc-1' });
    fixture.componentRef.setInput('troncNodes', [node]);
    fixture.componentRef.setInput('selectedNodeId', 'tronc-1');
    fixture.detectChanges();
    expect(component.selectedTroncNode()?.id).toBe('tronc-1');
  });

  it('selectedFloorNode returns the matching TRONC node when selected', () => {
    const node = makeNode({ id: 'tronc-1' });
    fixture.componentRef.setInput('troncNodes', [node]);
    fixture.componentRef.setInput('selectedNodeId', 'tronc-1');
    fixture.detectChanges();
    expect(component.selectedFloorNode()?.id).toBe('tronc-1');
  });

  it('selectedFloorNode returns the matching BASE node when selected', () => {
    fixture.componentRef.setInput('baseNodes', [makeBaseNode({ id: 'base-1' })]);
    fixture.componentRef.setInput('selectedNodeId', 'base-1');
    fixture.detectChanges();
    expect(component.selectedFloorNode()?.id).toBe('base-1');
  });

  it('selectedFloorNode returns null when nothing is selected', () => {
    expect(component.selectedFloorNode()).toBeNull();
  });

  // ── Editor outputs ────────────────────────────────────────────────────────

  it('nodeUpdated emits climbIndicator when onIndicatorChange is called', () => {
    const emitted: { nodeId: string; climbIndicator?: string | null }[] = [];
    fixture.componentRef.instance.nodeUpdated.subscribe((e: (typeof emitted)[number]) => emitted.push(e));
    const node = makeBaseNode({ id: 'base-1', x: 0, width: 1 });
    component.onIndicatorChange(node, 'X');
    expect(emitted).toEqual([{ nodeId: 'base-1', x: 0, width: 1, climbIndicator: 'X' }]);
  });

  it('onIndicatorChange emits null when cleared', () => {
    const emitted: { nodeId: string; climbIndicator?: string | null }[] = [];
    fixture.componentRef.instance.nodeUpdated.subscribe((e: (typeof emitted)[number]) => emitted.push(e));
    const node = makeNode({ id: 'tronc-1', x: 0, width: 1 });
    component.onIndicatorChange(node, '');
    expect(emitted).toEqual([{ nodeId: 'tronc-1', x: 0, width: 1, climbIndicator: null }]);
  });

  it('nodeRemoved emits node id when onNodeDelete is called', () => {
    const emitted: string[] = [];
    fixture.componentRef.instance.nodeRemoved.subscribe((id: string) => emitted.push(id));
    const node = makeNode({ id: 'tronc-del' });
    component.onNodeDelete(node);
    expect(emitted).toEqual(['tronc-del']);
  });

  // ── Stepper controls (base-bound constraints) ────────────────────────────

  it('onStepX increments x by 0.5', () => {
    const emitted: { nodeId: string; x: number; width: number }[] = [];
    fixture.componentRef.instance.nodeUpdated.subscribe((e) => emitted.push(e));
    fixture.componentRef.setInput('baseNodes', [
      makeBaseNode({ id: 'b1', sortOrder: 0 }),
      makeBaseNode({ id: 'b2', sortOrder: 1 }),
      makeBaseNode({ id: 'b3', sortOrder: 2 }),
      makeBaseNode({ id: 'b4', sortOrder: 3 }),
    ]);
    fixture.detectChanges();
    const node = makeNode({ id: 'n1', x: 0, width: 1 });
    component.onStepX(node, 0.5);
    expect(emitted[0]).toEqual({ nodeId: 'n1', x: 0.5, width: 1 });
  });

  it('onStepX clamps at min 0', () => {
    const emitted: { nodeId: string; x: number; width: number }[] = [];
    fixture.componentRef.instance.nodeUpdated.subscribe((e) => emitted.push(e));
    fixture.componentRef.setInput('baseNodes', [makeBaseNode({ id: 'b1' })]);
    fixture.detectChanges();
    const node = makeNode({ id: 'n1', x: 0, width: 1 });
    component.onStepX(node, -0.5);
    expect(emitted[0].x).toBe(0);
  });

  it('onStepX clamps at max baseCount - width', () => {
    const emitted: { nodeId: string; x: number; width: number }[] = [];
    fixture.componentRef.instance.nodeUpdated.subscribe((e) => emitted.push(e));
    fixture.componentRef.setInput('baseNodes', [
      makeBaseNode({ id: 'b1', sortOrder: 0 }),
      makeBaseNode({ id: 'b2', sortOrder: 1 }),
    ]);
    fixture.detectChanges();
    const node = makeNode({ id: 'n1', x: 1, width: 1 });
    component.onStepX(node, 0.5);
    expect(emitted[0].x).toBe(1);
  });

  it('onStepWidth clamps at min 0.5', () => {
    const emitted: { nodeId: string; x: number; width: number }[] = [];
    fixture.componentRef.instance.nodeUpdated.subscribe((e) => emitted.push(e));
    fixture.componentRef.setInput('baseNodes', [makeBaseNode({ id: 'b1' })]);
    fixture.detectChanges();
    const node = makeNode({ id: 'n1', x: 0, width: 0.5 });
    component.onStepWidth(node, -0.5);
    expect(emitted[0].width).toBe(0.5);
  });

  it('onStepWidth clamps at max baseCount - x', () => {
    const emitted: { nodeId: string; x: number; width: number }[] = [];
    fixture.componentRef.instance.nodeUpdated.subscribe((e) => emitted.push(e));
    fixture.componentRef.setInput('baseNodes', [
      makeBaseNode({ id: 'b1', sortOrder: 0 }),
      makeBaseNode({ id: 'b2', sortOrder: 1 }),
      makeBaseNode({ id: 'b3', sortOrder: 2 }),
    ]);
    fixture.detectChanges();
    const node = makeNode({ id: 'n1', x: 1, width: 2 });
    component.onStepWidth(node, 0.5);
    expect(emitted[0].width).toBe(2);
  });

  it('xAtMin returns true when x is 0', () => {
    const node = makeNode({ x: 0, width: 1 });
    expect(component.xAtMin(node)).toBe(true);
  });

  it('xAtMax returns true when x = baseCount - width', () => {
    fixture.componentRef.setInput('baseNodes', [
      makeBaseNode({ id: 'b1', sortOrder: 0 }),
      makeBaseNode({ id: 'b2', sortOrder: 1 }),
    ]);
    fixture.detectChanges();
    const node = makeNode({ x: 1, width: 1 });
    expect(component.xAtMax(node)).toBe(true);
  });

  it('widthAtMin returns true when width is 0.5', () => {
    const node = makeNode({ width: 0.5 });
    expect(component.widthAtMin(node)).toBe(true);
  });

  it('widthAtMax returns true when width = baseCount - x', () => {
    fixture.componentRef.setInput('baseNodes', [
      makeBaseNode({ id: 'b1', sortOrder: 0 }),
      makeBaseNode({ id: 'b2', sortOrder: 1 }),
      makeBaseNode({ id: 'b3', sortOrder: 2 }),
    ]);
    fixture.detectChanges();
    const node = makeNode({ x: 1, width: 2 });
    expect(component.widthAtMax(node)).toBe(true);
  });

  it('baseAdded emits with sortOrder = current base count', () => {
    const emitted: { sortOrder: number }[] = [];
    fixture.componentRef.instance.baseAdded.subscribe((e) => emitted.push(e));
    fixture.componentRef.setInput('baseNodes', [makeBaseNode({ id: 'b1' })]);
    fixture.detectChanges();
    component.onAddBase();
    expect(emitted[0]).toEqual({ sortOrder: 1 });
  });

  it('baseRemoved emits the base node id', () => {
    const emitted: string[] = [];
    fixture.componentRef.instance.baseRemoved.subscribe((id: string) => emitted.push(id));
    component.onRemoveBase('base-99');
    expect(emitted).toEqual(['base-99']);
  });

  // ── No-tronc state ────────────────────────────────────────────────────────

  it('hasTronc is false when no nodes exist', () => {
    expect(component.hasTronc()).toBe(false);
  });

  it('hasTronc is true when baseNodes are provided', () => {
    fixture.componentRef.setInput('baseNodes', [makeBaseNode()]);
    fixture.detectChanges();
    expect(component.hasTronc()).toBe(true);
  });

  it('hasTronc is true when troncNodes are provided', () => {
    fixture.componentRef.setInput('troncNodes', [makeNode()]);
    fixture.detectChanges();
    expect(component.hasTronc()).toBe(true);
  });

  // ── Sequential floor management (canAddFloor / canRemoveFloor) ──────────

  it('canAddFloor returns false when no bases exist', () => {
    expect(component.canAddFloor()).toBe(false);
  });

  it('canAddFloor returns true when bases exist and maxZ < MAX_TRONC_Z', () => {
    fixture.componentRef.setInput('baseNodes', [makeBaseNode()]);
    fixture.detectChanges();
    expect(component.canAddFloor()).toBe(true);
  });

  it('canAddFloor returns false when all 5 z levels have nodes', () => {
    const allFloors = [];
    for (let z = 1; z <= 5; z++) {
      allFloors.push(makeNode({ id: `n${z}`, z }));
    }
    fixture.componentRef.setInput('troncNodes', allFloors);
    fixture.componentRef.setInput('baseNodes', [makeBaseNode()]);
    fixture.detectChanges();
    expect(component.canAddFloor()).toBe(false);
  });

  it('canRemoveFloor returns true for topmost z', () => {
    fixture.componentRef.setInput('troncNodes', [
      makeNode({ id: 'n1', z: 1 }),
      makeNode({ id: 'n2', z: 2 }),
    ]);
    fixture.detectChanges();
    expect(component.canRemoveFloor(2)).toBe(true);
  });

  it('canRemoveFloor returns false for non-topmost z', () => {
    fixture.componentRef.setInput('troncNodes', [
      makeNode({ id: 'n1', z: 1 }),
      makeNode({ id: 'n2', z: 2 }),
    ]);
    fixture.detectChanges();
    expect(component.canRemoveFloor(1)).toBe(false);
  });

  it('onAddFloor creates floor at maxExistingZ + 1', () => {
    const emitted: { z: number; positionType: string; label: string; sortOrder: number }[] = [];
    fixture.componentRef.instance.nodeAdded.subscribe((e) => emitted.push(e));
    fixture.componentRef.setInput('baseNodes', [makeBaseNode()]);
    fixture.componentRef.setInput('troncNodes', [makeNode({ z: 1 })]);
    fixture.detectChanges();
    component.onAddFloor();
    expect(emitted[0].z).toBe(2);
    expect(emitted[0].sortOrder).toBe(0);
  });

  it('onAddFloor uses z-level defaults for new floors', () => {
    const emitted: { z: number; positionType: string; label: string }[] = [];
    fixture.componentRef.instance.nodeAdded.subscribe((e) => emitted.push(e));
    fixture.componentRef.setInput('baseNodes', [makeBaseNode()]);
    fixture.detectChanges();
    component.onAddFloor();
    expect(emitted[0].z).toBe(1);
    expect(emitted[0].positionType).toBe('segona');
    expect(emitted[0].label).toBe('Segona');
  });

  it('onAddFloor uses correct z-level default for z=2', () => {
    const emitted: { z: number; positionType: string; label: string }[] = [];
    fixture.componentRef.instance.nodeAdded.subscribe((e) => emitted.push(e));
    fixture.componentRef.setInput('baseNodes', [makeBaseNode()]);
    fixture.componentRef.setInput('troncNodes', [makeNode({ z: 1 })]);
    fixture.detectChanges();
    component.onAddFloor();
    expect(emitted[0].z).toBe(2);
    expect(emitted[0].positionType).toBe('terça');
    expect(emitted[0].label).toBe('Terça');
  });

  it('onRemoveFloor emits floorRemoved for topmost z', () => {
    const emitted: number[] = [];
    fixture.componentRef.instance.floorRemoved.subscribe((z: number) => emitted.push(z));
    fixture.componentRef.setInput('troncNodes', [
      makeNode({ id: 'n1', z: 1 }),
      makeNode({ id: 'n2', z: 2 }),
    ]);
    fixture.detectChanges();
    component.onRemoveFloor(2);
    expect(emitted).toEqual([2]);
  });

  it('onRemoveFloor does not emit for non-topmost z', () => {
    const emitted: number[] = [];
    fixture.componentRef.instance.floorRemoved.subscribe((z: number) => emitted.push(z));
    fixture.componentRef.setInput('troncNodes', [
      makeNode({ id: 'n1', z: 1 }),
      makeNode({ id: 'n2', z: 2 }),
    ]);
    fixture.detectChanges();
    component.onRemoveFloor(1);
    expect(emitted.length).toBe(0);
  });

  // ── Label editing ───────────────────────────────────────────────────────

  it('onLabelChange emits updated label', () => {
    const emitted: { nodeId: string; label?: string }[] = [];
    fixture.componentRef.instance.nodeUpdated.subscribe((e) => emitted.push(e));
    const node = makeNode({ id: 'n1', label: 'Segon' });
    component.onLabelChange(node, 'Terç');
    expect(emitted[0].label).toBe('Terç');
  });

  it('onLabelChange ignores empty string', () => {
    const emitted: { nodeId: string; label?: string }[] = [];
    fixture.componentRef.instance.nodeUpdated.subscribe((e) => emitted.push(e));
    const node = makeNode({ id: 'n1' });
    component.onLabelChange(node, '  ');
    expect(emitted.length).toBe(0);
  });

  // ── Z-level color coding ──────────────────────────────────────────────

  describe('getNodeColor', () => {
    it('draws a node with no stored color in the pencil tone of its type', () => {
      expect(component.getNodeColor(makeNode({ positionType: 'puntal', color: null }))).toBe(NODE_TYPE_PALETTE['puntal'].pencil);
    });

    it('draws a customized color as it is', () => {
      expect(component.getNodeColor(makeNode({ positionType: 'puntal', color: '#123456' }))).toBe('#123456');
    });

    it('has no color for a node with neither a stored color nor a known type', () => {
      expect(component.getNodeColor(makeNode({ positionType: 'segon', color: null }))).toBeNull();
    });
  });

  describe('getDirectionColor', () => {
    it('returns the pencil tone of the direction flavour', () => {
      expect(component.getDirectionColor('direccio-xicalla')).toBe(NODE_TYPE_PALETTE['direccio-xicalla'].pencil);
    });

    it('returns the neutral pencil for an unknown flavour', () => {
      expect(component.getDirectionColor(null)).toBe(NODE_TYPE_NEUTRAL.pencil);
    });

    it('takes the dark pencil when the app is dark', () => {
      TestBed.inject(ThemeService).setPreference('dark');
      expect(component.getDirectionColor('direccio-xicalla')).toBe(NODE_TYPE_PALETTE_DARK['direccio-xicalla'].pencil);
      expect(component.getNodeColor(makeNode({ positionType: 'segona', color: null }))).toBe(NODE_TYPE_PALETTE_DARK['segona'].pencil);
      TestBed.inject(ThemeService).setPreference('system');
      localStorage.clear();
    });
  });

  // ── Floor label resolution ──────────────────────────────────────────────

  describe('floor positionTypeLabel resolution', () => {
    it('resolves using dominant node label', () => {
      fixture.componentRef.setInput('troncNodes', [
        makeNode({ id: 'n1', z: 1, label: 'Segon', positionType: 'segon' }),
      ]);
      fixture.detectChanges();

      const floor = component.floors().find((f) => f.z === 1);
      expect(floor?.positionTypeLabel).toBe('Segon');
    });

    it('uses most common label when multiple nodes on same floor', () => {
      fixture.componentRef.setInput('troncNodes', [
        makeNode({ id: 'n1', z: 1, label: 'Segon', positionType: 'segones' }),
        makeNode({ id: 'n2', z: 1, label: 'Segon', positionType: 'segones' }),
        makeNode({ id: 'n3', z: 1, label: 'Alt', positionType: 'segones' }),
      ]);
      fixture.detectChanges();

      const floor = component.floors().find((f) => f.z === 1);
      expect(floor?.positionTypeLabel).toBe('Segon');
    });

    it('shows position-type-label in DOM in assignment mode', () => {
      fixture.componentRef.setInput('troncNodes', [
        makeNode({ id: 'n1', z: 1, label: 'Segon', positionType: 'segon' }),
      ]);
      fixture.componentRef.setInput('baseNodes', [makeBaseNode()]);
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.detectChanges();

      const labels = fixture.nativeElement.querySelectorAll('.position-type-label');
      expect(labels.length).toBeGreaterThan(0);
      const texts = Array.from(labels as NodeListOf<HTMLElement>).map((el) => el.textContent?.trim());
      expect(texts).toContain('Segon');
    });

    it('does not show position-type-label in editor mode', () => {
      fixture.componentRef.setInput('troncNodes', [makeNode()]);
      fixture.componentRef.setInput('baseNodes', [makeBaseNode()]);
      fixture.componentRef.setInput('mode', 'editor');
      fixture.detectChanges();

      const labels = fixture.nativeElement.querySelectorAll('.position-type-label');
      expect(labels.length).toBe(0);
    });

    it('does not show position-type-label in projection mode', () => {
      fixture.componentRef.setInput('troncNodes', [makeNode()]);
      fixture.componentRef.setInput('baseNodes', [makeBaseNode()]);
      fixture.componentRef.setInput('mode', 'projection');
      fixture.detectChanges();

      const labels = fixture.nativeElement.querySelectorAll('.position-type-label');
      expect(labels.length).toBe(0);
    });
  });

  // ── Unassign ──────────────────────────────────────────────────────────

  // ── Projection mode ───────────────────────────────────────────────────────

  describe('projection mode', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('troncNodes', [makeNode()]);
      fixture.componentRef.setInput('baseNodes', [makeBaseNode()]);
      fixture.componentRef.setInput('assignments', [makeAssignment('node-1', 'Lluna', 155)]);
      fixture.componentRef.setInput('mode', 'projection');
      fixture.detectChanges();
    });

    it('takes no figure colour: the panel draws no tint or border, the pinned card around it frames it', () => {
      expect('panelColor' in component).toBe(false);
      expect('panelBorderColor' in component).toBe(false);
      const panel: HTMLElement = fixture.nativeElement.querySelector('.tronc-view');
      expect(panel.style.backgroundColor).toBe('');
      expect(panel.style.border).toBe('');
    });

    it('heads the panel with the figure name on a band in the figure colour, closed by a rule', () => {
      fixture.componentRef.setInput('figureName', 'Pilar de 5');
      fixture.componentRef.setInput('nameBand', { fill: '#cfe3da', rule: '#1a5543' });
      fixture.detectChanges();

      const band: HTMLElement = fixture.nativeElement.querySelector('[data-role="figure-name"]');
      expect(band.textContent?.trim()).toBe('Pilar de 5');
      expect(band.style.backgroundColor).toBe('rgb(207, 227, 218)');
      expect(band.style.borderBottomColor).toBe('rgb(26, 85, 67)');
    });

    it('heads the panel the same way while staffing (the Troncs tab), not only in the projection', () => {
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.componentRef.setInput('figureName', 'Pilar de 5');
      fixture.componentRef.setInput('nameBand', { fill: '#cfe3da', rule: '#1a5543' });
      fixture.detectChanges();

      const band: HTMLElement = fixture.nativeElement.querySelector('[data-role="figure-name"]');
      expect(band.textContent?.trim()).toBe('Pilar de 5');
      expect(band.style.backgroundColor).toBe('rgb(207, 227, 218)');
      expect(band.querySelector('span')?.className).toBe('text-sm font-semibold text-base-content truncate block');
    });

    it('leaves the name on plain paper without a band, keeping the same height', () => {
      fixture.componentRef.setInput('figureName', 'Pilar de 5');
      fixture.detectChanges();

      const band: HTMLElement = fixture.nativeElement.querySelector('[data-role="figure-name"]');
      expect(band.style.backgroundColor).toBe('');
      expect(band.style.borderBottomColor).toBe('');
      // The rule's room is reserved either way, so a measured panel matches the drawn one.
      expect(band.classList).toContain('figure-name');
    });

    it('draws nodes in projection mode: no height and no observation', () => {
      const appearance = component.appearanceByNodeId().get('node-1')!;
      expect(appearance.text.value).toBe('Lluna');
      expect(appearance.height).toBeNull();
      expect(appearance.observation).toBeNull();
    });

    it('does not render editor controls (+ button, floor dropdown)', () => {
      const editorControls = fixture.nativeElement.querySelector('.editor-controls');
      expect(editorControls).toBeNull();
    });

    it('does not render variance indicators', () => {
      const variances = fixture.nativeElement.querySelectorAll('.floor-variance');
      expect(variances.length).toBe(0);
    });

    it('does not render progress badges', () => {
      const progressBadges = fixture.nativeElement.querySelectorAll('.progress-badge');
      expect(progressBadges.length).toBe(0);
    });
  });

  // ── climbIndicator display ────────────────────────────────────────────────

  describe('climbIndicator display', () => {
    it('appends the indicator to the alias for an assigned TRONC node', () => {
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'n1', z: 1, climbIndicator: 'X' })]);
      fixture.componentRef.setInput('assignments', [makeAssignment('n1', 'Marta')]);
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.detectChanges();

      expect(component.appearanceByNodeId().get('n1')!.text.value).toBe('Marta (X)');
    });

    it('appends the indicator to the alias for an assigned BASE node', () => {
      fixture.componentRef.setInput('baseNodes', [makeBaseNode({ id: 'b1', climbIndicator: 'A' })]);
      fixture.componentRef.setInput('assignments', [makeAssignment('b1', 'Joan')]);
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.detectChanges();

      expect(component.appearanceByNodeId().get('b1')!.text.value).toBe('Joan (A)');
    });

    it('shows the alias alone when there is no indicator', () => {
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'n1', z: 1 })]);
      fixture.componentRef.setInput('assignments', [makeAssignment('n1', 'Marta')]);
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.detectChanges();

      expect(component.appearanceByNodeId().get('n1')!.text.value).toBe('Marta');
    });

    it('appends the indicator to the label of an unassigned TRONC node', () => {
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'n1', z: 1, label: 'Segona', climbIndicator: 'X' })]);
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.detectChanges();

      expect(component.appearanceByNodeId().get('n1')!.text).toMatchObject({ kind: 'label', value: 'Segona (X)' });
    });

    it('appends the indicator to the label of an unassigned BASE node', () => {
      fixture.componentRef.setInput('baseNodes', [makeBaseNode({ id: 'b1', label: 'Base 1', climbIndicator: 'A' })]);
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.detectChanges();

      expect(component.appearanceByNodeId().get('b1')!.text).toMatchObject({ kind: 'label', value: 'Base 1 (A)' });
    });

    it('appends the indicator to the aria-label', () => {
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'n1', z: 1, climbIndicator: 'X' })]);
      fixture.componentRef.setInput('assignments', [makeAssignment('n1', 'Marta', 170)]);
      fixture.detectChanges();

      expect(component.getNodeAriaLabel(component.troncNodes()[0])).toContain('Marta (X)');
    });

    it('appends the indicator to the aria-label when unassigned', () => {
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'n1', z: 1, label: 'Segona', climbIndicator: 'X' })]);
      fixture.detectChanges();

      expect(component.getNodeAriaLabel(component.troncNodes()[0])).toBe('Node Segona (X), sense assignar');
    });
  });

  // ── positionType tags (F1) ───────────────────────────────────────────────

  describe('positionType preset tags', () => {
    // Preset tags are lib-badge instances (clickable + selected + color) — a real <button
    // class="badge ..."> is what's queryable, "active" is aria-pressed rather than a CSS class.
    it('renders preset tags when a TRONC node is selected in editor mode', () => {
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'n1', z: 1 })]);
      fixture.componentRef.setInput('baseNodes', [makeBaseNode()]);
      fixture.componentRef.setInput('mode', 'editor');
      fixture.componentRef.setInput('selectedNodeId', 'n1');
      fixture.detectChanges();

      const tags = fixture.nativeElement.querySelectorAll('button.badge');
      expect(tags.length).toBe(8);
    });

    it('does not render preset tags when no node is selected', () => {
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'n1', z: 1 })]);
      fixture.componentRef.setInput('baseNodes', [makeBaseNode()]);
      fixture.componentRef.setInput('mode', 'editor');
      fixture.componentRef.setInput('selectedNodeId', null);
      fixture.detectChanges();

      const tags = fixture.nativeElement.querySelectorAll('button.badge');
      expect(tags.length).toBe(0);
    });

    it('marks the active tag as aria-pressed', () => {
      fixture.componentRef.setInput('troncNodes', [
        makeNode({ id: 'n1', z: 1, positionType: 'terça' }),
      ]);
      fixture.componentRef.setInput('baseNodes', [makeBaseNode()]);
      fixture.componentRef.setInput('mode', 'editor');
      fixture.componentRef.setInput('selectedNodeId', 'n1');
      fixture.detectChanges();

      const activeTags = fixture.nativeElement.querySelectorAll('button.badge[aria-pressed="true"]');
      expect(activeTags.length).toBe(1);
      expect(activeTags[0].textContent.trim()).toContain('Terça');
    });

    it('onPositionTypeChange emits the new positionType and clears the color, so the node follows its type', () => {
      const emitted: { nodeId: string; positionType?: string; color?: string | null }[] = [];
      fixture.componentRef.instance.nodeUpdated.subscribe((e) => emitted.push(e));

      const node = makeNode({ id: 'n1', label: 'Segona', positionType: 'segona', color: '#123456' });
      const preset = { positionType: 'puntal', label: 'Puntal', abbrev: 'Pun' };
      component.onPositionTypeChange(node, preset);

      expect(emitted.length).toBe(1);
      expect(emitted[0].positionType).toBe('puntal');
      expect(emitted[0].color).toBeNull();
    });

    it('onPositionTypeChange updates label when it is a default preset label', () => {
      const emitted: { nodeId: string; label?: string }[] = [];
      fixture.componentRef.instance.nodeUpdated.subscribe((e) => emitted.push(e));

      const node = makeNode({ id: 'n1', label: 'Segona', positionType: 'segona', color: '#1E88E5' });
      const preset = { positionType: 'puntal', label: 'Puntal', abbrev: 'Pun' };
      component.onPositionTypeChange(node, preset);

      expect(emitted[0].label).toBe('Puntal');
    });

    it('onPositionTypeChange does not change label when it is custom', () => {
      const emitted: { nodeId: string; label?: string }[] = [];
      fixture.componentRef.instance.nodeUpdated.subscribe((e) => emitted.push(e));

      const node = makeNode({ id: 'n1', label: 'Mon node custom', positionType: 'segones', color: '#1E88E5' });
      const preset = { positionType: 'puntal', label: 'Puntal', abbrev: 'Pun' };
      component.onPositionTypeChange(node, preset);

      expect(emitted[0].label).toBeUndefined();
    });
  });

  // ── Type badge (editor) ──────────────────────────────────

  describe('type badge', () => {
    it('renders type-badge inside TRONC node in editor mode', () => {
      fixture.componentRef.setInput('troncNodes', [
        makeNode({ id: 'n1', z: 1, positionType: 'segona', color: '#1E88E5' }),
      ]);
      fixture.componentRef.setInput('baseNodes', [makeBaseNode()]);
      fixture.componentRef.setInput('mode', 'editor');
      fixture.detectChanges();

      const badges = fixture.nativeElement.querySelectorAll('.type-badge');
      expect(badges.length).toBe(1);
      expect(badges[0].textContent.trim()).toContain('Seg');
    });

    it('does not render type-badge in assignment mode', () => {
      fixture.componentRef.setInput('troncNodes', [
        makeNode({ id: 'n1', z: 1, positionType: 'segones', color: '#1E88E5' }),
      ]);
      fixture.componentRef.setInput('baseNodes', [makeBaseNode()]);
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.detectChanges();

      const badges = fixture.nativeElement.querySelectorAll('.type-badge');
      expect(badges.length).toBe(0);
    });
  });

  // ── getPositionTypeBadge ───────────────────────────────────────────────

  describe('getPositionTypeBadge', () => {
    it('returns "Seg" for segona', () => {
      expect(component.getPositionTypeBadge(makeNode({ positionType: 'segona' }))).toBe('Seg');
    });

    it('returns "Ter" for terça', () => {
      expect(component.getPositionTypeBadge(makeNode({ positionType: 'terça' }))).toBe('Ter');
    });

    it('returns "Xiq" for xiqueta', () => {
      expect(component.getPositionTypeBadge(makeNode({ positionType: 'xiqueta' }))).toBe('Xiq');
    });

    it('returns first 3 chars for unknown positionType', () => {
      expect(component.getPositionTypeBadge(makeNode({ positionType: 'custom-type' }))).toBe('cus');
    });

    it('returns empty string when positionType is null', () => {
      expect(component.getPositionTypeBadge(makeNode({ positionType: null }))).toBe('');
    });
  });

  // ── Directions section (F4) ──────────────────────────────────────────

  describe('directions section (figures netes)', () => {
    const figDirNode = makeNode({
      id: 'dir-fig-1',
      zone: 'DIRECTION',
      positionType: 'direccio-tronc',
      label: 'Dir. Tronc',
      z: 0,
      x: 0,
      width: 1,
    });

    const xicDirNode = makeNode({
      id: 'dir-xic-1',
      zone: 'DIRECTION',
      positionType: 'direccio-xicalla',
      label: 'Dir. Xicalla',
      z: 0,
      x: 0,
      width: 1,
    });

    it('does not render directions section in editor mode', () => {
      fixture.componentRef.setInput('mode', 'editor');
      fixture.componentRef.setInput('directionNodes', [figDirNode]);
      fixture.detectChanges();

      const section = fixture.nativeElement.querySelector('.directions-section');
      expect(section).toBeNull();
    });

    it('renders directions section in assignment mode', () => {
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.detectChanges();

      const section = fixture.nativeElement.querySelector('.directions-section');
      expect(section).not.toBeNull();
    });

    it('starts expanded by default', () => {
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.detectChanges();

      expect(component.directionsExpanded()).toBe(true);
      const content = fixture.nativeElement.querySelector('.directions-content');
      expect(content).not.toBeNull();
    });

    it('collapses on toggle click', () => {
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.detectChanges();

      const toggle = fixture.nativeElement.querySelector('.directions-toggle') as HTMLButtonElement;
      toggle.click();
      fixture.detectChanges();

      expect(component.directionsExpanded()).toBe(false);
      const content = fixture.nativeElement.querySelector('.directions-content');
      expect(content).toBeNull();
    });

    it('shows one "Afegir" button per direction flavour when no direction nodes exist', () => {
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.componentRef.setInput('directionNodes', []);
      component.directionsExpanded.set(true);
      fixture.detectChanges();

      const slots = fixture.nativeElement.querySelectorAll('.directions-content .direction-slot');
      expect(slots.length).toBe(3); // tronc, xicalla, pinya
      const addButtons = fixture.nativeElement.querySelectorAll('.directions-content .btn-ghost');
      expect(addButtons.length).toBe(3);
    });

    it('renders the add-direction button as an icon-only "+" with an accessible label', () => {
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.componentRef.setInput('directionNodes', []);
      component.directionsExpanded.set(true);
      fixture.detectChanges();

      const addButton = fixture.nativeElement.querySelector(
        '.directions-content .direction-slot .btn-ghost',
      ) as HTMLButtonElement;
      expect(addButton.textContent?.trim()).toBe('');
      expect(addButton.getAttribute('aria-label')).toBe('Afegir direcció tronc');
    });

    it('shows direction node button when a direction node exists', () => {
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.componentRef.setInput('directionNodes', [figDirNode]);
      component.directionsExpanded.set(true);
      fixture.detectChanges();

      const dirNodes = fixture.nativeElement.querySelectorAll('.direction-node');
      expect(dirNodes.length).toBe(1);
    });

    it('directionSlots groups the instance nodes by flavour, in slot order', () => {
      const pinyaDirNode = makeNode({ id: 'dir-pin-1', zone: 'DIRECTION', positionType: 'direccio-pinya', z: 0, x: 0, width: 1 });
      fixture.componentRef.setInput('directionNodes', [xicDirNode, pinyaDirNode, figDirNode]);
      fixture.detectChanges();

      const slots = component.directionSlots();
      expect(slots.map((s) => s.slot.positionType)).toEqual(['direccio-tronc', 'direccio-xicalla', 'direccio-pinya']);
      expect(slots.map((s) => s.nodes.map((n) => n.id))).toEqual([['dir-fig-1'], ['dir-xic-1'], ['dir-pin-1']]);
    });

    it('renders a slot (and its "Afegir" button) for a flavour with no nodes', () => {
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.componentRef.setInput('directionNodes', [figDirNode]);
      component.directionsExpanded.set(true);
      fixture.detectChanges();

      const slots = fixture.nativeElement.querySelectorAll('.directions-content .direction-slot');
      expect(slots.length).toBe(3);
    });

    it('hasAssignedDirections returns false when no assignments', () => {
      fixture.componentRef.setInput('directionNodes', [figDirNode]);
      fixture.componentRef.setInput('assignments', []);
      fixture.detectChanges();

      expect(component.hasAssignedDirections()).toBe(false);
    });

    it('hasAssignedDirections returns true when a direction has assignment', () => {
      fixture.componentRef.setInput('directionNodes', [figDirNode]);
      fixture.componentRef.setInput('assignments', [
        makeAssignment('dir-fig-1', 'Pepet'),
      ]);
      fixture.detectChanges();

      expect(component.hasAssignedDirections()).toBe(true);
    });

    it('auto-expands when hasAssignedDirections becomes true', () => {
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.componentRef.setInput('directionNodes', [figDirNode]);
      fixture.componentRef.setInput('assignments', []);
      fixture.detectChanges();

      component.directionsExpanded.set(false);
      expect(component.directionsExpanded()).toBe(false);

      fixture.componentRef.setInput('assignments', [
        makeAssignment('dir-fig-1', 'Pepet'),
      ]);
      fixture.detectChanges();

      expect(component.directionsExpanded()).toBe(true);
    });

    it('directionAdded emits positionType when "Afegir" is clicked', () => {
      const emitted: { positionType: string }[] = [];
      component.directionAdded.subscribe((e) => emitted.push(e));

      fixture.componentRef.setInput('mode', 'assignment');
      fixture.componentRef.setInput('directionNodes', []);
      component.directionsExpanded.set(true);
      fixture.detectChanges();

      const addButtons = fixture.nativeElement.querySelectorAll('.directions-content .btn-ghost') as NodeListOf<HTMLButtonElement>;
      addButtons[0].click();
      fixture.detectChanges();

      expect(emitted.length).toBe(1);
      expect(emitted[0].positionType).toBe('direccio-tronc');
    });

    it('directionRemoved emits nodeId when trash is clicked on unassigned direction', () => {
      const emitted: string[] = [];
      component.directionRemoved.subscribe((id) => emitted.push(id));

      fixture.componentRef.setInput('mode', 'assignment');
      fixture.componentRef.setInput('directionNodes', [figDirNode]);
      fixture.componentRef.setInput('assignments', []);
      component.directionsExpanded.set(true);
      fixture.detectChanges();

      const trashBtn = fixture.nativeElement.querySelector('.directions-content .text-error') as HTMLButtonElement;
      expect(trashBtn).not.toBeNull();
      trashBtn.click();
      fixture.detectChanges();

      expect(emitted).toEqual(['dir-fig-1']);
    });

    it('renders direction assignments in projection mode', () => {
      fixture.componentRef.setInput('mode', 'projection');
      fixture.componentRef.setInput('directionNodes', [figDirNode]);
      fixture.componentRef.setInput('assignments', [
        makeAssignment('dir-fig-1', 'Pepet'),
      ]);
      fixture.detectChanges();

      const projRow = fixture.nativeElement.querySelector('.direction-projection-row');
      expect(projRow).not.toBeNull();
      expect(projRow.textContent).toContain('Pepet');
    });

    it('groups multiple same-zone direction assignments on one projection row', () => {
      const xicDirNode2 = makeNode({ id: 'dir-xic-2', zone: 'DIRECTION', positionType: 'direccio-xicalla', z: 0, x: 0, width: 1 });
      fixture.componentRef.setInput('mode', 'projection');
      fixture.componentRef.setInput('directionNodes', [xicDirNode, xicDirNode2]);
      fixture.componentRef.setInput('assignments', [
        makeAssignment('dir-xic-1', 'Marta'),
        makeAssignment('dir-xic-2', 'Joan'),
      ]);
      fixture.detectChanges();

      const projRows = fixture.nativeElement.querySelectorAll('.direction-projection-row');
      expect(projRows.length).toBe(1);
      expect(projRows[0].textContent).toContain('Marta');
      expect(projRows[0].textContent).toContain('Joan');
    });

    it('puts every direction flavour on one projection row with per-flavour markers', () => {
      const pinDirNode = makeNode({ id: 'dir-pin-1', zone: 'DIRECTION', positionType: 'direccio-pinya', z: 0, x: 0, width: 1 });
      fixture.componentRef.setInput('mode', 'projection');
      fixture.componentRef.setInput('directionNodes', [figDirNode, xicDirNode, pinDirNode]);
      fixture.componentRef.setInput('assignments', [
        makeAssignment('dir-fig-1', 'Tere'),
        makeAssignment('dir-xic-1', 'Marta'),
        makeAssignment('dir-pin-1', 'Joan'),
      ]);
      fixture.detectChanges();

      const projRows = fixture.nativeElement.querySelectorAll('.direction-projection-row');
      expect(projRows.length).toBe(1);
      const text = projRows[0].textContent as string;
      expect(text).toContain('[Tere, Marta (X), Joan (P)]');
      expect(text).toContain('Tere');
      expect(text).not.toContain('Tere (');
      expect(text).toContain('Marta (X)');
      expect(text).toContain('Joan (P)');
    });

    it('projectionDirectionNames lists names in slot order with markers', () => {
      const pinDirNode = makeNode({ id: 'dir-pin-1', zone: 'DIRECTION', positionType: 'direccio-pinya', z: 0, x: 0, width: 1 });
      fixture.componentRef.setInput('directionNodes', [pinDirNode, xicDirNode, figDirNode]);
      fixture.componentRef.setInput('assignments', [
        makeAssignment('dir-pin-1', 'Joan'),
        makeAssignment('dir-xic-1', 'Marta'),
        makeAssignment('dir-fig-1', 'Tere'),
      ]);
      expect(component.projectionDirectionNames()).toEqual(['Tere', 'Marta (X)', 'Joan (P)']);
    });

    it('does not render projection directions when no assignments', () => {
      fixture.componentRef.setInput('mode', 'projection');
      fixture.componentRef.setInput('directionNodes', [figDirNode]);
      fixture.componentRef.setInput('assignments', []);
      fixture.detectChanges();

      const projRow = fixture.nativeElement.querySelector('.direction-projection-row');
      expect(projRow).toBeNull();
    });
  });

  // ── Pointer-based drag-and-drop (replaces HTML5 DnD, which never fires on touch) ──

  describe('pointer drag-and-drop', () => {
    function makePointerEvent(overrides: Partial<PointerEvent> = {}): PointerEvent {
      return {
        pointerId: 1,
        clientX: 0,
        clientY: 0,
        button: 0,
        pointerType: 'touch',
        preventDefault: () => { /* no-op */ },
        currentTarget: { setPointerCapture: () => { /* no-op */ } } as unknown as EventTarget,
        ...overrides,
      } as unknown as PointerEvent;
    }

    /** A real detached DOM node so Element.closest()/dataset work like in the browser. */
    function makeDropTargetElement(nodeId: string, instanceId: string): HTMLElement {
      const el = document.createElement('button');
      el.dataset['troncNodeId'] = nodeId;
      el.dataset['instanceId'] = instanceId;
      return el;
    }

    beforeEach(() => {
      // jsdom doesn't implement elementFromPoint at all (not even as a no-op) —
      // define it once so jest.spyOn has an existing property to replace per test.
      if (!('elementFromPoint' in document)) {
        Object.defineProperty(document, 'elementFromPoint', { value: () => null, writable: true, configurable: true });
      }
      fixture.componentRef.setInput('instanceId', 'instance-a');
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'node-1' })]);
      fixture.componentRef.setInput('assignments', [makeAssignment('node-1', 'Pepet')]);
      fixture.detectChanges();
    });

    it('isDraggableNode is false for an unassigned node', () => {
      fixture.componentRef.setInput('assignments', []);
      fixture.detectChanges();
      expect(component.isDraggableNode('node-1')).toBe(false);
    });

    it('does not start dragging on pointerdown alone (movement threshold not yet reached)', () => {
      component.onNodePointerDown(component.troncNodes()[0], makePointerEvent({ clientX: 0, clientY: 0 }));
      expect(component.isDragging('node-1')).toBe(false);
    });

    it('pointerdown on a non-draggable node does not capture the pointer', () => {
      fixture.componentRef.setInput('assignments', []);
      fixture.detectChanges();
      let captured = false;
      const event = makePointerEvent({
        currentTarget: { setPointerCapture: () => { captured = true; } } as unknown as EventTarget,
      });
      component.onNodePointerDown(component.troncNodes()[0], event);
      expect(captured).toBe(false);
    });

    it('starts dragging once pointermove exceeds the movement threshold', () => {
      jest.spyOn(document, 'elementFromPoint').mockReturnValue(null);
      component.onNodePointerDown(component.troncNodes()[0], makePointerEvent({ clientX: 0, clientY: 0 }));
      component.onNodePointerMove(makePointerEvent({ clientX: 20, clientY: 0 }));
      expect(component.isDragging('node-1')).toBe(true);
    });

    it('does not start dragging when movement stays under the threshold', () => {
      jest.spyOn(document, 'elementFromPoint').mockReturnValue(null);
      component.onNodePointerDown(component.troncNodes()[0], makePointerEvent({ clientX: 0, clientY: 0 }));
      component.onNodePointerMove(makePointerEvent({ clientX: 2, clientY: 0 }));
      expect(component.isDragging('node-1')).toBe(false);
    });

    it('sets dragOverNodeId to the node resolved under the pointer while dragging', () => {
      const target = makeDropTargetElement('node-2', 'instance-a');
      jest.spyOn(document, 'elementFromPoint').mockReturnValue(target);
      component.onNodePointerDown(component.troncNodes()[0], makePointerEvent({ clientX: 0, clientY: 0 }));
      component.onNodePointerMove(makePointerEvent({ clientX: 50, clientY: 0 }));
      expect(component.dragOverNodeId()).toBe('node-2');
    });

    it('does not set dragOverNodeId when hovering back over the origin node', () => {
      const target = makeDropTargetElement('node-1', 'instance-a');
      jest.spyOn(document, 'elementFromPoint').mockReturnValue(target);
      component.onNodePointerDown(component.troncNodes()[0], makePointerEvent({ clientX: 0, clientY: 0 }));
      component.onNodePointerMove(makePointerEvent({ clientX: 50, clientY: 0 }));
      expect(component.dragOverNodeId()).toBeNull();
    });

    it('ignores move events from an unrelated pointerId', () => {
      jest.spyOn(document, 'elementFromPoint').mockReturnValue(makeDropTargetElement('node-2', 'instance-a'));
      component.onNodePointerDown(component.troncNodes()[0], makePointerEvent({ pointerId: 1, clientX: 0, clientY: 0 }));
      component.onNodePointerMove(makePointerEvent({ pointerId: 2, clientX: 50, clientY: 0 }));
      expect(component.isDragging('node-1')).toBe(false);
      expect(component.dragOverNodeId()).toBeNull();
    });

    it('emits nodeDropped when released over a different node in the same instance', () => {
      let emitted: unknown = null;
      component.nodeDropped.subscribe((e) => (emitted = e));
      const target = makeDropTargetElement('node-2', 'instance-a');
      jest.spyOn(document, 'elementFromPoint').mockReturnValue(target);

      component.onNodePointerDown(component.troncNodes()[0], makePointerEvent({ clientX: 0, clientY: 0 }));
      component.onNodePointerMove(makePointerEvent({ clientX: 50, clientY: 0 }));
      component.onNodePointerUp(makePointerEvent({ clientX: 50, clientY: 0 }));

      expect(emitted).toEqual({
        sourceInstanceId: 'instance-a',
        sourceNodeId: 'node-1',
        targetInstanceId: 'instance-a',
        targetNodeId: 'node-2',
      });
    });

    it('emits nodeDropped with the target instance id when dropped on a sibling tronc-view', () => {
      let emitted: unknown = null;
      component.nodeDropped.subscribe((e) => (emitted = e));
      const target = makeDropTargetElement('node-9', 'instance-b');
      jest.spyOn(document, 'elementFromPoint').mockReturnValue(target);

      component.onNodePointerDown(component.troncNodes()[0], makePointerEvent({ clientX: 0, clientY: 0 }));
      component.onNodePointerMove(makePointerEvent({ clientX: 50, clientY: 0 }));
      component.onNodePointerUp(makePointerEvent({ clientX: 50, clientY: 0 }));

      expect(emitted).toEqual({
        sourceInstanceId: 'instance-a',
        sourceNodeId: 'node-1',
        targetInstanceId: 'instance-b',
        targetNodeId: 'node-9',
      });
    });

    it('does not emit nodeDropped for a plain tap that never exceeds the movement threshold', () => {
      let emitted: unknown = null;
      component.nodeDropped.subscribe((e) => (emitted = e));
      jest.spyOn(document, 'elementFromPoint').mockReturnValue(makeDropTargetElement('node-1', 'instance-a'));

      component.onNodePointerDown(component.troncNodes()[0], makePointerEvent({ clientX: 0, clientY: 0 }));
      component.onNodePointerUp(makePointerEvent({ clientX: 0, clientY: 0 }));

      expect(emitted).toBeNull();
    });

    it('does not emit nodeDropped when released with no resolvable target', () => {
      let emitted: unknown = null;
      component.nodeDropped.subscribe((e) => (emitted = e));
      jest.spyOn(document, 'elementFromPoint').mockReturnValue(null);

      component.onNodePointerDown(component.troncNodes()[0], makePointerEvent({ clientX: 0, clientY: 0 }));
      component.onNodePointerMove(makePointerEvent({ clientX: 50, clientY: 0 }));
      component.onNodePointerUp(makePointerEvent({ clientX: 50, clientY: 0 }));

      expect(emitted).toBeNull();
    });

    it('resets dragging and dragOver state after pointerup', () => {
      jest.spyOn(document, 'elementFromPoint').mockReturnValue(makeDropTargetElement('node-2', 'instance-a'));
      component.onNodePointerDown(component.troncNodes()[0], makePointerEvent({ clientX: 0, clientY: 0 }));
      component.onNodePointerMove(makePointerEvent({ clientX: 50, clientY: 0 }));
      component.onNodePointerUp(makePointerEvent({ clientX: 50, clientY: 0 }));

      expect(component.isDragging('node-1')).toBe(false);
      expect(component.dragOverNodeId()).toBeNull();
    });

    it('resets dragging state on pointercancel without emitting a drop', () => {
      let emitted: unknown = null;
      component.nodeDropped.subscribe((e) => (emitted = e));
      jest.spyOn(document, 'elementFromPoint').mockReturnValue(makeDropTargetElement('node-2', 'instance-a'));

      component.onNodePointerDown(component.troncNodes()[0], makePointerEvent({ clientX: 0, clientY: 0 }));
      component.onNodePointerMove(makePointerEvent({ clientX: 50, clientY: 0 }));
      component.onNodePointerCancel(makePointerEvent({ clientX: 50, clientY: 0 }));

      expect(component.isDragging('node-1')).toBe(false);
      expect(emitted).toBeNull();
    });
  });

  // ── Tap fallback for the person hover card (touch has no mouseenter/mouseleave) ──

  describe('tap fallback for the person hover card', () => {
    function makeClickEvent(currentTarget: EventTarget): MouseEvent {
      return {
        currentTarget,
        target: currentTarget,
      } as unknown as MouseEvent;
    }

    function makeButtonTarget(): HTMLElement {
      const el = document.createElement('button');
      el.getBoundingClientRect = () => ({ top: 10, right: 20, bottom: 0, left: 0, width: 20, height: 10, x: 0, y: 10, toJSON: () => '' });
      return el;
    }

    it('onNodeClick reveals the hover card for an assigned node (tap has no hover)', () => {
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'node-1' })]);
      fixture.componentRef.setInput('assignments', [makeAssignment('node-1', 'Pepet')]);
      fixture.detectChanges();

      component.onNodeClick(component.troncNodes()[0], makeClickEvent(makeButtonTarget()));

      expect(component.hoveredPerson()?.info.alias).toBe('Pepet');
    });

    it('anchors the card to the node and draws it in the page overlay, out of reach of a scaled (transformed) ancestor', () => {
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'node-1' })]);
      fixture.componentRef.setInput('assignments', [makeAssignment('node-1', 'Pepet')]);
      fixture.detectChanges();
      const target = makeButtonTarget();

      component.onNodeHover(makeClickEvent(target), 'node-1');
      fixture.detectChanges();

      expect(component.hoveredPerson()?.anchor).toBe(target);
      expect(fixture.nativeElement.querySelector('app-person-hover-card')).toBeNull();
      expect(document.querySelector('.cdk-overlay-container app-person-hover-card')).not.toBeNull();

      component.onNodeLeave();
      fixture.detectChanges();
      expect(document.querySelector('.cdk-overlay-container app-person-hover-card')).toBeNull();
    });

    it('onNodeClick does not reveal a card for an unassigned node', () => {
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'node-1' })]);
      fixture.componentRef.setInput('assignments', []);
      fixture.detectChanges();

      component.onNodeClick(component.troncNodes()[0], makeClickEvent(makeButtonTarget()));

      expect(component.hoveredPerson()).toBeNull();
    });

    it('onDirectionNodeClick reveals the hover card for an assigned direction node', () => {
      const dirNode = makeNode({ id: 'dir-1', zone: 'DIRECTION', positionType: 'direccio-tronc' });
      fixture.componentRef.setInput('directionNodes', [dirNode]);
      fixture.componentRef.setInput('assignments', [makeAssignment('dir-1', 'Marta')]);
      fixture.detectChanges();

      component.onDirectionNodeClick(dirNode, makeClickEvent(makeButtonTarget()));

      expect(component.hoveredPerson()?.info.alias).toBe('Marta');
    });

    it('onBackgroundClick dismisses the hover card when tapping the section itself', () => {
      const section = document.createElement('section');
      component.hoveredPerson.set({
        info: { alias: 'Pepet', attendanceStatus: null, isXicalla: false, shoulderHeight: null, notes: null, notesEmoji: null, positions: [] },
        anchor: document.createElement('button'),
        positionType: null,
      });

      component.onBackgroundClick(makeClickEvent(section));

      expect(component.hoveredPerson()).toBeNull();
    });

    it('onBackgroundClick does not dismiss the hover card when the click bubbled from a child node', () => {
      const section = document.createElement('section');
      const child = document.createElement('button');
      section.appendChild(child);
      component.hoveredPerson.set({
        info: { alias: 'Pepet', attendanceStatus: null, isXicalla: false, shoulderHeight: null, notes: null, notesEmoji: null, positions: [] },
        anchor: document.createElement('button'),
        positionType: null,
      });

      component.onBackgroundClick({ currentTarget: section, target: child } as unknown as MouseEvent);

      expect(component.hoveredPerson()).not.toBeNull();
    });
  });

  describe('context menu (right-click) on a node', () => {
    const nodeEl = (id: string) => fixture.nativeElement.querySelector(`[data-tronc-node-id="${id}"]`) as HTMLElement;
    const rightClick = (el: HTMLElement): MouseEvent => {
      const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      el.dispatchEvent(event);
      return event;
    };
    let emitted: string[];

    beforeEach(() => {
      emitted = [];
      component.nodeContextMenu.subscribe((id: string) => emitted.push(id));
    });

    it('emits the node id for an assigned tronc node and suppresses the browser menu', () => {
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'node-1' })]);
      fixture.componentRef.setInput('assignments', [makeAssignment('node-1', 'Pepet')]);
      fixture.detectChanges();

      const event = rightClick(nodeEl('node-1'));

      expect(emitted).toEqual(['node-1']);
      expect(event.defaultPrevented).toBe(true);
    });

    it('also emits for an empty node (it can be the destination of a move) and suppresses the menu', () => {
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'node-1' })]);
      fixture.detectChanges();

      const event = rightClick(nodeEl('node-1'));

      expect(emitted).toEqual(['node-1']);
      expect(event.defaultPrevented).toBe(true);
    });

    it('works on a base node', () => {
      fixture.componentRef.setInput('baseNodes', [makeBaseNode({ id: 'base-1' })]);
      fixture.componentRef.setInput('assignments', [makeAssignment('base-1', 'Pepet')]);
      fixture.detectChanges();

      rightClick(nodeEl('base-1'));

      expect(emitted).toEqual(['base-1']);
    });

    it('works on a direction node', () => {
      const dirNode = makeNode({ id: 'dir-1', zone: 'DIRECTION', positionType: 'direccio-tronc' });
      fixture.componentRef.setInput('directionNodes', [dirNode]);
      fixture.componentRef.setInput('assignments', [makeAssignment('dir-1', 'Marta')]);
      fixture.detectChanges();

      rightClick(nodeEl('dir-1'));

      expect(emitted).toEqual(['dir-1']);
    });

    it.each(['editor', 'projection'] as const)('does nothing in %s mode (the browser menu is left alone)', (mode) => {
      fixture.componentRef.setInput('mode', mode);
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'node-1' })]);
      fixture.componentRef.setInput('assignments', [makeAssignment('node-1', 'Pepet')]);
      fixture.detectChanges();

      const el = nodeEl('node-1');
      if (!el) return; // projection renders no interactive node element
      const event = rightClick(el);

      expect(emitted).toEqual([]);
      expect(event.defaultPrevented).toBe(false);
    });
  });

  // ── touch: long press starts the move, and person drag can be switched off ───────────────

  describe('touch long press on a node', () => {
    function touchEvent(overrides: Partial<PointerEvent> = {}): PointerEvent {
      return {
        pointerId: 1,
        clientX: 0,
        clientY: 0,
        button: 0,
        pointerType: 'touch',
        preventDefault: jest.fn(),
        currentTarget: { setPointerCapture: () => { /* no-op */ } } as unknown as EventTarget,
        ...overrides,
      } as unknown as PointerEvent;
    }
    const clickEvent = (): MouseEvent => ({ currentTarget: document.createElement('button'), preventDefault: jest.fn() }) as unknown as MouseEvent;
    const contextMenuEvent = (): MouseEvent => ({ preventDefault: jest.fn() }) as unknown as MouseEvent;
    let emitted: string[];
    let selected: (string | null)[];

    beforeEach(() => {
      jest.useFakeTimers();
      fixture.componentRef.setInput('instanceId', 'instance-a');
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'node-1' }), makeNode({ id: 'node-2', x: 1 })]);
      fixture.componentRef.setInput('assignments', [makeAssignment('node-1', 'Pepet')]);
      fixture.detectChanges();
      emitted = [];
      selected = [];
      component.nodeContextMenu.subscribe((id: string) => emitted.push(id));
      component.nodeSelected.subscribe((id: string | null) => selected.push(id));
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    const node = (id: string) => component.troncNodes().find((n) => n.id === id) as TroncNodeItem;

    describe('detecting it', () => {
      it('emits nodeContextMenu after the finger stays on an assigned node', () => {
        component.onNodePointerDown(node('node-1'), touchEvent());

        jest.advanceTimersByTime(500);

        expect(emitted).toEqual(['node-1']);
      });

      it('also emits for an empty node (it can be the destination of a move)', () => {
        component.onNodePointerDown(node('node-2'), touchEvent());

        jest.advanceTimersByTime(500);

        expect(emitted).toEqual(['node-2']);
      });

      it('does nothing when the finger is lifted early (a normal tap)', () => {
        component.onNodePointerDown(node('node-1'), touchEvent());
        jest.advanceTimersByTime(300);

        component.onNodePointerUp(touchEvent());
        jest.advanceTimersByTime(1000);

        expect(emitted).toEqual([]);
      });

      it('does nothing when the finger moves away (a scroll)', () => {
        component.onNodePointerDown(node('node-1'), touchEvent({ clientX: 0, clientY: 0 }));

        component.onNodePointerMove(touchEvent({ clientX: 0, clientY: 40 }));
        jest.advanceTimersByTime(1000);

        expect(emitted).toEqual([]);
      });

      it('does nothing when the browser takes the touch over (pointercancel)', () => {
        component.onNodePointerDown(node('node-1'), touchEvent());

        component.onNodePointerCancel(touchEvent());
        jest.advanceTimersByTime(1000);

        expect(emitted).toEqual([]);
      });

      it('ignores a mouse press held down (right-click is the mouse gesture)', () => {
        component.onNodePointerDown(node('node-1'), touchEvent({ pointerType: 'mouse' }));

        jest.advanceTimersByTime(1000);

        expect(emitted).toEqual([]);
      });

      it.each(['editor', 'projection'] as const)('does nothing in %s mode', (mode) => {
        fixture.componentRef.setInput('mode', mode);
        fixture.detectChanges();

        component.onNodePointerDown(node('node-1'), touchEvent());
        jest.advanceTimersByTime(1000);

        expect(emitted).toEqual([]);
      });

      it('also works on a direction node', () => {
        const dirNode = makeNode({ id: 'dir-1', zone: 'DIRECTION', positionType: 'direccio-tronc' });
        fixture.componentRef.setInput('directionNodes', [dirNode]);
        fixture.detectChanges();

        component.onNodePointerDown(dirNode, touchEvent());
        jest.advanceTimersByTime(500);

        expect(emitted).toEqual(['dir-1']);
      });

      it('does not fire after the component is destroyed (emitting on a destroyed output throws)', () => {
        component.onNodePointerDown(node('node-1'), touchEvent());

        fixture.destroy();

        expect(() => jest.advanceTimersByTime(1000)).not.toThrow();
        expect(emitted).toEqual([]);
      });
    });

    describe('the click the browser emits when the finger is lifted', () => {
      it('is ignored after a long press, so it does not act on the node just pressed', () => {
        component.onNodePointerDown(node('node-1'), touchEvent());
        jest.advanceTimersByTime(500);
        component.onNodePointerUp(touchEvent());

        component.onNodeClick(node('node-1'), clickEvent());

        expect(selected).toEqual([]);
      });

      it('is ignored on a direction node too', () => {
        const dirNode = makeNode({ id: 'dir-1', zone: 'DIRECTION', positionType: 'direccio-tronc' });
        fixture.componentRef.setInput('directionNodes', [dirNode]);
        fixture.detectChanges();
        component.onNodePointerDown(dirNode, touchEvent());
        jest.advanceTimersByTime(500);
        component.onNodePointerUp(touchEvent());

        component.onDirectionNodeClick(dirNode, clickEvent());

        expect(selected).toEqual([]);
      });

      it('does not pop up the person card either (the emulated mouseenter is not a hover)', () => {
        const target = document.createElement('button');
        target.getBoundingClientRect = () => ({ top: 10, right: 20, bottom: 0, left: 0, width: 20, height: 10, x: 0, y: 10, toJSON: () => '' });
        component.onNodePointerDown(node('node-1'), touchEvent());
        jest.advanceTimersByTime(500);
        component.onNodePointerUp(touchEvent());

        component.onNodeHover({ currentTarget: target } as unknown as MouseEvent, 'node-1');

        expect(component.hoveredPerson()).toBeNull();
      });

      it('still shows the person card on a real mouse hover', () => {
        const target = document.createElement('button');
        target.getBoundingClientRect = () => ({ top: 10, right: 20, bottom: 0, left: 0, width: 20, height: 10, x: 0, y: 10, toJSON: () => '' });

        component.onNodeHover({ currentTarget: target } as unknown as MouseEvent, 'node-1');

        expect(component.hoveredPerson()?.info.alias).toBe('Pepet');
      });

      it('is a normal click after a plain tap', () => {
        component.onNodePointerDown(node('node-1'), touchEvent());
        component.onNodePointerUp(touchEvent());

        component.onNodeClick(node('node-1'), clickEvent());

        expect(selected).toEqual(['node-1']);
      });

      it('is a normal click again once the touch is long over', () => {
        component.onNodePointerDown(node('node-1'), touchEvent());
        jest.advanceTimersByTime(500);
        component.onNodePointerUp(touchEvent());
        jest.advanceTimersByTime(5000);

        component.onNodeClick(node('node-1'), clickEvent());

        expect(selected).toEqual(['node-1']);
      });
    });

    describe('Android also fires a native contextmenu on a long press', () => {
      it('reports the gesture once when the native event arrives before the timer', () => {
        component.onNodePointerDown(node('node-1'), touchEvent());
        jest.advanceTimersByTime(400);

        component.onNodeContextMenu(node('node-1'), contextMenuEvent());
        jest.advanceTimersByTime(1000);

        expect(emitted).toEqual(['node-1']);
      });

      it('reports the gesture once when the native event arrives after the timer', () => {
        component.onNodePointerDown(node('node-1'), touchEvent());
        jest.advanceTimersByTime(500);

        component.onNodeContextMenu(node('node-1'), contextMenuEvent());

        expect(emitted).toEqual(['node-1']);
      });

      it('suppresses the browser menu in both cases', () => {
        component.onNodePointerDown(node('node-1'), touchEvent());
        const event = contextMenuEvent();

        component.onNodeContextMenu(node('node-1'), event);

        expect(event.preventDefault).toHaveBeenCalled();
      });

      it('a mouse right-click with no touch in progress still emits', () => {
        component.onNodeContextMenu(node('node-1'), contextMenuEvent());

        expect(emitted).toEqual(['node-1']);
      });
    });
  });

  describe('personDragEnabled', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('instanceId', 'instance-a');
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'node-1' })]);
      fixture.componentRef.setInput('assignments', [makeAssignment('node-1', 'Pepet')]);
      fixture.detectChanges();
    });

    it('is on by default: an assigned node can be dragged', () => {
      expect(component.isDraggableNode('node-1')).toBe(true);
      expect(fixture.nativeElement.querySelector('[data-tronc-node-id="node-1"]').hasAttribute('data-draggable')).toBe(true);
    });

    it('when off, an assigned node cannot be dragged and is not marked draggable', () => {
      fixture.componentRef.setInput('personDragEnabled', false);
      fixture.detectChanges();

      expect(component.isDraggableNode('node-1')).toBe(false);
      expect(fixture.nativeElement.querySelector('[data-tronc-node-id="node-1"]').hasAttribute('data-draggable')).toBe(false);
    });

    it('when off, pressing and moving does not start a drag', () => {
      fixture.componentRef.setInput('personDragEnabled', false);
      fixture.detectChanges();
      const event = (x: number) =>
        ({
          pointerId: 1, clientX: x, clientY: 0, button: 0, pointerType: 'touch',
          preventDefault: () => { /* no-op */ },
          currentTarget: { setPointerCapture: () => { /* no-op */ } },
        }) as unknown as PointerEvent;

      component.onNodePointerDown(component.troncNodes()[0], event(0));
      component.onNodePointerMove(event(50));

      expect(component.isDragging('node-1')).toBe(false);
    });
  });

  describe('selected-node properties panel (design system)', () => {
    // A field's lib-input is freshly created here (behind the @if branch), so its first ngModel
    // write is a *new* standalone NgModel registration — Angular defers that one's initial
    // writeValue to a microtask (same pattern as template-editor.component.spec.ts's selectNode()).
    async function selectTroncNode(overrides: Partial<TroncNodeItem> = {}): Promise<void> {
      const node = makeNode({ id: 'node-1', label: 'Segon', climbIndicator: 'X', ...overrides });
      fixture.componentRef.setInput('troncNodes', [node]);
      fixture.componentRef.setInput('mode', 'editor');
      fixture.componentRef.setInput('selectedNodeId', 'node-1');
      fixture.detectChanges();
      await Promise.resolve();
      fixture.detectChanges();
    }

    function nativeInput(id: string): HTMLInputElement {
      const el: HTMLInputElement | null = fixture.nativeElement.querySelector(`input[id="${id}"]`);
      expect(el).toBeTruthy();
      return el!;
    }

    function setValue(input: HTMLInputElement, value: string): void {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }

    it('the label field is a lib-input bound to the selected node label', async () => {
      const spy = jest.spyOn(component, 'onLabelChange');
      await selectTroncNode({ label: 'Segon' });
      expect(nativeInput('tronc-label-node-1').value).toBe('Segon');

      setValue(nativeInput('tronc-label-node-1'), 'Terç');
      expect(spy).toHaveBeenCalledWith(expect.objectContaining({ id: 'node-1' }), 'Terç');
    });

    it('the indicator field is a lib-input bound to climbIndicator', async () => {
      await selectTroncNode({ climbIndicator: 'X' });
      expect(nativeInput('tronc-indicator-node-1').value).toBe('X');
    });

    it('the delete-node button is a lib-button that removes the node', async () => {
      const spy = jest.spyOn(component, 'onNodeDelete');
      await selectTroncNode();
      const btn = fixture.debugElement
        .queryAll(By.directive(ButtonComponent))
        .find((el) => (el.componentInstance as ButtonComponent).ariaLabel() === 'Elimina node');
      expect(btn).toBeTruthy();

      (btn!.componentInstance as ButtonComponent).clicked.emit();
      expect(spy).toHaveBeenCalled();
    });
  });

  // ── Empty floors below the top one (editor mode) ─────────────────────────

  describe('empty floor below the top one', () => {
    const gapped = () => [makeNode({ id: 's1', z: 1 }), makeNode({ id: 'q1', z: 3, label: 'Quart' })];

    it('is shown in editor mode with an add button that refills it with the floor default', () => {
      const emitted: unknown[] = [];
      component.nodeAdded.subscribe((e) => emitted.push(e));
      fixture.componentRef.setInput('troncNodes', gapped());
      fixture.componentRef.setInput('mode', 'editor');
      fixture.detectChanges();

      const labels = Array.from(fixture.nativeElement.querySelectorAll('.pis-code')).map((el) => (el as HTMLElement).textContent?.trim());
      expect(labels).toEqual(['P4', 'P3', 'P2']);

      const btn: HTMLButtonElement | null = fixture.nativeElement.querySelector('button[aria-label="Afegeix node a P3"]');
      expect(btn).toBeTruthy();
      btn?.click();

      expect(emitted).toEqual([{ z: 2, positionType: 'terça', label: 'Terça', sortOrder: 0 }]);
    });

    it('is not shown outside editor mode', () => {
      fixture.componentRef.setInput('troncNodes', gapped());
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.detectChanges();

      const labels = Array.from(fixture.nativeElement.querySelectorAll('.pis-code')).map((el) => (el as HTMLElement).textContent?.trim());
      expect(labels).toEqual(['P4', 'P2']);
    });
  });

  // ── Base controls (editor mode) ──────────────────────────────────────────

  describe('base controls (editor mode)', () => {
    function libButton(ariaLabel: string) {
      return fixture.debugElement
        .queryAll(By.directive(ButtonComponent))
        .find((el) => (el.componentInstance as ButtonComponent).ariaLabel() === ariaLabel);
    }

    it('the base row has an add button that appends a base after the existing ones', () => {
      const emitted: { sortOrder: number }[] = [];
      component.baseAdded.subscribe((e) => emitted.push(e));
      fixture.componentRef.setInput('baseNodes', [makeBaseNode({ id: 'b1' }), makeBaseNode({ id: 'b2', sortOrder: 1 })]);
      fixture.componentRef.setInput('mode', 'editor');
      fixture.detectChanges();

      const btn: HTMLButtonElement | null = fixture.nativeElement.querySelector('button[aria-label="Afegeix base"]');
      expect(btn).toBeTruthy();
      btn?.click();

      expect(emitted).toEqual([{ sortOrder: 2 }]);
    });

    it('has no base add button outside editor mode', () => {
      fixture.componentRef.setInput('baseNodes', [makeBaseNode()]);
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('button[aria-label="Afegeix base"]')).toBeNull();
    });

    it('offers a lib-button to add the first base when there is none', () => {
      const emitted: { sortOrder: number }[] = [];
      component.baseAdded.subscribe((e) => emitted.push(e));
      fixture.componentRef.setInput('mode', 'editor');
      fixture.detectChanges();

      const btn = libButton('Afegeix la primera base');
      expect(btn).toBeTruthy();
      (btn?.componentInstance as ButtonComponent).clicked.emit();

      expect(emitted).toEqual([{ sortOrder: 0 }]);
    });

    it('a selected base shows a lib-button that removes it', () => {
      const emitted: string[] = [];
      component.baseRemoved.subscribe((id) => emitted.push(id));
      fixture.componentRef.setInput('baseNodes', [makeBaseNode({ id: 'b1' })]);
      fixture.componentRef.setInput('mode', 'editor');
      fixture.componentRef.setInput('selectedNodeId', 'b1');
      fixture.detectChanges();

      const btn = libButton('Elimina base');
      expect(btn).toBeTruthy();
      (btn?.componentInstance as ButtonComponent).clicked.emit();

      expect(emitted).toEqual(['b1']);
    });

    it('a selected tronc node has no base delete button', () => {
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'node-1' })]);
      fixture.componentRef.setInput('mode', 'editor');
      fixture.componentRef.setInput('selectedNodeId', 'node-1');
      fixture.detectChanges();

      expect(libButton('Elimina base')).toBeUndefined();
    });
  });

  // ── gridTemplateColumns ──────────────────────────────────────────────────

  describe('gridTemplateColumns', () => {
    it('does not reserve the add-node button column outside editor mode (assignment)', () => {
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'n1', x: 0, width: 2 })]);
      fixture.detectChanges();

      expect(component.gridTemplateColumns()).not.toContain('2.5rem) 2.5rem');
      expect(component.gridTemplateColumns()).toBe('repeat(4, minmax(2.5rem, 1fr))');
    });

    it('does not reserve the add-node button column in projection mode', () => {
      fixture.componentRef.setInput('mode', 'projection');
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'n1', x: 0, width: 2 })]);
      fixture.detectChanges();

      expect(component.gridTemplateColumns()).toBe('repeat(4, minmax(2.5rem, 1fr))');
    });

    it('still reserves the add-node button column in editor mode', () => {
      fixture.componentRef.setInput('mode', 'editor');
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'n1', x: 0, width: 2 })]);
      fixture.detectChanges();

      expect(component.gridTemplateColumns()).toBe('repeat(4, minmax(2.5rem, 1fr)) 2.5rem');
    });
  });

  // ── Node drawing (shared with the pinya canvas) ─────────────────────────

  describe('node drawing', () => {
    const appearance = (id = 'node-1') => component.appearanceByNodeId().get(id)!;

    beforeEach(() => {
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'node-1' }), makeNode({ id: 'node-2', x: 1 })]);
      fixture.componentRef.setInput('baseNodes', [makeBaseNode()]);
      fixture.componentRef.setInput('assignments', [makeAssignment('node-1', 'Marta', 170)]);
      fixture.componentRef.setInput('mode', 'assignment');
      fixture.detectChanges();
    });

    it('draws every node with the shared node drawing', () => {
      expect(fixture.nativeElement.querySelectorAll('.tronc-node app-node-drawing').length).toBe(3);
    });

    it('seeds each node\'s pen with its id, so every cell keeps its own strokes', () => {
      const cells = fixture.debugElement.queryAll(By.css('[data-tronc-node-id]'));
      expect(cells.length).toBe(3);
      for (const cell of cells) {
        const drawing = cell.query(By.directive(NodeDrawingComponent)).componentInstance as NodeDrawingComponent;
        expect(drawing.sketchKey()).toBe(cell.nativeElement.getAttribute('data-tronc-node-id'));
      }
    });

    it('draws every floor in the neutral paper tones while staffing', () => {
      expect(appearance().fill).toEqual({ style: 'solid', color: NODE_TYPE_NEUTRAL.wash });
      expect(appearance('node-2').outline.color).toBe(NODE_TYPE_NEUTRAL.pencil);
    });

    it('shows attendance in the fill, for the phase', () => {
      fixture.componentRef.setInput('attendanceMap', new Map([['person-node-1', 'ANIRE']]));
      fixture.componentRef.setInput('phase', 'started');
      fixture.detectChanges();
      expect(appearance().fill.style).toBe('hatch');
    });

    it('shows the height, the observation and the next-actuació star', () => {
      fixture.componentRef.setInput('personDetailsMap', new Map([
        ['person-node-1', { positions: [], isXicalla: false, notes: 'Lesió', notesEmoji: '🤕' }],
      ]));
      fixture.componentRef.setInput('nextPerformanceMap', new Map([['person-node-1', 'ANIRE']]));
      fixture.detectChanges();
      expect(appearance()).toMatchObject({ height: '+30', observation: { emoji: '🤕' }, star: true });
    });

    it('marks the selected node, the move source, a drop target and a conflict', () => {
      fixture.componentRef.setInput('selectedNodeId', 'node-1');
      fixture.componentRef.setInput('highlightedNodeIds', new Set(['node-2']));
      fixture.componentRef.setInput('conflictPersonIds', new Set(['person-node-1']));
      fixture.detectChanges();
      expect(appearance().outline.width).toBe(3.2);
      expect(appearance().conflictLoop).toBe(true);
      expect(appearance('node-2').moveBadge).toBe(true);

      component.dragOverNodeId.set('base-1');
      fixture.detectChanges();
      expect(appearance('base-1').outline.dash).toEqual([5, 4]);
    });

    it('shows each node in its type colors in the template editor', () => {
      fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'node-1', positionType: 'segona' })]);
      fixture.componentRef.setInput('assignments', []);
      fixture.componentRef.setInput('mode', 'editor');
      fixture.detectChanges();
      expect(appearance().fill).toEqual({ style: 'solid', color: NODE_TYPE_PALETTE['segona'].wash });
      expect(appearance().text).toMatchObject({ kind: 'label', uppercase: false });
    });

    describe('when the app is dark', () => {
      beforeEach(() => TestBed.inject(ThemeService).setPreference('dark'));
      afterEach(() => {
        TestBed.inject(ThemeService).setPreference('system');
        localStorage.clear();
      });

      it('draws the floors in the dark neutral tones, a pending name haloed in the card it sits on', () => {
        fixture.componentRef.setInput('attendanceMap', new Map([['person-node-1', 'ANIRE']]));
        fixture.componentRef.setInput('phase', 'started');
        fixture.detectChanges();
        expect(appearance('node-2').outline.color).toBe(NODE_TYPE_NEUTRAL_DARK.pencil);
        expect(appearance().text.halo).toBe(buildCanvasTheme('dark').card);
      });

      it('shows each node in its dark type colors in the template editor', () => {
        fixture.componentRef.setInput('troncNodes', [makeNode({ id: 'node-1', positionType: 'segona' })]);
        fixture.componentRef.setInput('assignments', []);
        fixture.componentRef.setInput('mode', 'editor');
        fixture.detectChanges();
        expect(appearance().fill).toEqual({ style: 'solid', color: NODE_TYPE_PALETTE_DARK['segona'].wash });
      });
    });

    describe('display modes', () => {
      it('draws exactly as before in Posició (the default)', () => {
        const before = appearance();
        fixture.componentRef.setInput('displayMode', 'position');
        fixture.detectChanges();
        expect(appearance()).toEqual(before);
      });

      it('recolors the person by gender (from the roster) and keeps empty floors neutral', () => {
        fixture.componentRef.setInput('personDetailsMap', new Map([
          ['person-node-1', { positions: [], isXicalla: false, notes: null, notesEmoji: null, gender: Gender.FEMALE }],
        ]));
        fixture.componentRef.setInput('displayMode', 'gender');
        fixture.detectChanges();
        expect(appearance().fill).toEqual({ style: 'solid', color: GENDER_TONES.female.wash });
        expect(appearance('node-2').outline.color).toBe(NODE_TYPE_NEUTRAL.pencil);
      });

      it('places the person on the height ramp of the domain it is given', () => {
        fixture.componentRef.setInput('displayMode', 'height');
        fixture.componentRef.setInput('heightDomain', { heights: [150, 170] });
        fixture.detectChanges();
        expect(appearance().fill).toEqual({ style: 'solid', color: heightRampTones(1, 'light').wash });
      });

      it('in Assistència fills solid in the semantic color and keeps the star, the height and the observation', () => {
        fixture.componentRef.setInput('attendanceMap', new Map([['person-node-1', 'ANIRE']]));
        fixture.componentRef.setInput('nextPerformanceMap', new Map([['person-node-1', 'ANIRE']]));
        fixture.componentRef.setInput('phase', 'started');
        fixture.componentRef.setInput('displayMode', 'attendance');
        fixture.detectChanges();
        fixture.componentRef.setInput('personDetailsMap', new Map([
          ['person-node-1', { positions: [], isXicalla: false, notes: 'Lesió', notesEmoji: '🤕' }],
        ]));
        fixture.detectChanges();
        expect(appearance().fill).toEqual({ style: 'solid', color: ATTENDANCE_TONES.warning.strong.wash });
        expect(appearance()).toMatchObject({ star: true, height: '+30', observation: { emoji: '🤕' } });
      });
    });

    it('says attendance and conflict in the accessible name, since the drawing is only visual', () => {
      fixture.componentRef.setInput('attendanceMap', new Map([['person-node-1', 'PENDENT']]));
      fixture.componentRef.setInput('conflictPersonIds', new Set(['person-node-1']));
      fixture.detectChanges();
      expect(component.getNodeAriaLabel(component.troncNodes()[0])).toBe('Segon: Marta, alçada +30, pendent, en conflicte');
    });
  });

  // REMAT draws no base, but the second floor still stands on it.
  it('keeps the links to bases it does not draw when analysing heights', () => {
    const fixture = TestBed.createComponent(TroncViewComponent);
    fixture.componentRef.setInput('troncNodes', [makeNode({ id: 's1', standsOnNodeIds: ['base-1'] })]);
    fixture.componentRef.setInput('undrawnSupportNodes', [makeBaseNode()]);

    const height = fixture.componentInstance.heightAnalysis().cumulativeByNodeId.get('s1');

    expect(height).toEqual({ known: false, reason: 'unassigned' });
    expect(fixture.componentInstance.sortedBases()).toEqual([]);
  });
});
