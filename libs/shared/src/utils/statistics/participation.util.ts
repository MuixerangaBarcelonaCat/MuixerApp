import { areaForZone } from '../../constants/assignment-area.constants';
import { AssignmentArea } from '../../enums/assignment-area.enum';
import { FigureZone } from '../../enums/figure-zone.enum';
import type { StatisticsFact } from '../../interfaces/statistics/statistics-fact.interface';

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/**
 * What the UI shows for a position after the template name: «Segona (pis 1)» on the tronc
 * (floor = `z`, as in the Figures tab), «Pis 2» for an untyped tronc node, «Base», «Vent».
 */
export function positionDisplayLabel(
  fact: Pick<StatisticsFact, 'zone' | 'positionType' | 'z'>,
): string {
  if (fact.zone === FigureZone.BASE) return 'Base';
  if (fact.zone === FigureZone.TRONC) {
    return fact.positionType
      ? `${capitalize(fact.positionType)} (pis ${fact.z})`
      : `Pis ${fact.z}`;
  }
  return fact.positionType ? capitalize(fact.positionType) : 'Pinya';
}

/**
 * Stable identity of a position within a template: area, type and, on the tronc, floor.
 * A base is always the same position, as its label is always «Base».
 */
export function positionKeyOf(
  fact: Pick<StatisticsFact, 'templateId' | 'zone' | 'positionType' | 'z'>,
): string {
  if (fact.zone === FigureZone.BASE) return `${fact.templateId}:TRONC::0`;
  const onTronc = fact.zone === FigureZone.TRONC;
  return `${fact.templateId}:${onTronc ? 'TRONC' : 'PINYA'}:${fact.positionType ?? ''}:${onTronc ? fact.z : 0}`;
}

/**
 * Keeps the facts of one area (TRONC includes BASE). Without an area, keeps tronc,
 * base and pinya; directions and decorations are never tronc/pinya participation.
 */
export function filterByArea(
  facts: StatisticsFact[],
  area?: AssignmentArea,
): StatisticsFact[] {
  return facts.filter((f) => {
    const factArea = areaForZone(f.zone);
    if (area) return factArea === area;
    return (
      factArea === AssignmentArea.TRONC || factArea === AssignmentArea.PINYA
    );
  });
}
