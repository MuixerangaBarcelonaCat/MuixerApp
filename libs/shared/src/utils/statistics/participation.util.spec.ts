import { AssignmentArea } from '../../enums/assignment-area.enum';
import { AttendanceStatus } from '../../enums/attendance-status.enum';
import { EventType } from '../../enums/event-type.enum';
import { FigureMode } from '../../enums/figure-mode.enum';
import { FigureZone } from '../../enums/figure-zone.enum';
import type { StatisticsFact } from '../../interfaces/statistics/statistics-fact.interface';
import {
  filterByArea,
  positionDisplayLabel,
  positionKeyOf,
} from './participation.util';

function fact(over: Partial<StatisticsFact> = {}): StatisticsFact {
  return {
    personId: 'p1',
    eventId: 'e1',
    eventType: EventType.ACTUACIO,
    eventDate: '2026-10-01',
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

describe('positionDisplayLabel', () => {
  it.each([
    [FigureZone.TRONC, 'segona', 1, 'Segona (pis 1)'],
    [FigureZone.TRONC, null, 2, 'Pis 2'],
    [FigureZone.BASE, null, 0, 'Base'],
    [FigureZone.BASE, 'base', 0, 'Base'],
    [FigureZone.PINYA, 'vent', 0, 'Vent'],
    [FigureZone.PINYA, null, 0, 'Pinya'],
  ])('%s %s z=%s → %s', (zone, positionType, z, label) => {
    expect(positionDisplayLabel({ zone, positionType, z })).toBe(label);
  });
});

describe('positionKeyOf', () => {
  const base = { templateId: 't1', positionType: null, z: 0 };

  it('tells tronc positions apart by type and floor', () => {
    expect(
      positionKeyOf({
        ...base,
        zone: FigureZone.TRONC,
        positionType: 'segona',
        z: 2,
      }),
    ).toBe('t1:TRONC:segona:2');
  });

  it('keeps an untyped base and an untyped pinya apart', () => {
    expect(positionKeyOf({ ...base, zone: FigureZone.BASE })).toBe(
      't1:TRONC::0',
    );
    expect(positionKeyOf({ ...base, zone: FigureZone.PINYA })).toBe(
      't1:PINYA::0',
    );
  });

  it('ignores the position type of a base', () => {
    expect(
      positionKeyOf({ ...base, zone: FigureZone.BASE, positionType: 'base' }),
    ).toBe('t1:TRONC::0');
  });

  it('ignores the floor of a pinya position', () => {
    expect(
      positionKeyOf({
        ...base,
        zone: FigureZone.PINYA,
        positionType: 'vent',
        z: 3,
      }),
    ).toBe('t1:PINYA:vent:0');
  });
});

describe('filterByArea', () => {
  const facts = [
    fact({ zone: FigureZone.TRONC }),
    fact({ zone: FigureZone.BASE }),
    fact({ zone: FigureZone.PINYA }),
    fact({ zone: FigureZone.DIRECTION }),
    fact({ zone: FigureZone.DECORATION }),
  ];
  const zones = (fs: StatisticsFact[]) => fs.map((f) => f.zone);

  it('TRONC keeps TRONC and BASE', () => {
    expect(zones(filterByArea(facts, AssignmentArea.TRONC))).toEqual([
      FigureZone.TRONC,
      FigureZone.BASE,
    ]);
  });
  it('PINYA keeps only PINYA', () => {
    expect(zones(filterByArea(facts, AssignmentArea.PINYA))).toEqual([
      FigureZone.PINYA,
    ]);
  });
  it('DIRECTION keeps only DIRECTION', () => {
    expect(zones(filterByArea(facts, AssignmentArea.DIRECTION))).toEqual([
      FigureZone.DIRECTION,
    ]);
  });
  it('no area keeps TRONC, BASE and PINYA only', () => {
    expect(zones(filterByArea(facts))).toEqual([
      FigureZone.TRONC,
      FigureZone.BASE,
      FigureZone.PINYA,
    ]);
  });
});
