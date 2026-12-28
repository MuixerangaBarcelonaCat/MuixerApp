import type { FigureNode } from './entities/figure-node.entity';
import type { InstanceNode } from '../event-segment/entities/instance-node.entity';

/**
 * How a node looks and where it sits: what every copy of it (template ↔ instance ↔ response)
 * carries over unchanged. Links between nodes (`originNodeId`, `renglaId`, `renglaPosition`,
 * `standsOnNodeIds`) and `metadata` stay explicit at each copy, because each one treats them
 * differently. A new node column that every copy needs goes here.
 */
export function pickNodeLook(node: FigureNode | InstanceNode) {
  return {
    label: node.label,
    zone: node.zone,
    positionType: node.positionType,
    x: node.x,
    y: node.y,
    z: node.z,
    width: node.width,
    height: node.height,
    rotation: node.rotation,
    color: node.color,
    shape: node.shape,
    sortOrder: node.sortOrder,
    climbIndicator: node.climbIndicator,
    ringLevel: node.ringLevel,
  };
}
