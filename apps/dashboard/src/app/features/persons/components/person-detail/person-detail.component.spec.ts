import { PersonAssignmentEntry } from '@muixer/pinyes-render';
import { TagCategory, UserRole } from '@muixer/shared';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { DelegateType } from '@muixer/shared';
import { PersonDetailComponent } from './person-detail.component';
import { PersonService } from '../../services/person.service';
import { Person } from '../../models/person.model';
import { PersonDelegateService, PersonDelegateItem } from '../../services/person-delegate.service';
import { TagService } from '../../../config/services/tag.service';
import { NodeAssignmentService } from '../../../pinyes/services/node-assignment.service';
import { SeasonService } from '../../../events/services/season.service';
import { allLucideIconsProvider } from '../../../../../testing/lucide-test-provider';
import { ToastService } from '@muixer/ui';
import { signal } from '@angular/core';
import { CollaSettings, DEFAULT_COLLA_SETTINGS } from '@muixer/shared';
import { CollaSettingsService } from '../../../../core/services/colla-settings.service';
import { AuthService } from '../../../../core/auth/services/auth.service';
import { Router } from '@angular/router';

const makePerson = (overrides: Partial<Person> = {}): Person => ({
  id: 'p1',
  name: 'N',
  firstSurname: 'S',
  secondSurname: null,
  alias: 'A',
  phone: null,
  birthDate: null,
  shoulderHeight: null,
  gender: null,
  isXicalla: false,
  isMember: false,
  availability: 'AVAILABLE' as Person['availability'],
  onboardingStatus: 'IN_PROGRESS' as Person['onboardingStatus'],
  shirtDate: null,
  notes: null,
  notesEmoji: null,
  isActive: true,
  positions: [],
  user: null,
  tagCompliance: { ok: true, missing: [] },
  attendedCount: 0,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  ...overrides,
});

const makeHistoryEntry = (overrides: Partial<PersonAssignmentEntry> = {}): PersonAssignmentEntry => ({
  eventId: 'event-1',
  eventTitle: 'Diada',
  eventDate: '2026-05-10',
  eventType: 'ACTUACIO',
  segmentName: 'Bloc 1',
  instanceId: 'instance-1',
  figureName: 'Muixeranga de 5',
  figureSlug: 'muixeranga-de-5',
  nodeLabel: 'Mans',
  positionType: 'mans',
  zone: 'PINYA',
  z: 0,
  renglaPosition: null,
  ...overrides,
});

