import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.APP_URL ?? 'http://localhost:5174';
const OUTPUT = join(ROOT, 'public', 'launch', 'web');
const EVENTS = join(OUTPUT, 'events.json');
const ASSETS = join(ROOT, 'src', 'launch', 'assets.json');
const CHROME = process.env.CHROME;
const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(new URL(BASE).origin);
if (!isLocal) throw new Error('Recording is restricted to the local disposable demo stack; APP_URL must use localhost.');
if (process.env.SEED_DEMO !== 'true' || process.env.DEMO_LOGIN !== 'true') {
  throw new Error('Start the local disposable demo stack with SEED_DEMO=true and DEMO_LOGIN=true before recording.');
}

const clips = [
  { id: 'landing', path: '/welcome', mobile: false, scroll: 900, lang: false, anon: true },
  { id: 'dashboard', path: '/', mobile: false, scroll: 500 },
  { id: 'requests', path: '/tickets', mobile: false, scroll: 420 },
  { id: 'copilot', path: '/copilot', mobile: false, question: 'My customer cannot log in to the account', scroll: 450 },
  { id: 'intelligence', path: '/intelligence', mobile: false, scroll: 600 },
  { id: 'knowledge', path: '/knowledge', mobile: false, scroll: 420 },
  { id: 'team', path: '/team', mobile: false, scroll: 350 },
  { id: 'customers', path: '/customers', mobile: false, scroll: 360 },
  { id: 'automation', path: '/automation', mobile: false, scroll: 350 },
  { id: 'integrations', path: '/integrations', mobile: false, scroll: 350, admin: true },
  { id: 'settings', path: '/settings', mobile: false, scroll: 500, admin: true },
  { id: 'mobile', path: '/', mobile: true, scroll: 420 },
  { id: 'theme', path: '/settings', mobile: false, theme: true },
];
// CLIPS=integrations,settings re-records only those clips (events.json and assets.json are merged, not replaced).
const only = process.env.CLIPS ? new Set(process.env.CLIPS.split(',')) : null;
const selected = only ? clips.filter((clip) => only.has(clip.id)) : clips;
const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
const ease = (value) => value * value * (3 - 2 * value);
const allEvents = [];

await mkdir(OUTPUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--no-sandbox', '--force-color-profile=srgb'],
});

async function glideMouse(page, x, y) {
  const start = await page.evaluate(() => ({ x: window.__kairosCursor?.x ?? 120, y: window.__kairosCursor?.y ?? 120 }));
  for (let i = 1; i < 12; i++) {
    const t = ease(i / 12);
    await page.evaluate(({ left, top }) => window.__kairosMoveCursor?.(left, top), {
      left: start.x + (x - start.x) * t,
      top: start.y + (y - start.y) * t,
    });
    await sleep(12);
  }
  await page.mouse.move(x, y, { steps: 40 });
}

async function moveAndClick(page, x, y) {
  await glideMouse(page, x, y);
  await page.mouse.click(x, y);
}

async function typeSlowly(page, locator, text) {
  await glideMouse(page, 600, 510);
  await locator.click();
  for (const char of text) {
    const delay = 35 + Math.floor(Math.random() * 40);
    await page.keyboard.type(char, { delay });
  }
}

async function finishRecording(context, page, id, startedAt, clipStartPerf) {
  await sleep(500);
  const video = page.video();
  if (!video) throw new Error(`Playwright did not record video for ${id}`);
  const events = await page.evaluate(() => JSON.parse(localStorage.getItem('kairos-record-events') ?? '[]'));
  await context.close();
  const source = await video.path();
  const webm = join(OUTPUT, `${id}.webm`);
  await rename(source, webm);
  const mobile = id === 'mobile';
  const output = join(OUTPUT, `${id}.mp4`);
  const sizeFilter = mobile ? 'scale=430:932:force_original_aspect_ratio=decrease,pad=430:932:(ow-iw)/2:(oh-ih)/2' : 'scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2';
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', webm, '-vf', `fps=30,${sizeFilter},format=yuv420p`, '-c:v', 'libx264', '-crf', '16', '-preset', 'medium', '-movflags', '+faststart', output]);
  allEvents.push({ clip: id, events: events.map((event) => ({ ...event, at: Math.max(0, event.at - clipStartPerf) })), startedAt });
  console.log(`Recorded ${id}: ${output}`);
}

