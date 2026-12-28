import { pickNodeLook } from './node-fields.util';

describe('pickNodeLook', () => {
  it('returns exactly what every copy of a node shares, and nothing private', () => {
    const node = { id: 'n1', metadata: { secret: true }, renglaId: 'r1', label: 'Base', x: 1 };

    expect(Object.keys(pickNodeLook(node as never)).sort()).toEqual(
      ['climbIndicator', 'color', 'height', 'label', 'positionType', 'ringLevel', 'rotation', 'shape', 'sortOrder', 'width', 'x', 'y', 'z', 'zone'],
    );
  });
});
