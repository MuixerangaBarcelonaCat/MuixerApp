import { TestBed } from '@angular/core/testing';
import { ScopePagerComponent } from './scope-pager.component';

const SEASONS = [
  { id: 's1', name: '2024-25' },
  { id: 's2', name: '2025-26' },
  { id: 's3', name: '2026-27' },
];

describe('ScopePagerComponent', () => {
  const setup = (value: string | null, showTotal = true, seasons = SEASONS) => {
    const fixture = TestBed.createComponent(ScopePagerComponent);
    fixture.componentRef.setInput('seasons', seasons);
    fixture.componentRef.setInput('value', value);
    fixture.componentRef.setInput('showTotal', showTotal);
    const emitted: (string | null)[] = [];
    fixture.componentInstance.valueChange.subscribe((v) => emitted.push(v));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const click = (testId: string) =>
      el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"] button`)!.click();
    const isDisabled = (testId: string) =>
      el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"] button`)!.disabled;
    return { el, emitted, click, isDisabled };
  };

  it('shows the label of the selected season and «Total» when null', () => {
    expect(setup('s2').el.textContent).toContain('2025-26');
    expect(setup(null).el.querySelector('[aria-live]')?.textContent?.trim()).toBe('Total');
  });

  it('from Total, previous goes to the newest season and next is disabled', () => {
    const { emitted, click, isDisabled } = setup(null);
    expect(isDisabled('scope-next')).toBe(true);
    click('scope-prev');
    expect(emitted).toEqual(['s3']);
  });

  it('steps between seasons and disables the arrows at both ends', () => {
    const middle = setup('s2');
    middle.click('scope-prev');
    middle.click('scope-next');
    expect(middle.emitted).toEqual(['s1', 's3']);
    expect(setup('s1').isDisabled('scope-prev')).toBe(true);
    expect(setup('s3').isDisabled('scope-next')).toBe(true);
  });

  it('the Total button emits null; showTotal=false hides it', () => {
    const { el, emitted } = setup('s2');
    el.querySelector<HTMLButtonElement>('[data-testid="scope-total"] button')!.click();
    expect(emitted).toEqual([null]);
    expect(setup('s2', false).el.querySelector('[data-testid="scope-total"]')).toBeNull();
  });

  it('without Total, an unknown or null value shows the newest season and disables next', () => {
    const { el, isDisabled } = setup(null, false);
    expect(el.textContent).toContain('2026-27');
    expect(isDisabled('scope-next')).toBe(true);
  });

  it('with no seasons both arrows are disabled', () => {
    const { isDisabled } = setup(null, true, []);
    expect(isDisabled('scope-prev')).toBe(true);
    expect(isDisabled('scope-next')).toBe(true);
  });
});
