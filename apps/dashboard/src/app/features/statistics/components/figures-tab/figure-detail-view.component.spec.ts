import { Component, input, output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { EventType, FigureDetail } from '@muixer/shared';
import { positionTypeColor } from '@muixer/pinyes-render';
import { allLucideIconsProvider } from '../../../../../testing/lucide-test-provider';
import { StatisticsApiService } from '../../services/statistics.service';
import { FigurePreviewModalComponent } from '../shared/figure-preview-modal.component';
import { FigureDetailViewComponent } from './figure-detail-view.component';

@Component({
  selector: 'app-figure-preview-modal',
  standalone: true,
  template: '',
})
class FigurePreviewModalStubComponent {
  readonly open = input(false);
  readonly eventId = input.required<string>();
  readonly templateId = input.required<string>();
  readonly templateName = input('');
  readonly segmentId = input<string | null>(null);
  readonly instanceId = input<string | null>(null);
  readonly closed = output<void>();
}

const person = (alias: string, isActive = true) => ({
  personId: alias,
  alias,
  isActive,
});

const DETAIL: FigureDetail = {
  templateId: 't1',
  templateName: '3d8',
  timesRehearsal: 2,
  timesPerformance: 1,
  distinctPersons: 5,
  lastDate: '2026-12-05',
  occurrences: [
    {
      eventId: 'ev2',
      date: '2026-12-05',
      type: EventType.ACTUACIO,
      instances: [
        {
          segmentId: 's1',
          instanceId: 'i1',
          segmentLabel: 'Bloc 1',
          floors: [
            {
              key: 'pinya:vents',
              group: 'PINYA',
              label: 'Vents',
              persons: [person('Anna'), person('Sergi', false)],
            },
            {
              key: 'pinya:laterals',
              group: 'PINYA',
              label: 'Laterals',
              persons: [person('Berta')],
            },
            {
              key: 'pis-0',
              group: 'TRONC',
              label: 'Base',
              persons: [person('Carles')],
            },
            {
              key: 'pis-1',
              group: 'TRONC',
              label: 'Pis 1',
              persons: [person('Dani')],
            },
            {
              key: 'direccio-XICALLA',
              group: 'DIRECTION',
              label: 'Xicalla',
              persons: [person('Eva')],
            },
          ],
        },
        {
          segmentId: 's2',
          instanceId: 'i2',
          segmentLabel: 'Bloc 2',
          floors: [
            {
              key: 'pis-1',
              group: 'TRONC',
              label: 'Pis 1',
              persons: [person('Fran')],
            },
          ],
        },
      ],
    },
    {
      eventId: 'ev1',
      date: '2026-11-20',
      type: EventType.ASSAIG,
      instances: [
        {
          segmentId: 's3',
          instanceId: 'i3',
          segmentLabel: '',
          floors: [
            {
              key: 'pis-1',
              group: 'TRONC',
              label: 'Pis 1',
              persons: [person('Gina')],
            },
          ],
        },
      ],
    },
  ],
};

const SEASONS = [
  { id: 's1', name: '2025-2026' },
  { id: 's2', name: '2026-2027' },
];

describe('FigureDetailViewComponent', () => {
  let figureDetail: ReturnType<typeof vi.fn>;

  const setup = async (response: FigureDetail | HttpErrorResponse = DETAIL) => {
    figureDetail = vi.fn(() =>
      response instanceof HttpErrorResponse
        ? throwError(() => response)
        : of(response),
    );
    TestBed.configureTestingModule({
      imports: [FigureDetailViewComponent],
      providers: [
        provideRouter([]),
        allLucideIconsProvider,
        { provide: StatisticsApiService, useValue: { figureDetail } },
      ],
    });
    TestBed.overrideComponent(FigureDetailViewComponent, {
      remove: { imports: [FigurePreviewModalComponent] },
      add: { imports: [FigurePreviewModalStubComponent] },
    });
    const fixture = TestBed.createComponent(FigureDetailViewComponent);
    fixture.componentRef.setInput('templateId', 't1');
    fixture.componentRef.setInput('seasons', SEASONS);
    fixture.componentRef.setInput('currentSeasonId', 's2');
    fixture.componentRef.setInput('initialScope', null);
    fixture.componentRef.setInput('initialType', 'ALL');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  const el = (f: ComponentFixture<FigureDetailViewComponent>) =>
    f.nativeElement as HTMLElement;
  const dates = (f: ComponentFixture<FigureDetailViewComponent>) =>
    Array.from(
      el(f).querySelectorAll<HTMLElement>('[data-testid="figure-date"]'),
    );

  it('loads the detail with the filters and shows the totals', async () => {
    const fixture = await setup();
    expect(figureDetail).toHaveBeenCalledWith('t1', {
      seasonId: null,
      allHistory: false,
      eventType: null,
      tagIds: [],
    });
    const text = el(fixture).textContent ?? '';
    expect(text).toContain('3d8');
    expect(text).toContain('vegades en assaig');
    expect(text).toContain('vegades en actuació');
    expect(text).toContain('persones diferents');
    expect(text).toContain('05/12/2026');
  });

  const points = (f: ComponentFixture<FigureDetailViewComponent>) =>
    Array.from(
      el(f).querySelectorAll<HTMLButtonElement>(
        '[data-testid="figure-point"]',
      ),
    );

  it('draws a point per event and shows the newest event below the chart, with a type badge and a link', async () => {
    const fixture = await setup();
    expect(points(fixture).map((p) => p.dataset['type'])).toEqual([
      EventType.ASSAIG,
      EventType.ACTUACIO,
    ]);
    const blocks = dates(fixture);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].textContent).toContain('05/12/2026');
    expect(blocks[0].textContent).toContain('Actuació');
    const link = blocks[0].querySelector('a')!;
    expect(link.getAttribute('href')).toBe('/statistics/events/ev2');
  });

  it('clicking a point shows who took part at that event', async () => {
    const fixture = await setup();
    points(fixture)[0].click();
    fixture.detectChanges();
    const blocks = dates(fixture);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].textContent).toContain('20/11/2026');
    expect(blocks[0].textContent).toContain('Assaig');
    expect(blocks[0].textContent).toContain('Gina');
  });

  it('reloads with the chosen season and type', async () => {
    const fixture = await setup();
    const pager = el(fixture).querySelector<HTMLElement>(
      '[data-testid="scope-prev"] button',
    )!;
    pager.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(figureDetail).toHaveBeenLastCalledWith('t1', {
      seasonId: 's1',
      allHistory: false,
      eventType: null,
      tagIds: [],
    });
    const tabs = Array.from(
      el(fixture).querySelectorAll<HTMLElement>('[data-testid="figure-filters"] [role="tab"]'),
    );
    tabs.find((t) => t.textContent?.trim() === 'Assajos')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(figureDetail).toHaveBeenLastCalledWith('t1', {
      seasonId: 's1',
      allHistory: false,
      eventType: EventType.ASSAIG,
      tagIds: [],
    });
  });

  it('shows repeated instances of the same event as separate sub-blocks labelled by segment', async () => {
    const fixture = await setup();
    const instances = dates(fixture)[0].querySelectorAll(
      '[data-testid="figure-instance"]',
    );
    expect(instances).toHaveLength(2);
    expect(instances[0].textContent).toContain('Bloc 1');
    expect(instances[1].textContent).toContain('Bloc 2');
  });

  it('groups the floors as Pinya, Tronc and Direcció with the persons', async () => {
    const fixture = await setup();
    const first = dates(fixture)[0].querySelector(
      '[data-testid="figure-instance"]',
    )!;
    const groups = Array.from(
      first.querySelectorAll('[data-testid="figure-group"]'),
    );
    expect(groups.map((g) => g.getAttribute('data-group'))).toEqual([
      'PINYA',
      'TRONC',
      'DIRECTION',
    ]);
    expect(groups[0].textContent).toContain('Vents');
    expect(groups[0].textContent).toContain('Laterals');
    expect(groups[0].textContent).toContain('Anna');
    expect(groups[1].textContent).toContain('Base');
    expect(groups[1].textContent).toContain('Pis 1');
    expect(groups[2].textContent).toContain('Xicalla');
    expect(groups[2].textContent).toContain('Eva');
  });

  it('flags inactive persons', async () => {
    const fixture = await setup();
    const inactive = el(fixture).querySelectorAll(
      '[data-testid="figure-person-inactive"]',
    );
    expect(inactive).toHaveLength(1);
    expect(inactive[0].textContent).toContain('Sergi');
    expect(inactive[0].textContent).toContain('inactiva');
  });

  it('colors the direction floors with the canvas color of their kind', async () => {
    const fixture = await setup();
    const swatch = el(fixture).querySelector<HTMLElement>(
      '[data-testid="figure-direction-swatch"]',
    )!;
    const expected = positionTypeColor('direccio-xicalla', 'light');
    const probe = document.createElement('span');
    probe.style.background = expected;
    expect(swatch.style.background).toBe(probe.style.background);
  });

  it('«Veure la figura» opens the modal with the ids of that instance', async () => {
    const fixture = await setup();
    const buttons = el(fixture).querySelectorAll<HTMLButtonElement>(
      '[data-testid="figure-view"] button',
    );
    expect(buttons).toHaveLength(2);
    expect(buttons[1].getAttribute('aria-label')).toBe('3d8 · Bloc 2');
    buttons[1].click();
    fixture.detectChanges();
    const modal = fixture.debugElement.query(
      By.directive(FigurePreviewModalStubComponent),
    ).componentInstance as FigurePreviewModalStubComponent;
    expect(modal.eventId()).toBe('ev2');
    expect(modal.templateId()).toBe('t1');
    expect(modal.segmentId()).toBe('s2');
    expect(modal.instanceId()).toBe('i2');
    modal.closed.emit();
    fixture.detectChanges();
    expect(
      fixture.debugElement.query(By.directive(FigurePreviewModalStubComponent)),
    ).toBeNull();
  });

  it('an unnamed segment falls back to the figure name alone', async () => {
    const fixture = await setup();
    points(fixture)[0].click();
    fixture.detectChanges();
    const button = el(fixture).querySelector<HTMLButtonElement>(
      '[data-testid="figure-view"] button',
    )!;
    expect(button.getAttribute('aria-label')).toBe('3d8');
  });

  it('emits back from the back link', async () => {
    const fixture = await setup();
    const back = vi.fn();
    fixture.componentInstance.back.subscribe(back);
    el(fixture)
      .querySelector<HTMLButtonElement>(
        '[data-testid="figure-back"] button, button[data-testid="figure-back"]',
      )!
      .click();
    expect(back).toHaveBeenCalled();
  });

  it('says the figure was not done in the period on 404 and shows an error otherwise', async () => {
    let fixture = await setup(new HttpErrorResponse({ status: 404 }));
    expect(el(fixture).textContent).toContain(
      "No s'ha fet esta figura en este període.",
    );
    expect(el(fixture).textContent).not.toContain('no existeix');
    TestBed.resetTestingModule();
    fixture = await setup(new HttpErrorResponse({ status: 500 }));
    expect(el(fixture).textContent).toContain(
      "No s'ha pogut carregar el detall de la figura.",
    );
  });
});
