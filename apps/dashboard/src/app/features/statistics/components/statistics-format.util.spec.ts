import { describe, expect, it } from 'vitest';
import { formatStatisticsDate } from './statistics-format.util';

describe('formatStatisticsDate', () => {
  it('formats an ISO day as dd/MM/yyyy without going through a timezone', () => {
    expect(formatStatisticsDate('2026-03-08')).toBe('08/03/2026');
  });
});
