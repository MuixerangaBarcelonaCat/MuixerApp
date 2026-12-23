import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NEVER, of, throwError } from 'rxjs';
import { computeSegmentDisplayName } from '@muixer/shared';
import { vi } from 'vitest';
import { allLucideIconsProvider } from '../../../../../testing/lucide-test-provider';
import { EventSegmentService } from '../../../pinyes/services/event-segment.service';
import { ProjectionService } from '../../../pinyes/services/projection.service';
import { FigurePreviewModalComponent } from './figure-preview-modal.component';

const instance = (id: string, templateId: string, snapshotted = true) => ({
  id,
  snapshotted,
  figureTemplate: { id: templateId, name: 'Pilar', hasPinya: true },
});

const SEGMENTS = {
  data: [
    { id: 'sg1', name: 'Eixida', instances: [instance('i1', 't1'), instance('i2', 't2')] },
    { id: 'sg2', name: null, instances: [instance('i3', 't1'), instance('i4', 't1', false)] },
  ],
};

describe('FigurePreviewModalComponent', () => {
  let getByEvent: ReturnType<typeof vi.fn>;
  let getProjection: ReturnType<typeof vi.fn>;

  const setup = async (segments$ = of(SEGMENTS), templateId = 't1') => {
    getByEvent = vi.fn(() => segments$);
    getProjection = vi.fn(() => NEVER);
    TestBed.configureTestingModule({
      imports: [FigurePreviewModalComponent],
      providers: [
        allLucideIconsProvider,
        { provide: EventSegmentService, useValue: { getByEvent } },
        { provide: ProjectionService, useValue: { getProjection } },
      ],
    });
    const fixture = TestBed.createComponent(FigurePreviewModalComponent);
    fixture.componentRef.setInput('eventId', 'ev1');
    fixture.componentRef.setInput('templateId', templateId);
    fixture.componentRef.setInput('templateName', 'Pilar');
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  const el = (f: ComponentFixture<FigurePreviewModalComponent>) => f.nativeElement as HTMLElement;
  const labels = (f: ComponentFixture<FigurePreviewModalComponent>, id: string) =>
    Array.from(el(f).querySelectorAll(`[data-testid="${id}"] button`)).map((b) => b.textContent?.trim());

  it('looks the figure up in the event and loads the projection of its first segment', async () => {
    await setup();
    expect(getByEvent).toHaveBeenCalledWith('ev1');
    expect(getProjection).toHaveBeenCalledWith('ev1', 'sg1');
  });

  it('offers Figura, Pinya and Tronc', async () => {
    const fixture = await setup();
    expect(labels(fixture, 'figure-preview-scope')).toEqual(['Figura', 'Pinya', 'Tronc']);
  });

  it('a figure done in several blocks offers each one (only the saved ones)', async () => {
    const fixture = await setup();
    expect(labels(fixture, 'figure-preview-occurrences')).toEqual([
      computeSegmentDisplayName('Eixida', SEGMENTS.data[0].instances as never),
      computeSegmentDisplayName(null, SEGMENTS.data[1].instances as never),
    ]);
    expect(labels(fixture, 'figure-preview-occurrences').join()).not.toMatch(/Bloc \d/);
    el(fixture)
      .querySelectorAll<HTMLButtonElement>('[data-testid="figure-preview-occurrences"] button')[1]
      .click();
    expect(getProjection).toHaveBeenLastCalledWith('ev1', 'sg2');
  });

  it('opens at the given instance when instanceId is set', async () => {
    getByEvent = vi.fn(() => of(SEGMENTS));
    getProjection = vi.fn(() => NEVER);
    TestBed.configureTestingModule({
      imports: [FigurePreviewModalComponent],
      providers: [
        allLucideIconsProvider,
        { provide: EventSegmentService, useValue: { getByEvent } },
        { provide: ProjectionService, useValue: { getProjection } },
      ],
    });
    const fixture = TestBed.createComponent(FigurePreviewModalComponent);
    fixture.componentRef.setInput('eventId', 'ev1');
    fixture.componentRef.setInput('templateId', 't1');
    fixture.componentRef.setInput('instanceId', 'i3');
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(getProjection).toHaveBeenCalledWith('ev1', 'sg2');
  });

  it('numbers equal labels so the buttons can be told apart', async () => {
    const same = {
      data: [
        {
          id: 'sg1',
          name: 'Eixida',
          instances: [
            { ...instance('i1', 't1'), label: null },
            { ...instance('i2', 't1'), label: null },
            { ...instance('i3', 't1'), label: null },
          ],
        },
      ],
    };
    const fixture = await setup(of(same) as never);
    expect(labels(fixture, 'figure-preview-occurrences')).toEqual(['Eixida (1)', 'Eixida (2)', 'Eixida (3)']);
  });

  it('says so when the figure has no saved distribution in the event', async () => {
    const fixture = await setup(of(SEGMENTS), 't9');
    expect(el(fixture).querySelector('[data-testid="figure-preview-empty"]')).not.toBeNull();
    expect(getProjection).not.toHaveBeenCalled();
  });

  it('shows an error when the segments cannot be loaded', async () => {
    const fixture = await setup(throwError(() => new Error('500')) as never);
    expect(el(fixture).textContent).toContain("No s'ha pogut carregar la figura.");
  });
});
