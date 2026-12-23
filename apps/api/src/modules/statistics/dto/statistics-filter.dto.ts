import { IsBoolean, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { EventType } from '@muixer/shared';

export class StatisticsFilterDto {
  @ApiPropertyOptional({ description: 'Temporada (per defecte, la temporada en curs)' })
  @IsUUID('4')
  @IsOptional()
  seasonId?: string;

  @ApiPropertyOptional({ description: "Tipus d'esdeveniment", enum: EventType })
  @IsEnum(EventType)
  @IsOptional()
  eventType?: EventType;

  @ApiPropertyOptional({ description: "Filtrar la població per UUIDs d'etiquetes (multi-valor)", type: [String] })
  @IsOptional()
  @Type(() => String)
  @Transform(({ value }) => (Array.isArray(value) ? value : value ? [value] : []))
  @IsUUID('4', { each: true })
  tagIds?: string[];

  @ApiPropertyOptional({ description: "Tot l'historial (ignora la temporada)" })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  allHistory?: boolean;
}
