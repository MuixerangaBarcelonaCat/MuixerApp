import type { Page } from '@playwright/test';
import type { ManualShot } from '../manual-shot';
import { TARGETS } from '../../audit/audit-targets';

const TAGS_READY = 'app-tags-list tbody tr td.font-medium';
const USERS_READY = 'app-data-table tbody tr';
/** Users table: «Correu» column and the name after the alias in «Persona» (see splitPersonCells). */
const USERS_PERSONAL = ['app-data-table td[data-col="email"]', 'app-data-table td[data-col="person"] .manual-full-name'];

/** «Persona» cells read «ALIAS · Name Surname»: wrap the name so it can be blurred without the alias. */
const splitPersonCells = (page: Page) =>
  page.locator('app-data-table td[data-col="person"]').evaluateAll((cells) => {
    for (const td of cells) {
      const text = [...td.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.includes(' · '));
      if (!text) continue;
      const [alias, ...rest] = text.textContent!.split(' · ');
      const name = document.createElement('span');
      name.className = 'manual-full-name';
      name.textContent = rest.join(' · ');
      text.replaceWith(`${alias} · `, name);
    }
  });

const openTagEdit = async (page: Page, name: string) => {
  await page.getByRole('button', { name: `Edita ${name}` }).click();
  await page.locator('dialog[open]').waitFor();
};

