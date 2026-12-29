import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { PushSubscriptionService } from '../../../../core/services/push-subscription.service';
import { PushSettingsComponent } from './push-settings.component';

const nextTask = () => new Promise<void>((r) => setTimeout(r, 0));

const tickCheckbox = async (subscribeSucceeds: boolean): Promise<HTMLInputElement> => {
  const isSubscribed = signal(false);
  TestBed.configureTestingModule({
    imports: [PushSettingsComponent],
    providers: [
      {
        provide: PushSubscriptionService,
        useValue: {
          pushSupported: signal(true),
          pushPermission: signal<NotificationPermission>('default'),
          isSubscribed,
          deviceCount: signal(1),
          checkStatus: vi.fn().mockResolvedValue(undefined),
          requestPermissionAndSubscribe: async () => {
            await nextTask();
            isSubscribed.set(subscribeSucceeds);
            return subscribeSucceeds;
          },
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(PushSettingsComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  const checkbox: HTMLInputElement = fixture.nativeElement.querySelector('input[type="checkbox"]');

  checkbox.click();
  fixture.detectChanges();
  expect(checkbox.checked).toBe(true);
  await nextTask();
  await nextTask();
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return checkbox;
};

describe('PushSettingsComponent', () => {
  it('unticks the checkbox when the subscription fails', async () => {
    expect((await tickCheckbox(false)).checked).toBe(false);
  });

  it('keeps the checkbox ticked when the subscription succeeds', async () => {
    expect((await tickCheckbox(true)).checked).toBe(true);
  });
});
