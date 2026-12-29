import { Test, TestingModule } from '@nestjs/testing';
import { Subscriber } from 'rxjs';
import { AttendanceStatus, EventType } from '@muixer/shared';
import { AttendanceSyncStrategy } from './attendance-sync.strategy';
import { DataSource } from 'typeorm';
import { AttendanceService } from '../../event/attendance.service';
import { AuditService } from '../../audit/audit.service';
import { CollaSettingsService } from '../../colla-settings/colla-settings.service';
import { CollaSettingsStub } from '../../colla-settings/colla-settings.stub';
import { LegacyApiClient } from '../legacy-api.client';
import { SyncEvent } from '../interfaces/sync-event.interface';
import { XlsxAttendanceRow } from '../interfaces/legacy-event.interface';
import { Attendance } from '../../event/attendance.entity';
import { Event } from '../../event/event.entity';
import { Person } from '../../person/person.entity';
import {
  IntegrationDb,
  setupIntegrationDb,
  teardownIntegrationDb,
  truncateAllTables,
  realRepositoryProviders,
} from '../../../test-integration/integration-db';

/**
 * Real-Postgres suite for how the legacy attendance sync writes "no answer": it never creates a
 * PENDENT row (no row ≡ PENDENT), but an answer cleared in the legacy app must clear the local one.
 */
