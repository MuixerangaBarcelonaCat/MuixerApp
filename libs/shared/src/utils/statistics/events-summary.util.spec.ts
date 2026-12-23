import { EventType } from '../../enums/event-type.enum';
import type { EventListRow } from '../../interfaces/statistics/statistics-responses.interface';
import { buildEventsSummary } from './events-summary.util';

function row(over: Partial<EventListRow> = {}): EventListRow {
  return {
    eventId: 'e',
    eventDate: '2026-11-01',
    eventType: EventType.ASSAIG,
    title: 'Assaig',
    attended: 10,
    typeAverage: null,
    figures: 2,
    ...over,
  };
}

describe('buildEventsSummary', () => {
  it('is empty and null with no events', () => {
    expect(buildEventsSummary([])).toEqual({
      events: 0,
      avgAttended: null,
      avgLast5Rehearsals: null,
      avgFigures: null,
    });
  });

  it('averages attended and figures over every event', () => {
    const rows = [
      row({ eventId: 'a', attended: 10, figures: 1 }),
      row({ eventId: 'b', attended: 12, figures: 2 }),
      row({ eventId: 'c', attended: 14, figures: 3 }),
    ];
    expect(buildEventsSummary(rows)).toMatchObject({ events: 3, avgAttended: 12, avgFigures: 2 });
  });

  it('averages the 5 latest rehearsals and ignores performances', () => {
    const rehearsal = (n: number, attended: number) =>
      row({ eventId: `r${n}`, eventDate: `2026-10-0${n}`, attended });
    const rows = [
      rehearsal(1, 100),
      rehearsal(2, 10),
      rehearsal(3, 20),
      rehearsal(4, 30),
      rehearsal(5, 40),
      rehearsal(6, 50),
      row({ eventId: 'p', eventType: EventType.ACTUACIO, eventDate: '2026-10-09', attended: 500 }),
    ];
    // Any input order: newest first or not.
    expect(buildEventsSummary([...rows].reverse()).avgLast5Rehearsals).toBe(30);
  });

  it('averages the rehearsals there are, and is null with none', () => {
    expect(buildEventsSummary([row({ attended: 8 }), row({ eventId: 'x', attended: 12 })]).avgLast5Rehearsals).toBe(10);
    expect(buildEventsSummary([row({ eventType: EventType.ACTUACIO })]).avgLast5Rehearsals).toBeNull();
  });
});