/** Pages 04 (Etiquetes), 05 (Temporades) and 06 (Usuaris i accés). */
export const s03: ManualShot[] = [
  // ── 04 Etiquetes ─────────────────────────────────────────────
  {
    file: '04-etiquetes-llista.png',
    app: 'dashboard',
    path: '/config/tags',
    ready: TAGS_READY,
    prepare: async (page) => {
      await page.mouse.move(0, 0); // the pointer is left over a row's «Elimina» by the previous shot
    },
    highlight: 'app-tags-list button:has-text("Etiqueta persones")',
  },
  {
    // A pinya tag's form with the «Pinya» group of «Posicions de figura» expanded.
    file: '04-etiqueta-posicions.png',
    app: 'dashboard',
    path: '/config/tags',
    ready: TAGS_READY,
    prepare: async (page) => {
      await openTagEdit(page, '1es Mans');
      await page.locator('dialog[open] details summary').first().click();
    },
    highlight: 'dialog[open] .form-control:has-text("Posicions de figura")',
    clip: 'dialog[open] .modal-box',
  },
  {
    // «Tothom» mode so there is always a card («Pendents» may be empty).
    file: '04-assistent-etiquetatge.png',
    app: 'dashboard',
    path: '/config/tags',
    ready: TAGS_READY,
    prepare: async (page) => {
      await page.getByRole('button', { name: 'Etiqueta persones' }).click();
      await page.getByRole('dialog', { name: 'Etiqueta persones' }).getByRole('tab', { name: 'Tothom' }).click();
      await page.locator('app-tagging-wizard-modal [data-testid^="tag-group-"]').first().waitFor();
    },
    // Name + surnames on the card and the observations: personal data. The alias badge stays.
    blur: ['app-tagging-wizard-modal h3', 'app-tagging-wizard-modal p.rounded-box'],
    clip: 'dialog[open] .modal-box',
  },
  {
    file: '04-etiqueta-detall.png',
    app: 'dashboard',
    path: '/config/tags',
    ready: TAGS_READY,
    prepare: async (page) => {
      await page.getByRole('row', { name: /1es Mans/ }).locator('td.font-medium').click();
      await page.locator('app-tag-detail app-data-table').waitFor();
    },
    highlight: 'app-tag-detail app-person-search-input label', // the whole field, not the bare <input>
  },
  {
    // Person panel of the segment workspace with the tag filter open.
    file: '04-panell-filtre-etiqueta.png',
    app: 'dashboard',
    // An event with attendance, so the panel lists people. `returnUrl`: see s07 (keeps the
    // workspace's popstate handler off `location.back()`, which ends on about:blank).
    path: `/pinyes/events/${process.env['MANUAL_WS_EVENT_ID'] ?? TARGETS.workspaceEventId}/segments/${
      process.env['MANUAL_WS_SEGMENT_ID'] ?? TARGETS.workspaceSegmentId
    }/assign?returnUrl=%2Fhome`,
    ready: 'app-person-panel',
    prepare: async (page) => {
      await page.getByRole('button', { name: 'Filtra per etiqueta' }).click();
      await page.getByPlaceholder('Cerca etiqueta...').first().waitFor();
    },
    clip: 'app-person-panel',
    settle: 800,
  },

  // ── 05 Temporades ────────────────────────────────────────────
  {
    file: '05-temporades-llista.png',
    app: 'dashboard',
    path: '/config/seasons',
    ready: 'app-season-list tbody tr td.font-medium',
    highlight: 'app-season-list tbody tr:has-text("Actual")',
  },
  {
    file: '05-temporada-nova.png',
    app: 'dashboard',
    path: '/config/seasons',
    ready: 'app-season-list tbody tr td.font-medium',
    prepare: async (page) => {
      await page.getByRole('button', { name: 'Temporada nova' }).click();
      await page.getByRole('dialog', { name: 'Temporada nova' }).waitFor();
    },
    clip: 'dialog[open] .modal-box',
  },

  // ── 21 Configuració de la colla (ADMIN) ─────────────────────
  {
    file: '21-config-colla.png',
    app: 'dashboard',
    path: '/config/colla',
    ready: '[data-testid="colla-settings-save"]',
    settle: 500,
  },
  {
    file: '21-config-colla-persones.png',
    app: 'dashboard',
    path: '/config/colla',
    ready: '[data-testid="colla-settings-save"]',
    prepare: async (page) => {
      await page.locator('lib-card[title="Persones"] > *').scrollIntoViewIfNeeded();
    },
    clip: 'lib-card[title="Persones"] > *',
  },
  {
    file: '21-config-colla-baixes.png',
    app: 'dashboard',
    path: '/config/colla',
    ready: '[data-testid="colla-settings-save"]',
    prepare: async (page) => {
      await page.locator('lib-card[title="Possibles baixes"] > *').scrollIntoViewIfNeeded();
    },
    clip: 'lib-card[title="Possibles baixes"] > *',
  },

  // ── 06 Usuaris i accés ───────────────────────────────────────
  {
    file: '06-usuaris-llista.png',
    app: 'dashboard',
    path: '/config/users',
    ready: USERS_READY,
    prepare: splitPersonCells,
    highlight: 'button:has-text("Crea usuari")',
    blur: USERS_PERSONAL,
  },
  {
    file: '06-usuaris-dispositius.png',
    app: 'dashboard',
    path: '/config/users/devices',
    ready: 'table tbody td:first-child',
    blur: ['app-user-devices-list tbody td:nth-child(2)'], // «Usuari»: name + surname · email (alias is not personal)
    settle: 500,
  },
  {
    // The modal of the first account with an open session, so «Sessions obertes» is not empty.
    file: '06-usuari-dispositius-detall.png',
    app: 'dashboard',
    path: '/config/users/devices',
    ready: 'table tbody td:first-child',
    prepare: async (page) => {
      await page
        .locator('app-data-table tbody tr')
        .filter({ has: page.locator('td[data-col="activeSessions"]', { hasNotText: /^\s*0\s*$/ }) })
        .first()
        .click();
      await page.locator('dialog[open] [data-testid="session-row"]').first().waitFor();
    },
    blur: ['dialog[open] h2.text-lg'], // the title falls back to the email when the account has no person
    clip: 'dialog[open] .modal-box',
    settle: 500,
  },
  {
    file: '06-usuari-accions.png',
    app: 'dashboard',
    path: '/config/users',
    ready: USERS_READY,
    prepare: async (page) => {
      await splitPersonCells(page);
      await page.getByRole('button', { name: 'Accions' }).first().click();
      await page.getByRole('menu').waitFor();
    },
    highlight: '[role="menu"]',
    blur: USERS_PERSONAL,
  },
  {
    file: '06-usuari-nou.png',
    app: 'dashboard',
    path: '/config/users',
    ready: USERS_READY,
    prepare: async (page) => {
      await page.getByRole('button', { name: 'Crea usuari' }).click();
      await page.getByRole('dialog', { name: 'Crea usuari' }).waitFor();
    },
    clip: 'dialog[open] .modal-box',
  },
  {
    // ADMIN only: «Assignar rol» is not in the menu for TECHNICAL. Drop this entry if the E2E user is TECHNICAL.
    file: '06-assignar-rol.png',
    app: 'dashboard',
    path: '/config/users',
    ready: USERS_READY,
    prepare: async (page) => {
      await page.getByRole('button', { name: 'Accions' }).first().click();
      await page.getByRole('menuitem', { name: 'Assignar rol' }).click();
      await page.getByRole('dialog', { name: 'Assignar rol' }).waitFor();
    },
    blur: ['dialog[open] p.mb-4'], // the user's email
    clip: 'dialog[open] .modal-box',
  },
];
