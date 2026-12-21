import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = await readFile(join(ROOT, 'src', 'launch', 'scenes.ts'), 'utf8');
const voice = JSON.parse(await readFile(join(ROOT, 'src', 'launch', 'voiceover-launch.json'), 'utf8'));
const rows = source.split('\n').filter((line) => /^\s*\{ id: /.test(line));
// Minimum scene length in seconds. Voice length decides the rest, so no scene runs on silently.
const MIN_SECONDS = [6, 7, 7, 4.5, 6, 8, 5, 5, 5, 8, 5, 8, 4, 4, 3.5, 4, 5, 4.5, 4.5, 5, 3.5, 11, 6.5];
if (MIN_SECONDS.length !== rows.length) throw new Error(`Expected ${rows.length} minimums, got ${MIN_SECONDS.length}.`);
const FPS = 30;
const LIVE_CAP = 2.2;
const WEB_CAP = 1.5;
const probe = (clip) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', join(ROOT, 'public', clip)]).toString().trim());
const durations = {};
const rates = {};
rows.forEach((line, index) => {
  const id = line.match(/\{ id: "([^"]+)"/)[1];
  const words = voice.find((entry) => entry.id === id)?.words ?? [];
  const speechEnd = words.at(-1)?.end ?? 0;
  const voiceFrames = speechEnd > 0 ? Math.ceil((speechEnd + 0.55) * FPS) + 8 : 0;
  const dur = Math.max(Math.round(MIN_SECONDS[index] * FPS), voiceFrames);
  durations[id] = dur;
  const clips = [...(line.match(/clip: "([^"]+)"/) ?? []).slice(1), ...[...(line.match(/extraClips: \[([^\]]*)\]/)?.[1] ?? '').matchAll(/"([^"]+)"/g)].map((m) => m[1])];
  for (const clip of clips) {
    const seconds = probe(clip === 'atl/live/2.8.mp4' ? 'atl/live/2.8-terminal.mp4' : clip);
    const cap = clip.startsWith('atl/') ? LIVE_CAP : WEB_CAP;
    const rate = Math.min(cap, Math.max(1, seconds / (dur / FPS)));
    (rates[id] ??= {})[clip] = Math.round(rate * 1000) / 1000;
  }
});
await writeFile(join(ROOT, 'src', 'launch', 'timing.json'), `${JSON.stringify({ durations, rates }, null, 2)}\n`);
const total = Object.values(durations).reduce((a, b) => a + b, 0);
console.log(`Timeline ${total} frames = ${(total / FPS).toFixed(1)} s`);
