import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { PushSubscriptionStatus, UserPushDevice } from '@muixer/shared';
import { User } from '../user/user.entity';
import { PushSubscription } from './entities/push-subscription.entity';
import { RegisterSubscriptionDto } from './dto/register-subscription.dto';
import { PushSubscriptionData } from './push-provider.interface';
import { PushSenderService } from './push-sender.service';

const MAX_ACTIVE_SUBSCRIPTIONS_PER_USER = 10;

/** What makes a subscription able to receive a push: it is on, and so is its account. */
const REACHABLE = { isActive: true, user: { isActive: true } };

@Injectable()
export class PushSubscriptionService {
  private readonly logger = new Logger(PushSubscriptionService.name);

  constructor(
    @InjectRepository(PushSubscription)
    private readonly repo: Repository<PushSubscription>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly sender: PushSenderService,
  ) {}

  async register(userId: string, dto: RegisterSubscriptionDto): Promise<PushSubscription> {
    const user = await this.userRepo.findOne({ where: { id: userId }, relations: ['person'] });
    if (!user?.person) {
      throw new ForbiddenException('Cal tenir un membre associat per subscriure\'s a les notificacions');
    }

    if (!dto.isEndpointAllowed()) {
      throw new BadRequestException('Endpoint de push no permès');
    }

    const existing = await this.repo.findOne({ where: { endpoint: dto.endpoint } });

    if (existing && existing.userId !== userId) {
      return this.handOver(existing, userId, dto);
    }

    if (existing) {
      // Upsert: if same user re-subscribes (e.g. keys rotated), update and re-enable.
      // Inactive = the member unsubscribed, an admin removed it, or the push service said 410.
      // None of those should come back on their own: only an explicit opt-in re-enables it.
      if (!existing.isActive && dto.silent) {
        return existing;
      }
      // Re-enabling a previously deactivated endpoint still counts against the device cap.
      if (!existing.isActive) {
        await this.assertUnderDeviceCap(userId);
      }
      await this.repo.update(existing.id, {
        keys: dto.keys,
        userAgent: dto.userAgent ?? null,
        isActive: true,
      });
      return this.repo.findOneOrFail({ where: { id: existing.id } });
    }

    await this.assertUnderDeviceCap(userId);
    return this.create(userId, dto);
  }

