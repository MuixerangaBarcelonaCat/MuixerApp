import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component, input, output } from '@angular/core';
import { By } from '@angular/platform-browser';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AssignmentArea, EventStatistics, EventType } from '@muixer/shared';
import { allLucideIconsProvider } from '../../../../../testing/lucide-test-provider';
import { StatisticsApiService } from '../../services/statistics.service';
import { EventStatisticsPageComponent } from './event-statistics-page.component';
import { FigurePreviewModalComponent } from '../shared/figure-preview-modal.component';

const PAST: EventStatistics = {
  event: {
    id: 'ev1',
    date: '2026-12-12',
    type: EventType.ASSAIG,
    title: 'Assaig de dijous',
    isPast: true,
  },
  attended: 38,
  baselineAverage: 41,
  baselineEvents: 5,
  declined: 9,
  figures: [
    {
      templateId: 't1',
      templateName: '3d8',
      tronc: 7,
      pinya: 0,
      empty: 0,
      emptyTronc: 0,
      emptyPinya: 0,
    },
    {
      templateId: 't2',
      templateName: 'Pilar de 4',
      tronc: 7,
      pinya: 0,
      empty: 0,
      emptyTronc: 0,
      emptyPinya: 0,
    },
  ],
  rounds: [
    {
      segmentId: 's1',
      name: null,
      figures: [
        {
          instanceId: 'i1',
          templateId: 't1',
          templateName: '3d8',
          label: '3d8',
        },
        {
          instanceId: 'i3',
          templateId: 't2',
          templateName: 'Pilar de 4',
          label: 'Pilar de 4',
        },
      ],
    },
    {
      segmentId: 's2',
      name: 'Bloc final',
      figures: [
        {
          instanceId: 'i2',
          templateId: 't1',
          templateName: '3d8',
          label: '3d8',
        },
        {
          instanceId: 'i4',
          templateId: 't1',
          templateName: '3d8',
          label: '3d8',
        },
      ],
    },
  ],
  firstTimes: [],
  upcoming: null,
};

const PERFORMANCE: EventStatistics = {
  ...PAST,
  event: { ...PAST.event, type: EventType.ACTUACIO, title: 'Diada' },
  firstTimes: [
    {
      personId: 'p3',
      alias: 'Laia',
      templateName: '3d8',
      positionType: 'Vent',
      area: AssignmentArea.PINYA,
      alreadyDoneInRehearsal: true,
    },
    {
      personId: 'p4',
      alias: 'Biel',
      templateName: 'Pilar de 4',
      positionType: 'Base',
      area: AssignmentArea.TRONC,
      alreadyDoneInRehearsal: false,
    },
    {
      personId: 'p3',
      alias: 'Laia',
      templateName: 'Pilar de 4',
      positionType: 'Segona (pis 1)',
      area: AssignmentArea.TRONC,
      alreadyDoneInRehearsal: false,
    },
  ],
};

const FUTURE: EventStatistics = {
  ...PAST,
  event: { ...PAST.event, date: '2026-12-20', isPast: false },
  attended: 0,
  declined: 0,
  figures: [],
  rounds: [],
  upcoming: { coming: 30, notComing: 5, noResponse: 12 },
};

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

