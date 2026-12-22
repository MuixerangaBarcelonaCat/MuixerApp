import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { StatisticsPersonsQueryDto } from './statistics-persons-query.dto';

const check = (plain: Record<string, unknown>) =>
  validate(plainToInstance(StatisticsPersonsQueryDto, plain));

describe('StatisticsPersonsQueryDto', () => {
  it('accepts an empty query and applies defaults', async () => {
    const dto = plainToInstance(StatisticsPersonsQueryDto, {});
    expect(await validate(dto)).toHaveLength(0);
    expect(dto).toMatchObject({ page: 1, limit: 25, sortBy: 'attended', sortOrder: 'DESC' });
  });

  it('rejects a sortBy outside the whitelist', async () => {
    expect(await check({ sortBy: 'foo' })).not.toHaveLength(0);
    expect(await check({ sortBy: 'attendedWithoutPlace' })).not.toHaveLength(0);
  });

  it.each(['alias', 'attended', 'lastAttendedDate', 'streak'])('accepts sortBy=%s', async (sortBy) => {
    expect(await check({ sortBy })).toHaveLength(0);
  });

  it('turns includeInactive=true into a boolean true, and anything else into false', async () => {
    expect(plainToInstance(StatisticsPersonsQueryDto, { includeInactive: 'true' }).includeInactive).toBe(true);
    expect(plainToInstance(StatisticsPersonsQueryDto, { includeInactive: 'false' }).includeInactive).toBe(false);
    expect(await check({ includeInactive: 'true' })).toHaveLength(0);
  });

  it('turns onlyOverStreak=true into a boolean true, and anything else into false', async () => {
    expect(plainToInstance(StatisticsPersonsQueryDto, { onlyOverStreak: 'true' }).onlyOverStreak).toBe(true);
    expect(plainToInstance(StatisticsPersonsQueryDto, { onlyOverStreak: 'false' }).onlyOverStreak).toBe(false);
    expect(await check({ onlyOverStreak: 'true' })).toHaveLength(0);
  });

  it('rejects a limit above 100', async () => {
    expect(await check({ limit: '500' })).not.toHaveLength(0);
  });

  it('rejects tagIds that are not UUIDs', async () => {
    expect(await check({ tagIds: 'a,b' })).not.toHaveLength(0);
  });

  it('turns allHistory=true into a boolean true', async () => {
    const dto = plainToInstance(StatisticsPersonsQueryDto, { allHistory: 'true' });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.allHistory).toBe(true);
  });
});
