import { areaForZone } from '../../constants/assignment-area.constants';
import { AssignmentArea } from '../../enums/assignment-area.enum';
import { EventType } from '../../enums/event-type.enum';
import { FigureZone } from '../../enums/figure-zone.enum';
import type {
  PersonEventRecord,
  PersonPlace,
} from '../../interfaces/statistics/statistics-responses.interface';

/** What a chronology column shows: figures held, attended without a place, or why they were not there. */
export type ChronologyMark = 'FIGURES' | 'NO_PLACE' | 'NO_ANSWER' | 'NOT_SHOWN' | 'DECLINED';

export interface ChronologyColumn {
  eventId: string;
  /** 'YYYY-MM-DD' */
  date: string;
  type: EventType;
  mark: ChronologyMark;
  /** Distinct figure instances with a tronc or pinya place. */
  figures: number;
  debut: boolean;
}

export interface AttendedHeld {
  attended: number;
  held: number;
}

export interface PersonChronology {
  columns: ChronologyColumn[];
  rehearsals: AttendedHeld;
  performances: AttendedHeld;
  /** Attended ÷ held of both types, 0–100 rounded; null with nothing held. */
  percent: number | null;
}

/** One figure instance in which the person held the row's position. */
export interface ProgressionMarker {
  eventId: string;
  /** 'YYYY-MM-DD' */
  date: string;
  type: EventType;
  segmentId: string;
  instanceId: string;
  debut: boolean;
}

export interface ProgressionRow {
  positionKey: string;
  zone: FigureZone;
  positionType: string | null;
  label: string;
  total: number;
  /** One list per column key, markers in the order of the events. */
  cells: ProgressionMarker[][];
}

export interface ProgressionFigure {
  templateId: string;
  templateName: string;
  /** Distinct instances of the figure: two positions in one instance count once. */
  total: number;
  rows: ProgressionRow[];
}

/** Times a position was held, across figures; tronc (base included) and pinya are never merged. */
export interface ProgressionSummaryItem {
  label: string;
  zone: FigureZone;
  positionType: string | null;
  total: number;
}

/** One column per event, in the order given (the caller filters by season and type). */
export function buildPersonChronology(events: PersonEventRecord[]): PersonChronology {
  const rehearsals: AttendedHeld = { attended: 0, held: 0 };
  const performances: AttendedHeld = { attended: 0, held: 0 };
  const columns = events.map((event): ChronologyColumn => {
    const totals = event.type === EventType.ACTUACIO ? performances : rehearsals;
    totals.held += 1;
    if (event.outcome === 'ATTENDED') totals.attended += 1;
    const figures = new Set(event.places.map((p) => p.instanceId)).size;
    return {
      eventId: event.eventId,
      date: event.date,
      type: event.type,
      mark: event.outcome === 'ATTENDED' ? (figures > 0 ? 'FIGURES' : 'NO_PLACE') : event.outcome,
      figures,
      debut: event.places.some((p) => p.debut),
    };
  });
  const held = rehearsals.held + performances.held;
  const attended = rehearsals.attended + performances.attended;
  return {
    columns,
    rehearsals,
    performances,
    percent: held > 0 ? Math.round((attended / held) * 100) : null,
  };
}

/** Area of a place if it is shown under `area`; directions and decorations never are. */
function shownArea(place: PersonPlace, area: AssignmentArea | 'ALL'): AssignmentArea | null {
  const own = areaForZone(place.zone);
  if (own !== AssignmentArea.TRONC && own !== AssignmentArea.PINYA) return null;
  return area === 'ALL' || area === own ? own : null;
}

interface RowDraft {
  row: ProgressionRow;
  area: AssignmentArea;
  /** Tronc floor, base being 0. */
  floor: number;
}

interface FigureDraft {
  templateId: string;
  templateName: string;
  instances: Set<string>;
  rows: Map<string, RowDraft>;
}

/** Pinya by label, then tronc from the base up. */
function compareRows(a: RowDraft, b: RowDraft): number {
  const byLabel = a.row.label.localeCompare(b.row.label, 'ca');
  if (a.area !== b.area) return a.area === AssignmentArea.PINYA ? -1 : 1;
  return a.area === AssignmentArea.TRONC ? a.floor - b.floor || byLabel : byLabel;
}

/**
 * Figure × position × column grid of a person's places, plus the most held positions across
 * figures. A place whose `columnOf` key is not in `columnKeys` is left out altogether.
 */
export function buildProgression(
  events: PersonEventRecord[],
  columnKeys: string[],
  columnOf: (date: string) => string,
  area: AssignmentArea | 'ALL',
): { figures: ProgressionFigure[]; summary: ProgressionSummaryItem[] } {
  const figures = new Map<string, FigureDraft>();
  const summary = new Map<string, ProgressionSummaryItem>();
  for (const event of events) {
    const column = columnKeys.indexOf(columnOf(event.date));
    if (column < 0) continue;
    for (const place of event.places) {
      const placeArea = shownArea(place, area);
      if (!placeArea) continue;

      let figure = figures.get(place.templateId);
      if (!figure) {
        figure = {
          templateId: place.templateId,
          templateName: place.templateName,
          instances: new Set(),
          rows: new Map(),
        };
        figures.set(place.templateId, figure);
      }
      figure.instances.add(place.instanceId);

      let draft = figure.rows.get(place.positionKey);
      if (!draft) {
        draft = {
          area: placeArea,
          floor: place.zone === FigureZone.BASE ? 0 : place.z,
          row: {
            positionKey: place.positionKey,
            zone: place.zone,
            positionType: place.positionType,
            label: place.label,
            total: 0,
            cells: columnKeys.map(() => []),
          },
        };
        figure.rows.set(place.positionKey, draft);
      }
      draft.row.total += 1;
      draft.row.cells[column].push({
        eventId: event.eventId,
        date: event.date,
        type: event.type,
        segmentId: place.segmentId,
        instanceId: place.instanceId,
        debut: place.debut,
      });

      const summaryKey = `${placeArea}:${place.label}`;
      const item = summary.get(summaryKey);
      if (item) item.total += 1;
      else {
        summary.set(summaryKey, {
          label: place.label,
          zone: place.zone,
          positionType: place.positionType,
          total: 1,
        });
      }
    }
  }
  return {
    figures: [...figures.values()]
      .map(({ templateId, templateName, instances, rows }) => ({
        templateId,
        templateName,
        total: instances.size,
        rows: [...rows.values()].sort(compareRows).map((draft) => draft.row),
      }))
      .sort((a, b) => b.total - a.total || a.templateName.localeCompare(b.templateName, 'ca')),
    summary: [...summary.values()].sort(
      (a, b) => b.total - a.total || a.label.localeCompare(b.label, 'ca'),
    ),
  };
}
