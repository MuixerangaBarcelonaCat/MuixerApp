import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EventType } from '@muixer/shared';
import {
  FigureLineChartComponent,
  FigureLinePoint,
} from './figure-line-chart.component';

const POINTS: FigureLinePoint[] = [
  { eventId: 'e1', date: '2026-01-10', type: EventType.ASSAIG, times: 1 },
  { eventId: 'e2', date: '2026-02-10', type: EventType.ACTUACIO, times: 2 },
  { eventId: 'e3', date: '2026-03-10', type: EventType.ASSAIG, times: 1 },
];

describe('FigureLineChartComponent', () => {
  let fixture: ComponentFixture<FigureLineChartComponent>;
  const buttons = () =>
    Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        '[data-testid="figure-point"]',
      ),
    );

  beforeEach(() => {
    fixture = TestBed.createComponent(FigureLineChartComponent);
    fixture.componentRef.setInput('points', POINTS);
    fixture.componentRef.setInput('selectedEventId', 'e2');
    fixture.detectChanges();
  });

  it('draws one clickable point per event, told apart by type', () => {
    expect(buttons().map((b) => b.dataset['type'])).toEqual([
      EventType.ASSAIG,
      EventType.ACTUACIO,
      EventType.ASSAIG,
    ]);
    expect(buttons()[1].getAttribute('aria-label')).toBe(
      'Actuació 10/02/2026: 2 vegades',
    );
    expect(buttons()[0].getAttribute('aria-label')).toContain('1 vegada');
  });

  it('marks the selected point and emits the clicked event', () => {
    expect(buttons().map((b) => b.getAttribute('aria-pressed'))).toEqual([
      'false',
      'true',
      'false',
    ]);
    const selected: string[] = [];
    fixture.componentInstance.pointSelect.subscribe((id) => selected.push(id));
    buttons()[2].click();
    expect(selected).toEqual(['e3']);
  });

  it('joins the points with a line', () => {
    const line = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="figure-line"]',
    )!;
    expect(line.getAttribute('points')?.split(' ')).toHaveLength(3);
  });
});
