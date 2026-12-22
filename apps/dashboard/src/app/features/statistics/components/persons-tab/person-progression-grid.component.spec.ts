import { TestBed } from '@angular/core/testing';
import {
  EventType,
  FigureZone,
  PersonEventRecord,
  PersonPlace,
} from '@muixer/shared';
import { PersonProgressionGridComponent } from './person-progression-grid.component';

const SEASONS = [
  {
    id: 's26',
    name: '2026-27',
    startDate: '2026-09-01',
    endDate: '2027-08-31',
  },
  {
    id: 's25',
    name: '2025-26',
    startDate: '2025-09-01',
    endDate: '2026-08-31',
  },
];

const place = (over: Partial<PersonPlace> = {}): PersonPlace => ({
  templateId: 't1',
  templateName: '3d8',
  segmentId: 'seg1',
  instanceId: 'i1',
  zone: FigureZone.PINYA,
  positionType: 'vent',
  z: 0,
  label: 'Lateral',
  positionKey: 't1:PINYA:vent:0',
  debut: false,
  ...over,
});
const tronc = place({
  templateId: 't2',
  templateName: 'Pilar de 4',
  instanceId: 'i9',
  zone: FigureZone.TRONC,
  positionType: null,
  z: 1,
  label: 'Segona (p1)',
  positionKey: 't2:TRONC::1',
});
const event = (
  eventId: string,
  date: string,
  places: PersonPlace[],
  type = EventType.ASSAIG,
): PersonEventRecord => ({
  eventId,
  date,
  type,
  outcome: 'ATTENDED',
  places,
});

const EVENTS = [
  // Debut in the older season: the newer one must not star the position again.
  event('e0', '2025-10-01', [place({ debut: true })], EventType.ACTUACIO),
  event('e1', '2026-10-05', [place(), place({ instanceId: 'i2' }), tronc]),
  event(
    'e2',
    '2026-11-07',
    [{ ...tronc, instanceId: 'i10', debut: true }],
    EventType.ACTUACIO,
  ),
];

describe('PersonProgressionGridComponent', () => {
  const setup = (events = EVENTS, currentSeasonId: string | null = 's26') => {
    const fixture = TestBed.createComponent(PersonProgressionGridComponent);
    fixture.componentRef.setInput('events', events);
    fixture.componentRef.setInput('seasons', SEASONS);
    fixture.componentRef.setInput('currentSeasonId', currentSeasonId);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };
  const all = (el: HTMLElement, testId: string) =>
    Array.from(el.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`));
  const texts = (el: HTMLElement, testId: string) =>
    all(el, testId).map((e) => e.textContent?.replace(/\s+/g, ' ').trim());
  const press = (
    fixture: ReturnType<typeof setup>['fixture'],
    label: string,
  ) => {
    const el = fixture.nativeElement as HTMLElement;
    Array.from(el.querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === label)!
      .click();
    fixture.detectChanges();
  };

  it('groups the rows by figure over the months of the season', () => {
    const { el } = setup();

    expect(texts(el, 'progression-figure')).toEqual(['3d8', 'Pilar de 4']);
    expect(texts(el, 'progression-column')).toEqual(['set', 'oct', 'nov']);
    expect(all(el, 'progression-row')).toHaveLength(2);
  });

  it('shows one button per figure instance, starring only the debut', () => {
    const markers = all(setup().el, 'progression-marker');

    expect(markers.map((m) => m.textContent?.trim())).toEqual([
      '●',
      '●',
      '●',
      '★',
    ]);
    expect(markers[3].getAttribute('aria-label')).toBe(
      '07/11/2026 · Actuació · Pilar de 4 · Segona (p1) · estrena',
    );
  });

  it('numbers the instances of one position at the same event, and only those', () => {
    const names = all(setup().el, 'progression-marker').map((m) =>
      m.getAttribute('aria-label'),
    );

    expect(names.slice(0, 3)).toEqual([
      '05/10/2026 · Assaig · 3d8 · Lateral · 1 de 2',
      '05/10/2026 · Assaig · 3d8 · Lateral · 2 de 2',
      '05/10/2026 · Assaig · Pilar de 4 · Segona (p1)',
    ]);
  });

  it('does not number markers of different events in one month', () => {
    const { el } = setup([
      event('e1', '2026-10-05', [place()]),
      event('e2', '2026-10-12', [place()]),
    ]);

    for (const marker of all(el, 'progression-marker')) {
      expect(marker.getAttribute('aria-label')).not.toContain(' de 2');
    }
  });

  it('keeps the hidden texts inside the scrolling box', () => {
    const wrapper = setup().el.querySelector('table')!.parentElement!;

    expect(wrapper.classList).toContain('overflow-x-auto');
    expect(wrapper.classList).toContain('relative');
  });

  it.each([
    ['Pinya', tronc, 'No ha ocupat cap posició de pinya en este període.'],
    ['Tronc', place(), 'No ha ocupat cap posició de tronc en este període.'],
  ])('with «%s» and only other places, says it of that zone', (tab, held, text) => {
    const { fixture, el } = setup([event('e1', '2026-10-05', [held])]);

    press(fixture, tab);

    expect(el.querySelector('lib-empty-state')?.textContent?.trim()).toBe(text);
  });

  it('emits the clicked marker', () => {
    const { fixture, el } = setup();
    const selected: unknown[] = [];
    fixture.componentInstance.markerSelected.subscribe((m) => selected.push(m));

    all(el, 'progression-marker')[1].click();

    expect(selected).toEqual([
      {
        eventId: 'e1',
        templateId: 't1',
        templateName: '3d8',
        segmentId: 'seg1',
        instanceId: 'i2',
      },
    ]);
  });

  it('summarises the positions of the scope with their counts', () => {
    expect(texts(setup().el, 'progression-summary')).toEqual([
      'Lateral×2',
      'Segona (p1)×2',
    ]);
  });

  it('hides the pinya rows and chips when «Tronc» is chosen', () => {
    const { fixture, el } = setup();

    press(fixture, 'Tronc');

    expect(texts(el, 'progression-figure')).toEqual(['Pilar de 4']);
    expect(texts(el, 'progression-summary')).toEqual(['Segona (p1)×2']);
  });

  it('shows counts and stars by season in Total, without buttons', () => {
    const { fixture, el } = setup();

    press(fixture, 'Total');

    expect(texts(el, 'progression-column')).toEqual(['2025-26', '2026-27']);
    expect(all(el, 'progression-marker')).toHaveLength(0);
    expect(texts(el, 'progression-count')).toEqual([
      '1 ★estrena',
      '2',
      '2 ★estrena',
    ]);
  });

  it('keeps off-season places under «—» in Total', () => {
    const { fixture, el } = setup(
      [event('off', '2025-08-10', [place()])],
      's26',
    );

    press(fixture, 'Total');

    expect(texts(el, 'progression-column')).toEqual(['—']);
    expect(texts(el, 'progression-count')).toEqual(['1']);
  });

  it('starts on the newest season without a current one', () => {
    expect(texts(setup(EVENTS, null).el, 'progression-column')).toEqual([
      'set',
      'oct',
      'nov',
    ]);
  });

  it('says so when no position was held, and lets the season change', () => {
    const { el } = setup([]);

    expect(el.textContent).toContain(
      'No ha ocupat cap posició en este període.',
    );
    expect(el.querySelector('table')).toBeNull();
    expect(el.querySelector('[data-testid="scope-pager"]')).not.toBeNull();
  });
});
