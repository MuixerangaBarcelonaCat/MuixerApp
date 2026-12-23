import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { keepLast } from './keep-last.util';

describe('keepLast', () => {
  it('keeps the previous value while the resource has none', () => {
    TestBed.runInInjectionContext(() => {
      const state = signal<number | undefined>(1);
      const last = keepLast<number>({
        hasValue: () => state() !== undefined,
        value: () => state(),
      });
      expect(last()).toBe(1);
      state.set(undefined);
      expect(last()).toBe(1);
      state.set(2);
      expect(last()).toBe(2);
    });
  });

  it('is undefined until a first value arrives', () => {
    TestBed.runInInjectionContext(() => {
      const last = keepLast<number>({
        hasValue: () => false,
        value: () => undefined,
      });
      expect(last()).toBeUndefined();
    });
  });
});
