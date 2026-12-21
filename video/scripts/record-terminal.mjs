import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = resolve(ROOT, '..');
const ENDPOINT = process.env.KAIROS_TOOL_ENDPOINT;
const TOKEN = process.env.KAIROS_DEMO_TOKEN;
if (!ENDPOINT || !TOKEN) throw new Error('Set KAIROS_TOOL_ENDPOINT and KAIROS_DEMO_TOKEN in your local shell. Neither value is written to disk or printed.');
const url = new URL(ENDPOINT);
if (!['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Terminal recording only accepts a local disposable backend endpoint.');
if (!/^(\/api\/v1)?\/forge\/triage$/.test(url.pathname)) throw new Error('KAIROS_TOOL_ENDPOINT must target the local /forge/triage tool endpoint.');
const request = JSON.stringify({ summary: 'Customers cannot reset their password after enabling SSO', description: 'Password reset link returns an error after SSO is enabled.', priority: 'high' });
const redact = (value, key = '') => {
  if (/authorization|token|secret|password|api.?key/i.test(key)) return '[REDACTED]';
  if (typeof value === 'string') return value.split(TOKEN).join('***');
  if (Array.isArray(value)) return value.map((item) => redact(item));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, redact(item, name)]));
  return value;
};
const escapeConfig = (value) => value.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n');
const curlConfig = [
  `url = "${escapeConfig(ENDPOINT)}"`,
  'request = "POST"',
  `header = "Authorization: Bearer ${escapeConfig(TOKEN)}"`,
  'header = "Content-Type: application/json"',
  `data = "${escapeConfig(request)}"`,
].join('\n');
const response = execFileSync('curl', ['--silent', '--show-error', '--fail-with-body', '--config', '-'], { input: curlConfig, encoding: 'utf8' });
const parsedResponse = redact(JSON.parse(response));
const responseLines = JSON.stringify(parsedResponse, null, 2).split('\n');
const json = responseLines.length > 24 ? `${responseLines.slice(0, 23).join('\n')}\n  … response truncated for legibility` : responseLines.join('\n');
const manifestSource = await readFile(join(REPO, 'forge-app', 'manifest.yml'), 'utf8');
const manifestLines = manifestSource.split(/\r?\n/);
const manifestSections = ['rovo:agent', 'rovo:mcp', 'graph:connector', 'scheduledTrigger'];
const manifestExcerpt = manifestSections.flatMap((section) => {
  const start = manifestLines.findIndex((line) => line === `  ${section}:`);
  if (start < 0) throw new Error(`forge-app/manifest.yml is missing the ${section} module.`);
  let end = start + 1;
  while (end < manifestLines.length && !/^  [\w:-]+:$/.test(manifestLines[end])) end++;
  const block = manifestLines.slice(start, end);
  const excerpt = [block[0]];
  if (section === 'scheduledTrigger') {
    for (const key of ['knowledge-sync', 'audit-anchor', 'graph-sync']) {
      const index = block.findIndex((line) => line.trim() === `- key: ${key}`);
      if (index < 0) throw new Error(`forge-app/manifest.yml is missing the ${key} scheduled trigger.`);
      excerpt.push(block[index], block[index + 1]);
    }
    return [`# ${section}`, ...excerpt];
  }
  const include = (pattern) => {
    const index = block.findIndex((line) => pattern.test(line));
    if (index < 0) throw new Error(`forge-app/manifest.yml is missing ${pattern} in ${section}.`);
    excerpt.push(block[index]);
    return index;
  };
  include(/^\s+- key:/);
  include(/^\s+name:/);
  const listLabel = section === 'rovo:agent' ? /^\s+actions:$/ : section === 'rovo:mcp' ? /^\s+tools:$/ : /^\s+objectTypes:$/;
  const listIndex = include(listLabel);
  for (const line of block.slice(listIndex + 1)) {
    if (/^\s{8}- /.test(line)) excerpt.push(line);
    if (excerpt.length >= (section === 'graph:connector' ? 8 : 11)) break;
  }
  if (section === 'graph:connector') {
    for (const pattern of [/^\s+capabilities:$/, /^\s+supportsIncrementalSync:/, /^\s+datasource:$/, /^\s+onConnectionChange:/, /^\s+function:/]) {
      const index = block.findIndex((line) => pattern.test(line));
      if (index >= 0) excerpt.push(block[index]);
    }
  }
  return [`# ${section}`, ...excerpt];
});
const OUT = join(ROOT, 'public', 'atl', 'live');
const TEMP = join(OUT, '2.8-terminal.webm');
const TARGET = join(OUT, '2.8-terminal.mp4');
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--force-color-profile=srgb'] });
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir: OUT, size: { width: 1920, height: 1080 } } });
const page = await context.newPage();
const responseDisplay = [
  'kairos-demo$ curl -sS -X POST /forge/triage',
  '  -H "Authorization: Bearer ***"',
  '  -H "Content-Type: application/json"',
  '  -d \'{"summary":"Customers cannot reset their password after enabling SSO"}\'',
  '',
  json,
];
await page.setContent(`<html><head><style>
html,body{margin:0;width:100%;height:100%;background:#04050b;color:#f4f7ff;font:20px/1.25 ui-monospace,Consolas,monospace}
main{box-sizing:border-box;width:100%;height:100%;padding:48px 80px;background:radial-gradient(ellipse at 30% 95%,rgba(47,91,255,.2),transparent 58%)}
header{color:#7fa8ff;border-bottom:1px solid #26345d;padding-bottom:16px;margin-bottom:22px}
#terminal{width:100%;height:calc(100% - 102px)}
small{position:absolute;right:80px;bottom:30px;color:#8c95b1;font-size:15px}
</style></head><body><main><header id="heading"></header><div id="terminal"></div><small id="footnote"></small></main></body></html>`);
const video = page.video();
if (!video) throw new Error('Playwright video capture failed for terminal recording.');
await page.addStyleTag({ path: join(ROOT, 'node_modules', '@xterm', 'xterm', 'css', 'xterm.css') });
await page.addScriptTag({ path: join(ROOT, 'node_modules', '@xterm', 'xterm', 'lib', 'xterm.js') });
await page.evaluate(() => {
  const terminal = new window.Terminal({
    cursorBlink: true,
    convertEol: true,
    fontFamily: 'ui-monospace,Consolas,monospace',
    fontSize: 20,
    scrollback: 1000,
    theme: { background: '#04050b', foreground: '#f4f7ff', cursor: '#ffb347', selectionBackground: '#26345d' },
  });
  terminal.open(document.querySelector('#terminal'));
  window.kairosTerminal = terminal;
});
const typeLines = async (lines) => {
  for (const line of lines) {
    for (const char of line) {
      await page.evaluate((value) => window.kairosTerminal.write(value), char);
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 1000 / 90));
    }
    await page.evaluate(() => window.kairosTerminal.write('\r\n'));
  }
};
await page.evaluate(() => {
  document.querySelector('#heading').textContent = 'REAL FORGE MANIFEST · LOCAL SOURCE';
  document.querySelector('#footnote').textContent = 'rovo:agent · rovo:mcp · graph:connector';
});
await typeLines(manifestExcerpt);
await new Promise((resolvePromise) => setTimeout(resolvePromise, 800));
await page.evaluate(() => {
  document.querySelector('#heading').textContent = 'LOCAL BACKEND TOOL CALL · TRIAGE-REQUEST';
  document.querySelector('#footnote').textContent = 'REAL HTTP RESPONSE · TOKEN MASKED';
  window.kairosTerminal.clear();
});
await typeLines(responseDisplay);
await new Promise((resolvePromise) => setTimeout(resolvePromise, 500));
await context.close();
const source = await video.path();
await rename(source, TEMP);
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', TEMP, '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '16', '-preset', 'medium', '-movflags', '+faststart', TARGET]);
await browser.close();
const assetsPath = join(ROOT, 'src', 'launch', 'assets.json');
const assetsManifest = JSON.parse(await readFile(assetsPath, 'utf8'));
assetsManifest.live = [...new Set([...assetsManifest.live, '2.8-terminal'])];
await writeFile(assetsPath, `${JSON.stringify(assetsManifest, null, 2)}\n`);
console.log(`Captured the real local MCP backend response to ${TARGET}. The authorization header in the clip is masked.`);
