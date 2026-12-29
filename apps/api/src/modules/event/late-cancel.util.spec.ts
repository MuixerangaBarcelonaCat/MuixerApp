import { eventStartInstant, lateCancelWindow } from './late-cancel.util';

// 10 January: Europe/Madrid is UTC+1.
const at = (startTime: string | null) => ({ date: '2026-01-10', startTime });

describe('eventStartInstant', () => {
  it.each([
    ['20:00', '2026-01-10T19:00:00.000Z'],
    ['9:30', '2026-01-10T08:30:00.000Z'],
    ['20:00:00', '2026-01-10T19:00:00.000Z'],
  ])('reads «%s» as a Europe/Madrid time', (startTime, expected) => {
    expect(eventStartInstant(at(startTime))?.toISOString()).toBe(expected);
  });

  it('takes the end of the day when the event has no start time', () => {
    expect(eventStartInstant(at(null))?.toISOString()).toBe('2026-01-10T22:59:00.000Z');
  });

  it.each(['19h', '19.00', '25:00', '19:75'])('has no instant for «%s»', (startTime) => {
    expect(eventStartInstant(at(startTime))).toBeNull();
  });
});

describe('lateCancelWindow', () => {
  it('spans the six hours before the start', () => {
    expect(lateCancelWindow(at('20:00'))).toEqual({
      from: new Date('2026-01-10T13:00:00Z'),
      to: new Date('2026-01-10T19:00:00Z'),
    });
  });

  it.each([null, '', '19h'])('has no window when the start time is %p', (startTime) => {
    expect(lateCancelWindow(at(startTime))).toBeNull();
  });
});
