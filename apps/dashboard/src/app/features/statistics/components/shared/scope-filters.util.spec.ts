import { EventType } from '@muixer/shared';
import { pagerValue, scopeFilters, scopeOf, TOTAL_SCOPE } from './scope-filters.util';

describe('scope filters', () => {
  it('maps a season and a type to filters', () => {
    expect(scopeFilters('s1', EventType.ASSAIG)).toEqual({
      seasonId: 's1',
      allHistory: false,
      eventType: EventType.ASSAIG,
      tagIds: [],
    });
  });

  it('maps Total to allHistory and ALL to no event type', () => {
    expect(scopeFilters(TOTAL_SCOPE, 'ALL')).toEqual({
      seasonId: null,
      allHistory: true,
      eventType: null,
      tagIds: [],
    });
  });

  it('resolves the pager value', () => {
    expect(pagerValue(TOTAL_SCOPE, 'cur')).toBeNull();
    expect(pagerValue(null, 'cur')).toBe('cur');
    expect(pagerValue('s1', 'cur')).toBe('s1');
    expect(scopeOf(null)).toBe(TOTAL_SCOPE);
    expect(scopeOf('s1')).toBe('s1');
  });
});
