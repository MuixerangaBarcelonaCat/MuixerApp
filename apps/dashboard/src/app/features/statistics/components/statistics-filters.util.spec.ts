import { convertToParamMap } from '@angular/router';
import { EventType } from '@muixer/shared';
import {
  DEFAULT_STATISTICS_FILTERS,
  STATISTICS_TAB_IDS,
  filtersToQueryParams,
  tabFromQueryParams,
} from './statistics-filters.util';

const SEASON = '0b7f6a4e-3f0c-4a39-9d36-5a8e2c1b7d10';
const TAG_A = '5d6c7b8a-1111-4a39-9d36-5a8e2c1b7d10';
const TAG_B = '5d6c7b8a-2222-4a39-9d36-5a8e2c1b7d10';

describe('filtersToQueryParams', () => {
  it('omits every default value', () => {
    expect(filtersToQueryParams(DEFAULT_STATISTICS_FILTERS)).toEqual({});
  });

  it('writes the filters that are set, never allHistory', () => {
    expect(
      filtersToQueryParams({
        seasonId: SEASON,
        allHistory: true,
        eventType: EventType.ACTUACIO,
        tagIds: [TAG_A, TAG_B],
      }),
    ).toEqual({
      seasonId: SEASON,
      eventType: 'ACTUACIO',
      tagIds: [TAG_A, TAG_B],
    });
  });
});

describe('tabFromQueryParams', () => {
  it('lists the five tabs in order', () => {
    expect(STATISTICS_TAB_IDS).toEqual([
      'general',
      'figures',
      'persons',
      'events',
      'directions',
    ]);
  });

  it('defaults to general', () => {
    expect(tabFromQueryParams(convertToParamMap({}))).toBe('general');
  });

  it('reads a known tab', () => {
    expect(tabFromQueryParams(convertToParamMap({ tab: 'directions' }))).toBe(
      'directions',
    );
  });

  it('ignores an unknown or retired tab', () => {
    for (const tab of ['foo', 'quality', 'positions']) {
      expect(tabFromQueryParams(convertToParamMap({ tab }))).toBe('general');
    }
  });
});