describe('EventStatisticsPageComponent', () => {
  let eventStatistics: ReturnType<typeof vi.fn>;

  const setup = async (
    response: EventStatistics | HttpErrorResponse = PAST,
  ) => {
    eventStatistics = vi.fn(() =>
      response instanceof HttpErrorResponse
        ? throwError(() => response)
        : of(response),
    );
    TestBed.configureTestingModule({
      imports: [EventStatisticsPageComponent],
      providers: [
        provideRouter([]),
        allLucideIconsProvider,
        { provide: StatisticsApiService, useValue: { eventStatistics } },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ eventId: 'ev1' })) },
        },
      ],
    });
    TestBed.overrideComponent(EventStatisticsPageComponent, {
      remove: { imports: [FigurePreviewModalComponent] },
      add: { imports: [FigurePreviewModalStubComponent] },
    });
    const fixture = TestBed.createComponent(EventStatisticsPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  const el = (f: ComponentFixture<EventStatisticsPageComponent>) =>
    f.nativeElement as HTMLElement;
  const byTestId = (
    f: ComponentFixture<EventStatisticsPageComponent>,
    id: string,
  ) => el(f).querySelector<HTMLElement>(`[data-testid="${id}"]`);

  it('has a back link to the Events tab and a link to the event detail', async () => {
    const fixture = await setup();
    const back = byTestId(fixture, 'event-stats-back') as HTMLAnchorElement;
    expect(back.getAttribute('href')).toBe('/statistics?tab=events');
    const detail = byTestId(fixture, 'event-stats-detail')?.querySelector('a');
    expect(detail?.getAttribute('href')).toBe('/events/ev1');
    expect(el(fixture).querySelector('h1')?.textContent).toContain(
      'Assaig de dijous',
    );
  });

  it('puts the date, the name, the summary and the detail button in one card', async () => {
    const fixture = await setup();
    const header = byTestId(fixture, 'event-stats-header') as HTMLElement;
    expect(header.closest('lib-card')).not.toBeNull();
    expect(header.textContent).toContain('12/12/2026');
    expect(header.textContent).toContain('Assaig de dijous');
    for (const id of ['event-stats-attendance', 'event-stats-detail']) {
      expect(header.querySelector(`[data-testid="${id}"]`)).not.toBeNull();
    }
  });

  it('shows attended against the baseline, and NO_VAIG only as «N persones van avisar que no venien»', async () => {
    const fixture = await setup();
    const card = byTestId(fixture, 'event-stats-attendance');
    expect(card?.textContent).toContain('38');
    expect(card?.textContent).toContain('Mitjana dels 5 assajos anteriors: 41');
    expect(card?.textContent).toContain('−3');
    expect(card?.textContent).toContain('9 persones van avisar que no venien');
    expect(
      el(fixture).textContent?.match(/van avisar que no venien/g),
    ).toHaveLength(1);
  });

  it('says «1 persona va avisar que no venia» and nothing when nobody did', async () => {
    const one = await setup({ ...PAST, declined: 1 });
    expect(byTestId(one, 'event-stats-attendance')?.textContent).toContain(
      '1 persona va avisar que no venia',
    );
    TestBed.resetTestingModule();
    const none = await setup({ ...PAST, declined: 0 });
    const text = byTestId(none, 'event-stats-attendance')?.textContent ?? '';
    expect(text).not.toContain('avisar');
    expect(text.trim().endsWith('·')).toBe(false);
  });

  it('names the real number of events behind a short baseline', async () => {
    const three = await setup({ ...PAST, baselineEvents: 3 });
    expect(byTestId(three, 'event-stats-attendance')?.textContent).toContain(
      'Mitjana dels 3 assajos anteriors: 41',
    );
    TestBed.resetTestingModule();
    const one = await setup({
      ...PERFORMANCE,
      baselineEvents: 1,
    });
    expect(byTestId(one, 'event-stats-attendance')?.textContent).toContain(
      "Mitjana de l'actuació anterior: 41",
    );
    TestBed.resetTestingModule();
    const five = await setup(PERFORMANCE);
    expect(byTestId(five, 'event-stats-attendance')?.textContent).toContain(
      'Mitjana de les 5 actuacions anteriors: 41',
    );
  });

  it('asks for the event once, with no area', async () => {
    await setup();
    expect(eventStatistics).toHaveBeenCalledTimes(1);
    expect(eventStatistics).toHaveBeenCalledWith('ev1');
  });

  const items = (
    f: ComponentFixture<EventStatisticsPageComponent>,
    id: string,
  ) => Array.from(el(f).querySelectorAll<HTMLElement>(`[data-testid="${id}"]`));
  const text = (node: Element) =>
    node.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  it('lists the rounds by segment, numbering the unnamed ones and repeated figures', async () => {
    const fixture = await setup();
    const rounds = items(fixture, 'event-stats-round');
    expect(rounds.map((r) => text(r.querySelector('b')!))).toEqual([
      'Ronda 1',
      'Bloc final',
    ]);
    const buttons = (r: HTMLElement) =>
      Array.from(r.querySelectorAll('button')).map(text);
    expect(buttons(rounds[0])).toEqual(['3d8', 'Pilar de 4']);
    expect(buttons(rounds[1])).toEqual(['3d8 (1)', '3d8 (2)']);
  });

  it('tells apart two modes of a figure by name, without numbering them', async () => {
    const figure = (instanceId: string, label: string) => ({
      instanceId,
      templateId: 't1',
      templateName: '3d8',
      label,
    });
    const fixture = await setup({
      ...PAST,
      rounds: [
        {
          segmentId: 's1',
          name: null,
          figures: [figure('i1', '3d8'), figure('i2', 'Peu de 3d8')],
        },
      ],
    });
    expect(
      Array.from(
        items(fixture, 'event-stats-round')[0].querySelectorAll('button'),
      ).map(text),
    ).toEqual(['3d8', 'Peu de 3d8']);
  });

  it('opens the modal at the instance of the figure clicked', async () => {
    const fixture = await setup();
    expect(el(fixture).querySelector('app-figure-preview-modal')).toBeNull();
    items(fixture, 'event-stats-round')[1]
      .querySelectorAll('button')[1]
      .click();
    fixture.detectChanges();
    const modal = fixture.debugElement.query(
      By.directive(FigurePreviewModalStubComponent),
    ).componentInstance as FigurePreviewModalStubComponent;
    expect(modal.eventId()).toBe('ev1');
    expect(modal.templateId()).toBe('t1');
    expect(modal.segmentId()).toBe('s2');
    expect(modal.instanceId()).toBe('i4');
  });

  it('counts the distinct figures in the summary', async () => {
    const fixture = await setup();
    expect(byTestId(fixture, 'event-stats-attendance')?.textContent).toContain(
      '2 figures',
    );
  });

  it('shows the first times only for a performance', async () => {
    const rehearsal = await setup();
    expect(byTestId(rehearsal, 'event-stats-first-times')).toBeNull();
    TestBed.resetTestingModule();
    const performance = await setup(PERFORMANCE);
    expect(byTestId(performance, 'event-stats-first-times')).not.toBeNull();
  });

  const filterTab = (
    f: ComponentFixture<EventStatisticsPageComponent>,
    label: string,
  ) =>
    Array.from(
      byTestId(f, 'event-stats-first-times')!.querySelectorAll<HTMLElement>(
        '[role="tab"]',
      ),
    ).find((b) => text(b) === label) as HTMLElement;

  it('shows the tronc first times by default, and pinya or all on demand', async () => {
    const fixture = await setup(PERFORMANCE);
    const rows = () => items(fixture, 'event-stats-first-time').map(text);
    expect(filterTab(fixture, 'Troncs').getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(rows()).toHaveLength(2);
    expect(rows().join()).not.toContain('Vent');

    filterTab(fixture, 'Pinyes').click();
    fixture.detectChanges();
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toContain('Vent (3d8)');

    filterTab(fixture, 'Totes').click();
    fixture.detectChanges();
    expect(rows()).toHaveLength(2);
  });

  it('names each person once, with all they did for the first time', async () => {
    const fixture = await setup(PERFORMANCE);
    filterTab(fixture, 'Totes').click();
    fixture.detectChanges();
    const laia = items(fixture, 'event-stats-first-time')
      .map(text)
      .filter((row) => row.includes('Laia'));
    expect(laia).toHaveLength(1);
    expect(laia[0].match(/Laia/g)).toHaveLength(1);
    expect(laia[0]).toContain('Vent (3d8)');
    expect(laia[0]).toContain('ja ho havia fet en assaig');
    expect(laia[0]).toContain('Segona (pis 1) (Pilar de 4)');
    expect(laia[0]).toContain('sense assaig previ');
  });

  it('says so when there is no first time in the chosen area', async () => {
    const fixture = await setup({
      ...PERFORMANCE,
      firstTimes: [PERFORMANCE.firstTimes[0]],
    });
    expect(byTestId(fixture, 'event-stats-first-times')?.textContent).toContain(
      'Ningú no ha fet cap posició de tronc per primera vegada',
    );
  });

  it('shows the first 12 persons and the rest on demand', async () => {
    const many = Array.from({ length: 15 }, (_, i) => ({
      ...PERFORMANCE.firstTimes[1],
      personId: `x${i}`,
    }));
    const fixture = await setup({ ...PERFORMANCE, firstTimes: many });
    expect(items(fixture, 'event-stats-first-time')).toHaveLength(12);
    const more = byTestId(fixture, 'event-stats-first-more')?.querySelector(
      'button',
    );
    expect(more?.textContent?.trim()).toBe('Mostra les 3 restants');
    more?.click();
    fixture.detectChanges();
    expect(items(fixture, 'event-stats-first-time')).toHaveLength(15);
  });

  it('a future event shows Vindran / No vindran / Sense resposta and no past blocks', async () => {
    const fixture = await setup(FUTURE);
    const upcoming = byTestId(fixture, 'event-stats-upcoming');
    expect(upcoming?.textContent).toContain('Vindran');
    expect(upcoming?.textContent).toContain('30');
    expect(upcoming?.textContent).toContain('No vindran');
    expect(upcoming?.textContent).toContain('Sense resposta');
    expect(byTestId(fixture, 'event-stats-rounds')).toBeNull();
    expect(byTestId(fixture, 'event-stats-first-times')).toBeNull();
    expect(el(fixture).textContent).not.toContain('sense lloc');
  });

  it('says the event does not exist on a 404', async () => {
    const fixture = await setup(new HttpErrorResponse({ status: 404 }));
    expect(el(fixture).textContent).toContain("No s'ha trobat l'event.");
  });
});
