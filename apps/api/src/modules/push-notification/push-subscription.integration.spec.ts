import { Test, TestingModule } from '@nestjs/testing';
import { PushSubscriptionService } from './push-subscription.service';
import { PushSenderService } from './push-sender.service';
import { PushSubscription } from './entities/push-subscription.entity';
import { RegisterSubscriptionDto } from './dto/register-subscription.dto';
import { Person } from '../person/person.entity';
import { User } from '../user/user.entity';
import {
  IntegrationDb,
  setupIntegrationDb,
  teardownIntegrationDb,
  truncateAllTables,
  realRepositoryProviders,
} from '../../test-integration/integration-db';

/** Real-Postgres suite: which devices can receive a push, and which removed ones stay removed. */
describe('PushSubscriptionService (integration)', () => {
  let db: IntegrationDb;
  let service: PushSubscriptionService;

  beforeAll(async () => {
    db = await setupIntegrationDb();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PushSubscriptionService,
        ...realRepositoryProviders(db.dataSource, [PushSubscription, User]),
        { provide: PushSenderService, useValue: {} },
      ],
    }).compile();
    service = module.get(PushSubscriptionService);
  });

  afterAll(async () => {
    await teardownIntegrationDb(db);
  });

  afterEach(async () => {
    await truncateAllTables(db.dataSource);
  });

  const saveMember = async (alias: string, isActive = true) => {
    const person = await db.dataSource.getRepository(Person).save({ name: 'N', firstSurname: alias, alias });
    return db.dataSource.getRepository(User).save({ email: `${alias}@test.cat`, isActive, person });
  };

  const makeDto = (device: string, silent?: boolean) =>
    Object.assign(new RegisterSubscriptionDto(), {
      endpoint: `https://fcm.googleapis.com/push/${device}`,
      keys: { p256dh: 'p', auth: 'a' },
      silent,
    });

  describe('deactivated accounts', () => {
    it('are not listed as push recipients nor resolved to devices', async () => {
      const active = await saveMember('active');
      const gone = await saveMember('gone');
      await service.register(active.id, makeDto('active'));
      await service.register(gone.id, makeDto('gone'));
      await db.dataSource.getRepository(User).update(gone.id, { isActive: false });

      await expect(service.findUserIdsWithActiveSubscriptions()).resolves.toEqual([active.id]);
      const devices = await service.findActiveByUserIds([active.id, gone.id]);
      expect(devices.map((d) => d.endpoint)).toEqual([makeDto('active').endpoint]);
    });
  });

  describe('devices of a deactivated account', () => {
    it('are neither listed nor sent a test push', async () => {
      const gone = await saveMember('gone');
      const sub = await service.register(gone.id, makeDto('gone'));
      await db.dataSource.getRepository(User).update(gone.id, { isActive: false });

      await expect(service.listActiveForUser(gone.id)).resolves.toEqual([]);
      await expect(service.sendTest(gone.id, sub.id)).resolves.toBeNull();
      await expect(service.getStatus(gone.id)).resolves.toEqual({ isSubscribed: true, deviceCount: 1 });
    });
  });

  describe('a device signed in with another account', () => {
    it('is handed over when the keys match, so the previous owner stops receiving there', async () => {
      const ana = await saveMember('ana');
      const pau = await saveMember('pau');
      await service.register(ana.id, makeDto('shared'));

      const sub = await service.register(pau.id, makeDto('shared', true));

      expect(sub).toMatchObject({ userId: pau.id, isActive: true });
      await expect(service.findActiveByUserIds([ana.id])).resolves.toEqual([]);
    });

    it('is rejected when the keys differ', async () => {
      const ana = await saveMember('ana');
      const pau = await saveMember('pau');
      await service.register(ana.id, makeDto('shared'));
      const other = Object.assign(makeDto('shared'), { keys: { p256dh: 'x', auth: 'y' } });

      await expect(service.register(pau.id, other)).rejects.toThrow('Endpoint ja registrat');
    });

    it('stays removed on a silent register, and is handed over on an explicit one', async () => {
      const ana = await saveMember('ana');
      const pau = await saveMember('pau');
      const sub = await service.register(ana.id, makeDto('shared'));
      await service.deactivateForUser(ana.id, sub.id);

      await expect(service.register(pau.id, makeDto('shared', true))).resolves.toMatchObject({ isActive: false });
      await expect(service.register(pau.id, makeDto('shared'))).resolves.toMatchObject({
        userId: pau.id,
        isActive: true,
      });
    });
  });

  describe('handover safety', () => {
    it('keeps the previous registration when the new one cannot be saved', async () => {
      const ana = await saveMember('ana');
      const pau = await saveMember('pau');
      const sub = await service.register(ana.id, makeDto('shared'));
      const tooLong = Object.assign(makeDto('shared'), { userAgent: 'x'.repeat(600) });

      await expect(service.register(pau.id, tooLong)).rejects.toThrow();
      await expect(service.listActiveForUser(ana.id)).resolves.toEqual([expect.objectContaining({ id: sub.id })]);
    });

    it('survives the same device registering twice at once', async () => {
      const ana = await saveMember('ana');
      const pau = await saveMember('pau');
      await service.register(ana.id, makeDto('shared'));

      await Promise.all([service.register(pau.id, makeDto('shared', true)), service.register(pau.id, makeDto('shared'))]);

      await expect(service.listActiveForUser(pau.id)).resolves.toHaveLength(1);
      await expect(service.listActiveForUser(ana.id)).resolves.toHaveLength(0);
    });
  });

  describe('cleanupStale', () => {
    it.each([
      ['that had received pushes', new Date()],
      ['that never received a push', null],
    ])('keeps a removed device %s removed after a silent re-register', async (_label, lastUsedAt) => {
      const user = await saveMember('member');
      const sub = await service.register(user.id, makeDto('old'));
      await db.dataSource.query(
        `UPDATE push_subscriptions SET "isActive" = false, "lastUsedAt" = $1,
           "createdAt" = now() - interval '200 days', "updatedAt" = now() - interval '200 days'
         WHERE id = $2`,
        [lastUsedAt, sub.id],
      );

      await service.cleanupStale();
      const again = await service.register(user.id, makeDto('old', true));

      expect(again.isActive).toBe(false);
    });

    it('still purges active devices that never received a push in 90 days', async () => {
      const user = await saveMember('member');
      const sub = await service.register(user.id, makeDto('idle'));
      await db.dataSource.query(
        `UPDATE push_subscriptions SET "createdAt" = now() - interval '100 days' WHERE id = $1`,
        [sub.id],
      );

      await service.cleanupStale();

      await expect(service.getStatus(user.id)).resolves.toEqual({ isSubscribed: false, deviceCount: 0 });
    });
  });
});