  /**
   * Someone else signed in on a device another account had subscribed (their session expired, so
   * logout never released it). The keys only exist in that browser, so matching them proves it is
   * the same device; the endpoint alone would not.
   */
  private async handOver(
    existing: PushSubscription,
    userId: string,
    dto: RegisterSubscriptionDto,
  ): Promise<PushSubscription> {
    if (existing.keys.p256dh !== dto.keys.p256dh || existing.keys.auth !== dto.keys.auth) {
      throw new BadRequestException('Endpoint ja registrat per un altre usuari');
    }
    // A removed device stays removed until someone asks for it explicitly, whoever is signed in.
    if (!existing.isActive && dto.silent) {
      return existing;
    }
    await this.assertUnderDeviceCap(userId);
    // A new row, so the previous owner's history (last push, age) does not follow the device.
    // In a transaction, so a failed insert does not leave the device with no registration at all.
    return this.repo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(PushSubscription);
      const { affected } = await repo.delete(existing.id);
      if (!affected) {
        // A simultaneous request from this device got there first.
        const taken = await repo.findOne({ where: { endpoint: dto.endpoint, userId } });
        if (taken) return taken;
      }
      return this.create(userId, dto, repo);
    });
  }

  private create(userId: string, dto: RegisterSubscriptionDto, repo = this.repo): Promise<PushSubscription> {
    const subscription = repo.create({
      userId,
      endpoint: dto.endpoint,
      keys: dto.keys,
      userAgent: dto.userAgent ?? null,
      isActive: true,
    });
    return repo.save(subscription);
  }

  /** Enforce max active subscriptions per user. */
  private async assertUnderDeviceCap(userId: string): Promise<void> {
    const activeCount = await this.repo.count({ where: { userId, isActive: true } });
    if (activeCount >= MAX_ACTIVE_SUBSCRIPTIONS_PER_USER) {
      throw new BadRequestException(`Màxim ${MAX_ACTIVE_SUBSCRIPTIONS_PER_USER} dispositius per usuari`);
    }
  }

  async unsubscribe(userId: string, endpoint: string): Promise<void> {
    const subscription = await this.repo.findOne({ where: { endpoint, userId } });
    if (!subscription) {
      throw new NotFoundException('Subscripció no trobada');
    }
    await this.repo.update(subscription.id, { isActive: false });
  }

  /** Devices that can receive a push, for the admin devices modal (none if the account is deactivated). Never exposes endpoint or keys. */
  async listActiveForUser(userId: string): Promise<UserPushDevice[]> {
    const rows = await this.repo.find({
      where: { userId, ...REACHABLE },
      order: { createdAt: 'DESC' },
    });
    return rows.map((r) => ({
      id: r.id,
      userAgent: r.userAgent,
      createdAt: r.createdAt.toISOString(),
      lastUsedAt: r.lastUsedAt ? r.lastUsedAt.toISOString() : null,
    }));
  }

  /** Deactivates one subscription, scoped to its owner. False when it is not the user's (or already off). */
  async deactivateForUser(userId: string, id: string): Promise<boolean> {
    const result = await this.repo.update({ id, userId, isActive: true }, { isActive: false });
    return (result.affected ?? 0) > 0;
  }

  /** Sends a test push to one of the user's subscriptions. Null when it is not the user's (or inactive). */
  async sendTest(userId: string, id: string): Promise<{ success: boolean; gone: boolean } | null> {
    const sub = await this.repo.findOne({ where: { id, userId, ...REACHABLE } });
    if (!sub) return null;
    const result = await this.sender.send(sub as unknown as PushSubscriptionData, {
      title: 'Notificació de prova',
      body: 'Este dispositiu rep les notificacions de MuixerApp.',
      icon: '/icons/icon-192.png',
    });
    const gone = result.gone === true;
    if (result.success) await this.markUsedMany([id]);
    else if (gone) await this.deactivateMany([id]);
    return { success: result.success, gone };
  }

  async getStatus(userId: string): Promise<PushSubscriptionStatus> {
    const deviceCount = await this.repo.count({ where: { userId, isActive: true } });
    return { isSubscribed: deviceCount > 0, deviceCount };
  }

  async findActiveByUserIds(userIds: string[]): Promise<PushSubscriptionData[]> {
    if (userIds.length === 0) return [];
    return this.repo.find({
      select: { id: true, userId: true, endpoint: true, keys: true },
      where: { userId: In(userIds), ...REACHABLE },
    }) as unknown as PushSubscriptionData[];
  }

  /** Distinct ids of active accounts that currently have at least one active subscription. */
  async findUserIdsWithActiveSubscriptions(): Promise<string[]> {
    const rows = await this.repo
      .createQueryBuilder('sub')
      .innerJoin('sub.user', 'u', 'u.isActive = true')
      .select('DISTINCT sub.user_id', 'userId')
      .where('sub.isActive = true')
      .getRawMany<{ userId: string }>();
    return rows.map((r) => r.userId);
  }

  /**
   * Batch variants of the per-subscription updates. One push to the whole colla resolves to
   * hundreds of subscriptions, and updating them one row at a time meant one UPDATE round trip
   * per device; both callers already hold the full id list once the sends have settled.
   */
  async deactivateMany(subscriptionIds: string[]): Promise<void> {
    if (subscriptionIds.length === 0) return;
    await this.repo.update({ id: In(subscriptionIds) }, { isActive: false });
    this.logger.warn(`Subscriptions deactivated (410 Gone): ${subscriptionIds.join(', ')}`);
  }

  async markUsedMany(subscriptionIds: string[]): Promise<void> {
    if (subscriptionIds.length === 0) return;
    await this.repo.update({ id: In(subscriptionIds) }, { lastUsedAt: new Date() });
  }

  /**
   * Called by cron: remove active subscriptions that never received a push in 90 days.
   * Inactive rows are kept on purpose: they are what stops a silent re-register from bringing a
   * removed device back.
   */
  async cleanupStale(): Promise<number> {
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);

    const result = await this.repo
      .createQueryBuilder()
      .delete()
      .where('"isActive" = true AND "lastUsedAt" IS NULL AND "createdAt" < :cutoff', { cutoff: ninetyDaysAgo })
      .execute();

    return result.affected ?? 0;
  }
}
