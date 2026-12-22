import { Page } from '@playwright/test';
import { ManualShot } from '../manual-shot';

// «Estadístiques» only shows aliases (never name, surname, email or phone), so nothing needs blurring.

/** A past dev-DB assaig with attendance, rounds and first times. */
const EVENT_ID =
  process.env['MANUAL_STATS_EVENT_ID'] ||
  '59da3a9b-6033-480b-8017-bdd874c22827';

/** Waits until no spinner is left (the tab's data and the season list have arrived). */
const loaded = async (page: Page): Promise<void> => {
  await page
    .locator('app-statistics-page .loading-spinner')
    .first()
    .waitFor({ state: 'detached', timeout: 30_000 })
    .catch(() => undefined);
  await page.waitForTimeout(300);
};

const PERSON_ROW =
  'app-statistics-persons-tab tbody [data-testid="statistics-person-alias"]';

/** Opens the detail of the first person of the list. */
const openFirstPerson = async (page: Page): Promise<void> => {
  await loaded(page);
  await page.locator(PERSON_ROW).first().click();
  await page.waitForSelector('[data-testid="statistics-person-chronology"]', {
    timeout: 15_000,
  });
  await loaded(page);
};

export const s10: ManualShot[] = [
  // ── 22 · Estadístiques ────────────────────────────────────────────────────
  {
    file: '22-estadistiques-general.png',
    app: 'dashboard',
    path: '/statistics',
    ready: '[data-testid="general-chart"]',
    prepare: loaded,
    settle: 500,
  },
  {
    file: '22-estadistiques-figures.png',
    app: 'dashboard',
    path: '/statistics?tab=figures',
    ready: '[data-testid="statistics-figures-summary"]',
    prepare: loaded,
    settle: 500,
  },
  {
    // The list with its summary cards, the dots' help highlighted.
    file: '22-estadistiques-persones.png',
    app: 'dashboard',
    path: '/statistics?tab=persons',
    ready: PERSON_ROW,
    prepare: async (page) => {
      await loaded(page);
      await page.mouse.move(5, 790); // drops the hover lift
    },
    highlight: '[data-testid="statistics-streak-help"]',
    settle: 500,
  },
  {
    // The detail of the first person (the detail replaces the list), with the newest event picked.
    file: '22-estadistiques-persona.png',
    app: 'dashboard',
    path: '/statistics?tab=persons',
    ready: PERSON_ROW,
    prepare: async (page) => {
      await openFirstPerson(page);
      await page.locator('[data-testid="chronology-column"]').last().click();
      await page.mouse.move(5, 790);
    },
    settle: 500,
  },
  {
    // The lower block of the same detail: the progression grid.
    file: '22-estadistiques-persona-posicions.png',
    app: 'dashboard',
    path: '/statistics?tab=persons',
    ready: PERSON_ROW,
    prepare: async (page) => {
      await openFirstPerson(page);
      await page
        .locator('app-person-progression-grid')
        .evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await page.mouse.move(5, 790);
    },
    settle: 500,
  },
  {
    // The confirmation before «Marcar com a inactiva» (writes are blocked: nothing is saved).
    file: '22-estadistiques-inactiva.png',
    app: 'dashboard',
    path: '/statistics?tab=persons',
    ready: PERSON_ROW,
    prepare: async (page) => {
      await openFirstPerson(page);
      await page
        .locator('[data-testid="statistics-person-header"]')
        .getByRole('button', { name: 'Marcar com a inactiva' })
        .click(); // opens the confirmation only
      await page.locator('dialog[open] .modal-box').waitFor();
    },
    clip: 'dialog[open] .modal-box',
  },
  {
    file: '22-estadistiques-direccions.png',
    app: 'dashboard',
    path: '/statistics?tab=directions',
    ready: '[data-testid="direction-grid"]',
    prepare: loaded,
    settle: 500,
  },
  {
    file: '22-estadistiques-events.png',
    app: 'dashboard',
    path: '/statistics?tab=events',
    ready: '[data-testid="statistics-event"]',
    prepare: async (page) => {
      await loaded(page);
      await page.mouse.move(5, 790); // drops any hover
    },
    settle: 500,
  },
  {
    file: '22-estadistiques-event.png',
    app: 'dashboard',
    path: `/statistics/events/${EVENT_ID}`,
    ready: '[data-testid="event-stats-attendance"]',
    settle: 800,
  },
  {
    // The lower blocks of the same event view: rounds and first times.
    file: '22-estadistiques-event-figures.png',
    app: 'dashboard',
    path: `/statistics/events/${EVENT_ID}`,
    ready: '[data-testid="event-stats-rounds"]',
    prepare: async (page) => {
      await loaded(page);
      // Scrolls the «Rondes» block into view: the page may scroll inside the app shell, not the window.
      await page
        .locator('[data-testid="event-stats-rounds"]')
        .evaluate((el) => {
          el.scrollIntoView({ block: 'start' });
          let parent = el.parentElement;
          while (parent) {
            if (
              parent.scrollHeight > parent.clientHeight &&
              getComputedStyle(parent).overflowY !== 'visible'
            ) {
              parent.scrollTop =
                el.getBoundingClientRect().top -
                parent.getBoundingClientRect().top +
                parent.scrollTop -
                120;
              break;
            }
            parent = parent.parentElement;
          }
        });
      await page.waitForTimeout(300);
    },
    settle: 500,
  },
];
