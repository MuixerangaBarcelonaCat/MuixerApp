import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { vi } from 'vitest';
import { ToastService } from '@muixer/ui';
import { PushSubscriptionService } from './push-subscription.service';

const mockSubscription = {
  endpoint: 'https://fcm.googleapis.com/push/test',
  toJSON: () => ({
    endpoint: 'https://fcm.googleapis.com/push/test',
    keys: { p256dh: 'abc123', auth: 'secret' },
  }),
  unsubscribe: vi.fn().mockResolvedValue(true),
};

const mockPushManager = {
  subscribe: vi.fn().mockResolvedValue(mockSubscription),
  getSubscription: vi.fn().mockResolvedValue(null),
};

const mockRegistration = { pushManager: mockPushManager };

// Spec files share a worker: put the real globals back, or push looks supported to the next file.
const GLOBALS = ['navigator', 'Notification', 'PushManager'] as const;
const originals = GLOBALS.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
afterAll(() => {
  for (const [name, descriptor] of originals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
});

Object.defineProperty(globalThis, 'navigator', {
  value: {
    serviceWorker: {
      ready: Promise.resolve(mockRegistration),
    },
    userAgent: 'Vitest/1.0',
  },
  configurable: true,
});

const defaultNotification = { permission: 'default', requestPermission: vi.fn().mockResolvedValue('granted') };

Object.defineProperty(globalThis, 'Notification', {
  value: defaultNotification,
  configurable: true,
});

Object.defineProperty(globalThis, 'PushManager', { value: {}, configurable: true });

describe('PushSubscriptionService', () => {
  const tick = () => new Promise((r) => setTimeout(r, 0));
  let service: PushSubscriptionService;
  let http: HttpTestingController;

  beforeEach(() => {
    try {
      localStorage.clear();
    } catch {
      /* no-op */
    }
    Object.defineProperty(globalThis, 'Notification', {
      value: defaultNotification,
      configurable: true,
    });
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(PushSubscriptionService);
    http = TestBed.inject(HttpTestingController);
    vi.clearAllMocks();
  });

  afterEach(() => {
    http.verify();
    Object.defineProperty(globalThis, 'Notification', {
      value: defaultNotification,
      configurable: true,
    });
  });

  it('pushSupported returns true when PushManager is in window', () => {
    expect(service.pushSupported()).toBe(true);
  });

  describe('checkStatus', () => {
    it('updates deviceCount from the API response', async () => {
      const promise = service.checkStatus();
      http.expectOne('/api/me/push-subscriptions/status').flush({ isSubscribed: true, deviceCount: 2 });
      await promise;
      expect(service.deviceCount()).toBe(2);
    });

    it('does not throw on API error', async () => {
      const promise = service.checkStatus();
      http.expectOne('/api/me/push-subscriptions/status').error(new ProgressEvent('error'));
      await expect(promise).resolves.not.toThrow();
    });
  });

  describe('requestPermissionAndSubscribe', () => {
    it('subscribes and registers when permission granted', async () => {
      const promise = service.requestPermissionAndSubscribe();
      await Promise.resolve();
      http.expectOne('/api/notifications/vapid-public-key').flush({ publicKey: 'test-key' });
      await new Promise((r) => setTimeout(r, 0));
      const req = http.expectOne('/api/me/push-subscriptions');
      expect(req.request.body.silent).toBeFalsy(); // explicit opt-in re-enables a removed device
      req.flush({ id: 'sub-1', isActive: true });
      await tick();
      http.expectOne('/api/me/push-subscriptions/status').flush({ isSubscribed: true, deviceCount: 1 });
      const result = await promise;
      expect(result).toBe(true);
      expect(service.isSubscribed()).toBe(true);
    });

    it('returns false when permission denied', async () => {
      Object.defineProperty(globalThis, 'Notification', {
        value: { permission: 'denied', requestPermission: vi.fn().mockResolvedValue('denied') },
        configurable: true,
      });
      const result = await service.requestPermissionAndSubscribe();
      expect(result).toBe(false);
      http.expectNone('/api/me/push-subscriptions');
    });

    describe('when it fails', () => {
      const errors = () =>
        TestBed.inject(ToastService)
          .toasts()
          .filter((t) => t.type === 'error')
          .map((t) => t.message);
      const GENERIC = "No s'han pogut activar les notificacions. Torneu a provar-ho més tard.";

      it('tells the member the reason the API gives', async () => {
        const promise = service.requestPermissionAndSubscribe();
        await Promise.resolve();
        http.expectOne('/api/notifications/vapid-public-key').flush({ publicKey: 'test-key' });
        await new Promise((r) => setTimeout(r, 0));
        http
          .expectOne('/api/me/push-subscriptions')
          .flush({ message: 'Cal tenir un membre associat' }, { status: 403, statusText: 'Forbidden' });

        expect(await promise).toBe(false);
        expect(errors()).toEqual(['Cal tenir un membre associat']);
      });

      it('shows a generic error when the browser refuses the subscription', async () => {
        mockPushManager.subscribe.mockRejectedValueOnce(new DOMException('push service error', 'AbortError'));
        const promise = service.requestPermissionAndSubscribe();
        await Promise.resolve();
        http.expectOne('/api/notifications/vapid-public-key').flush({ publicKey: 'test-key' });

        expect(await promise).toBe(false);
        expect(errors()).toEqual([GENERIC]);
      });

      it('shows a generic error, not the raw message, when the API breaks', async () => {
        const promise = service.requestPermissionAndSubscribe();
        await Promise.resolve();
        http.expectOne('/api/notifications/vapid-public-key').flush({ publicKey: 'test-key' });
        await new Promise((r) => setTimeout(r, 0));
        http
          .expectOne('/api/me/push-subscriptions')
          .flush({ message: 'Internal server error' }, { status: 500, statusText: 'Server Error' });

        expect(await promise).toBe(false);
        expect(errors()).toEqual([GENERIC]);
      });

      it('leaves the device off when the member turns it on and the API breaks', async () => {
        const promise = service.requestPermissionAndSubscribe();
        await Promise.resolve();
        http.expectOne('/api/notifications/vapid-public-key').flush({ publicKey: 'test-key' });
        await new Promise((r) => setTimeout(r, 0));
        http
          .expectOne('/api/me/push-subscriptions')
          .flush({ message: 'Internal server error' }, { status: 500, statusText: 'Server Error' });

        expect(await promise).toBe(false);
        expect(service.isSubscribed()).toBe(false);
      });

      it('shows a generic error when the push key cannot be loaded', async () => {
        const promise = service.requestPermissionAndSubscribe();
        await Promise.resolve();
        http.expectOne('/api/notifications/vapid-public-key').error(new ProgressEvent('error'));

        expect(await promise).toBe(false);
        expect(errors()).toEqual([GENERIC]);
      });
    });
  });

  describe('syncOnStartup', () => {
    it('fails without bothering the member, who did not ask for it', async () => {
      Object.defineProperty(globalThis, 'Notification', {
        value: { permission: 'granted', requestPermission: vi.fn() },
        configurable: true,
      });
      mockPushManager.subscribe.mockRejectedValueOnce(new DOMException('push service error', 'AbortError'));

      const promise = service.syncOnStartup();
      http.expectOne('/api/me/push-subscriptions/status').flush({ isSubscribed: false, deviceCount: 0 });
      await new Promise((r) => setTimeout(r, 0));
      http.expectOne('/api/notifications/vapid-public-key').flush({ publicKey: 'test-key' });
      await promise;

      expect(TestBed.inject(ToastService).toasts()).toEqual([]);
    });

    it('re-subscribes silently when permission is granted but the device has no subscription', async () => {
      Object.defineProperty(globalThis, 'Notification', {
        value: { permission: 'granted', requestPermission: vi.fn() },
        configurable: true,
      });

      const promise = service.syncOnStartup();
      http.expectOne('/api/me/push-subscriptions/status').flush({ isSubscribed: false, deviceCount: 0 });
      await new Promise((r) => setTimeout(r, 0));
      http.expectOne('/api/notifications/vapid-public-key').flush({ publicKey: 'test-key' });
      await new Promise((r) => setTimeout(r, 0));
      http.expectOne('/api/me/push-subscriptions').flush({ id: 'sub-1' });
      await tick();
      http.expectOne('/api/me/push-subscriptions/status').flush({ isSubscribed: true, deviceCount: 1 });
      await promise;

      expect(Notification.requestPermission).not.toHaveBeenCalled();
      expect(service.isSubscribed()).toBe(true);
    });

    it('a device an admin removed stays off: the silent sync says so and the server keeps it inactive', async () => {
      Object.defineProperty(globalThis, 'Notification', {
        value: { permission: 'granted', requestPermission: vi.fn() },
        configurable: true,
      });

      const promise = service.syncOnStartup();
      http.expectOne('/api/me/push-subscriptions/status').flush({ isSubscribed: false, deviceCount: 0 });
      await new Promise((r) => setTimeout(r, 0));
      http.expectOne('/api/notifications/vapid-public-key').flush({ publicKey: 'test-key' });
      await new Promise((r) => setTimeout(r, 0));
      const req = http.expectOne('/api/me/push-subscriptions');
      expect(req.request.body.silent).toBe(true);
      req.flush({ id: 'sub-1', isActive: false });
      await promise;

      expect(service.isSubscribed()).toBe(false);
      expect(service.deviceCount()).toBe(0);
    });

    it('does not prompt or subscribe when permission is still default', async () => {
      const promise = service.syncOnStartup();
      http.expectOne('/api/me/push-subscriptions/status').flush({ isSubscribed: false, deviceCount: 0 });
      await promise;

      http.expectNone('/api/me/push-subscriptions');
      expect(Notification.requestPermission).not.toHaveBeenCalled();
    });

    it('does not re-subscribe after the user unsubscribed in settings, even with permission granted', async () => {
      Object.defineProperty(globalThis, 'Notification', {
        value: { permission: 'granted', requestPermission: vi.fn() },
        configurable: true,
      });
      mockPushManager.getSubscription.mockResolvedValueOnce(mockSubscription);
      const unsub = service.unsubscribe();
      await new Promise((r) => setTimeout(r, 0));
      http.expectOne('/api/me/push-subscriptions').flush({});
      await tick();
      http.expectOne('/api/me/push-subscriptions/status').flush({ isSubscribed: false, deviceCount: 0 });
      await unsub;

      await service.syncOnStartup();

      http.expectNone('/api/me/push-subscriptions/status');
      http.expectNone('/api/me/push-subscriptions');
      http.expectNone('/api/notifications/vapid-public-key');
    });

    it('does not re-subscribe when the opt-out lands while the status call is in flight (host move)', async () => {
      Object.defineProperty(globalThis, 'Notification', {
        value: { permission: 'granted', requestPermission: vi.fn() },
        configurable: true,
      });

      const promise = service.syncOnStartup();
      localStorage.setItem('muixer_push_host_moved', 'true');
      http.expectOne('/api/me/push-subscriptions/status').flush({ isSubscribed: true, deviceCount: 1 });
      await tick();
      http.match('/api/notifications/vapid-public-key').forEach((r) => r.flush({ publicKey: 'test-key' }));
      await promise;

      http.expectNone('/api/me/push-subscriptions');
    });

    it('does not re-subscribe when the member opts out while the status call is in flight', async () => {
      Object.defineProperty(globalThis, 'Notification', {
        value: { permission: 'granted', requestPermission: vi.fn() },
        configurable: true,
      });

      const promise = service.syncOnStartup();
      localStorage.setItem('muixer_push_opted_out', 'true');
      http.expectOne('/api/me/push-subscriptions/status').flush({ isSubscribed: true, deviceCount: 1 });
      await tick();
      http.expectNone('/api/notifications/vapid-public-key');
      await promise;
    });

    it('drops a subscription that finished after the host-moved block landed', async () => {
      Object.defineProperty(globalThis, 'Notification', {
        value: { permission: 'granted', requestPermission: vi.fn() },
        configurable: true,
      });
      mockSubscription.unsubscribe.mockClear();

      const promise = service.syncOnStartup();
      http.expectOne('/api/me/push-subscriptions/status').flush({ isSubscribed: false, deviceCount: 0 });
      await new Promise((r) => setTimeout(r, 0));
      localStorage.setItem('muixer_push_host_moved', 'true');
      http.expectOne('/api/notifications/vapid-public-key').flush({ publicKey: 'test-key' });
      await promise;

      http.expectNone('/api/me/push-subscriptions');
      expect(mockSubscription.unsubscribe).toHaveBeenCalled();
      expect(service.isSubscribed()).toBe(false);
    });
  });

  describe('this device versus the account', () => {
    const granted = () =>
      Object.defineProperty(globalThis, 'Notification', {
        value: { permission: 'granted', requestPermission: vi.fn().mockResolvedValue('granted') },
        configurable: true,
      });

    it('is not subscribed just because another device of the account is', async () => {
      const promise = service.checkStatus();
      http.expectOne('/api/me/push-subscriptions/status').flush({ isSubscribed: true, deviceCount: 1 });
      await promise;

      expect(service.isSubscribed()).toBe(false);
      expect(service.deviceCount()).toBe(1);
    });

    it('registers silently at startup even when the account already has a device', async () => {
      granted();
      const promise = service.syncOnStartup();
      http.expectOne('/api/me/push-subscriptions/status').flush({ isSubscribed: true, deviceCount: 1 });
      await tick();
      http.expectOne('/api/notifications/vapid-public-key').flush({ publicKey: 'test-key' });
      await tick();
      const req = http.expectOne('/api/me/push-subscriptions');
      expect(req.request.body.silent).toBe(true);
      req.flush({ id: 'sub-1', isActive: true });
      await tick();
      http.expectOne('/api/me/push-subscriptions/status').flush({ isSubscribed: true, deviceCount: 2 });
      await promise;

      expect(service.isSubscribed()).toBe(true);
      expect(service.deviceCount()).toBe(2);
    });
  });

  describe('dismissBanner', () => {
    it('sets isDismissedRecently to true after dismissal', () => {
      expect(service.isDismissedRecently()).toBe(false);
      service.dismissBanner();
      expect(service.isDismissedRecently()).toBe(true);
    });
  });
});
