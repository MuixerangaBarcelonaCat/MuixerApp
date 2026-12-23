import { EventType } from '@muixer/shared';
import { buildTimelinePoints } from './event-timeline.util';

describe('buildTimelinePoints', () => {
  it('orders by date and averages the earlier events of the same type', () => {
    const points = buildTimelinePoints([
      { eventId: 'c', date: '2026-03-01', type: EventType.ASSAIG, value: 6 },
      { eventId: 'a', date: '2026-01-01', type: EventType.ASSAIG, value: 2 },
      { eventId: 'b', date: '2026-02-01', type: EventType.ACTUACIO, value: 9 },
      { eventId: 'd', date: '2026-04-01', type: EventType.ASSAIG, value: 1 },
    ]);
    expect(points.map((p) => p.eventId)).toEqual(['a', 'b', 'c', 'd']);
    expect(points.map((p) => p.average)).toEqual([null, null, 2, 4]);
    expect(points[0].attended).toBe(2);
  });
});
