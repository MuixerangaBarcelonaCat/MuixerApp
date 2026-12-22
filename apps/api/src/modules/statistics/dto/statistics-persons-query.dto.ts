import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  STATISTICS_PERSON_SORT_FIELDS,
  STATISTICS_SORT_ORDER_VALUES,
  StatisticsPersonSortField,
  StatisticsSortOrder,
} from '../constants/statistics-sort.constants';
import { StatisticsFilterDto } from './statistics-filter.dto';

export class StatisticsPersonsQueryDto extends StatisticsFilterDto {
  @ApiPropertyOptional({ description: 'Número de pàgina (comença a 1)', default: 1 })
  @IsInt()
  @Min(1)
  @IsOptional()
  @Type(() => Number)
  page?: number = 1;

  @ApiPropertyOptional({ description: 'Resultats per pàgina (màx. 100)', default: 25 })
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  @Type(() => Number)
  limit?: number = 25;

  @ApiPropertyOptional({ description: 'Cerca per àlies (insensible a accents)' })
  @IsString()
  @IsOptional()
  search?: string;

  @ApiPropertyOptional({ description: 'Inclou les persones inactives (per defecte, no)' })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  includeInactive?: boolean;

  @ApiPropertyOptional({ description: 'Només les possibles baixes: actives que passen el llindar de ratxa' })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  onlyOverStreak?: boolean;

  @ApiPropertyOptional({ description: "Camp d'ordenació", enum: STATISTICS_PERSON_SORT_FIELDS })
  @IsIn(STATISTICS_PERSON_SORT_FIELDS)
  @IsOptional()
  sortBy?: StatisticsPersonSortField = 'attended';

  @ApiPropertyOptional({ description: "Ordre d'ordenació", enum: STATISTICS_SORT_ORDER_VALUES })
  @IsIn(STATISTICS_SORT_ORDER_VALUES)
  @IsOptional()
  sortOrder?: StatisticsSortOrder = 'DESC';
}