describe('AttendanceSyncStrategy (integration)', () => {
  let db: IntegrationDb;
  let strategy: AttendanceSyncStrategy;
  const legacyApiClient = { getAssistenciesXlsx: jest.fn() };
  const subscriber = { next: jest.fn() } as unknown as Subscriber<SyncEvent>;

  beforeAll(async () => {
    db = await setupIntegrationDb();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AttendanceSyncStrategy,
        ...realRepositoryProviders(db.dataSource, [Attendance, Event, Person]),
        { provide: LegacyApiClient, useValue: legacyApiClient },
        AttendanceService,
        { provide: DataSource, useValue: db.dataSource },
        { provide: AuditService, useValue: { record: jest.fn() } },
        { provide: CollaSettingsService, useValue: new CollaSettingsStub() },
      ],
    }).compile();

    strategy = module.get(AttendanceSyncStrategy);
  });

  afterAll(async () => {
    await teardownIntegrationDb(db);
  });

  afterEach(async () => {
    await truncateAllTables(db.dataSource);
  });

  const saveEvent = (startTime: string | null = null) =>
    db.dataSource.getRepository(Event).save({
      eventType: EventType.ASSAIG,
      title: 'Assaig',
      date: '2099-05-10' as unknown as Date,
      startTime,
      legacyId: '42',
    });

  const savePerson = (legacyId: string) =>
    db.dataSource.getRepository(Person).save({ name: 'N', firstSurname: legacyId, alias: `P${legacyId}`, legacyId });

  const row = (legacyPersonId: string, overrides: Partial<XlsxAttendanceRow> = {}): XlsxAttendanceRow => ({
    legacyPersonId,
    personLabel: legacyPersonId,
    notes: null,
    estat: null,
    instant: null,
    ...overrides,
  });

  const findRow = (event: Event, person: Person) =>
    db.dataSource.getRepository(Attendance).findOne({
      where: { event: { id: event.id }, person: { id: person.id } },
    });

  const findExistingRow = async (event: Event, person: Person): Promise<Attendance> => {
    const found = await findRow(event, person);
    if (!found) throw new Error('Expected an attendance row');
    return found;
  };

  it('resets a local answer to PENDENT when the legacy answer was cleared, keeping its notes', async () => {
    const event = await saveEvent();
    const person = await savePerson('100');
    await db.dataSource.getRepository(Attendance).save({
      event,
      person,
      status: AttendanceStatus.ANIRE,
      respondedAt: new Date('2099-05-01T10:00:00Z'),
      lastSyncedAt: new Date('2099-05-02T10:00:00Z'), // last written by the sync
      notes: 'Arribarà tard',
    });
    legacyApiClient.getAssistenciesXlsx.mockResolvedValue([row('100')]);

    await strategy.syncAll(subscriber, [event]);

    const saved = await findRow(event, person);
    expect(saved).toMatchObject({ status: AttendanceStatus.PENDENT, respondedAt: null, notes: 'Arribarà tard' });
  });

  it('still creates no row for someone who never answered', async () => {
    const event = await saveEvent();
    const person = await savePerson('100');
    legacyApiClient.getAssistenciesXlsx.mockResolvedValue([row('100')]);

    await strategy.syncAll(subscriber, [event]);

    expect(await findRow(event, person)).toBeNull();
  });

  it('leaves other events untouched', async () => {
    const event = await saveEvent();
    const other = await db.dataSource
      .getRepository(Event)
      .save({ eventType: EventType.ASSAIG, title: 'Altre', date: '2099-05-17' as unknown as Date, legacyId: '43' });
    const person = await savePerson('100');
    await db.dataSource
      .getRepository(Attendance)
      .save({ event: other, person, status: AttendanceStatus.NO_VAIG, respondedAt: new Date() });
    legacyApiClient.getAssistenciesXlsx.mockResolvedValue([row('100')]);

    await strategy.syncAll(subscriber, [event]);

    expect((await findRow(other, person))?.status).toBe(AttendanceStatus.NO_VAIG);
  });

  it('updates an existing answer the legacy changed', async () => {
    const event = await saveEvent();
    const person = await savePerson('100');
    await db.dataSource
      .getRepository(Attendance)
      .save({ event, person, status: AttendanceStatus.ANIRE, respondedAt: new Date('2099-05-01T10:00:00Z') });
    legacyApiClient.getAssistenciesXlsx.mockResolvedValue([row('100', { estat: 'No vinc', instant: '09/05/2099 12:00:00' })]);

    await strategy.syncAll(subscriber, [event]);

    expect((await findRow(event, person))?.status).toBe(AttendanceStatus.NO_VAIG);
  });

  describe('an ASSISTIT marked in MuixerApp is never changed', () => {
    const respondedAt = new Date('2099-05-10T17:30:00Z');

    const saveAttended = async () => {
      const event = await saveEvent();
      const person = await savePerson('100');
      await db.dataSource
        .getRepository(Attendance)
        .save({ event, person, status: AttendanceStatus.ASSISTIT, respondedAt, notes: null, lastSyncedAt: null });
      return { event, person, before: await findExistingRow(event, person) };
    };

    const expectUntouched = async (event: Event, person: Person, before: Attendance) => {
      const after = await findRow(event, person);
      expect(after).toMatchObject({
        status: AttendanceStatus.ASSISTIT,
        respondedAt,
        notes: null,
        lastSyncedAt: null,
      });
      expect(after?.updatedAt).toEqual(before.updatedAt);
    };

    it.each([
      ['blank', { estat: null, instant: null }],
      ['Vinc', { estat: 'Vinc', instant: '01/05/2099 10:00:00' }],
      ['Potser', { estat: 'Potser', instant: '01/05/2099 10:00:00' }],
      ['No vinc', { estat: 'No vinc', instant: '09/05/2099 22:00:00', notes: 'No puc' }],
    ])('when the legacy answer is %s', async (_label, legacy) => {
      const { event, person, before } = await saveAttended();
      legacyApiClient.getAssistenciesXlsx.mockResolvedValue([row('100', legacy)]);

      await strategy.syncAll(subscriber, [event]);

      await expectUntouched(event, person, before);
    });

    it.each([
      ['blank', { estat: null, instant: null }],
      ['No vinc', { estat: 'No vinc', instant: '09/05/2099 22:00:00' }],
    ])('even for a check-in that lands after the sync read the event (legacy %s)', async (_label, legacy) => {
      const { event, person, before } = await saveAttended();
      legacyApiClient.getAssistenciesXlsx.mockResolvedValue([row('100', legacy)]);
      // The sync read the event before the tablet check-in was written.
      jest
        .spyOn(strategy as unknown as { findAttendedPersonIds: () => Promise<Set<string>> }, 'findAttendedPersonIds')
        .mockResolvedValueOnce(new Set());

      await strategy.syncAll(subscriber, [event]);

      await expectUntouched(event, person, before);
    });
  });

  /**
   * A row whose last status change was made in MuixerApp (`respondedAt` after `lastSyncedAt`, or
   * never synced) belongs to MuixerApp: the legacy only replaces it with a newer answer given
   * before the event started, and a blank legacy answer never clears it.
   */
  describe('an answer changed in MuixerApp', () => {
    // 2099-05-10 18:45 Europe/Madrid = 16:45Z
    const saveApp = async (
      status: AttendanceStatus,
      respondedAt: Date | null,
      extra: Partial<Attendance> = {},
    ) => {
      const event = await saveEvent('18:45');
      const person = await savePerson('100');
      await db.dataSource
        .getRepository(Attendance)
        .save({ event, person, status, respondedAt, lastSyncedAt: null, notes: null, ...extra });
      return { event, person, before: await findExistingRow(event, person) };
    };

    const expectUnchanged = async (event: Event, person: Person, before: Attendance) => {
      const after = await findRow(event, person);
      expect(after).toMatchObject({
        status: before.status,
        respondedAt: before.respondedAt,
        lastSyncedAt: before.lastSyncedAt,
      });
      expect(after?.updatedAt).toEqual(before.updatedAt);
    };

    it('keeps a roll-call «No ve» against an older legacy Potser', async () => {
      const { event, person, before } = await saveApp(AttendanceStatus.NO_VAIG, new Date('2099-05-10T17:20:00Z'), {
        lastSyncedAt: new Date('2099-05-10T10:00:00Z'),
      });
      legacyApiClient.getAssistenciesXlsx.mockResolvedValue([row('100', { estat: 'Potser', instant: '01/05/2099 10:00:00' })]);

      await strategy.syncAll(subscriber, [event]);

      await expectUnchanged(event, person, before);
    });

    it('keeps a roll-call «No ve» even against a legacy answer given later', async () => {
      const { event, person, before } = await saveApp(AttendanceStatus.NO_VAIG, new Date('2099-05-10T17:20:00Z'));
      legacyApiClient.getAssistenciesXlsx.mockResolvedValue([row('100', { estat: 'Potser', instant: '10/05/2099 19:40:00' })]);

      await strategy.syncAll(subscriber, [event]);

      await expectUnchanged(event, person, before);
    });

    it('keeps an answer given in the PWA when the legacy has none', async () => {
      const { event, person, before } = await saveApp(AttendanceStatus.ANIRE, new Date('2099-05-02T10:00:00Z'));
      legacyApiClient.getAssistenciesXlsx.mockResolvedValue([row('100')]);

      await strategy.syncAll(subscriber, [event]);
      await strategy.syncAll(subscriber, [event]); // and keeps it on the next sync too

      await expectUnchanged(event, person, before);
    });

    it('keeps an answer given in the PWA against an older legacy answer', async () => {
      const { event, person, before } = await saveApp(AttendanceStatus.ANIRE, new Date('2099-05-06T10:00:00Z'));
      legacyApiClient.getAssistenciesXlsx.mockResolvedValue([row('100', { estat: 'No vinc', instant: '05/05/2099 12:00:00' })]);

      await strategy.syncAll(subscriber, [event]);

      await expectUnchanged(event, person, before);
    });

    it('takes a newer legacy answer given before the event, which then belongs to the legacy again', async () => {
      // Real legacy instants are always before the sync runs (2099 ones would not be).
      const { event, person } = await saveApp(AttendanceStatus.ANIRE, new Date('2026-01-02T10:00:00Z'));
      legacyApiClient.getAssistenciesXlsx.mockResolvedValue([row('100', { estat: 'No vinc', instant: '05/01/2026 12:00:00' })]);

      await strategy.syncAll(subscriber, [event]);
      expect((await findRow(event, person))?.status).toBe(AttendanceStatus.NO_VAIG);

      // Cleared in the legacy afterwards: the row is the legacy's now, so it follows.
      legacyApiClient.getAssistenciesXlsx.mockResolvedValue([row('100')]);
      await strategy.syncAll(subscriber, [event]);
      expect(await findRow(event, person)).toMatchObject({ status: AttendanceStatus.PENDENT, respondedAt: null });
    });

    it('takes the legacy answer for a row with only a note written in MuixerApp', async () => {
      const { event, person } = await saveApp(AttendanceStatus.PENDENT, null, { notes: 'Té lesió' });
      legacyApiClient.getAssistenciesXlsx.mockResolvedValue([row('100', { estat: 'Potser', instant: '05/05/2099 12:00:00' })]);

      await strategy.syncAll(subscriber, [event]);

      expect(await findRow(event, person)).toMatchObject({ status: AttendanceStatus.ANIRE, notes: 'Té lesió' });
    });
  });
});
