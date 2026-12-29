import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { EventType, AttendanceStatus } from '@muixer/shared';
import { AttendanceService } from './attendance.service';
import { AuditService } from '../audit/audit.service';
import { Attendance } from './attendance.entity';
import { Event } from './event.entity';
import { Person } from '../person/person.entity';
import {
  IntegrationDb,
  setupIntegrationDb,
  teardownIntegrationDb,
  truncateAllTables,
  realRepositoryProviders,
} from '../../test-integration/integration-db';
import { CollaSettingsService } from '../colla-settings/colla-settings.service';
import { CollaSettingsStub } from '../colla-settings/colla-settings.stub';

/**
 * Real-Postgres regression suite for the ARCH-8 attendance-summary race: `recalculateSummary` used
 * to read all attendances, compute counts in memory, then write them back with no lock — two
 * concurrent attendance changes for the same event could interleave so the slower one's write
 * clobbered the faster one's with a stale count. A mocked-repository unit test can assert the lock is
 * *requested*, but only a real Postgres instance can prove concurrent transactions actually serialize
 * on it instead of losing an update. See TEST-2 in docs/automated-analyses/01-full-repo-audit.md.
 */
describe('AttendanceService summary race (integration)', () => {
  let db: IntegrationDb;
  let service: AttendanceService;

  beforeAll(async () => {
    db = await setupIntegrationDb();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: CollaSettingsService, useValue: new CollaSettingsStub() },
        AttendanceService,
        ...realRepositoryProviders(db.dataSource, [Attendance, Event, Person]),
        { provide: DataSource, useValue: db.dataSource },
        { provide: AuditService, useValue: { record: jest.fn() } },
      ],
    }).compile();

    service = module.get(AttendanceService);
  });

  afterAll(async () => {
    await teardownIntegrationDb(db);
  });

  afterEach(async () => {
    await truncateAllTables(db.dataSource);
  });

  it('never loses an update when many attendance changes race on the same event', async () => {
    const eventRepo = db.dataSource.getRepository(Event);
    const personRepo = db.dataSource.getRepository(Person);

    const event = await eventRepo.save({
      eventType: EventType.ASSAIG,
      title: 'Assaig concurrència',
      date: new Date(),
    });

    const personCount = 10;
    const persons = await Promise.all(
      Array.from({ length: personCount }, (_, i) =>
        personRepo.save({ name: 'P', firstSurname: `${i}`, alias: `race-${i}` }),
      ),
    );

    await Promise.all(
      persons.map((person) =>
        service.set(event.id, person.id, { status: AttendanceStatus.ANIRE }),
      ),
    );

    const finalEvent = await eventRepo.findOne({ where: { id: event.id } });

    // Every concurrent change must be reflected — none silently overwritten by a racing recalculation.
    expect(finalEvent!.attendanceSummary.total).toBe(personCount);
    expect(finalEvent!.attendanceSummary.confirmed).toBe(personCount);
  });

  it.each([
    ['2 h before the start', '2026-01-10T17:00:00Z', 1],
    ['exactly 6 h before the start', '2026-01-10T13:00:00Z', 1],
    ['7 h before the start', '2026-01-10T12:00:00Z', 0],
    ['after the start (roll call)', '2026-01-10T20:00:00Z', 0],
  ])('counts a «No vaig» answered %s as late cancel: %s', async (_label, respondedAt, expected) => {
    // 20:00 in Europe/Madrid is 19:00 UTC in January.
    const event = await db.dataSource.getRepository(Event).save({
      eventType: EventType.ASSAIG,
      title: 'Assaig',
      date: '2026-01-10' as unknown as Date,
      startTime: '20:00',
    });
    const person = await db.dataSource.getRepository(Person).save({ name: 'P', firstSurname: 'L', alias: 'late' });
    await db.dataSource.getRepository(Attendance).save({
      event: { id: event.id },
      person: { id: person.id },
      status: AttendanceStatus.NO_VAIG,
      respondedAt: new Date(respondedAt),
    });

    const summary = await service.recalculateSummary(event.id);

    expect(summary.lateCancel).toBe(expected);
  });

  it.each([
    ['no start time', null],
    ['an unreadable start time', '19h'],
  ])('counts no late cancel on an event with %s', async (_label, startTime) => {
    const event = await db.dataSource.getRepository(Event).save({
      eventType: EventType.ASSAIG,
      title: 'Assaig',
      date: '2026-01-10' as unknown as Date,
      startTime,
    });
    const person = await db.dataSource.getRepository(Person).save({ name: 'P', firstSurname: 'L', alias: 'late' });
    await db.dataSource.getRepository(Attendance).save({
      event: { id: event.id },
      person: { id: person.id },
      status: AttendanceStatus.NO_VAIG,
      // 20:00 in Europe/Madrid: inside the window an end-of-day start would open.
      respondedAt: new Date('2026-01-10T19:00:00Z'),
    });

    const summary = await service.recalculateSummary(event.id);

    expect(summary.declined).toBe(1);
    expect(summary.lateCancel).toBe(0);
  });
});
