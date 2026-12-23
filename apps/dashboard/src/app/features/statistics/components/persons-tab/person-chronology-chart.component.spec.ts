import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ChronologyColumn, EventType, PersonChronology } from '@muixer/shared';
import { PersonChronologyChartComponent } from './person-chronology-chart.component';

const column = (
  eventId: string,
  date: string,
  extra: Partial<ChronologyColumn> = {},
): ChronologyColumn => ({
  eventId,
  date,
  type: EventType.ASSAIG,
  mark: 'FIGURES',
  figures: 1,
  debut: false,
  ...extra,
});

const CHRONOLOGY: PersonChronology = {
  columns: [
    column('e1', '2026-10-05', { figures: 2 }),
    column('e2', '2026-10-12', {
      type: EventType.ACTUACIO,
      figures: 4,
      debut: true,
    }),
    column('e3', '2026-10-19', { mark: 'NO_PLACE', figures: 0 }),
    column('e4', '2026-10-26', { mark: 'NO_ANSWER', figures: 0 }),
    column('e5', '2026-11-02', { mark: 'NOT_SHOWN', figures: 0 }),
    column('e6', '2026-11-09', { mark: 'DECLINED', figures: 0 }),
  ],
  rehearsals: { attended: 30, held: 36 },
  performances: { attended: 5, held: 6 },
  percent: 83,
};

const EMPTY: PersonChronology = {
  columns: [],
  rehearsals: { attended: 0, held: 0 },
  performances: { attended: 0, held: 0 },
  percent: null,
};

describe('PersonChronologyChartComponent', () => {
  const setup = (
    chronology = CHRONOLOGY,
    selectedEventId: string | null = null,
  ) => {
    const fixture = TestBed.createComponent(PersonChronologyChartComponent);
    fixture.componentRef.setInput('chronology', chronology);
    fixture.componentRef.setInput('selectedEventId', selectedEventId);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };
  const columns = (el: HTMLElement) =>
    Array.from(
      el.querySelectorAll<HTMLButtonElement>(
        'button[data-testid="chronology-column"]',
      ),
    );
  const marks = (el: HTMLElement) =>
    columns(el).map(
      (button) => button.querySelector<HTMLElement>('[data-mark]')!,
    );
  const text = (el: HTMLElement, testId: string) =>
    el.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim();

  it('draws one button per column', () => {
    expect(columns(setup().el)).toHaveLength(6);
  });

  it('emits the event of the clicked column', () => {
    const { fixture, el } = setup();
    const selected: string[] = [];
    fixture.componentInstance.eventSelected.subscribe((id) =>
      selected.push(id),
    );

    columns(el)[1].click();

    expect(selected).toEqual(['e2']);
  });

  it('marks only the selected column as pressed', () => {
    const pressed = columns(setup(CHRONOLOGY, 'e2').el).map((b) =>
      b.getAttribute('aria-pressed'),
    );

    expect(pressed).toEqual([
      'false',
      'true',
      'false',
      'false',
      'false',
      'false',
    ]);
  });

  it('gives each of the five marks its own data-mark and shape', () => {
    const own = marks(setup().el).slice(1);

    expect(own.map((m) => m.dataset['mark'])).toEqual([
      'FIGURES',
      'NO_PLACE',
      'NO_ANSWER',
      'NOT_SHOWN',
      'DECLINED',
    ]);
    const shapes = own.map((m) =>
      `${m.className} ${m.textContent}`.replace(
        /(bg|text|border)-(primary|accent)/g,
        '',
      ),
    );
    expect(new Set(shapes).size).toBe(5);
  });

  it('sizes each bar against the busiest column and colours it by type', () => {
    const [rehearsal, performance] = marks(setup().el);

    expect(rehearsal.style.height).toBe('50%');
    expect(rehearsal.classList).toContain('bg-primary');
    expect(performance.style.height).toBe('100%');
    expect(performance.classList).toContain('bg-accent');
  });

  it('draws baseline marks without height when nobody held a figure', () => {
    const { el } = setup({
      ...CHRONOLOGY,
      columns: [column('e1', '2026-10-05', { mark: 'NO_ANSWER', figures: 0 })],
    });

    expect(marks(el)[0].style.height).toBe('');
  });

  it('names each column with date, type, outcome, figures and debut', () => {
    const names = columns(setup().el).map((b) => b.getAttribute('aria-label'));

    expect(names[0]).toBe('05/10/2026 · Assaig · ha vingut · 2 figures');
    expect(names[1]).toBe(
      '12/10/2026 · Actuació · ha vingut · 4 figures · estrena',
    );
    expect(names[4]).toBe(
      '02/11/2026 · Assaig · va dir «Vaig» i no va vindre · 0 figures',
    );
  });

  it('writes a single figure in singular', () => {
    const { el } = setup({
      ...CHRONOLOGY,
      columns: [column('e1', '2026-10-05')],
    });

    expect(columns(el)[0].getAttribute('aria-label')).toBe(
      '05/10/2026 · Assaig · ha vingut · 1 figura',
    );
  });

  it('puts a star only above debuts', () => {
    const stars = columns(setup().el).map((b) => b.textContent!.includes('★'));

    expect(stars).toEqual([false, true, false, false, false, false]);
  });

  it('explains every mark in the legend', () => {
    const legend = text(setup().el, 'chronology-legend');

    for (const entry of [
      'sense lloc a tronc ni pinya',
      'no ha vingut ni ha respost',
      'va dir «Vaig» i no va vindre',
      'va avisar que no venia',
      'estrena',
    ]) {
      expect(legend).toContain(entry);
    }
  });

  it('writes the totals line', () => {
    expect(text(setup().el, 'chronology-totals')).toBe(
      'Assajos 30/36 · Actuacions 5/6 · 83%',
    );
  });

  it('says there are no events and keeps the totals with a dash', () => {
    const { el } = setup(EMPTY);

    expect(columns(el)).toHaveLength(0);
    expect(text(el, 'chronology-empty')).toBe(
      'No hi ha events en este període.',
    );
    expect(text(el, 'chronology-totals')).toBe(
      'Assajos 0/0 · Actuacions 0/0 · —',
    );
  });

  describe('horizontal scroll', () => {
    beforeEach(() => {
      vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(900);
    });
    afterEach(() => vi.restoreAllMocks());

    const scroller = (el: HTMLElement) =>
      el.querySelector<HTMLElement>('[data-testid="chronology-scroll"]')!;

    it('starts at the newest events, also when the chronology changes', () => {
      const { fixture, el } = setup();
      expect(scroller(el).scrollLeft).toBe(900);

      scroller(el).scrollLeft = 0;
      fixture.componentRef.setInput('chronology', { ...CHRONOLOGY });
      fixture.detectChanges();
      expect(scroller(el).scrollLeft).toBe(900);
    });

    it('stays where it is when an event is selected', () => {
      const { fixture, el } = setup();
      scroller(el).scrollLeft = 120;

      fixture.componentRef.setInput('selectedEventId', 'e1');
      fixture.detectChanges();

      expect(scroller(el).scrollLeft).toBe(120);
    });
  });
});
