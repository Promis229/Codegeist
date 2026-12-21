import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const input = resolve(process.argv[2] ?? join(ROOT, 'public', 'atl', 'live-recording.mp4'));
const marksPath = resolve(process.argv[3] ?? join(ROOT, 'live-marks.json'));
const outputDir = join(ROOT, 'public', 'atl', 'live');
const assetsPath = join(ROOT, 'src', 'launch', 'assets.json');
const marks = JSON.parse(await readFile(marksPath, 'utf8'));
if (!Array.isArray(marks.scenes) || !marks.scenes.length) throw new Error('live-marks.json must contain a non-empty scenes array.');
await mkdir(outputDir, { recursive: true });
const completed = [];
for (const mark of marks.scenes) {
  if (!/^\d\.\d$/.test(mark.id) || !Number.isFinite(mark.start) || !Number.isFinite(mark.end) || mark.end - mark.start <= 2) {
    throw new Error(`Invalid live scene mark: ${JSON.stringify(mark)}`);
  }
  const target = join(outputDir, `${mark.id}.mp4`);
  const crop = mark.crop ? `crop=${mark.crop.width}:${mark.crop.height}:${mark.crop.x}:${mark.crop.y},` : '';
  execFileSync('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y', '-ss', String(mark.start + 2), '-to', String(mark.end), '-i', input,
    '-vf', `${crop}scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p`,
    '-c:v', 'libx264', '-crf', '16', '-preset', 'medium', '-an', '-movflags', '+faststart', target,
  ], { stdio: 'inherit' });
  completed.push(mark.id);
  console.log(`Split ${mark.id}: ${target}`);
}
const manifest = JSON.parse(await readFile(assetsPath, 'utf8'));
manifest.live = [...new Set([...manifest.live, ...completed])];
await writeFile(assetsPath, `${JSON.stringify(manifest, null, 2)}\n`);