describe('PersonDetailComponent', () => {
  let fixture: ComponentFixture<PersonDetailComponent>;
  let component: PersonDetailComponent;
  let mockDelegateService: {
    getByPerson: ReturnType<typeof vi.fn>;
    removeDelegate: ReturnType<typeof vi.fn>;
    updateDelegate: ReturnType<typeof vi.fn>;
  };
  const collaSettings = signal<CollaSettings>(DEFAULT_COLLA_SETTINGS);
  const isAdmin = signal(false);
  let mockPersonService: {
    getOne: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    createInviteLink: ReturnType<typeof vi.fn>;
    getDeletionCheck: ReturnType<typeof vi.fn>;
    deletePermanently: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    mockDelegateService = {
      getByPerson: vi.fn().mockReturnValue(of([])),
      removeDelegate: vi.fn().mockReturnValue(of(void 0)),
      updateDelegate: vi.fn().mockReturnValue(of(null)),
    };
    mockPersonService = {
      getOne: vi.fn().mockReturnValue(of({ id: 'p1', positions: [], shoulderHeight: null })),
      update: vi.fn().mockReturnValue(of({ id: 'p1', positions: [], shoulderHeight: null })),
      createInviteLink: vi.fn().mockReturnValue(
        of({ inviteUrl: 'http://localhost:4300/activate?token=abc', expiresAt: '2026-01-01T00:00:00Z' }),
      ),
      getDeletionCheck: vi.fn(),
      deletePermanently: vi.fn().mockReturnValue(of(void 0)),
    };

    await TestBed.configureTestingModule({
      imports: [PersonDetailComponent],
      providers: [
        allLucideIconsProvider,
        { provide: PersonService, useValue: mockPersonService },
        { provide: TagService, useValue: { getAll: () => of([]) } },
        { provide: NodeAssignmentService, useValue: { getPersonHistory: () => of({ data: [], meta: { total: 0, page: 1, limit: 20 } }) } },
        { provide: SeasonService, useValue: { getAll: () => of({ data: [] }) } },
        { provide: PersonDelegateService, useValue: mockDelegateService },
        { provide: CollaSettingsService, useValue: { settings: collaSettings } },
        { provide: AuthService, useValue: { isAdmin } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ id: 'p1' }) },
            paramMap: of(convertToParamMap({ id: 'p1' })),
          },
        },
      ],
    }).compileComponents();

    collaSettings.set(DEFAULT_COLLA_SETTINGS);
    isAdmin.set(false);
    fixture = TestBed.createComponent(PersonDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('permanent deletion', () => {
    const noBlockers = { assignments: 0, attendances: 0, hasUser: false, menteeCount: 0 };
    const editAs = (admin: boolean) => {
      isAdmin.set(admin);
      component.person.set(makePerson());
      component.editing.set(true);
      fixture.detectChanges();
    };
    const deleteButton = (): HTMLButtonElement | undefined =>
      (Array.from(fixture.nativeElement.querySelectorAll('[data-delete-person] button')) as HTMLButtonElement[])[0];
    const modalText = () => (fixture.nativeElement.querySelector('[data-delete-person-modal]') as HTMLElement).textContent ?? '';
    const confirmButton = () =>
      fixture.nativeElement.querySelector('[data-delete-person-confirm] button') as HTMLButtonElement | null;

    it('is not offered to a technician', () => {
      editAs(false);
      expect(deleteButton()).toBeUndefined();
    });

    it('is offered to an admin only while editing', () => {
      editAs(true);
      expect(deleteButton()?.textContent?.trim()).toBe('Elimina');
      component.editing.set(false);
      fixture.detectChanges();
      expect(deleteButton()).toBeUndefined();
    });

    it('explains why a person with history cannot be deleted, without a confirm button', () => {
      mockPersonService.getDeletionCheck.mockReturnValue(
        of({ canDelete: false, blockers: { ...noBlockers, attendances: 3, hasUser: true } }),
      );
      editAs(true);
      deleteButton()!.click();
      fixture.detectChanges();

      expect(mockPersonService.getDeletionCheck).toHaveBeenCalledWith('p1');
      expect(modalText()).toContain("Té 3 registres d'assistència.");
      expect(modalText()).toContain("Té un compte d'usuari vinculat.");
      expect(confirmButton()).toBeNull();
    });

    it('asks for the deletion check only once while one is in flight', () => {
      const pending = new Subject<{ canDelete: boolean; blockers: typeof noBlockers }>();
      mockPersonService.getDeletionCheck.mockReturnValue(pending);
      editAs(true);

      component.openDeletePerson();
      component.openDeletePerson();
      expect(mockPersonService.getDeletionCheck).toHaveBeenCalledTimes(1);

      pending.next({ canDelete: true, blockers: noBlockers });
      component.openDeletePerson();
      expect(mockPersonService.getDeletionCheck).toHaveBeenCalledTimes(2);
    });

    it('deletes after confirmation and goes back to the list', () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      mockPersonService.getDeletionCheck.mockReturnValue(of({ canDelete: true, blockers: noBlockers }));
      editAs(true);
      deleteButton()!.click();
      fixture.detectChanges();

      expect(modalText()).toContain('no es pot desfer');
      confirmButton()!.click();

      expect(mockPersonService.deletePermanently).toHaveBeenCalledWith('p1');
      expect(navigate).toHaveBeenCalledWith(['/persons']);
    });
  });

  describe('xicalla', () => {
    const yearsAgo = (n: number) => `${new Date().getFullYear() - n}-01-01`;

    const editPerson = (overrides: Partial<Person>) => {
      component.person.set(makePerson(overrides));
      component.cancelEditing();
      component.startEditing();
      fixture.detectChanges();
    };

    const xicallaCheckbox = (): HTMLInputElement => {
      const labels = Array.from(fixture.nativeElement.querySelectorAll('lib-checkbox')) as HTMLElement[];
      const host = labels.find((l) => l.textContent?.trim() === 'Xicalla')!;
      return host.querySelector('input[type="checkbox"]') as HTMLInputElement;
    };

    const setBirthDate = (value: string) => {
      component.form.controls.birthDate.setValue(value);
      fixture.detectChanges();
    };

    const sentPayload = () => {
      component.save();
      return mockPersonService.update.mock.calls.at(-1)![1];
    };

    it('labels the view-mode badge «Xicalla»', () => {
      component.person.set(makePerson({ isXicalla: true }));
      fixture.detectChanges();
      const badges = Array.from(fixture.nativeElement.querySelectorAll('lib-badge')) as HTMLElement[];
      expect(badges.some((b) => b.textContent?.trim() === 'Xicalla')).toBe(true);
      expect(fixture.nativeElement.textContent).not.toContain('Menor de 16');
    });

    it('lets the flag be set by hand when there is no birth date, and sends it', () => {
      editPerson({ birthDate: null, isXicalla: false });
      expect(xicallaCheckbox().disabled).toBe(false);

      component.form.controls.isXicalla.setValue(true);
      expect(sentPayload()).toMatchObject({ birthDate: null, isXicalla: true });
    });

    it('works the flag out from the birth date, read-only, and does not send it', () => {
      editPerson({ birthDate: yearsAgo(8), isXicalla: true });

      expect(xicallaCheckbox().disabled).toBe(true);
      expect(xicallaCheckbox().checked).toBe(true);
      expect(fixture.nativeElement.textContent).toContain('Es calcula a partir de la data de naixement.');
      expect(sentPayload()).not.toHaveProperty('isXicalla');
    });

    it('updates the worked-out flag as the birth date is edited', () => {
      editPerson({ birthDate: yearsAgo(8), isXicalla: true });
      setBirthDate(yearsAgo(40));
      expect(xicallaCheckbox().checked).toBe(false);
    });

    it('keeps the value on screen when the birth date is cleared, and lets it be edited', () => {
      editPerson({ birthDate: yearsAgo(8), isXicalla: true });
      setBirthDate('');

      expect(xicallaCheckbox().disabled).toBe(false);
      expect(xicallaCheckbox().checked).toBe(true);
      expect(sentPayload()).toMatchObject({ birthDate: null, isXicalla: true });
    });

    it('judges the age with the colla age of majority', () => {
      collaSettings.set({ ...DEFAULT_COLLA_SETTINGS, majorityAge: 10 });
      editPerson({ birthDate: yearsAgo(12), isXicalla: false });
      expect(xicallaCheckbox().checked).toBe(false);

      collaSettings.set({ ...DEFAULT_COLLA_SETTINGS, majorityAge: 16 });
      fixture.detectChanges();
      expect(xicallaCheckbox().checked).toBe(true);
    });
  });

  describe('Historial de pinyes table', () => {
    it('does not render a Zona column', () => {
      component.historyEntries.set([makeHistoryEntry()]);
      fixture.detectChanges();

      const headers = Array.from(fixture.nativeElement.querySelectorAll('th')).map(
        (th) => (th as HTMLElement).textContent?.trim(),
      );
      expect(headers).not.toContain('Zona');
    });

    it('shows the cordon number next to the position label', () => {
      component.historyEntries.set([makeHistoryEntry({ nodeLabel: 'Mans', renglaPosition: 2 })]);
      fixture.detectChanges();

      const cell = fixture.nativeElement.querySelector('tbody tr td:nth-child(5)');
      expect(cell.textContent.trim()).toBe('Mans C2');
    });

    it('shows only the label when there is no cordon', () => {
      component.historyEntries.set([makeHistoryEntry({ nodeLabel: 'Mans', renglaPosition: null })]);
      fixture.detectChanges();

      const cell = fixture.nativeElement.querySelector('tbody tr td:nth-child(5)');
      expect(cell.textContent.trim()).toBe('Mans');
    });
  });

  describe('responsive button rows (WI-06, PE-M2)', () => {
    it('lets the header row wrap instead of cutting off the header buttons on narrow viewports', () => {
      const headerRow = fixture.nativeElement.querySelector('div.space-y-4 > div.flex.items-center.gap-3') as HTMLElement;
      expect(headerRow.className).toContain('flex-wrap');
    });

    it('lets the header button group itself wrap when several buttons/messages are shown at once', () => {
      const editButton = Array.from(fixture.nativeElement.querySelectorAll('button')).find(
        (btn) => (btn as HTMLElement).textContent?.trim() === 'Edita',
      ) as HTMLElement;
      // lib-button's host is `display: contents`, so the real <button> nests one level deeper
      // in the DOM than it visually renders — .closest() walks past that wrapper to find the
      // actual flex-wrap container, matching the real (CSS) layout rather than the DOM shape.
      expect(editButton.closest('.flex-wrap')?.className).toContain('flex-wrap');
    });

    it('lets the "Informació de la colla" button row wrap instead of cutting off "Defineix adult responsable"', () => {
      component.editing.set(true);
      fixture.detectChanges();
      const linkButton = Array.from(fixture.nativeElement.querySelectorAll('button')).find(
        (btn) => (btn as HTMLElement).textContent?.trim() === 'Defineix adult responsable',
      ) as HTMLElement;
      // lib-button's host is `display: contents`, so the real <button> nests one level deeper
      // in the DOM than it visually renders — .closest() walks past that wrapper to find the
      // actual flex-wrap container, matching the real (CSS) layout rather than the DOM shape.
      expect(linkButton.closest('.flex-wrap')?.className).toContain('flex-wrap');
    });
  });

  // WI-05/PE-M3's original concern (squeezing a long label next to its field on mobile) can no
  // longer happen at all: the edit form's fields moved to lib-input/lib-select, which always
  // stack the label above the field, on every viewport — no responsive breakpoint to verify here
  // anymore, and the always-stacked contract itself is covered by lib-input/lib-select's own specs.

  describe('availability is hidden', () => {
    it('does not show Disponibilitat in view mode', () => {
      component.person.set(makePerson());
      component.editing.set(false);
      fixture.detectChanges();

      expect(fixture.nativeElement.textContent).not.toContain('Disponibilitat');
    });

    it('does not offer the Disponibilitat select in edit mode', () => {
      component.person.set(makePerson());
      component['patchForm'](makePerson());
      component.editing.set(true);
      fixture.detectChanges();

      expect(fixture.nativeElement.textContent).not.toContain('Disponibilitat');
      expect(fixture.nativeElement.querySelector('select')?.textContent ?? '').not.toContain('Baixa llarga');
    });
  });

  describe('edit-mode tag grouping', () => {
    const makeTag = (id: string, name: string, category: TagCategory) => ({
      id, name, slug: id, shortDescription: null, longDescription: null, color: '#888',
      category, positionTypes: [], personCount: 0,
    });

    const groupTexts = (): Record<string, string[]> => {
      const groups = Array.from(fixture.nativeElement.querySelectorAll('[data-tag-group]')) as HTMLElement[];
      return Object.fromEntries(
        groups.map((g) => [
          g.getAttribute('data-tag-group')!,
          Array.from(g.querySelectorAll('button.badge')).map((b) => (b.textContent ?? '').trim()),
        ]),
      );
    };

    it('splits tags into Pinya, Tronc and Altres groups in that order', () => {
      component.editing.set(true);
      component.allPositions.set([
        makeTag('a', 'Novatos', TagCategory.ALTRES),
        makeTag('b', 'Vent', TagCategory.TRONC),
        makeTag('c', 'Mans', TagCategory.PINYA),
      ]);
      fixture.detectChanges();

      const groups = groupTexts();
      expect(Object.keys(groups)).toEqual(['PINYA', 'TRONC', 'ALTRES']);
      expect(groups['PINYA']).toEqual(['Mans']);
      expect(groups['TRONC']).toEqual(['Vent']);
      expect(groups['ALTRES']).toEqual(['Novatos']);
    });

    it('lists XICALLA tags under Altres so they stay selectable', () => {
      component.editing.set(true);
      component.allPositions.set([makeTag('x', 'Xicalla A', TagCategory.XICALLA)]);
      fixture.detectChanges();

      expect(groupTexts()['ALTRES']).toEqual(['Xicalla A']);
    });

    it('still toggles a tag from within its group', () => {
      component.editing.set(true);
      component.allPositions.set([makeTag('c', 'Mans', TagCategory.PINYA)]);
      fixture.detectChanges();

      (fixture.nativeElement.querySelector('[data-tag-group="PINYA"] button.badge') as HTMLElement).click();
      expect(component.isPositionSelected('c')).toBe(true);
    });
  });

  describe('edit-mode observacions', () => {
    const startEditingWith = (overrides: Partial<Person> = {}) => {
      component.person.set(makePerson(overrides));
      component['patchForm'](makePerson(overrides));
      component.editing.set(true);
      fixture.detectChanges();
    };
    const optionButtons = (): HTMLElement[] =>
      Array.from(fixture.nativeElement.querySelectorAll('[data-notes-options] button.badge')) as HTMLElement[];
    const optionByText = (text: string): HTMLElement =>
      optionButtons().find((b) => b.textContent?.includes(text))!;
    const customInput = () =>
      fixture.nativeElement.querySelector('[data-notes-custom] input[data-testid="lib-input-native"]') as HTMLInputElement | null;

    it('offers the three suggestions plus Altre instead of a textarea', () => {
      startEditingWith();

      expect(optionButtons().map((b) => b.textContent?.trim())).toEqual([
        '🤕 Baixa llarga',
        '🍃 Sense càrrega',
        '⏰️ Restricció horària',
        '🐣 Cuida xicalla',
        'Altre',
      ]);
      expect(fixture.nativeElement.querySelector('textarea')).toBeNull();
      expect(customInput()).toBeNull();
    });

    it('selecting a suggestion sets notes and notesEmoji', () => {
      startEditingWith();

      optionByText('Baixa llarga').click();
      fixture.detectChanges();

      expect(component.form.value.notes).toBe('Baixa llarga');
      expect(component.form.value.notesEmoji).toBe('🤕');
    });

    it('keeps the emoji picker and text input visible while a suggestion is selected', () => {
      startEditingWith();

      optionByText('Baixa llarga').click();
      fixture.detectChanges();

      expect(customInput()!.value).toBe('Baixa llarga');
      const trigger = fixture.nativeElement.querySelector('[data-notes-custom] button[aria-haspopup="dialog"]') as HTMLElement;
      expect(trigger.textContent?.trim()).toBe('🤕');
      expect(optionByText('Baixa llarga').getAttribute('aria-pressed')).toBe('true');
    });

    it('switches to Altre, keeping the edited text, when the text of a suggestion is edited', () => {
      startEditingWith();
      optionByText('Baixa llarga').click();
      fixture.detectChanges();

      const input = customInput()!;
      input.value = 'Lesió de genoll';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(optionByText('Altre').getAttribute('aria-pressed')).toBe('true');
      expect(optionByText('Baixa llarga').getAttribute('aria-pressed')).toBe('false');
      expect(component.form.value.notes).toBe('Lesió de genoll');
      expect(component.form.value.notesEmoji).toBe('🤕');
    });

    it('switches to Altre, keeping the text, when the emoji of a suggestion is changed', () => {
      startEditingWith();
      optionByText('Baixa llarga').click();
      fixture.detectChanges();

      (fixture.nativeElement.querySelector('[data-notes-custom] button[aria-haspopup="dialog"]') as HTMLElement).click();
      fixture.detectChanges();
      fixture.nativeElement
        .querySelector('[data-notes-custom] emoji-picker')
        .dispatchEvent(new CustomEvent('emoji-click', { detail: { unicode: '🩹' } }));
      fixture.detectChanges();

      expect(optionByText('Altre').getAttribute('aria-pressed')).toBe('true');
      expect(component.form.value.notes).toBe('Baixa llarga');
      expect(component.form.value.notesEmoji).toBe('🩹');
    });

    it('does not switch to Altre just because a different suggestion is picked', () => {
      startEditingWith();
      optionByText('Baixa llarga').click();
      optionByText('Cuida xicalla').click();
      fixture.detectChanges();

      expect(optionByText('Cuida xicalla').getAttribute('aria-pressed')).toBe('true');
      expect(optionByText('Altre').getAttribute('aria-pressed')).toBe('false');
    });

    it('hides the emoji picker and text input again once the suggestion is deselected', () => {
      startEditingWith();
      optionByText('Baixa llarga').click();
      optionByText('Baixa llarga').click();
      fixture.detectChanges();

      expect(customInput()).toBeNull();
    });

    it('selecting Sense càrrega sets its text and emoji', () => {
      startEditingWith();

      optionByText('Sense càrrega').click();
      fixture.detectChanges();

      expect(component.form.value.notes).toBe('Sense càrrega');
      expect(component.form.value.notesEmoji).toBe('🍃');
    });

    it('selecting the active suggestion again clears the observation', () => {
      startEditingWith();

      optionByText('Cuida xicalla').click();
      optionByText('Cuida xicalla').click();
      fixture.detectChanges();

      expect(component.form.value.notes).toBe('');
      expect(component.form.value.notesEmoji).toBeNull();
    });

    it('selecting Altre reveals the emoji picker and a lib-input for free text', () => {
      startEditingWith();

      optionByText('Altre').click();
      fixture.detectChanges();

      expect(customInput()).toBeTruthy();
      expect(fixture.nativeElement.querySelector('[data-notes-custom] app-emoji-picker')).toBeTruthy();
    });

    it('typing in the Altre input updates notes', () => {
      startEditingWith();
      optionByText('Altre').click();
      fixture.detectChanges();

      const input = customInput()!;
      input.value = 'Lesió al genoll';
      input.dispatchEvent(new Event('input'));

      expect(component.form.value.notes).toBe('Lesió al genoll');
    });

    it('selecting Altre preselects the ❗️ emoji with empty text', () => {
      startEditingWith();

      optionByText('Altre').click();
      fixture.detectChanges();

      expect(component.form.value.notes).toBe('');
      expect(component.form.value.notesEmoji).toBe('❗️');
    });

    it('switching from a suggestion to Altre replaces it with ❗️ and empty text', () => {
      startEditingWith();
      optionByText('Baixa llarga').click();
      optionByText('Altre').click();
      fixture.detectChanges();

      expect(component.form.value.notes).toBe('');
      expect(component.form.value.notesEmoji).toBe('❗️');
    });

    it('preselects the matching suggestion for a stored observation', () => {
      startEditingWith({ notes: 'Restricció horària', notesEmoji: '⏰️' });

      expect(optionByText('Restricció horària').getAttribute('aria-pressed')).toBe('true');
      expect(optionByText('Altre').getAttribute('aria-pressed')).toBe('false');
    });

    it('preselects Altre, with its text, for a stored free-text observation', () => {
      startEditingWith({ notes: 'Lesió al genoll', notesEmoji: '🩹' });

      expect(optionByText('Altre').getAttribute('aria-pressed')).toBe('true');
      expect(customInput()!.value).toBe('Lesió al genoll');
    });
  });

  describe('tap targets >=24px (WI-03, PE-L2)', () => {
    // Position tag toggles are size="sm", matching the read-only Etiquetes badge exactly (user
    // request — the two must look identical, not just both be "small"). lib-badge's clickable
    // mode no longer forces a >=24px floor on top of that (own spec covers this), since doing so
    // used to make the clickable one visibly taller than the static one at the same size — the
    // chips' own gap-1.5 spacing is relied on instead to keep mis-taps unlikely.
    it('renders each position tag as size="sm", matching the read-only Etiquetes badge', () => {
      component.editing.set(true);
      component.allPositions.set([
        { id: 'pos-1', name: 'Novatos', slug: 'novatos', shortDescription: null, longDescription: null, color: '#888', category: TagCategory.ALTRES, positionTypes: [], personCount: 0 },
      ]);
      fixture.detectChanges();

      const tagButton = fixture.nativeElement.querySelector('[role="group"] button.badge') as HTMLElement;
      expect(tagButton).toBeTruthy();
      expect(tagButton.className).toContain('badge-sm');
      expect(tagButton.className).not.toContain('min-h-6');
    });

    // Was a 24px .toggle switch (WI-03's tap-target floor); after the lib-checkbox conversion the
    // user asked for xs explicitly, having seen the real UI — a 24px *square* checkbox glyph reads
    // as disproportionately large next to text-sm labels in a way the same-height, slimmer toggle
    // pill didn't, so the tap-target floor was knowingly traded for visual balance here.
    it('renders Actiu/Membre/Xicalla as size="xs" checkboxes', () => {
      component.editing.set(true);
      fixture.detectChanges();

      const checkboxes = Array.from(fixture.nativeElement.querySelectorAll('input[type="checkbox"].checkbox')) as HTMLElement[];
      expect(checkboxes.length).toBe(3);
      for (const checkbox of checkboxes) {
        expect(checkbox.className).toContain('checkbox-xs');
      }
    });
  });

  describe('"/persons/new" fall-through (WI-23)', () => {
    it('does not fetch a person or history for the literal id "new" (no dedicated create route exists)', async () => {
      const getOne = vi.fn().mockReturnValue(of({ id: 'new', positions: [] }));
      const getPersonHistory = vi.fn().mockReturnValue(of({ data: [], meta: { total: 0, page: 1, limit: 20 } }));

      TestBed.resetTestingModule();
      await TestBed.configureTestingModule({
        imports: [PersonDetailComponent],
        providers: [
          allLucideIconsProvider,
          { provide: PersonService, useValue: { getOne } },
          { provide: TagService, useValue: { getAll: () => of([]) } },
          { provide: NodeAssignmentService, useValue: { getPersonHistory } },
          { provide: SeasonService, useValue: { getAll: () => of({ data: [] }) } },
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: { paramMap: convertToParamMap({ id: 'new' }) },
              paramMap: of(convertToParamMap({ id: 'new' })),
            },
          },
        ],
      }).compileComponents();

      const newFixture = TestBed.createComponent(PersonDetailComponent);
      newFixture.detectChanges();

      expect(getOne).not.toHaveBeenCalled();
      expect(getPersonHistory).not.toHaveBeenCalled();
    });
  });

  describe('Manager section', () => {
    const makeDelegateItem = (overrides: Partial<PersonDelegateItem> = {}): PersonDelegateItem => ({
      id: 'del-1',
      delegateType: DelegateType.PARENT,
      isActive: true,
      isPrimary: true,
      createdAt: '2026-07-01T00:00:00Z',
      user: { id: 'user-1', email: 'parent@test.com', person: null },
      person: { id: 'p1', alias: 'child' },
      ...overrides,
    });

    it('shows invite/link buttons when the person has no manager', () => {
      component.delegates.set([]);
      fixture.detectChanges();
      const text = fixture.nativeElement.textContent;
      expect(text).toContain("Crea enllaç d'invitació");
      expect(text).toContain('Defineix adult responsable');
    });

    it('still shows invite/link buttons when there are secondary delegates but no responsable', () => {
      component.delegates.set([
        makeDelegateItem({ id: 'del-2', isPrimary: false, delegateType: DelegateType.OTHER, user: { id: 'u2', email: 'aunt@test.com', person: null } }),
      ]);
      fixture.detectChanges();
      const text = fixture.nativeElement.textContent;
      expect(text).toContain("Crea enllaç d'invitació");
      expect(text).toContain('Defineix adult responsable');
      expect(text).toContain('Delegacions');
    });

    it('disables "Crea enllaç d\'invitació" for a xicalla, with an explanatory tooltip', () => {
      component.person.set(makePerson({ isXicalla: true }));
      component.delegates.set([]);
      fixture.detectChanges();

      const btn = Array.from(fixture.nativeElement.querySelectorAll('button')).find(
        (b) => (b as HTMLElement).textContent?.trim() === "Crea enllaç d'invitació",
      ) as HTMLButtonElement;
      expect(btn.disabled).toBe(true);

      const tooltip = btn.closest('.tooltip') as HTMLElement | null;
      expect(tooltip?.getAttribute('data-tip')).toContain('responsable legal');
    });

    it('keeps "Crea enllaç d\'invitació" enabled for a non-xicalla person', () => {
      component.person.set(makePerson({ isXicalla: false }));
      component.delegates.set([]);
      fixture.detectChanges();

      const btn = Array.from(fixture.nativeElement.querySelectorAll('button')).find(
        (b) => (b as HTMLElement).textContent?.trim() === "Crea enllaç d'invitació",
      ) as HTMLButtonElement;
      expect(btn.disabled).toBe(false);
    });

    it('does not show the "Delegacions" title when there are none and not in edit mode', () => {
      component.delegates.set([makeDelegateItem()]);
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).not.toContain('Delegacions');
    });

    it('shows the "Delegacions" title in edit mode even with no delegations yet', () => {
      component.delegates.set([makeDelegateItem()]);
      component.editing.set(true);
      fixture.detectChanges();
      const text = fixture.nativeElement.textContent;
      expect(text).toContain('Delegacions');
      expect(text).toContain('Cap delegació');
    });

    it('shows the relació text with a visible gap from the name (not glued together)', () => {
      component.delegates.set([makeDelegateItem()]);
      fixture.detectChanges();
      const relationSpan = fixture.nativeElement.querySelector('.ml-1');
      expect(relationSpan).toBeTruthy();
      expect(relationSpan.textContent.trim()).toBe('(Pare/Mare)');
    });

    it('opens the delegate modal with isPrimary true from "Defineix adult responsable"', () => {
      component.delegates.set([]);
      component.editing.set(true);
      fixture.detectChanges();
      const btn = Array.from(fixture.nativeElement.querySelectorAll('button')).find(
        (b) => (b as HTMLElement).textContent?.trim() === 'Defineix adult responsable',
      ) as HTMLElement;
      btn.click();
      fixture.detectChanges();

      expect(component.delegateModalOpen()).toBe(true);
      expect(component.delegateModalIsPrimary()).toBe(true);
    });

    it('shows "Responsable" with the primary manager\'s email and type badge', () => {
      component.delegates.set([makeDelegateItem()]);
      fixture.detectChanges();
      const text = fixture.nativeElement.textContent;
      expect(text).toContain('Responsable');
      expect(text).toContain('parent@test.com');
      expect(text).toContain('Pare/Mare');
    });

    it('shows the primary manager\'s alias (not email) and links to their person page when self-managed', () => {
      component.delegates.set([
        makeDelegateItem({ user: { id: 'user-1', email: 'parent@test.com', person: { id: 'parent-person', alias: 'ParentAlias', phone: null } } }),
      ]);
      fixture.detectChanges();
      const link = fixture.nativeElement.querySelector('a[href*="/persons/parent-person"]') as HTMLAnchorElement | null;
      expect(link).toBeTruthy();
      expect(link!.textContent).toContain('ParentAlias');
      expect(fixture.nativeElement.textContent).not.toContain('parent@test.com');
    });

    describe('phone display', () => {
      it('hides the +34 prefix on the person\'s own phone', () => {
        component.person.set(makePerson({ phone: '+34612345678' }));
        fixture.detectChanges();

        const text = fixture.nativeElement.textContent;
        expect(text).toContain('612345678');
        expect(text).not.toContain('+34612345678');
      });

      it('hides the +34 prefix on the responsable\'s phone', () => {
        component.person.set(makePerson({ phone: null }));
        component.delegates.set([
          makeDelegateItem({ user: { id: 'u', email: 'p@test.com', person: { id: 'pp', alias: 'Pare', phone: '+34612345678' } } }),
        ]);
        fixture.detectChanges();

        const row = fixture.nativeElement.querySelector('[data-testid="responsible-phone"]') as HTMLElement;
        expect(row.textContent).toContain('612345678');
        expect(row.textContent).not.toContain('+34');
      });

      it('keeps the prefix of other countries', () => {
        component.person.set(makePerson({ phone: '+33612345678' }));
        fixture.detectChanges();

        expect(fixture.nativeElement.textContent).toContain('+33612345678');
      });
    });

    describe('phone fallback to the responsable', () => {
      const parentUser = (phone: string | null) => ({
        id: 'user-1',
        email: 'parent@test.com',
        person: { id: 'parent-person', alias: 'ParentAlias', phone },
      });

      it('shows the responsable\'s phone, labelled, when the person has none', () => {
        mockPersonService.getOne.mockReturnValue(of(makePerson({ phone: null })));
        component.person.set(makePerson({ phone: null }));
        component.delegates.set([makeDelegateItem({ user: parentUser('+34612345678') })]);
        fixture.detectChanges();

        const text = fixture.nativeElement.textContent;
        expect(text).toContain('612345678');
        expect(text).toContain('ParentAlias');
        expect(fixture.nativeElement.querySelector('[data-testid="responsible-phone"]')).toBeTruthy();
      });

      it('shows the person\'s own phone and not the responsable\'s when set', () => {
        component.person.set(makePerson({ phone: '+34600000000' }));
        component.delegates.set([makeDelegateItem({ user: parentUser('+34612345678') })]);
        fixture.detectChanges();

        const text = fixture.nativeElement.textContent;
        expect(text).toContain('600000000');
        expect(text).not.toContain('612345678');
      });

      it('shows nothing when the responsable has no phone either', () => {
        component.person.set(makePerson({ phone: null }));
        component.delegates.set([makeDelegateItem({ user: parentUser(null) })]);
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('[data-testid="responsible-phone"]')).toBeFalsy();
      });

      it('ignores secondary delegates', () => {
        component.person.set(makePerson({ phone: null }));
        component.delegates.set([
          makeDelegateItem({ isPrimary: false, user: parentUser('+34612345678') }),
        ]);
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('[data-testid="responsible-phone"]')).toBeFalsy();
      });
    });

    it('shows a titled, comma-separated "Delegacions" list for secondary managers, with a remove action each when in edit mode', () => {
      component.delegates.set([
        makeDelegateItem(),
        makeDelegateItem({ id: 'del-2', isPrimary: false, delegateType: DelegateType.GUARDIAN, user: { id: 'u2', email: 'guardian@test.com', person: null } }),
        makeDelegateItem({ id: 'del-3', isPrimary: false, delegateType: DelegateType.OTHER, user: { id: 'u3', email: 'aunt@test.com', person: { id: 'aunt-person', alias: 'AuntAlias', phone: null } } }),
      ]);
      component.editing.set(true);
      fixture.detectChanges();
      const text = fixture.nativeElement.textContent;
      expect(text).toContain('Delegacions');
      expect(text).toContain('guardian@test.com');
      expect(text).toContain('Tutor/a');
      expect(text).toContain('AuntAlias');
      expect(text).not.toContain('aunt@test.com');

      const link = fixture.nativeElement.querySelector('a[href*="/persons/aunt-person"]') as HTMLAnchorElement | null;
      expect(link).toBeTruthy();

      const removeButtons = fixture.nativeElement.querySelectorAll('[aria-label^="Elimina delegat "]');
      expect(removeButtons.length).toBe(2);
    });

    it('does not show remove actions for delegates when not in edit mode', () => {
      component.delegates.set([
        makeDelegateItem(),
        makeDelegateItem({ id: 'del-2', isPrimary: false, delegateType: DelegateType.GUARDIAN, user: { id: 'u2', email: 'guardian@test.com', person: null } }),
      ]);
      fixture.detectChanges();
      const removeButtons = fixture.nativeElement.querySelectorAll('[aria-label^="Elimina delegat "]');
      expect(removeButtons.length).toBe(0);
    });

    it('shows the "Afegeix" action once a primary manager exists and in edit mode', () => {
      component.delegates.set([makeDelegateItem()]);
      component.editing.set(true);
      fixture.detectChanges();
      const btn = Array.from(fixture.nativeElement.querySelectorAll('button')).find(
        (b) => (b as HTMLElement).textContent?.trim() === '+ Afegeix',
      );
      expect(btn).toBeTruthy();
    });

    it('shows "Afegeix" in edit mode even when there is no manager yet (delegates are independent of the responsable)', () => {
      component.delegates.set([]);
      component.editing.set(true);
      fixture.detectChanges();
      const btn = Array.from(fixture.nativeElement.querySelectorAll('button')).find(
        (b) => (b as HTMLElement).textContent?.trim() === '+ Afegeix',
      );
      expect(btn).toBeTruthy();
    });

    it('does not show "Afegeix" when not in edit mode, even with a manager', () => {
      component.delegates.set([makeDelegateItem()]);
      fixture.detectChanges();
      const btn = Array.from(fixture.nativeElement.querySelectorAll('button')).find(
        (b) => (b as HTMLElement).textContent?.trim() === '+ Afegeix',
      );
      expect(btn).toBeFalsy();
    });

    it('shows a remove action for the responsable when in edit mode', () => {
      component.delegates.set([makeDelegateItem()]);
      component.editing.set(true);
      fixture.detectChanges();
      const removeBtn = fixture.nativeElement.querySelector(
        '[aria-label="Elimina responsable parent@test.com"]',
      );
      expect(removeBtn).toBeTruthy();
    });

    it('does not show a remove action for the responsable when not in edit mode', () => {
      component.delegates.set([makeDelegateItem()]);
      fixture.detectChanges();
      const removeBtn = fixture.nativeElement.querySelector(
        '[aria-label="Elimina responsable parent@test.com"]',
      );
      expect(removeBtn).toBeFalsy();
    });

    it('creates an invite link, copies it to the clipboard and shows a success toast', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      const createInviteLink = vi.fn().mockReturnValue(
        of({ inviteUrl: 'http://localhost:4300/activate?token=abc', expiresAt: '2026-01-01T00:00:00Z' }),
      );
      (mockPersonService as unknown as { createInviteLink: typeof createInviteLink }).createInviteLink =
        createInviteLink;
      component.person.set(makePerson());

      component.createInviteLink();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(createInviteLink).toHaveBeenCalledWith('p1');
      expect(writeText).toHaveBeenCalledWith('http://localhost:4300/activate?token=abc');
      const toastService = TestBed.inject(ToastService);
      expect(toastService.toasts().at(-1)?.message).toContain('portapapers');
    });

    it('falls back to showing the link in the toast when the clipboard API is unavailable', async () => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
      const createInviteLink = vi.fn().mockReturnValue(
        of({ inviteUrl: 'http://localhost:4300/activate?token=abc', expiresAt: '2026-01-01T00:00:00Z' }),
      );
      (mockPersonService as unknown as { createInviteLink: typeof createInviteLink }).createInviteLink =
        createInviteLink;
      component.person.set(makePerson());

      component.createInviteLink();
      await fixture.whenStable();
      fixture.detectChanges();

      const toastService = TestBed.inject(ToastService);
      expect(toastService.toasts().at(-1)?.message).toContain('http://localhost:4300/activate?token=abc');
    });

    it('shows an error toast when creating the invite link fails', async () => {
      const createInviteLink = vi.fn().mockReturnValue(
        throwError(() => ({ error: { message: 'Aquesta persona ja té un compte actiu' } })),
      );
      (mockPersonService as unknown as { createInviteLink: typeof createInviteLink }).createInviteLink =
        createInviteLink;
      component.person.set(makePerson());

      component.createInviteLink();
      fixture.detectChanges();

      const toastService = TestBed.inject(ToastService);
      expect(toastService.toasts().at(-1)?.message).toBe('Aquesta persona ja té un compte actiu');
    });

    it('shows a "Compte actiu" indicator instead of the invite button once the account is active', () => {
      component.person.set(makePerson({ user: { id: 'u1', email: 'active@test.com', isActive: true, role: UserRole.MEMBER } }));
      fixture.detectChanges();

      const text = fixture.nativeElement.textContent;
      expect(text).toContain('Compte actiu');
      expect(text).not.toContain("Crea enllaç d'invitació");
    });

    it('shows a regenerate button and a "Pendent d\'activar" badge when the linked account is inactive', () => {
      component.person.set(makePerson({ user: { id: 'u1', email: null, isActive: false, role: UserRole.MEMBER } }));
      fixture.detectChanges();

      const text = fixture.nativeElement.textContent;
      expect(text).toContain("Pendent d'activar");
      const btn = Array.from(fixture.nativeElement.querySelectorAll('button')).find(
        (b) => (b as HTMLElement).textContent?.trim() === "Crea enllaç d'invitació",
      ) as HTMLButtonElement | undefined;
      expect(btn).toBeTruthy();
      expect(btn?.disabled).toBe(false);
    });

    it('disables the invite button for an inactive account that is not a member', () => {
      component.person.set(makePerson({ user: { id: 'u1', email: null, isActive: false, role: UserRole.TECHNICAL } }));
      fixture.detectChanges();

      const btn = Array.from(fixture.nativeElement.querySelectorAll('button')).find(
        (b) => (b as HTMLElement).textContent?.trim() === "Crea enllaç d'invitació",
      ) as HTMLButtonElement;
      expect(btn.disabled).toBe(true);
      expect(btn.closest('.tooltip')?.getAttribute('data-tip')).toContain('comptes de membre');
    });

    it.each([
      ['with a pending account', { id: 'u1', email: null, isActive: false, role: UserRole.MEMBER }],
      ['without an account', null],
    ])('disables the invite button for an inactive person %s', (_label, user) => {
      component.person.set(makePerson({ isActive: false, user }));
      component.delegates.set([]);
      fixture.detectChanges();

      const btn = Array.from(fixture.nativeElement.querySelectorAll('button')).find(
        (b) => (b as HTMLElement).textContent?.trim() === "Crea enllaç d'invitació",
      ) as HTMLButtonElement;
      expect(btn.disabled).toBe(true);
      expect(btn.closest('.tooltip')?.getAttribute('data-tip')).toContain('inactiva');
    });

    it('getDelegateTypeLabel returns correct labels, including OTHER', () => {
      expect(component.getDelegateTypeLabel(DelegateType.PARENT)).toBe('Pare/Mare');
      expect(component.getDelegateTypeLabel(DelegateType.GUARDIAN)).toBe('Tutor/a');
      expect(component.getDelegateTypeLabel(DelegateType.OTHER)).toBe('Altres');
    });

    it('askRemoveDelegate opens confirm dialog', () => {
      const delegate = makeDelegateItem();
      component.askRemoveDelegate(delegate);
      fixture.detectChanges();
      // lib-modal is always rendered (not conditionally mounted) and drives the native `open`
      // attribute via showModal()/close() — no `role="alertdialog"` to select on.
      const dialog = fixture.nativeElement.querySelector('dialog[open]');
      expect(dialog).toBeTruthy();
      expect(fixture.nativeElement.textContent).toContain('parent@test.com');
    });

    it('cancelRemoveDelegate closes confirm dialog', () => {
      component.askRemoveDelegate(makeDelegateItem());
      fixture.detectChanges();
      component.cancelRemoveDelegate();
      fixture.detectChanges();
      const dialog = fixture.nativeElement.querySelector('dialog[open]');
      expect(dialog).toBeNull();
    });
  });

  describe('Alçada espatlles (0 is a legacy "not set" sentinel, not a real height)', () => {
    const patchForm = (person: Person) =>
      (component as unknown as { patchForm(p: Person): void }).patchForm(person);

    it('shows a blank field when the person has a legacy shoulderHeight of 0', () => {
      const person = makePerson({ shoulderHeight: 0 });
      component.person.set(person);
      patchForm(person);
      expect(component.form.value.shoulderHeight).toBeNull();
    });

    it('sends null (not 0) when saving with an empty shoulderHeight field', () => {
      const person = makePerson({ shoulderHeight: 0 });
      component.person.set(person);
      patchForm(person);
      component.editing.set(true);
      component.save();

      expect(mockPersonService.update).toHaveBeenCalledWith(
        'p1',
        expect.objectContaining({ shoulderHeight: null }),
      );
    });

    it('keeps a real shoulderHeight value when saving', () => {
      const person = makePerson({ shoulderHeight: 145 });
      component.person.set(person);
      patchForm(person);
      component.editing.set(true);
      component.save();

      expect(mockPersonService.update).toHaveBeenCalledWith(
        'p1',
        expect.objectContaining({ shoulderHeight: 145 }),
      );
    });
  });

  describe('Gènere', () => {
    const patchForm = (person: Person) =>
      (component as unknown as { patchForm(p: Person): void }).patchForm(person);

    it('renders the gender label in read-only mode', () => {
      component.person.set(makePerson({ gender: 'FEMALE' as Person['gender'] }));
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Dona');
    });

    it('shows "Sense especificar" in read-only mode when no gender is set', () => {
      component.person.set(makePerson({ gender: null }));
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Sense especificar');
    });

    it('patches the form control from the person', () => {
      const person = makePerson({ gender: 'MALE' as Person['gender'] });
      component.person.set(person);
      patchForm(person);
      expect(component.form.value.gender).toBe('MALE');
    });

    it('sends the selected gender when saving', () => {
      const person = makePerson();
      component.person.set(person);
      patchForm(person);
      component.editing.set(true);
      component.form.patchValue({ gender: 'OTHER' as Person['gender'] });
      component.save();

      expect(mockPersonService.update).toHaveBeenCalledWith(
        'p1',
        expect.objectContaining({ gender: 'OTHER' }),
      );
    });

    it('sends null when the gender field is left empty', () => {
      const person = makePerson({ gender: 'MALE' as Person['gender'] });
      component.person.set(person);
      patchForm(person);
      component.editing.set(true);
      component.form.patchValue({ gender: '' });
      component.save();

      expect(mockPersonService.update).toHaveBeenCalledWith(
        'p1',
        expect.objectContaining({ gender: null }),
      );
    });
  });
});
