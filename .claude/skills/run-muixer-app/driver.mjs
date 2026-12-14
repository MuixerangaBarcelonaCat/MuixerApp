// Usage: E2E_EMAIL=.. E2E_PASSWORD=.. node .claude/skills/run-muixer-app/driver.mjs [app] [route ...]
//   app = dashboard (default, :4200) | pwa (:4300)
// Logs in once via the UI, then navigates CLIENT-SIDE (pushState+popstate) so the in-memory
// access token survives. Screenshots land in $OUT (default ./tmp/run-shots/<app>-<route>.png).
import { chromium } from '../../../node_modules/@playwright/test/index.mjs';
import { mkdirSync } from 'node:fs';

const [app = 'dashboard', ...routes] = process.argv.slice(2);
const base = app === 'pwa' ? 'http://localhost:4300' : 'http://localhost:4200';
const out = process.env.OUT || 'tmp/run-shots';
const { E2E_EMAIL: email, E2E_PASSWORD: password } = process.env;
if (!email || !password) throw new Error('set E2E_EMAIL and E2E_PASSWORD');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: app === 'pwa' ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(`${base}/login`, { waitUntil: 'networkidle' });
await page.fill('input[type="email"]', email);
await page.fill('input[type="password"]', password);
await page.click('button[type="submit"]');
await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15000 });
for (const r of routes.length ? routes : ['/home']) {
  await page.evaluate((p) => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')); }, r);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(800);
  const file = `${out}/${app}-${r.replace(/\W+/g, '_').replace(/^_|_$/g, '') || 'root'}.png`;
  await page.screenshot({ path: file });
  console.log(r, '->', page.url(), '| h1/h2:', (await page.locator('h1,h2').first().textContent().catch(() => ''))?.trim(), '|', file);
}
await browser.close();
