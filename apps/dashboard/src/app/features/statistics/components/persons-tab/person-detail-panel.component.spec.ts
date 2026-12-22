import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { NEVER, Observable, Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import {
  EventType,
  FigureZone,
  PersonPlace,
  PersonStatisticsDetail,
} from '@muixer/shared';
import { ToastService } from '@muixer/ui';
import { allLucideIconsProvider } from '../../../../../testing/lucide-test-provider';
import { PersonService } from '../../../persons/services/person.service';
import { StatisticsApiService } from '../../services/statistics.service';
import { FigurePreviewModalComponent } from '../shared/figure-preview-modal.component';
import { PersonActiveConfirmComponent } from './person-active-confirm.component';
import { PersonDetailPanelComponent } from './person-detail-panel.component';

const place = (over: Partial<PersonPlace> = {}): PersonPlace => ({
  templateId: 't1',
  templateName: '3d8',
  segmentId: 'sg1',
  instanceId: 'i1',
  zone: FigureZone.TRONC,
  positionType: 'segona',
  z: 1,
  label: 'Segona (pis 1)',
  positionKey: 't1:TRONC:segona:1',
  debut: false,
  ...over,
});
const base = place({
  templateId: 't2',
  templateName: 'Pilar de 4',
  segmentId: 'sg2',
  instanceId: 'i2',
  zone: FigureZone.BASE,
  positionType: null,
  z: 0,
  label: 'Base',
  positionKey: 't2:TRONC::0',
});

const DETAIL: PersonStatisticsDetail = {
  personId: 'p1',
  alias: 'Joan',
  isActive: true,
  streak: { rehearsals: 1, performances: 0 },
  thresholds: { rehearsals: 5, performances: 2 },
  overThreshold: false,
  events: [
    {
      eventId: 'old',
      date: '2025-10-01',
      type: EventType.ASSAIG,
      outcome: 'ATTENDED',
      places: [place()],
    },
    {
      eventId: 'e1',
      date: '2026-11-28',
      type: EventType.ASSAIG,
      outcome: 'ATTENDED',
      places: [],
    },
    {
      eventId: 'e2',
      date: '2026-12-05',
      type: EventType.ASSAIG,
      outcome: 'NO_ANSWER',
      places: [],
    },
    {
      eventId: 'e3',
      date: '2026-12-12',
      type: EventType.ACTUACIO,
      outcome: 'ATTENDED',
      places: [place({ debut: true }), base],
    },
  ],
};

const SEASONS = [
  { id: 's1', name: '2025-26', startDate: '2025-09-01', endDate: '2026-08-31' },
  { id: 's2', name: '2026-27', startDate: '2026-09-01', endDate: '2027-08-31' },
];

describe('PersonDetailPanelComponent', () => {
  let personDetail: ReturnType<typeof vi.fn>;
  let update: ReturnType<typeof vi.fn>;
  let toast: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };

  const settle = async (
    fixture: ComponentFixture<PersonDetailPanelComponent>,
  ) => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const setup = async (
    detail: PersonStatisticsDetail = DETAIL,
    currentSeasonId: string | null = 's2',
  ) => {
    personDetail = vi.fn(
      (id: string): Observable<PersonStatisticsDetail> =>
        of({ ...detail, personId: id }),
    );
    update = vi.fn(() => of({}));
    toast = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      imports: [PersonDetailPanelComponent],
      providers: [
        provideRouter([]),
        allLucideIconsProvider,
        { provide: StatisticsApiService, useValue: { personDetail } },
        { provide: PersonService, useValue: { update } },
        { provide: ToastService, useValue: toast },
      ],
    });
    const fixture = TestBed.createComponent(PersonDetailPanelComponent);
    fixture.componentRef.setInput('personId', 'p1');
    fixture.componentRef.setInput('seasons', SEASONS);
    fixture.componentRef.setInput('currentSeasonId', currentSeasonId);
    await settle(fixture);
    return fixture;
  };

  const el = (fixture: { nativeElement: unknown }) =>
    fixture.nativeElement as HTMLElement;
  const byTestId = (
    fixture: ComponentFixture<PersonDetailPanelComponent>,
    id: string,
  ) => el(fixture).querySelector(`[data-testid="${id}"]`) as HTMLElement;
  const buttonWith = (
    fixture: ComponentFixture<PersonDetailPanelComponent>,
    text: string,
  ) =>
    Array.from(el(fixture).querySelectorAll<HTMLElement>('button, a')).find(
      (b) => b.textContent?.trim() === text,
    );
  const click = (
    fixture: ComponentFixture<PersonDetailPanelComponent>,
    text: string,
  ) => buttonWith(fixture, text)?.click();
  const confirm = (fixture: ComponentFixture<PersonDetailPanelComponent>) =>
    fixture.debugElement.query(By.directive(PersonActiveConfirmComponent))
      .componentInstance as PersonActiveConfirmComponent;

  const columns = (fixture: ComponentFixture<PersonDetailPanelComponent>) =>
    Array.from(
      el(fixture).querySelectorAll<HTMLButtonElement>(
        '[data-testid="chronology-column"]',
      ),
    );
  const placeButtons = (
    fixture: ComponentFixture<PersonDetailPanelComponent>,
  ) =>
    Array.from(
      el(fixture).querySelectorAll<HTMLButtonElement>(
        '[data-testid="statistics-person-place"] button',
      ),
    );
  const texts = (elements: HTMLElement[]) =>
    elements.map((e) => e.textContent?.replace(/\s+/g, ' ').trim());
  const selectColumn = async (
    fixture: ComponentFixture<PersonDetailPanelComponent>,
    index: number,
  ) => {
    columns(fixture)[index].click();
    await settle(fixture);
  };
  const modal = (fixture: ComponentFixture<PersonDetailPanelComponent>) =>
    fixture.debugElement.query(By.directive(FigurePreviewModalComponent))
      ?.componentInstance as FigurePreviewModalComponent | undefined;
  const opened = (fixture: ComponentFixture<PersonDetailPanelComponent>) => {
    const m = modal(fixture);
    return (
      m && [
        m.eventId(),
        m.templateId(),
        m.templateName(),
        m.segmentId(),
        m.instanceId(),
      ]
    );
  };
  const chronologyCard = (
    fixture: ComponentFixture<PersonDetailPanelComponent>,
  ) => byTestId(fixture, 'statistics-person-chronology');

  it('loads the person by id only', async () => {
    const fixture = await setup();
    expect(personDetail.mock.calls).toEqual([['p1']]);
    expect(el(fixture).querySelector('h3')?.textContent?.trim()).toBe('Joan');
  });

  it('shows an «Activa» badge and a link to the person file', async () => {
    const fixture = await setup();
    expect(
      byTestId(fixture, 'statistics-person-status').textContent?.trim(),
    ).toBe('Activa');
    expect(buttonWith(fixture, 'Obre la fitxa')?.getAttribute('href')).toBe(
      '/persons/p1',
    );
  });

  it('writes the streak against the thresholds, red only when over', async () => {
    const fixture = await setup();
    const streak = byTestId(fixture, 'statistics-person-streak');
    expect(streak.textContent?.trim()).toBe(
      'Ratxa: 1/5 assajos · 0/2 actuacions',
    );
    expect(streak.classList).not.toContain('text-error');
  });

  it('writes the streak in red over the threshold', async () => {
    const fixture = await setup({
      ...DETAIL,
      streak: { rehearsals: 6, performances: 1 },
      overThreshold: true,
    });
    const streak = byTestId(fixture, 'statistics-person-streak');
    expect(streak.textContent?.trim()).toBe(
      'Ratxa: 6/5 assajos · 1/2 actuacions',
    );
    expect(streak.classList).toContain('text-error');
  });

  it('«Persones» asks the tab to go back to the list', async () => {
    const fixture = await setup();
    const back = vi.fn();
    fixture.componentInstance.back.subscribe(back);
    byTestId(fixture, 'statistics-person-back').click();
    expect(back).toHaveBeenCalled();
  });

  it.each([
    ['the current season', 's1', '2025-26', 1],
    ['the newest season without a current one', null, '2026-27', 3],
  ])('starts the chart on %s', async (_, current, name, count) => {
    const fixture = await setup(DETAIL, current);
    expect(
      chronologyCard(fixture).querySelector('[data-testid="scope-pager"]')
        ?.textContent,
    ).toContain(name);
    expect(columns(fixture)).toHaveLength(count);
  });

  it('changes season and type in the browser, without «Total» nor another request', async () => {
    const fixture = await setup();
    const card = chronologyCard(fixture);
    expect(card.querySelector('[data-testid="scope-total"]')).toBeNull();

    Array.from(card.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
      .find((t) => t.textContent?.trim() === 'Actuacions')
      ?.click();
    await settle(fixture);
    expect(columns(fixture)).toHaveLength(1);
    expect(byTestId(fixture, 'chronology-totals').textContent?.trim()).toBe(
      'Assajos 0/0 · Actuacions 1/1 · 100%',
    );

    card
      .querySelector<HTMLButtonElement>('[data-testid="scope-prev"] button')
      ?.click();
    await settle(fixture);
    expect(columns(fixture)).toHaveLength(0);
    expect(personDetail).toHaveBeenCalledTimes(1);
  });

  it('selecting a column lists its date and places', async () => {
    const fixture = await setup();
    expect(byTestId(fixture, 'statistics-person-event')).toBeNull();

    await selectColumn(fixture, 2);

    expect(columns(fixture)[2].getAttribute('aria-pressed')).toBe('true');
    expect(byTestId(fixture, 'statistics-person-event').textContent).toContain(
      '12/12/2026',
    );
    expect(texts(placeButtons(fixture))).toEqual([
      '3d8 · Segona (pis 1) ★estrena',
      'Pilar de 4 · Base',
    ]);
  });

  it('numbers the same position held twice in one event', async () => {
    const event = {
      ...DETAIL.events[1],
      places: [place(), place({ instanceId: 'i5' })],
    };
    const fixture = await setup({ ...DETAIL, events: [event] });
    await selectColumn(fixture, 0);
    expect(texts(placeButtons(fixture))).toEqual([
      '3d8 · Segona (pis 1) · 1 de 2',
      '3d8 · Segona (pis 1) · 2 de 2',
    ]);
  });

  it('says so when the selected event has no places', async () => {
    const fixture = await setup();
    await selectColumn(fixture, 0);
    expect(placeButtons(fixture)).toHaveLength(0);
    expect(byTestId(fixture, 'statistics-person-event').textContent).toContain(
      "No va ocupar cap posició de tronc ni de pinya en l'event.",
    );
  });

  it.each([
    ['ATTENDED', 'Ha vingut'],
    ['NO_ANSWER', 'No ha vingut ni ha respost'],
    ['NOT_SHOWN', 'Va dir «Vaig» i no va vindre'],
    ['DECLINED', 'Va avisar que no venia'],
  ] as const)(
    'writes the outcome of the selected event: %s',
    async (outcome, text) => {
      const fixture = await setup({
        ...DETAIL,
        events: [{ ...DETAIL.events[1], outcome }],
      });
      await selectColumn(fixture, 0);
      expect(
        byTestId(fixture, 'statistics-person-outcome').textContent?.trim(),
      ).toBe(text);
      // Only someone who came can be said to have held no position.
      expect(
        byTestId(fixture, 'statistics-person-event').textContent?.includes(
          'No va ocupar cap posició',
        ),
      ).toBe(outcome === 'ATTENDED');
    },
  );

  it('drops the selected event when the scope changes', async () => {
    const fixture = await setup();
    await selectColumn(fixture, 2);
    const press = async (id: string) => {
      chronologyCard(fixture)
        .querySelector<HTMLButtonElement>(`[data-testid="${id}"] button`)
        ?.click();
      await settle(fixture);
    };
    await press('scope-prev');
    await press('scope-next');
    expect(byTestId(fixture, 'statistics-person-event')).toBeNull();
  });

  it('a place opens the figure of that event, segment and instance; closing hides it', async () => {
    const fixture = await setup();
    expect(modal(fixture)).toBeUndefined();
    await selectColumn(fixture, 2);
    placeButtons(fixture)[1].click();
    await settle(fixture);
    expect(opened(fixture)).toEqual(['e3', 't2', 'Pilar de 4', 'sg2', 'i2']);

    modal(fixture)?.closed.emit();
    await settle(fixture);
    expect(modal(fixture)).toBeUndefined();
  });

  it('a grid marker opens the same modal', async () => {
    const fixture = await setup();
    el(fixture)
      .querySelector<HTMLButtonElement>('[data-testid="progression-marker"]')
      ?.click();
    await settle(fixture);
    expect(opened(fixture)).toEqual(['e3', 't1', '3d8', 'sg1', 'i1']);
  });

  it('another person clears the selected event, the open figure and the confirmation', async () => {
    const fixture = await setup();
    await selectColumn(fixture, 2);
    placeButtons(fixture)[0].click();
    click(fixture, 'Marcar com a inactiva');
    await settle(fixture);
    expect(modal(fixture)).toBeDefined();

    // Both persons share the event, so a leftover selection would show.
    fixture.componentRef.setInput('personId', 'p2');
    await settle(fixture);
    expect(personDetail).toHaveBeenLastCalledWith('p2');
    expect(columns(fixture)).toHaveLength(3);
    expect(byTestId(fixture, 'statistics-person-event')).toBeNull();
    expect(modal(fixture)).toBeUndefined();
    expect(confirm(fixture).open()).toBe(false);
  });

  it('never shows the previous person while the next one loads', async () => {
    const fixture = await setup();
    personDetail.mockReturnValue(NEVER);
    fixture.componentRef.setInput('personId', 'p2');
    // Not stable while loading: `settle` would wait for ever.
    fixture.detectChanges();
    expect(el(fixture).querySelector('h3')).toBeNull();
    expect(el(fixture).querySelector('[role="status"]')).not.toBeNull();
  });

  it('the confirm modal appears on «Marcar com a inactiva»; cancelling never calls PersonService.update', async () => {
    const fixture = await setup();
    expect(confirm(fixture).open()).toBe(false);
    click(fixture, 'Marcar com a inactiva');
    await settle(fixture);
    expect(confirm(fixture).open()).toBe(true);
    expect(confirm(fixture).activate()).toBe(false);

    confirm(fixture).cancelled.emit();
    await settle(fixture);
    expect(confirm(fixture).open()).toBe(false);
    expect(update).not.toHaveBeenCalled();
  });

  it('confirming calls update(id, { isActive: false }), reloads and tells the list', async () => {
    const fixture = await setup();
    const changed = vi.fn();
    fixture.componentInstance.activeChanging.subscribe((done) =>
      done.subscribe(changed),
    );
    click(fixture, 'Marcar com a inactiva');
    await settle(fixture);

    confirm(fixture).confirmed.emit();
    await settle(fixture);
    expect(update).toHaveBeenCalledWith('p1', { isActive: false });
    expect(confirm(fixture).open()).toBe(false);
    expect(personDetail).toHaveBeenCalledTimes(2);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalled();
  });

  it('tells the list even when the panel is closed before the update answers', async () => {
    const fixture = await setup();
    const response = new Subject<object>();
    update.mockReturnValue(response);
    const changed = vi.fn();
    fixture.componentInstance.activeChanging.subscribe((done) =>
      done.subscribe(changed),
    );
    click(fixture, 'Marcar com a inactiva');
    await settle(fixture);
    confirm(fixture).confirmed.emit();
    fixture.destroy();
    expect(changed).not.toHaveBeenCalled();

    response.next({});
    response.complete();
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('a detail that fails to load can still be left', async () => {
    const fixture = await setup();
    personDetail.mockReturnValue(throwError(() => new Error('500')));
    fixture.componentRef.setInput('personId', 'p2');
    await settle(fixture);
    const back = vi.fn();
    fixture.componentInstance.back.subscribe(back);
    expect(el(fixture).textContent).toContain(
      "No s'ha pogut carregar el detall de la persona.",
    );
    byTestId(fixture, 'statistics-person-back').click();
    expect(back).toHaveBeenCalled();
  });

  it('an inactive detail shows «Marcar com a activa» and confirming reactivates', async () => {
    const fixture = await setup({ ...DETAIL, isActive: false });
    expect(
      byTestId(fixture, 'statistics-person-status').textContent?.trim(),
    ).toBe('Inactiva');
    expect(buttonWith(fixture, 'Marcar com a inactiva')).toBeUndefined();
    click(fixture, 'Marcar com a activa');
    await settle(fixture);
    expect(confirm(fixture).activate()).toBe(true);
    confirm(fixture).confirmed.emit();
    await settle(fixture);
    expect(update).toHaveBeenCalledWith('p1', { isActive: true });
  });

  it('a failed update shows an error and leaves the person as it was', async () => {
    const fixture = await setup();
    update.mockReturnValue(throwError(() => new Error('403')));
    const changed = vi.fn();
    fixture.componentInstance.activeChanging.subscribe((done) =>
      done.subscribe(changed),
    );
    click(fixture, 'Marcar com a inactiva');
    await settle(fixture);
    confirm(fixture).confirmed.emit();
    await settle(fixture);
    expect(toast.error).toHaveBeenCalled();
    expect(changed).not.toHaveBeenCalled();
    expect(personDetail).toHaveBeenCalledTimes(1);
  });

  it('a person with no events: empty chart and grid', async () => {
    const fixture = await setup({ ...DETAIL, events: [] });
    expect(byTestId(fixture, 'chronology-empty')).not.toBeNull();
    expect(byTestId(fixture, 'chronology-totals').textContent).toContain('—');
    expect(el(fixture).textContent).toContain(
      'No ha ocupat cap posició en este període.',
    );
  });
});
