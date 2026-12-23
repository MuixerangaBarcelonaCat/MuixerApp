import { AssignmentArea } from '../../enums/assignment-area.enum';
import { EventType } from '../../enums/event-type.enum';
import { FigureZone } from '../../enums/figure-zone.enum';
import type {
  PersonEventRecord,
  PersonPlace,
} from '../../interfaces/statistics/statistics-responses.interface';
import { buildPersonChronology, buildProgression } from './person-progression.util';

function place(over: Partial<PersonPlace> = {}): PersonPlace {
  const merged = {
    templateId: 't1',
    templateName: 'Pilar',
    segmentId: 's1',
    instanceId: 'i1',
    zone: FigureZone.PINYA,
    positionType: 'vent',
    z: 0,
    label: 'Vent',
    debut: false,
    ...over,
  };
  return {
    ...merged,
    positionKey: over.positionKey ?? `${merged.templateId}:${merged.zone}:${merged.label}`,
  };
}

function event(over: Partial<PersonEventRecord> = {}): PersonEventRecord {
  return {
    eventId: 'e1',
    date: '2026-09-01',
    type: EventType.ASSAIG,
    outcome: 'ATTENDED',
    places: [],
    ...over,
  };
}

const month = (date: string) => date.slice(0, 7);
const progression = (events: PersonEventRecord[], area: AssignmentArea | 'ALL' = 'ALL') =>
  buildProgression(events, ['2026-09', '2026-10'], month, area);

describe('buildPersonChronology', () => {
  it('returns an empty chronology with no percent for no events', () => {
    expect(buildPersonChronology([])).toEqual({
      columns: [],
      rehearsals: { attended: 0, held: 0 },
      performances: { attended: 0, held: 0 },
      percent: null,
    });
  });

  it('counts distinct figure instances and carries the debut to the column', () => {
    const { columns } = buildPersonChronology([
      event({ places: [place(), place({ label: 'Lateral', debut: true })] }),
      event({ eventId: 'e2', places: [place(), place({ instanceId: 'i2' })] }),
    ]);
    expect(columns).toEqual([
      { eventId: 'e1', date: '2026-09-01', type: EventType.ASSAIG, mark: 'FIGURES', figures: 1, debut: true },
      { eventId: 'e2', date: '2026-09-01', type: EventType.ASSAIG, mark: 'FIGURES', figures: 2, debut: false },
    ]);
  });

  it('marks attended events without a place as NO_PLACE and keeps the other outcomes', () => {
    const { columns } = buildPersonChronology(
      (['ATTENDED', 'NO_ANSWER', 'NOT_SHOWN', 'DECLINED'] as const).map((outcome) =>
        event({ eventId: outcome, outcome }),
      ),
    );
    expect(columns.map((c) => [c.mark, c.figures])).toEqual([
      ['NO_PLACE', 0],
      ['NO_ANSWER', 0],
      ['NOT_SHOWN', 0],
      ['DECLINED', 0],
    ]);
  });

  it('totals attended over held per type and as one rounded percent', () => {
    const rehearsals = buildPersonChronology([
      event(),
      event({ eventId: 'e2' }),
      event({ eventId: 'e3' }),
      event({ eventId: 'e4', outcome: 'DECLINED' }),
    ]);
    expect(rehearsals.rehearsals).toEqual({ attended: 3, held: 4 });
    expect(rehearsals.performances).toEqual({ attended: 0, held: 0 });
    expect(rehearsals.percent).toBe(75);

    const mixed = buildPersonChronology([
      event(),
      event({ eventId: 'a1', type: EventType.ACTUACIO }),
      event({ eventId: 'a2', type: EventType.ACTUACIO, outcome: 'NOT_SHOWN' }),
    ]);
    expect(mixed.performances).toEqual({ attended: 1, held: 2 });
    expect(mixed.percent).toBe(67);
  });
});

