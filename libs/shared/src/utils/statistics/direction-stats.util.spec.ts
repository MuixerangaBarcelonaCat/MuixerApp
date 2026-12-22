import { AttendanceStatus } from '../../enums/attendance-status.enum';
import { EventType } from '../../enums/event-type.enum';
import { FigureMode } from '../../enums/figure-mode.enum';
import { FigureZone } from '../../enums/figure-zone.enum';
import type { StatisticsFact } from '../../interfaces/statistics/statistics-fact.interface';
import { DIRECTION_NODE_PRESETS } from '../../constants/node-preset.constants';
import {
  buildDirectionStatistics,
  directionKindOf,
} from './direction-stats.util';

function dir(over: Partial<StatisticsFact> = {}): StatisticsFact {
  return {
    personId: 'p1',
    eventId: 'e1',
    eventType: EventType.ASSAIG,
    eventDate: '2026-10-01',
    segmentId: 's1',
    instanceId: 'i1',
    templateId: 't1',
    templateName: '3d8',
    zone: FigureZone.DIRECTION,
    positionType: 'direccio-tronc',
    z: 0,
    isAdHoc: false,
    figureMode: FigureMode.COMPLETA,
    attendanceStatus: AttendanceStatus.ASSISTIT,
    ...over,
  };
}

const people = new Map([
  ['p1', { alias: 'Pere', isActive: true }],
  ['p2', { alias: 'Marta', isActive: true }],
  ['p3', { alias: 'Vell', isActive: false }],
  ['k1', { alias: 'Júlia', isActive: true }],
]);

describe('buildDirectionStatistics', () => {
  it('returns one entry per instance and kind, so three Pinets are three entries', () => {
    const facts = ['i1', 'i2', 'i3'].map((instanceId) => dir({ instanceId }));
    expect(
      buildDirectionStatistics(facts, [], people).entries.map((e) => e.instanceId),
    ).toEqual(['i1', 'i2', 'i3']);
  });

  it('carries the event, the template and the kind', () => {
    const [entry] = buildDirectionStatistics([dir()], [], people).entries;
    expect(entry).toEqual({
      eventId: 'e1',
      date: '2026-10-01',
      type: EventType.ASSAIG,
      instanceId: 'i1',
      templateId: 't1',
      templateName: '3d8',
      kind: 'TRONC',
      directorIds: ['p1'],
      childIds: [],
    });
  });

  it('groups both directors of an instance and dedupes a repeated assignment', () => {
    const [entry] = buildDirectionStatistics(
      [dir(), dir(), dir({ personId: 'p2' })],
      [],
      people,
    ).entries;
    expect(entry.directorIds).toEqual(['p1', 'p2']);
  });

  it('gives the children to the xicalla entry only', () => {
    const stats = buildDirectionStatistics(
      [dir({ positionType: 'direccio-xicalla' }), dir()],
      [{ instanceId: 'i1', personId: 'k1' }],
      people,
    );
    expect(stats.entries.map((e) => [e.kind, e.childIds])).toEqual([
      ['XICALLA', ['k1']],
      ['TRONC', []],
    ]);
  });

  it('lists every director and child once, by alias, with their state', () => {
    const stats = buildDirectionStatistics(
      [
        dir({ positionType: 'direccio-xicalla', personId: 'p3' }),
        dir({ positionType: 'direccio-xicalla', personId: 'p3', instanceId: 'i2' }),
      ],
      [{ instanceId: 'i1', personId: 'k1' }],
      people,
    );
    expect(stats.persons).toEqual([
      { personId: 'k1', alias: 'Júlia', isActive: true },
      { personId: 'p3', alias: 'Vell', isActive: false },
    ]);
  });

  it('falls back to the person id when the person is unknown', () => {
    const stats = buildDirectionStatistics([dir({ personId: 'ghost' })], [], people);
    expect(stats.persons).toEqual([
      { personId: 'ghost', alias: 'ghost', isActive: true },
    ]);
  });

  it('non-direction and non-attended facts are ignored', () => {
    const stats = buildDirectionStatistics(
      [
        dir({ zone: FigureZone.PINYA, positionType: 'vent' }),
        dir({ zone: FigureZone.TRONC, positionType: 'direccio-tronc' }),
        dir({ positionType: 'direccio-altre' }),
        dir({ positionType: null }),
        dir({ templateId: null, templateName: null }),
        dir({ attendanceStatus: AttendanceStatus.PENDENT }),
        dir({ attendanceStatus: AttendanceStatus.ANIRE }),
        dir({ attendanceStatus: AttendanceStatus.NO_VAIG }),
      ],
      [],
      people,
    );
    expect(stats).toEqual({ persons: [], entries: [] });
  });
});

describe('directionKindOf', () => {
  // A direction preset the tab cannot classify would be silently left out of «Direccions».
  it.each(DIRECTION_NODE_PRESETS.map((p) => p.positionType))(
    'classifies the %s preset',
    (positionType) => {
      expect(directionKindOf(positionType)).not.toBeNull();
    },
  );

  it('ignores free-text and inherited keys', () => {
    expect(directionKindOf('direccio-mans')).toBeNull();
    expect(directionKindOf('constructor')).toBeNull();
    expect(directionKindOf(null)).toBeNull();
  });
});
