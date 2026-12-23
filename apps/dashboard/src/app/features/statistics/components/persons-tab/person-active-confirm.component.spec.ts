import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { allLucideIconsProvider } from '../../../../../testing/lucide-test-provider';
import { PersonActiveConfirmComponent } from './person-active-confirm.component';

describe('PersonActiveConfirmComponent', () => {
  const setup = (activate: boolean) => {
    TestBed.configureTestingModule({
      imports: [PersonActiveConfirmComponent],
      providers: [allLucideIconsProvider],
    });
    const fixture = TestBed.createComponent(PersonActiveConfirmComponent);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('alias', 'Carla');
    fixture.componentRef.setInput('activate', activate);
    fixture.detectChanges();
    return fixture;
  };

  const el = (fixture: ComponentFixture<PersonActiveConfirmComponent>) => fixture.nativeElement as HTMLElement;
  const button = (fixture: ComponentFixture<PersonActiveConfirmComponent>, text: string) =>
    Array.from(el(fixture).querySelectorAll('[data-testid="lib-modal-footer"] button')).find(
      (b) => b.textContent?.trim() === text,
    ) as HTMLButtonElement;

  it('asks before marking a person inactive and says what it changes', () => {
    const fixture = setup(false);
    expect(el(fixture).querySelector('dialog')?.open).toBe(true);
    expect(el(fixture).querySelector('h2')?.textContent).toBe('Marcar com a inactiva');
    expect(el(fixture).textContent).toContain('Voleu marcar Carla com a inactiva?');
    expect(button(fixture, 'Marcar com a inactiva')).toBeTruthy();
  });

  it('asks before marking a person active again', () => {
    const fixture = setup(true);
    expect(el(fixture).textContent).toContain('Voleu marcar Carla com a activa?');
    expect(button(fixture, 'Marcar com a activa')).toBeTruthy();
  });

  it('emits confirmed on the action button and cancelled on «Cancel·la»', () => {
    const fixture = setup(false);
    const confirmed = vi.fn();
    const cancelled = vi.fn();
    fixture.componentInstance.confirmed.subscribe(confirmed);
    fixture.componentInstance.cancelled.subscribe(cancelled);

    button(fixture, 'Cancel·la').click();
    expect(cancelled).toHaveBeenCalledTimes(1);
    expect(confirmed).not.toHaveBeenCalled();

    button(fixture, 'Marcar com a inactiva').click();
    expect(confirmed).toHaveBeenCalledTimes(1);
  });

  it('closing the dialog (Escape, backdrop, ✕) counts as cancelling', () => {
    const fixture = setup(false);
    const cancelled = vi.fn();
    fixture.componentInstance.cancelled.subscribe(cancelled);
    el(fixture).querySelector('dialog')?.dispatchEvent(new Event('close'));
    expect(cancelled).toHaveBeenCalledTimes(1);
  });
});