describe('buildProgression', () => {
  it('returns nothing for no events', () => {
    expect(progression([])).toEqual({ figures: [], summary: [] });
  });

  it('gives two places of one instance two rows and counts the figure once', () => {
    const { figures } = progression([event({ places: [place(), place({ label: 'Lateral' })] })]);
    expect(figures).toHaveLength(1);
    expect(figures[0]).toMatchObject({ templateId: 't1', templateName: 'Pilar', total: 1 });
    expect(figures[0].rows.map((r) => [r.label, r.total])).toEqual([
      ['Lateral', 1],
      ['Vent', 1],
    ]);
  });

  it('puts one marker per instance in the column cell, oldest first', () => {
    const { figures } = progression([
      event({ places: [place({ debut: true }), place({ instanceId: 'i2' })] }),
      event({ eventId: 'e2', date: '2026-10-03', type: EventType.ACTUACIO, places: [place({ instanceId: 'i3' })] }),
    ]);
    const [row] = figures[0].rows;
    expect(row).toEqual({
      positionKey: 't1:PINYA:Vent',
      zone: FigureZone.PINYA,
      positionType: 'vent',
      label: 'Vent',
      total: 3,
      cells: [
        [
          { eventId: 'e1', date: '2026-09-01', type: EventType.ASSAIG, segmentId: 's1', instanceId: 'i1', debut: true },
          { eventId: 'e1', date: '2026-09-01', type: EventType.ASSAIG, segmentId: 's1', instanceId: 'i2', debut: false },
        ],
        [
          { eventId: 'e2', date: '2026-10-03', type: EventType.ACTUACIO, segmentId: 's1', instanceId: 'i3', debut: false },
        ],
      ],
    });
    expect(figures[0].total).toBe(3);
  });

  it('places a marker by the key columnOf returns and skips keys without a column', () => {
    const events = [event({ date: '2020-01-01', places: [place()] })];
    const offSeason = buildProgression(events, ['2026-09', '—'], () => '—', 'ALL');
    expect(offSeason.figures[0].rows[0].cells.map((c) => c.length)).toEqual([0, 1]);
    expect(progression(events)).toEqual({ figures: [], summary: [] });
  });

  it('sorts figures by total, then name', () => {
    const at = (templateId: string, templateName: string, instanceId: string) =>
      place({ templateId, templateName, instanceId });
    const { figures } = progression([
      event({ places: [at('c', 'Torre', 'i1'), at('b', 'Morera', 'i2'), at('a', 'Alta', 'i3'), at('c', 'Torre', 'i4')] }),
    ]);
    expect(figures.map((f) => f.templateName)).toEqual(['Torre', 'Alta', 'Morera']);
  });

  it('orders rows pinya by label, then tronc by floor with the base first', () => {
    const { figures } = progression([
      event({
        places: [
          place({ zone: FigureZone.TRONC, positionType: null, z: 2, label: 'Alta (pis 2)' }),
          place({ zone: FigureZone.TRONC, positionType: null, z: 1, label: 'Segona (pis 1)' }),
          place({ zone: FigureZone.BASE, positionType: null, label: 'Base' }),
          place({ label: 'Vent' }),
          place({ label: 'Lateral' }),
        ],
      }),
    ]);
    expect(figures[0].rows.map((r) => r.label)).toEqual([
      'Lateral',
      'Vent',
      'Base',
      'Segona (pis 1)',
      'Alta (pis 2)',
    ]);
  });

  it('sums the summary by label and area across figures, most held first', () => {
    const { summary } = progression([
      event({
        places: [
          place({ zone: FigureZone.BASE, positionType: null, label: 'Base', instanceId: 'i1' }),
          place({ instanceId: 'i2' }),
          place({ templateId: 't2', instanceId: 'i3' }),
          place({ positionType: 'base', label: 'Base', instanceId: 'i4' }),
        ],
      }),
    ]);
    expect(summary).toEqual([
      { label: 'Vent', zone: FigureZone.PINYA, positionType: 'vent', total: 2 },
      { label: 'Base', zone: FigureZone.BASE, positionType: null, total: 1 },
      { label: 'Base', zone: FigureZone.PINYA, positionType: 'base', total: 1 },
    ]);
  });

  it('keeps only the asked area, base counting as tronc, and never directions', () => {
    const events = [
      event({
        places: [
          place(),
          place({ zone: FigureZone.TRONC, label: 'Pis 1', z: 1, instanceId: 'i2' }),
          place({ zone: FigureZone.BASE, label: 'Base', instanceId: 'i3' }),
          place({ zone: FigureZone.DIRECTION, label: 'Direcció', instanceId: 'i4' }),
        ],
      }),
    ];
    const labels = (area: AssignmentArea | 'ALL') => {
      const { figures, summary } = progression(events, area);
      return {
        rows: figures.flatMap((f) => f.rows.map((r) => r.label)),
        summary: summary.map((s) => s.label),
        total: figures[0]?.total,
      };
    };
    expect(labels(AssignmentArea.PINYA)).toEqual({ rows: ['Vent'], summary: ['Vent'], total: 1 });
    expect(labels(AssignmentArea.TRONC)).toEqual({
      rows: ['Base', 'Pis 1'],
      summary: ['Base', 'Pis 1'],
      total: 2,
    });
    expect(labels('ALL')).toEqual({
      rows: ['Vent', 'Base', 'Pis 1'],
      summary: ['Base', 'Pis 1', 'Vent'],
      total: 3,
    });
    expect(labels(AssignmentArea.DIRECTION).rows).toEqual([]);
  });
});
