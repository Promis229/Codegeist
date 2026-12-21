// Captures the three landing-page screenshots (dashboard, request queue, sourced copilot) in fr, en and es from the LOCAL demo stack.
// Usage: CHROME=<chrome-headless-shell> APP_URL=http://localhost:5174 node scripts/cap-landing-shots.mjs
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const BASE = process.env.APP_URL ?? 'http://localhost:5174';
const OUT = new URL('../../frontend/public/shots/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--force-color-profile=srgb'] });

for (const lang of ['fr', 'en', 'es']) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 633 }, deviceScaleFactor: 1, colorScheme: 'dark' });
  await ctx.addInitScript(([l]) => { try { localStorage.setItem('kairos.lang', l); localStorage.setItem('kairos.theme', 'dark'); } catch { /* ignore */ } }, [lang]);
  const page = await ctx.newPage();
  await page.goto(`${BASE}/demo`, { waitUntil: 'load' });
  await page.waitForURL((u) => !/\/(demo|login|welcome)/.test(u.pathname), { timeout: 30000 });
  await sleep(2500);
  await page.goto(`${BASE}/`, { waitUntil: 'load' }); await sleep(3500);
  await page.screenshot({ path: `${OUT}dashboard-${lang}.jpg`, type: 'jpeg', quality: 90 });
  await page.goto(`${BASE}/tickets`, { waitUntil: 'load' }); await sleep(3000);
  await page.screenshot({ path: `${OUT}requests-${lang}.jpg`, type: 'jpeg', quality: 90 });
  await page.goto(`${BASE}/copilot`, { waitUntil: 'load' }); await sleep(2500);
  await page.locator('button.chip, button:has-text("502")').first().click();
  await page.waitForSelector('text=/\\d+ ?%/', { timeout: 60000 }).catch(() => {});
  await sleep(4000);
  await page.mouse.move(700, 400);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await sleep(1500);
  await page.screenshot({ path: `${OUT}copilot-${lang}.jpg`, type: 'jpeg', quality: 90 });
  console.log(lang, 'done');
  await ctx.close();
}
await browser.close();
