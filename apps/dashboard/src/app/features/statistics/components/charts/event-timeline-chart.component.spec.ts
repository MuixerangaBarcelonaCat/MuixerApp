import { TestBed } from '@angular/core/testing';
import { EventType } from '@muixer/shared';
import {
  EventTimelineChartComponent,
  EventTimelinePoint,
} from './event-timeline-chart.component';

const POINTS: EventTimelinePoint[] = [
  {
    eventId: 'e1',
    date: '2026-10-05',
    type: EventType.ASSAIG,
    attended: 20,
    average: null,
    figures: 3,
  },
  {
    eventId: 'e2',
    date: '2026-10-12',
    type: EventType.ASSAIG,
    attended: 30,
    average: 25,
    figures: 5,
  },
  {
    eventId: 'e3',
    date: '2026-10-19',
    type: EventType.ACTUACIO,
    attended: 40,
    average: 30,
    figures: 7,
  },
];

describe('EventTimelineChartComponent', () => {
  const setup = (points = POINTS) => {
    const fixture = TestBed.createComponent(EventTimelineChartComponent);
    fixture.componentRef.setInput('points', points);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };
  const bars = (el: HTMLElement) =>
    Array.from(
      el.querySelectorAll<HTMLElement>('[data-testid="timeline-bar"]'),
    );

  it('draws one bar per event', () => {
    expect(bars(setup())).toHaveLength(3);
  });

  it('shows date, attended, average and figures in the tooltip', () => {
    const tip = bars(setup())[1].getAttribute('title') ?? '';
    expect(tip).toContain('12/10/2026');
    expect(tip).toContain('30');
    expect(tip).toContain('25');
    expect(tip).toContain('5');
    expect(tip).toMatch(/assistents/i);
    expect(tip).toMatch(/mitjana/i);
    expect(tip).toMatch(/figures/i);
  });

  it('says there is no average yet when it is null', () => {
    const tip = bars(setup())[0].getAttribute('title') ?? '';
    expect(tip).toContain('sense mitjana');
  });

  it('draws one average line per event type, never joining the two types', () => {
    const el = setup([
      {
        eventId: 'a1',
        date: '2026-10-01',
        type: EventType.ASSAIG,
        attended: 70,
        average: null,
      },
      {
        eventId: 'a2',
        date: '2026-10-08',
        type: EventType.ASSAIG,
        attended: 72,
        average: 70,
      },
      {
        eventId: 'p1',
        date: '2026-10-10',
        type: EventType.ACTUACIO,
        attended: 100,
        average: null,
      },
      {
        eventId: 'a3',
        date: '2026-10-15',
        type: EventType.ASSAIG,
        attended: 68,
        average: 71,
      },
      {
        eventId: 'p2',
        date: '2026-10-17',
        type: EventType.ACTUACIO,
        attended: 90,
        average: 100,
      },
      {
        eventId: 'p3',
        date: '2026-10-24',
        type: EventType.ACTUACIO,
        attended: 95,
        average: 95,
      },
    ]);
    const lines = Array.from(
      el.querySelectorAll('polyline[data-testid="timeline-line"]'),
    );
    expect(lines.map((l) => l.getAttribute('data-type'))).toEqual([
      EventType.ASSAIG,
      EventType.ACTUACIO,
    ]);
    expect(
      lines.map((l) => l.getAttribute('points')?.trim().split(' ').length),
    ).toEqual([2, 2]);
    expect(el.querySelectorAll('[data-testid="timeline-dot"]')).toHaveLength(4);
  });

  it('draws the lines in a tone that contrasts with the bars, the actuació one dashed', () => {
    const el = setup([
      {
        eventId: 'a1',
        date: '2026-10-01',
        type: EventType.ASSAIG,
        attended: 70,
        average: 70,
      },
      {
        eventId: 'a2',
        date: '2026-10-08',
        type: EventType.ASSAIG,
        attended: 72,
        average: 71,
      },
      {
        eventId: 'p1',
        date: '2026-10-10',
        type: EventType.ACTUACIO,
        attended: 100,
        average: 100,
      },
      {
        eventId: 'p2',
        date: '2026-10-17',
        type: EventType.ACTUACIO,
        attended: 90,
        average: 95,
      },
    ]);
    const [assaig, actuacio] = Array.from(
      el.querySelectorAll('polyline[data-testid="timeline-line"]'),
    );
    for (const line of [assaig, actuacio]) {
      expect(line.getAttribute('class')).toContain('stroke-base-content');
      expect(line.getAttribute('class')).not.toMatch(/stroke-(primary|accent)/);
    }
    expect(assaig.getAttribute('stroke-dasharray')).toBeNull();
    expect(actuacio.getAttribute('stroke-dasharray')).toBeTruthy();
    for (const dot of Array.from(
      el.querySelectorAll('[data-testid="timeline-dot"]'),
    )) {
      expect(dot.getAttribute('class')).not.toMatch(/bg-(primary|accent)/);
    }
  });

  it('draws no line for a type with a single average, only its dot', () => {
    const el = setup();
    expect(
      el.querySelectorAll('polyline[data-testid="timeline-line"]'),
    ).toHaveLength(0);
    expect(el.querySelectorAll('[data-testid="timeline-dot"]')).toHaveLength(2);
  });

  it('scales bars to the tallest one', () => {
    const [a, , c] = bars(setup());
    expect(c.querySelector('[data-bar]')?.getAttribute('style')).toContain(
      '100%',
    );
    expect(a.querySelector('[data-bar]')?.getAttribute('style')).toContain(
      '50%',
    );
  });

  it('renders nothing but an empty state without points', () => {
    expect(bars(setup([]))).toHaveLength(0);
  });

  it('leaves figures out of the tooltip when unknown', () => {
    const tip =
      bars(
        setup([
          {
            eventId: 'x',
            date: '2026-10-05',
            type: EventType.ASSAIG,
            attended: 9,
            average: null,
          },
        ]),
      )[0].getAttribute('title') ?? '';
    expect(tip).not.toMatch(/figures/i);
  });

  it('thins the date labels when there are many events', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({
      eventId: `e${i}`,
      date: `2026-10-${String(i + 1).padStart(2, '0')}`,
      type: EventType.ASSAIG,
      attended: 10,
      average: null,
    }));
    const el = setup(many);
    const labels = Array.from(el.querySelectorAll('span.text-center')).filter(
      (l) => l.textContent?.trim(),
    );
    expect(labels.length).toBeLessThan(30);
    expect(labels.length).toBeGreaterThan(5);
  });

  it('names the average with the given label and makes columns focusable', () => {
    const fixture = TestBed.createComponent(EventTimelineChartComponent);
    fixture.componentRef.setInput('points', [
      {
        eventId: 'x',
        date: '2026-10-05',
        type: EventType.ASSAIG,
        attended: 9,
        average: 7,
      },
    ]);
    fixture.componentRef.setInput(
      'averageLabel',
      'Mitjana acumulada del període',
    );
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const bar = el.querySelector('[data-testid="timeline-bar"]') as HTMLElement;
    expect(bar.getAttribute('title')).toContain(
      'Mitjana acumulada del període: 7',
    );
    expect(bar.getAttribute('tabindex')).toBe('0');
    expect(el.textContent).toContain('Mitjana acumulada del període');
  });
});