for (const clip of selected) {
  const viewport = clip.mobile ? { width: 430, height: 932 } : { width: 1920, height: 1080 };
  if (clip.admin && (!process.env.DEMO_ADMIN_EMAIL || !process.env.DEMO_ADMIN_PASSWORD)) {
    throw new Error(`The ${clip.id} recording requires DEMO_ADMIN_EMAIL and DEMO_ADMIN_PASSWORD for the local demo owner.`);
  }
  let storageState;
  if (clip.admin) {
    const authContext = await browser.newContext({ viewport });
    const authPage = await authContext.newPage();
    await authPage.goto(`${BASE}/login`, { waitUntil: 'load' });
    await authPage.locator('input[type=email]').first().fill(process.env.DEMO_ADMIN_EMAIL);
    await authPage.locator('input[type=password]').first().fill(process.env.DEMO_ADMIN_PASSWORD);
    await authPage.getByRole('button', { name: /sign in|log in/i }).first().click();
    await authPage.waitForURL((url) => !/\/(login|welcome)$/.test(url.pathname), { timeout: 30000 });
    storageState = await authContext.storageState();
    await authContext.close();
  }
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    isMobile: Boolean(clip.mobile),
    hasTouch: Boolean(clip.mobile),
    colorScheme: 'dark',
    reducedMotion: 'no-preference',
    recordVideo: { dir: OUTPUT, size: viewport },
    ...(storageState ? { storageState } : {}),
  });
  await context.addInitScript(() => {
    const cursor = document.createElement('div');
    cursor.id = 'kairos-recording-cursor';
    cursor.innerHTML = '<svg width="28" height="36" viewBox="0 0 28 36"><path d="M2 2L2 28L9 21L15 34L20 32L14 19L25 18Z" fill="#F4F7FF" stroke="#04050B" stroke-width="2"/></svg>';
    Object.assign(cursor.style, { position: 'fixed', left: '120px', top: '120px', zIndex: '2147483647', pointerEvents: 'none', filter: 'drop-shadow(0 2px 6px #000)', transition: 'left 70ms ease-out,top 70ms ease-out' });
    const events = [];
    window.__kairosCursor = { x: 120, y: 120 };
    window.__kairosMoveCursor = (x, y) => {
      cursor.style.left = `${x}px`;
      cursor.style.top = `${y}px`;
      window.__kairosCursor = { x, y };
    };
    const log = (type, detail = {}) => {
      events.push({ type, at: performance.now() / 1000, ...detail });
      localStorage.setItem('kairos-record-events', JSON.stringify(events));
    };
    addEventListener('pointermove', (event) => {
      window.__kairosMoveCursor(event.clientX, event.clientY);
    }, { passive: true });
    addEventListener('pointerdown', (event) => {
      log('click', { x: event.clientX, y: event.clientY });
      const ripple = document.createElement('i');
      Object.assign(ripple.style, { position: 'fixed', left: `${event.clientX - 18}px`, top: `${event.clientY - 18}px`, width: '36px', height: '36px', border: '2px solid #7FA8FF', borderRadius: '50%', zIndex: '2147483646', pointerEvents: 'none', animation: 'kairos-ripple 500ms ease-out forwards' });
      document.body.appendChild(ripple);
      setTimeout(() => ripple.remove(), 550);
    });
    addEventListener('keydown', (event) => {
      if (event.key.length === 1) log('key', { key: event.key });
    });
    const style = document.createElement('style');
    style.textContent = '@keyframes kairos-ripple{to{transform:scale(2.2);opacity:0}}';
    document.documentElement.appendChild(style);
    addEventListener('DOMContentLoaded', () => document.body.appendChild(cursor), { once: true });
  });
  const page = await context.newPage();
  const startedAt = Date.now();
  if (clip.anon) {
    await page.goto(new URL(clip.path, BASE).href, { waitUntil: 'load' }); // signed-out visitor
  } else if (!clip.admin) {
    await page.goto(`${BASE}/demo`, { waitUntil: 'load' });
    await page.waitForURL((url) => !/\/(demo|login|welcome)$/.test(url.pathname), { timeout: 30000 });
  } else {
    await page.goto(BASE, { waitUntil: 'load' }); // localStorage is not readable on about:blank
  }
  await page.evaluate(() => {
    localStorage.setItem('kairos.lang', 'en');
    localStorage.setItem('kairos.theme', 'dark');
    window.scrollTo({ top: 0, behavior: 'auto' });
  });
  await page.goto(new URL(clip.path, BASE).href, { waitUntil: 'networkidle' });
  if (clip.admin && new URL(page.url()).pathname !== clip.path) {
    throw new Error(`The local demo owner could not open ${clip.path}.`);
  }
  await page.waitForFunction(() => document.body.innerText.trim().length > 80, null, { timeout: 30000 });
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"], [role="progressbar"]'), null, { timeout: 20000 });
  await page.waitForFunction(() => !/no (data|requests|results|items)|nothing here|empty state/i.test(document.body.innerText), null, { timeout: 20000 });
  await sleep(500);
  const clipStartPerf = await page.evaluate(() => performance.now() / 1000);
  await glideMouse(page, 220, 180);
  if (clip.question && !(await page.locator('textarea').count())) {
    // Demo sessions offer ready-made questions (chips) instead of a free text box: click the first one.
    // Chips are long sentences; the sidebar language switcher is also a role=group, so filter by length.
    const chips = page.locator('[role="group"] button[aria-pressed]').filter({ hasText: /\w+\s+\w+\s+\w+\s+\w+/ });
    await chips.first().waitFor({ state: 'visible', timeout: 20000 });
    for (const index of [0, 1]) {
      const chip = chips.nth(index);
      const box = await chip.boundingBox();
      if (!box) throw new Error('The demo question chip is not visible.');
      await moveAndClick(page, box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForSelector('[aria-live="polite"] [role="status"]', { state: 'detached', timeout: 20000 }).catch(() => {});
      await sleep(index === 0 ? 5200 : 4200);
    }
  } else if (clip.question) {
    const input = page.locator('textarea').first();
    await typeSlowly(page, input, clip.question);
    const submit = page.getByRole('button', { name: /find an answer|ask|send/i }).first();
    if (!(await submit.count())) throw new Error('Copilot submit control is missing on the local demo route.');
    const box = await submit.boundingBox();
    if (!box) throw new Error('Copilot submit control is not visible.');
    await moveAndClick(page, box.x + box.width / 2, box.y + box.height / 2);
    await sleep(1400);
  }
  if (clip.scroll && clip.id !== 'intelligence') {
    await page.evaluate((amount) => window.scrollBy({ top: amount, behavior: 'smooth' }), clip.scroll);
    await sleep(1300);
  }
  if (clip.id === 'intelligence') {
    for (const tabName of ['Customers', 'Team', 'Volume', 'Impact', 'Operations']) {
      const tab = page.getByRole('tab', { name: tabName, exact: true }).first();
      if (!(await tab.count())) throw new Error(`Intelligence tab "${tabName}" was not found.`);
      await tab.scrollIntoViewIfNeeded();
      const box = await tab.boundingBox();
      if (!box) throw new Error(`Intelligence tab "${tabName}" is not visible.`);
      await moveAndClick(page, box.x + box.width / 2, box.y + box.height / 2);
      await sleep(520);
    }
    if (clip.scroll) {
      await page.evaluate((amount) => window.scrollBy({ top: amount, behavior: 'smooth' }), clip.scroll);
      await sleep(1300);
    }
  }
  if (clip.lang) {
    for (const language of ['FR', 'EN', 'ES']) {
      const button = page.getByRole('button', { name: new RegExp(`^${language}$`, 'i') }).first();
      if (!(await button.count())) throw new Error(`Language control ${language} was not found on the landing page.`);
      await button.scrollIntoViewIfNeeded();
      const box = await button.boundingBox();
      if (!box) throw new Error(`Language control ${language} is not visible.`);
      await moveAndClick(page, box.x + box.width / 2, box.y + box.height / 2);
      await sleep(650);
    }
  }
  if (clip.theme) {
    const toggle = page.getByRole('button', { name: /switch theme|theme/i }).first();
    if (!(await toggle.count())) throw new Error('Theme toggle was not found on the settings page.');
    await toggle.scrollIntoViewIfNeeded();
    const box = await toggle.boundingBox();
    if (!box) throw new Error('Theme toggle is not visible.');
    await moveAndClick(page, box.x + box.width / 2, box.y + box.height / 2);
  }
  await sleep(500);
  await finishRecording(context, page, clip.id, startedAt, clipStartPerf);
}

await browser.close();
let previousEvents = [];
try { previousEvents = JSON.parse(await readFile(EVENTS, 'utf8')); } catch { /* first run */ }
const recordedIds = new Set(allEvents.map((entry) => entry.clip));
const mergedEvents = [...previousEvents.filter((entry) => !recordedIds.has(entry.clip)), ...allEvents];
await writeFile(EVENTS, `${JSON.stringify(mergedEvents, null, 2)}\n`);
const current = JSON.parse(await readFile(ASSETS, 'utf8'));
current.web = [...new Set([...current.web, ...selected.map((clip) => clip.id)])];
await writeFile(ASSETS, `${JSON.stringify(current, null, 2)}\n`);
