import { linkedSignal, type Signal } from '@angular/core';

/**
 * The last value a resource resolved. A resource empties itself when its params change, so
 * reading `hasValue()` directly unmounts charts and lists on every pager click or filter change
 * and the page jumps; this keeps the previous result on screen (dim it with `isLoading()`).
 */
export function keepLast<T>(resource: {
  hasValue(): boolean;
  value(): T | undefined;
}): Signal<T | undefined> {
  return linkedSignal<T | undefined, T | undefined>({
    source: () => (resource.hasValue() ? resource.value() : undefined),
    computation: (value, previous) => value ?? previous?.value,
  });
}
