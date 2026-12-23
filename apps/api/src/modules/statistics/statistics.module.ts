import { Module } from '@nestjs/common';
import { SeasonModule } from '../season/season.module';
import { CollaSettingsModule } from '../colla-settings/colla-settings.module';
import { StatisticsController } from './statistics.controller';
import { StatisticsFactsRepository } from './statistics-facts.repository';
import { StatisticsService } from './statistics.service';

@Module({
  imports: [SeasonModule, CollaSettingsModule],
  controllers: [StatisticsController],
  providers: [StatisticsFactsRepository, StatisticsService],
})
export class StatisticsModule {}
