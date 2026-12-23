import { TestBed } from '@angular/core/testing';
import { EventType, RecentOutcomeDot } from '@muixer/shared';
import { AttendanceDotsComponent } from './attendance-dots.component';

const DOTS: RecentOutcomeDot[] = [
  { eventId: 'e1', eventType: EventType.ASSAIG, eventDate: '2026-10-05', outcome: 'ATTENDED' },
  { eventId: 'e2', eventType: EventType.ASSAIG, eventDate: '2026-10-12', outcome: 'DECLINED' },
  { eventId: 'e3', eventType: EventType.ACTUACIO, eventDate: '2026-10-19', outcome: 'MISSED' },
];

describe('AttendanceDotsComponent', () => {
  const setup = (recent: RecentOutcomeDot[]) => {
    const fixture = TestBed.createComponent(AttendanceDotsComponent);
    fixture.componentRef.setInput('recent', recent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };
  const dots = (el: HTMLElement) =>
    Array.from(el.querySelectorAll<HTMLElement>('[data-testid="attendance-dot"]'));

  it('draws one dot per entry', () => {
    expect(dots(setup(DOTS))).toHaveLength(3);
  });

  it('titles each dot with the date, the type and the outcome', () => {
    const [attended, declined, missed] = dots(setup(DOTS));
    expect(attended.getAttribute('title')).toBe('Assaig 05/10/2026: va vindre');
    expect(declined.getAttribute('title')).toContain('va avisar que no venia');
    expect(missed.getAttribute('title')).toBe(
      'Actuació 19/10/2026: no va vindre (sense resposta o havia dit «Vaig»)',
    );
  });

  it('marks performances with an «A» and leaves rehearsals empty', () => {
    const [attended, , missed] = dots(setup(DOTS));
    expect(attended.querySelector('[aria-hidden="true"]')?.textContent).toBe('');
    expect(missed.querySelector('[aria-hidden="true"]')?.textContent).toBe('A');
  });
});
