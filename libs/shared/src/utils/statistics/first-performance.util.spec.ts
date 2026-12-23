import { AttendanceStatus } from '../../enums/attendance-status.enum';
import { EventType } from '../../enums/event-type.enum';
import { FigureMode } from '../../enums/figure-mode.enum';
import { FigureZone } from '../../enums/figure-zone.enum';
import type { StatisticsFact } from '../../interfaces/statistics/statistics-fact.interface';
import { findFirstPerformances } from './first-performance.util';

function fact(over: Partial<StatisticsFact> = {}): StatisticsFact {
  return {
    personId: 'p1',
    eventId: 'e1',
    eventType: EventType.ASSAIG,
    eventDate: '2026-09-01',
    segmentId: 's1',
    instanceId: 'i1',
    templateId: 't1',
    templateName: 'Pilar',
    zone: FigureZone.TRONC,
    positionType: 'segona',
    z: 1,
    isAdHoc: false,
    figureMode: FigureMode.COMPLETA,
    attendanceStatus: AttendanceStatus.ASSISTIT,
    ...over,
  };
}

describe('findFirstPerformances', () => {
  it('returns the first actuacio with the count of earlier rehearsals in the same position', () => {
    const facts = [
      fact({ eventId: 'r1', eventDate: '2026-09-01', instanceId: 'a' }),
      fact({ eventId: 'r2', eventDate: '2026-09-08', instanceId: 'b' }),
      fact({ eventId: 'r3', eventDate: '2026-09-15', instanceId: 'c' }),
      fact({ eventId: 'a1', eventType: EventType.ACTUACIO, eventDate: '2026-09-22', instanceId: 'd' }),
      fact({ eventId: 'a2', eventType: EventType.ACTUACIO, eventDate: '2026-10-06', instanceId: 'e' }),
    ];
    const firsts = findFirstPerformances(facts);
    expect(firsts).toHaveLength(1);
    expect(firsts[0]).toMatchObject({
      personId: 'p1',
      templateId: 't1',
      templateName: 'Pilar',
      positionKey: 't1:TRONC:segona:1',
      label: 'Segona (pis 1)',
      eventId: 'a1',
      eventDate: '2026-09-22',
      previousRehearsals: 3,
    });
  });

  it('ignores non-attended, direction and template-less facts', () => {
    const act = { eventType: EventType.ACTUACIO, eventId: 'a1', eventDate: '2026-09-22' };
    expect(findFirstPerformances([fact({ ...act, attendanceStatus: AttendanceStatus.ANIRE })])).toEqual([]);
    expect(findFirstPerformances([fact({ ...act, zone: FigureZone.DIRECTION })])).toEqual([]);
    expect(findFirstPerformances([fact({ ...act, templateId: null })])).toEqual([]);
  });

  it('keeps the earlier-season date so callers can filter by range', () => {
    const facts = [
      fact({ eventId: 'old', eventType: EventType.ACTUACIO, eventDate: '2025-10-01', instanceId: 'a' }),
      fact({ eventId: 'new', eventType: EventType.ACTUACIO, eventDate: '2026-10-01', instanceId: 'b' }),
    ];
    const firsts = findFirstPerformances(facts);
    expect(firsts).toHaveLength(1);
    expect(firsts[0].eventId).toBe('old');
    expect(firsts[0].eventDate).toBe('2025-10-01');
  });

  it('yields one entry per person and position', () => {
    const facts = [
      fact({ personId: 'p1', eventType: EventType.ACTUACIO, eventId: 'a1', eventDate: '2026-09-22' }),
      fact({ personId: 'p2', eventType: EventType.ACTUACIO, eventId: 'a1', eventDate: '2026-09-22', instanceId: 'x' }),
      fact({ personId: 'p1', eventType: EventType.ACTUACIO, eventId: 'a1', eventDate: '2026-09-22', positionType: 'primera', instanceId: 'y' }),
    ];
    expect(findFirstPerformances(facts)).toHaveLength(3);
  });

  it('treats an untyped base and an untyped pinya as two debuts', () => {
    const act = { eventType: EventType.ACTUACIO, positionType: null, z: 0 };
    expect(
      findFirstPerformances([
        fact({ ...act, zone: FigureZone.BASE }),
        fact({ ...act, zone: FigureZone.PINYA, instanceId: 'x' }),
      ])
        .map((f) => f.label)
        .sort(),
    ).toEqual(['Base', 'Pinya']);
  });

  it('counts one base debut whatever the position type of the node', () => {
    const act = { eventType: EventType.ACTUACIO, zone: FigureZone.BASE, z: 0 };
    const firsts = findFirstPerformances([
      fact({ ...act, positionType: null }),
      fact({ ...act, positionType: 'base', instanceId: 'x' }),
    ]);
    expect(firsts.map((f) => [f.positionKey, f.label])).toEqual([['t1:TRONC::0', 'Base']]);
  });

  it('counts one debut per floor for the same tronc type', () => {
    const act = { eventType: EventType.ACTUACIO };
    const firsts = findFirstPerformances([fact({ ...act, z: 1 }), fact({ ...act, z: 2, instanceId: 'x' })]);
    expect(firsts.map((f) => f.label).sort()).toEqual(['Segona (pis 1)', 'Segona (pis 2)']);
  });

  it('counts distinct rehearsals and ignores those on or after the actuacio date', () => {
    const facts = [
      fact({ eventId: 'r1', eventDate: '2026-09-01', instanceId: 'a' }),
      fact({ eventId: 'r1', eventDate: '2026-09-01', instanceId: 'b' }),
      fact({ eventId: 'r2', eventDate: '2026-09-22', instanceId: 'c' }),
      fact({ eventId: 'r3', eventDate: '2026-09-29', instanceId: 'd' }),
      fact({ eventId: 'a1', eventType: EventType.ACTUACIO, eventDate: '2026-09-22', instanceId: 'e' }),
    ];
    expect(findFirstPerformances(facts)[0].previousRehearsals).toBe(1);
  });

  it('never counts a decoration, neither as a debut nor as a rehearsal of a pinya position', () => {
    const decoration = { zone: FigureZone.DECORATION, z: 0 };
    const act = { eventType: EventType.ACTUACIO, eventId: 'a1', eventDate: '2026-09-22' };
    expect(findFirstPerformances([fact({ ...act, ...decoration })])).toEqual([]);
    const firsts = findFirstPerformances([
      fact({ ...decoration, eventId: 'r1' }),
      fact({ ...act, zone: FigureZone.PINYA, z: 0, instanceId: 'x' }),
    ]);
    expect(firsts.map((f) => f.previousRehearsals)).toEqual([0]);
  });
});
