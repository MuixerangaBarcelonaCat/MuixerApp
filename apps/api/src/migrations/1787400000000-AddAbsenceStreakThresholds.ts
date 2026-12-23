import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * How many events in a row without coming make a person a possible drop-out in the statistics
 * (colla settings): 5 rehearsals or 2 performances until the colla says otherwise.
 */
export class AddAbsenceStreakThresholds1787400000000 implements MigrationInterface {
  name = 'AddAbsenceStreakThresholds1787400000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE "colla_settings"
        ADD COLUMN "absenceStreakRehearsals" integer NOT NULL DEFAULT 5,
        ADD COLUMN "absenceStreakPerformances" integer NOT NULL DEFAULT 2,
        ADD CONSTRAINT "CHK_colla_settings_absence_streak_rehearsals"
          CHECK ("absenceStreakRehearsals" BETWEEN 1 AND 50),
        ADD CONSTRAINT "CHK_colla_settings_absence_streak_performances"
          CHECK ("absenceStreakPerformances" BETWEEN 1 AND 50)
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE "colla_settings"
        DROP CONSTRAINT "CHK_colla_settings_absence_streak_performances",
        DROP CONSTRAINT "CHK_colla_settings_absence_streak_rehearsals",
        DROP COLUMN "absenceStreakPerformances",
        DROP COLUMN "absenceStreakRehearsals"
    `);
  }
}
