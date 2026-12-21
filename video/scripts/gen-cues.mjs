import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const scenesFile = join(ROOT, 'src', 'launch', 'scenes.ts');
const act1File = join(ROOT, 'src', 'launch', 'scenes', 'Act1.tsx');
const output = join(ROOT, 'src', 'launch', 'sfx-cues.json');
const manifestFile = join(ROOT, 'public', 'launch', 'web', 'events.json');
const overridesFile = join(ROOT, 'src', 'launch', 'sfx-overrides.json');
const timingsFile = join(ROOT, 'src', 'launch', 'voiceover-launch.json');
const source = await readFile(scenesFile, 'utf8');
const act1Source = await readFile(act1File, 'utf8');
const headlineSwapFrames = [...act1Source.matchAll(/\{ text: "[^"]+", accentWord: "[^"]+", from: \d+, to: (\d+) \}/g)].map((match) => Number(match[1]));
const sceneRows = source.split('\n').filter((line) => /^\s*\{ id: /.test(line));
const matches = sceneRows.map((line) => {
  const id = line.match(/\{ id: "([^"]+)"/)?.[1];
  if (!id) throw new Error(`Could not read scene id: ${line}`);
  return { id, line };
});
if (!matches.length) throw new Error('Unable to discover scene declarations for cue generation.');
const cues = [];
const targetSeconds = [7, 13, 8, 6, 12, 20, 10, 12, 10, 30, 10, 26, 10, 8, 6, 10, 12, 6, 6, 6, 4, 26, 22];
if (targetSeconds.length !== matches.length) throw new Error(`Expected ${matches.length} scene durations; found ${targetSeconds.length}.`);
const voiceTimings = JSON.parse(await readFile(timingsFile, 'utf8'));
const starts = new Map();
let frameDurationsCursor = 0;
const frameDurations = matches.map((match, index) => {
  starts.set(match.id, frameDurationsCursor);
  const words = voiceTimings.find((line) => line.id === match.id)?.words ?? [];
  const speechEnd = words[words.length - 1]?.end ?? 0;
  const voiceFrames = speechEnd > 0 ? Math.ceil((speechEnd + 0.35) * 30) + 8 : 0;
  const duration = Math.max(targetSeconds[index] * 30, voiceFrames);
  frameDurationsCursor += duration;
  return duration;
});
for (const [index, match] of matches.entries()) {
  const id = match.id;
  const cursor = starts.get(id);
  if (index > 0) cues.push({ frame: cursor, sound: 'swell', gain: 0.62, rate: 1, pan: 0 });
  cues.push({ frame: cursor + 10, sound: 'whoosh-soft', gain: 0.38, rate: 0.98 + (index % 4) * 0.01, pan: index % 2 ? -0.15 : 0.15 });
  if (id === '1.1') for (const [swapIndex, frame] of headlineSwapFrames.entries()) {
    if (frame < frameDurations[index]) cues.push({ frame: cursor + frame, sound: 'whoosh-soft', gain: 0.38, rate: 0.99 + (swapIndex % 2) * 0.02, pan: 0 });
  }
  for (const [, at] of match.line.matchAll(/\{ at: (\d+), label:/g)) {
    const frame = Number(at);
    if (frame >= frameDurations[index]) throw new Error(`Callout in scene ${id} is outside its ${frameDurations[index]}-frame duration.`);
    cues.push({ frame: cursor + frame, sound: 'pop', gain: 0.5, rate: 0.98 + (index % 3) * 0.02, pan: 0 });
  }
  if (id === '1.4' || id === '5') {
    cues.push({ frame: cursor - (id === '5' ? 45 : 0), sound: 'riser', gain: 0.7, rate: 1, pan: 0 });
    cues.push({ frame: cursor, sound: 'hit-low', gain: 0.82, rate: 1, pan: 0 });
    cues.push({ frame: cursor + 3, sound: 'shimmer', gain: 0.65, rate: 1, pan: 0.12 });
  }
  if (id === '4') cues.push({ frame: cursor + Math.floor(frameDurations[index] * 0.8), sound: 'confirm', gain: 0.6, rate: 1.01, pan: 0 });
  if (id === '1.3' || id === '4') cues.push({ frame: cursor + 40, sound: 'alert', gain: 0.58, rate: 1.01, pan: 0 });
}
const clipScenes = {
  landing: '3.1', dashboard: '3.2', requests: '3.3', copilot: '3.4', intelligence: '3.5', knowledge: '3.6',
  team: '3.7', customers: '3.8', automation: '3.8', integrations: '3.8', settings: '3.8',
  mobile: '3.9', theme: '3.9',
};
try {
  const events = JSON.parse(await readFile(manifestFile, 'utf8'));
  for (const clip of events) for (const event of clip.events ?? []) {
    const sceneId = clipScenes[clip.clip];
    if (!sceneId) throw new Error(`No scene mapping for recorded clip "${clip.clip}".`);
    const sceneStart = starts.get(sceneId);
    if (sceneStart === undefined) throw new Error(`No start frame for scene "${sceneId}".`);
    if (event.type !== 'click' && event.type !== 'key') throw new Error(`Unknown recorded event type "${event.type}".`);
    const sound = event.type === 'click' ? 'click' : `tick-${(Math.abs(Math.round(event.at * 100)) % 4) + 1}`;
    cues.push({ frame: sceneStart + Math.round(event.at * 30), sound, gain: event.type === 'click' ? 0.45 : 0.08, rate: 0.97 + (Math.abs(Math.round(event.at * 100)) % 7) * 0.01, pan: 0 });
  }
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
let overrides = [];
try { overrides = JSON.parse(await readFile(overridesFile, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const finalCues = [...cues, ...overrides].sort((a, b) => a.frame - b.frame);
await writeFile(output, `${JSON.stringify(finalCues, null, 2)}\n`);
console.log(`Generated ${finalCues.length} frame-locked SFX cues.`);
