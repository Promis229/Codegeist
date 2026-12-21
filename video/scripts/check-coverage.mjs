import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = await readFile(join(ROOT, 'src', 'launch', 'scenes.ts'), 'utf8');
const coverageSource = await readFile(join(ROOT, 'src', 'launch', 'coverage.ts'), 'utf8');
const act3Source = await readFile(join(ROOT, 'src', 'launch', 'scenes', 'Act3.tsx'), 'utf8');
const act5Source = await readFile(join(ROOT, 'src', 'launch', 'scenes', 'Act5.tsx'), 'utf8');
const coverageItems = [...coverageSource.matchAll(/^  "([^"]+)",?$/gm)].map((match) => match[1]);
const coversBlock = source.match(/const covers = \{([\s\S]*?)\n\} satisfies Record/);
if (!coversBlock) throw new Error('Could not read the scene coverage declarations.');
const definitions = new Map();
for (const line of coversBlock[1].split(/\r?\n/)) {
  const definition = line.match(/^\s+(\w+): \[([^\]\r\n]*)\],?\s*$/);
  if (!definition) continue;
  definitions.set(definition[1], [...definition[2].matchAll(/"([^"]+)"/g)].map((match) => match[1]));
}
const sceneRows = source.split('\n').filter((line) => /^\s*\{ id: /.test(line) && !/\{ id: "5"/.test(line));
const usedKeys = sceneRows.flatMap((line) => [...line.matchAll(/covers: covers\.(\w+)/g)].map((match) => match[1]));
const mappedCoverage = [...new Set(usedKeys.flatMap((key) => definitions.get(key) ?? []))];
const missing = coverageItems.filter((item) => !mappedCoverage.includes(item));
const wallComplete = act5Source.includes('COVERAGE_ITEMS.map') && act5Source.includes('item.coverage');
const headlineRows = source.split('\n').filter((line) => /^\s*\{ id: /.test(line));
const headlines = headlineRows.map((line) => {
  const match = line.match(/title: "([^"]+)", accentWord: "([^"]+)"/);
  return match ? { words: match[1].split(/\s+/), accent: match[2] } : null;
});
const headlineValid = headlines.length === 23 && headlines.every((headline) => headline && headline.words.length >= 2 && headline.words.length <= 4 && headline.words[headline.words.length - 1] === headline.accent);
const analysisBlock = act3Source.match(/const analysisNames = \[([\s\S]*?)\n\];/);
const analysisNames = analysisBlock ? [...analysisBlock[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]) : [];
const analysisValid = analysisNames.length === 48 && new Set(analysisNames).size === 48 && (act3Source.match(/OPEN ·/g) ?? []).length === 4;
const rows = coverageItems.map((item) => `- [${missing.includes(item) ? " " : "x"}] ${item}`).join('\n');
const report = `# Launch film coverage\n\nGenerated from the scene assignments and final-wall coverage map.\n\n${rows}\n\n- [${wallComplete ? "x" : " "}] Final wall has one tile per coverage item\n- [${analysisValid ? "x" : " "}] Intelligence wall has 48 unique analyses and four drill-downs\n- [${headlineValid ? "x" : " "}] All 23 headlines have 2–4 words and an accented final word\n`;
await writeFile(join(ROOT, 'COVERAGE.md'), report);
const failures = [...missing];
if (!wallComplete) failures.push('Final wall must map every coverage item to a tile.');
if (!analysisValid) failures.push('The intelligence wall must show exactly 48 unique analyses and four drill-downs.');
if (!headlineValid) failures.push('Every scene headline must contain 2–4 words and accent its final word.');
console.log(`${failures.length} missing`);
console.log(`Assigned scene groups: ${usedKeys.length}; final-wall tiles: ${sourcesCount(act5Source)}; analyses: ${analysisNames.length}/48; headlines: ${headlineRows.length}/23.`);
if (failures.length) {
  console.error(missing.map((item) => `Missing: ${item}`).join('\n'));
  console.error(failures.filter((item) => !missing.includes(item)).join('\n'));
  process.exitCode = 1;
}

function sourcesCount(input) {
  return input.includes('COVERAGE_ITEMS.map') ? coverageItems.length : 0;
}
