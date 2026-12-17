import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AttendanceSyncStrategy } from './attendance-sync.strategy';
import { LegacyApiClient } from '../legacy-api.client';
import { Attendance } from '../../event/attendance.entity';
import { Event } from '../../event/event.entity';
import { Person } from '../../person/person.entity';
import { AttendanceStatus, EventType } from '@muixer/shared';
import { SyncEvent } from '../interfaces/sync-event.interface';
import { XlsxAttendanceRow } from '../interfaces/legacy-event.interface';

const makeQueryBuilder = () => {
  const qb = {
    update: jest.fn(),
    insert: jest.fn(),
    into: jest.fn(),
    values: jest.fn(),
    orUpdate: jest.fn(),
    set: jest.fn(),
    where: jest.fn(),
    execute: jest.fn().mockResolvedValue(undefined),
  };
  for (const key of ['update', 'insert', 'into', 'values', 'orUpdate', 'set', 'where'] as const) {
    qb[key].mockReturnValue(qb);
  }
  return qb;
};

describe('AttendanceSyncStrategy', () => {
  let strategy: AttendanceSyncStrategy;
  let legacyApiClient: jest.Mocked<Pick<LegacyApiClient, 'getAssistenciesXlsx'>>;
  let mockQueryBuilder: ReturnType<typeof makeQueryBuilder>;
  let attendanceRepository: {
    find: jest.Mock;
    createQueryBuilder: jest.Mock;
  };

  /** The rows the sync wrote with its insert-or-update (first call). */
  const upsertedBatch = () => mockQueryBuilder.values.mock.calls[0][0];
  let eventRepository: { update: jest.Mock };
  let personRepository: { find: jest.Mock };

  const makePerson = (legacyId: string, overrides: Partial<Person> = {}): Person =>
    ({ id: `person-${legacyId}`, legacyId, isXicalla: false, ...overrides } as unknown as Person);

  const makeEvent = (overrides: Partial<Event> = {}): Event =>
    ({
      id: 'event-uuid',
      legacyId: '42',
      title: 'ASSAIG GENERAL',
      eventType: EventType.ASSAIG,
      date: new Date('2020-01-15'),
      startTime: '18:45',
      ...overrides,
    } as unknown as Event);

  const makeRow = (overrides: Partial<XlsxAttendanceRow> = {}): XlsxAttendanceRow => ({
    legacyPersonId: '100',
    personLabel: 'Doe, John / Johny',
    notes: null,
    estat: 'Vinc',
    instant: '15/01/2020 20:00:00',
    ...overrides,
  });

  beforeEach(async () => {
    mockQueryBuilder = makeQueryBuilder();
    attendanceRepository = {
      find: jest.fn().mockResolvedValue([]),
      createQueryBuilder: jest.fn(() => mockQueryBuilder),
    };
    eventRepository = { update: jest.fn().mockResolvedValue(undefined) };
    personRepository = { find: jest.fn().mockResolvedValue([]) };

    legacyApiClient = {
      getAssistenciesXlsx: jest.fn(),
    } as unknown as jest.Mocked<Pick<LegacyApiClient, 'getAssistenciesXlsx'>>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AttendanceSyncStrategy,
        { provide: LegacyApiClient, useValue: legacyApiClient },
        { provide: getRepositoryToken(Attendance), useValue: attendanceRepository },
        { provide: getRepositoryToken(Event), useValue: eventRepository },
        { provide: getRepositoryToken(Person), useValue: personRepository },
      ],
    }).compile();

    strategy = module.get<AttendanceSyncStrategy>(AttendanceSyncStrategy);
  });

  // ─── mapAttendanceStatus ────────────────────────────────────────────────────

  describe('mapAttendanceStatus', () => {
    // The legacy app only records intentions now: attendance is taken in MuixerApp, so the
    // mapping is the same before and after the event and never yields ASSISTIT.
    describe('ASSAIG', () => {
      it.each([
        ['Vinc', AttendanceStatus.ANIRE],
        ['Potser', AttendanceStatus.ANIRE],
        ['No vinc', AttendanceStatus.NO_VAIG],
        [null, AttendanceStatus.PENDENT],
      ])('estat=%s → %s', (estat, expected) => {
        expect(strategy.mapAttendanceStatus(estat as XlsxAttendanceRow['estat'], EventType.ASSAIG)).toBe(expected);
      });
    });

    describe('ACTUACIO', () => {
      it.each([
        ['Vinc', AttendanceStatus.ANIRE],
        ['Vinc amb autocar', AttendanceStatus.ANIRE],
        ['Vinc amb cotxe', AttendanceStatus.ANIRE],
        ['Potser', AttendanceStatus.PENDENT],
        ['No vinc', AttendanceStatus.NO_VAIG],
        [null, AttendanceStatus.PENDENT],
      ])('estat=%s → %s', (estat, expected) => {
        expect(strategy.mapAttendanceStatus(estat as XlsxAttendanceRow['estat'], EventType.ACTUACIO)).toBe(expected);
      });
    });

    it.each([EventType.ASSAIG, EventType.ACTUACIO])('never maps any legacy answer to ASSISTIT (%s)', (eventType) => {
      for (const estat of ['Vinc', 'Vinc amb autocar', 'Potser', 'No vinc', null]) {
        expect(strategy.mapAttendanceStatus(estat, eventType)).not.toBe(AttendanceStatus.ASSISTIT);
      }
    });

    it('treats unknown estat values as PENDENT', () => {
      expect(strategy.mapAttendanceStatus('Algo desconegut', EventType.ACTUACIO)).toBe(AttendanceStatus.PENDENT);
    });
  });

  // ─── computeIsLateCancel ────────────────────────────────────────────────────

  describe('computeIsLateCancel', () => {
    const eventStartMs = new Date('2026-04-15T18:45:00').getTime();

    it('returns true when respondedAt is within 6h window', () => {
      const respondedAt = new Date('2026-04-15T14:00:00'); // 4h45m before
      expect(strategy.computeIsLateCancel(respondedAt, eventStartMs)).toBe(true);
    });

    it('returns true exactly at 6h boundary', () => {
      const respondedAt = new Date('2026-04-15T12:45:00'); // exactly 6h before
      expect(strategy.computeIsLateCancel(respondedAt, eventStartMs)).toBe(true);
    });

    it('returns false when respondedAt is outside the 6h window', () => {
      const respondedAt = new Date('2026-04-15T10:00:00'); // 8h45m before
      expect(strategy.computeIsLateCancel(respondedAt, eventStartMs)).toBe(false);
    });

    it('returns false when respondedAt is after event start', () => {
      const respondedAt = new Date('2026-04-15T19:00:00');
      expect(strategy.computeIsLateCancel(respondedAt, eventStartMs)).toBe(false);
    });

    it('returns false when respondedAt is null', () => {
      expect(strategy.computeIsLateCancel(null, eventStartMs)).toBe(false);
    });

    it('returns false when eventStartMs is null', () => {
      const respondedAt = new Date('2026-04-15T15:00:00');
      expect(strategy.computeIsLateCancel(respondedAt, null)).toBe(false);
    });
  });

  // ─── parseTimestamp ─────────────────────────────────────────────────────────

  describe('parseTimestamp', () => {
    it('parses DD/MM/YYYY HH:MM:SS', () => {
      const result = strategy.parseTimestamp('05/03/2026 12:59:18');
      expect(result).toBeInstanceOf(Date);
      if (!result) throw new Error('Expected a Date');
      expect(result.toISOString()).toBe('2026-03-05T11:59:18.000Z'); // 12:59 CET
    });

    it('interprets the legacy wall-clock time as Europe/Madrid, whatever the server timezone', () => {
      expect(strategy.parseTimestamp('07/10/2026 19:16:55')?.toISOString()).toBe('2026-10-07T17:16:55.000Z');
    });

    it('returns null for null input', () => {
      expect(strategy.parseTimestamp(null)).toBeNull();
    });

    it('returns null for empty string', () => {
      expect(strategy.parseTimestamp('')).toBeNull();
    });

    it('returns null for invalid format', () => {
      expect(strategy.parseTimestamp('not-a-date')).toBeNull();
    });
  });

  // ─── syncAll integration ─────────────────────────────────────────────────────

  describe('syncAll', () => {
    it('upserts attendance matched by legacyPersonId and maps a past Vinc → ANIRE, never ASSISTIT', async () => {
      const person = makePerson('100');
      const event = makeEvent(); // past event (2020)
      personRepository.find.mockResolvedValue([person]);
      (legacyApiClient.getAssistenciesXlsx as jest.Mock).mockResolvedValue([
        makeRow({ legacyPersonId: '100', estat: 'Vinc', instant: '15/01/2020 20:00:00' }),
      ]);

      const events: SyncEvent[] = [];
      const sub = { next: (e: SyncEvent) => events.push(e) } as unknown as import('rxjs').Subscriber<SyncEvent>;

      await strategy.syncAll(sub, [event]);

      expect(legacyApiClient.getAssistenciesXlsx).toHaveBeenCalledWith('42');
      expect(mockQueryBuilder.values).toHaveBeenCalledTimes(1);
      const upserted = upsertedBatch()[0];
      expect(upserted.status).toBe(AttendanceStatus.ANIRE);
      expect(upserted).not.toHaveProperty('isLateCancel');
    });

    it('matches the active person when an old inactive duplicate shares the legacyId', async () => {
      const active = makePerson('100', { id: 'active', isActive: true } as Partial<Person>);
      const inactive = makePerson('100', { id: 'inactive', isActive: false } as Partial<Person>);
      personRepository.find.mockResolvedValue([active, inactive]);
      (legacyApiClient.getAssistenciesXlsx as jest.Mock).mockResolvedValue([makeRow({ legacyPersonId: '100' })]);

      const sub = { next: jest.fn() } as unknown as import('rxjs').Subscriber<SyncEvent>;
      await strategy.syncAll(sub, [makeEvent()]);

      const upserted = upsertedBatch()[0];
      expect(upserted.person).toEqual(expect.objectContaining({ id: 'active' }));
    });

    it('counts lateCancel in summary for No vinc within 6h of past event', async () => {
      const person = makePerson('200');
      const event = makeEvent({
        date: new Date('2020-01-15'),
        startTime: '18:45',
        eventType: EventType.ASSAIG,
      });

      const storedAttendance = {
        status: AttendanceStatus.NO_VAIG,
        respondedAt: new Date('2020-01-15T16:00:00'), // 2h45m before = within 6h
        person: { isXicalla: false },
      };
      personRepository.find.mockResolvedValue([person]);
      (legacyApiClient.getAssistenciesXlsx as jest.Mock).mockResolvedValue([
        makeRow({ legacyPersonId: '200', estat: 'No vinc', instant: '15/01/2020 16:00:00' }),
      ]);
      attendanceRepository.find.mockResolvedValue([storedAttendance]);

      const sub = { next: jest.fn() } as unknown as import('rxjs').Subscriber<SyncEvent>;
      await strategy.syncAll(sub, [event]);

      const upserted = upsertedBatch()[0]; // batch array → first item
      expect(upserted.status).toBe(AttendanceStatus.NO_VAIG);
      expect(upserted).not.toHaveProperty('isLateCancel'); // not stored per-row

      const summary = eventRepository.update.mock.calls[0][1].attendanceSummary;
      expect(summary.lateCancel).toBe(1);
    });

    it('does not write a PENDENT row for someone who never answered (no row ≡ PENDENT)', async () => {
      personRepository.find.mockResolvedValue([makePerson('100'), makePerson('101')]);
      (legacyApiClient.getAssistenciesXlsx as jest.Mock).mockResolvedValue([
        makeRow({ legacyPersonId: '100', estat: null, instant: null }),
        makeRow({ legacyPersonId: '101', estat: 'Vinc', instant: '15/01/2020 20:00:00' }),
      ]);

      const sub = { next: jest.fn() } as unknown as import('rxjs').Subscriber<SyncEvent>;
      await strategy.syncAll(sub, [makeEvent()]);

      const batch = upsertedBatch();
      expect(batch.map((a: { person: { id: string } }) => a.person.id)).toEqual(['person-101']);
    });

    it('keeps a PENDENT answer that has a timestamp (a genuine "Potser" on an ACTUACIO)', async () => {
      personRepository.find.mockResolvedValue([makePerson('100')]);
      (legacyApiClient.getAssistenciesXlsx as jest.Mock).mockResolvedValue([
        makeRow({ legacyPersonId: '100', estat: 'Potser', instant: '10/01/2099 20:00:00' }),
      ]);

      const sub = { next: jest.fn() } as unknown as import('rxjs').Subscriber<SyncEvent>;
      await strategy.syncAll(sub, [makeEvent({ eventType: EventType.ACTUACIO, date: new Date('2099-01-15') })]);

      const batch = upsertedBatch();
      expect(batch[0].status).toBe(AttendanceStatus.PENDENT);
    });

    it('skips unmatched legacyPersonId and counts as unmatched', async () => {
      const event = makeEvent();
      personRepository.find.mockResolvedValue([]); // no persons in DB
      (legacyApiClient.getAssistenciesXlsx as jest.Mock).mockResolvedValue([
        makeRow({ legacyPersonId: '999' }),
      ]);

      const events: SyncEvent[] = [];
      const sub = { next: (e: SyncEvent) => events.push(e) } as unknown as import('rxjs').Subscriber<SyncEvent>;
      await strategy.syncAll(sub, [event]);

      expect(mockQueryBuilder.values).not.toHaveBeenCalled();
      const progressMsg = events.find((e) => e.current === 1);
      expect(progressMsg?.message).toContain('sense match');
    });

    describe('rehearsal in progress (server in UTC)', () => {
      beforeEach(() => {
        // 19:21 in Barcelona — the 18:45 rehearsal started 36 minutes ago
        jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }).setSystemTime(new Date('2026-10-07T17:21:00Z'));
      });

      afterEach(() => {
        jest.useRealTimers();
      });

      it('does not mark the people who said Potser as attended while they are still arriving', async () => {
        const person = makePerson('100');
        const event = makeEvent({ date: '2026-10-07' as unknown as Date, startTime: '18:45' });
        personRepository.find.mockResolvedValue([person]);
        (legacyApiClient.getAssistenciesXlsx as jest.Mock).mockResolvedValue([
          makeRow({ legacyPersonId: '100', estat: 'Potser', instant: '07/10/2026 19:16:55' }),
        ]);

        await strategy.syncAll({ next: jest.fn() } as unknown as import('rxjs').Subscriber<SyncEvent>, [event]);

        const upserted = upsertedBatch()[0];
        expect(upserted.status).toBe(AttendanceStatus.ANIRE);
      });
    });

    describe('an ASSISTIT marked in MuixerApp', () => {
      const person = makePerson('100');
      const other = makePerson('101');

      beforeEach(() => {
        personRepository.find.mockResolvedValue([person, other]);
        attendanceRepository.find.mockResolvedValueOnce([
          { status: AttendanceStatus.ASSISTIT, person: { id: person.id } },
        ]);
      });

      it.each([
        ['Vinc', '15/01/2020 20:00:00'],
        ['No vinc', '15/01/2020 20:00:00'],
        ['Potser', '15/01/2020 20:00:00'],
      ])('leaves the row out of the write when the legacy says %s', async (estat, instant) => {
        (legacyApiClient.getAssistenciesXlsx as jest.Mock).mockResolvedValue([
          makeRow({ legacyPersonId: '100', estat, instant, notes: 'legacy note' }),
          makeRow({ legacyPersonId: '101', estat: 'Vinc' }),
        ]);

        await strategy.syncAll({ next: jest.fn() } as unknown as import('rxjs').Subscriber<SyncEvent>, [makeEvent()]);

        const ids = upsertedBatch().map((a: { person: { id: string } }) => a.person.id);
        expect(ids).toEqual([other.id]);
        const notesUpdate = mockQueryBuilder.where.mock.calls.find(([sql]) => String(sql).includes('notes IS NULL'));
        expect(notesUpdate?.[1].personIds ?? []).not.toContain(person.id);
      });

      it('does not clear it back to PENDENT when the legacy answer is blank', async () => {
        (legacyApiClient.getAssistenciesXlsx as jest.Mock).mockResolvedValue([
          makeRow({ legacyPersonId: '100', estat: null, instant: null }),
        ]);

        await strategy.syncAll({ next: jest.fn() } as unknown as import('rxjs').Subscriber<SyncEvent>, [makeEvent()]);

        expect(mockQueryBuilder.set).not.toHaveBeenCalledWith(
          expect.objectContaining({ status: AttendanceStatus.PENDENT }),
        );
      });

      it('guards the write in the database too, for a check-in that lands mid-sync', async () => {
        (legacyApiClient.getAssistenciesXlsx as jest.Mock).mockResolvedValue([makeRow({ legacyPersonId: '101' })]);

        await strategy.syncAll({ next: jest.fn() } as unknown as import('rxjs').Subscriber<SyncEvent>, [makeEvent()]);

        const [, , options] = mockQueryBuilder.orUpdate.mock.calls[0];
        expect(options.overwriteCondition.parameters).toEqual(
          expect.objectContaining({ attended: AttendanceStatus.ASSISTIT }),
        );
      });
    });

    it('does not overwrite user-edited notes on re-sync', async () => {
      const person = makePerson('100');
      const event = makeEvent();
      personRepository.find.mockResolvedValue([person]);
      (legacyApiClient.getAssistenciesXlsx as jest.Mock).mockResolvedValue([
        makeRow({ legacyPersonId: '100', notes: 'legacy note', estat: 'Vinc' }),
      ]);

      const sub = { next: jest.fn() } as unknown as import('rxjs').Subscriber<SyncEvent>;
      await strategy.syncAll(sub, [event]);

      // upsert should NOT include notes
      const upserted = upsertedBatch();
      expect(upserted).not.toHaveProperty('notes');
      // notes only set via updateNotesOnCreate with WHERE notes IS NULL
      expect(mockQueryBuilder.where).toHaveBeenCalledWith(
        expect.stringContaining('notes IS NULL'),
        expect.any(Object),
      );
    });
  });
});
