import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { PushSubscriptionStatus } from '@muixer/shared';
import { ToastService } from '@muixer/ui';

const PUSH_DISMISSED_KEY = 'muixer_push_dismissed_at';
const PUSH_DISMISS_DAYS = 7;
/** Set when the user explicitly turns notifications off in settings — blocks silent startup re-subscribe. */
const PUSH_OPTED_OUT_KEY = 'muixer_push_opted_out';
/**
 * Set by the old host once the PWA has moved (HostMovedComponent): blocks silent re-subscribe on this
 * origin. Separate from the user's opt-out so the host check can lift it if PWA_PUBLIC_URL is rolled back.
 */
export const PUSH_HOST_MOVED_KEY = 'muixer_push_host_moved';

@Injectable({ providedIn: 'root' })
export class PushSubscriptionService {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);

  private readonly _permission = signal<NotificationPermission>(this.readPermission());
  private readonly _isSubscribed = signal(false);
  private readonly _deviceCount = signal(0);
  private readonly _dismissedAt = signal<number | null>(this.readDismissedTimestamp());
  private cachedVapidKey: string | null = null;

  readonly pushSupported = computed(() => this.isPushSupported());
  readonly pushPermission = this._permission.asReadonly();
  /** Whether *this* device receives the signed-in account's pushes — not whether any of theirs does. */
  readonly isSubscribed = this._isSubscribed.asReadonly();
  /** Devices of the account, this one included. */
  readonly deviceCount = this._deviceCount.asReadonly();

  /** Whether the user already dismissed the banner and the cooldown is still active. */
  readonly isDismissedRecently = computed(() => {
    const dismissedMs = this._dismissedAt();
    if (!dismissedMs) return false;
    const cooldownMs = PUSH_DISMISS_DAYS * 24 * 60 * 60 * 1000;
    return Date.now() - dismissedMs < cooldownMs;
  });

  async checkStatus(): Promise<void> {
    if (!this.isPushSupported()) return;
    this._permission.set(this.readPermission());
    try {
      const status = await firstValueFrom(
        this.http.get<PushSubscriptionStatus>('/api/me/push-subscriptions/status'),
      );
      // `status.isSubscribed` is about the account; this device's state only comes from registering it.
      this._deviceCount.set(status.deviceCount);
    } catch {
      // Non-critical: status check failure doesn't break the app.
    }
  }

  /**
   * Called on app startup. Refreshes status and, if the browser permission is already granted,
   * registers this device silently (no native prompt): that is what tells whether it is on, and
   * takes it over from a previous account. When the permission is still `default`, does nothing —
   * the banner drives the first opt-in.
   */
  async syncOnStartup(): Promise<void> {
    if (!this.isPushSupported()) return;
    if (this.isSyncBlocked()) return;
    await this.checkStatus();
    if (this.readPermission() !== 'granted') return;
    // Re-check: an opt-out or a host move may have landed while the status call was in flight.
    if (this.isSyncBlocked()) return;

    await this.subscribeAndRegister(true);
  }

  async requestPermissionAndSubscribe(): Promise<boolean> {
    if (!this.isPushSupported()) return false;

    const permission = await Notification.requestPermission();
    this._permission.set(permission);
    if (permission !== 'granted') return false;

    return this.subscribeAndRegister();
  }

  async unsubscribe(): Promise<void> {
    this.setItem(PUSH_OPTED_OUT_KEY, 'true');
    const registration = await navigator.serviceWorker.ready;
    await this.dropDevice(await registration.pushManager.getSubscription());
    await this.checkStatus();
  }

  /**
   * Called on logout, while the session is still valid, so the next person on a shared device
   * doesn't get this account's pushes. Not an opt-out: the next sign-in re-subscribes on its own.
   * Never rejects — logout must always go through.
   */
  async releaseDevice(): Promise<void> {
    try {
      // getRegistration, not `ready`: `ready` never settles when no worker is registered.
      const registration = await navigator.serviceWorker.getRegistration();
      await this.dropDevice(await registration?.pushManager.getSubscription());
      this._deviceCount.set(0);
    } catch {
      // Nothing to do: the API deactivates a dead endpoint on the next send (410).
    }
  }

  private async dropDevice(existing: PushSubscription | null | undefined): Promise<void> {
    if (existing) {
      const endpoint = existing.endpoint;
      // Independent steps: if the browser refuses, the API must still stop sending to this endpoint.
      await existing.unsubscribe().catch(() => false);

      try {
        await firstValueFrom(
          this.http.delete('/api/me/push-subscriptions', { body: { endpoint } }),
        );
      } catch {
        // Already unsubscribed client-side; backend will deactivate eventually.
      }
    }

    this._isSubscribed.set(false);
  }

  private isSyncBlocked(): boolean {
    return this.getItem(PUSH_OPTED_OUT_KEY) === 'true' || this.getItem(PUSH_HOST_MOVED_KEY) === 'true';
  }

  dismissBanner(): void {
    const now = Date.now();
    this.setItem(PUSH_DISMISSED_KEY, String(now));
    this._dismissedAt.set(now);
  }

  /**
   * `silent`: startup sync, not asked by the member — the API won't re-enable a device that was
   * removed, and a failure isn't reported.
   */
  private async subscribeAndRegister(silent = false): Promise<boolean> {
    try {
      const vapidKey = await this.getVapidPublicKey();
      if (!vapidKey) throw new Error('No VAPID public key');

      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: this.urlBase64ToUint8Array(vapidKey) as BufferSource,
      });
      // The app moved host while this was in flight: don't register the old origin.
      if (this.getItem(PUSH_HOST_MOVED_KEY) === 'true') {
        await subscription.unsubscribe();
        return false;
      }

      const { endpoint, keys } = subscription.toJSON() as {
        endpoint: string;
        keys: { p256dh: string; auth: string };
      };

      const res = await firstValueFrom(
        this.http.post<{ id: string; isActive?: boolean }>('/api/me/push-subscriptions', {
          endpoint,
          keys,
          userAgent: navigator.userAgent.slice(0, 255),
          ...(silent ? { silent: true } : {}),
        }),
      );
      if (res?.isActive === false) {
        this._isSubscribed.set(false);
        return false;
      }

      this.removeItem(PUSH_OPTED_OUT_KEY);
      this._isSubscribed.set(true);
      await this.checkStatus();
      return true;
    } catch (err) {
      // At startup, offline or a server hiccup says nothing about the device: keep it on if it has
      // a subscription. A refusal (4xx) does mean it is not ours. When the member is turning it on,
      // any failure leaves it off, as the error says.
      if (silent && err instanceof HttpErrorResponse && (err.status === 0 || err.status >= 500)) {
        this._isSubscribed.set(true);
      }
      if (!silent) this.toast.error(this.subscribeErrorMessage(err));
      return false;
    }
  }

  /** The API explains its 4xx in Catalan (e.g. no linked member); browser, network and 5xx errors don't. */
  private subscribeErrorMessage(err: unknown): string {
    if (err instanceof HttpErrorResponse && err.status < 500 && typeof err.error?.message === 'string') {
      return err.error.message;
    }
    return "No s'han pogut activar les notificacions. Torneu a provar-ho més tard.";
  }

  private async getVapidPublicKey(): Promise<string | null> {
    if (this.cachedVapidKey) return this.cachedVapidKey;
    try {
      const { publicKey } = await firstValueFrom(
        this.http.get<{ publicKey: string }>('/api/notifications/vapid-public-key'),
      );
      this.cachedVapidKey = publicKey;
      return publicKey;
    } catch {
      return null;
    }
  }

  private isPushSupported(): boolean {
    return typeof window !== 'undefined' && 'PushManager' in window && 'serviceWorker' in navigator;
  }

  private readPermission(): NotificationPermission {
    try {
      return typeof Notification !== 'undefined' ? Notification.permission : 'default';
    } catch {
      return 'default';
    }
  }

  private urlBase64ToUint8Array(base64String: string): Uint8Array {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = atob(base64);
    return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
  }

  private readDismissedTimestamp(): number | null {
    try {
      const raw = localStorage.getItem(PUSH_DISMISSED_KEY);
      return raw ? Number(raw) : null;
    } catch {
      return null;
    }
  }

  private getItem(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private setItem(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      // localStorage unavailable (private mode) — dismiss state just won't persist.
    }
  }

  private removeItem(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      // localStorage unavailable — nothing to clear.
    }
  }
}
