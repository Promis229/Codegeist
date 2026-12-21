import voiceover from "./voiceover.json";
import plan from "./plan.json";

export const FPS = 30;
export const W = 1920;
export const H = 1080;
/** Frames between the start of a scene and the start of its voice-over, and the pause after it. */
export const LEAD = 14;
export const TAIL = 30;

export const C = {
  bg: "#050813",
  bg2: "#0a1230",
  text: "#eef3ff",
  muted: "rgba(238,243,255,0.68)",
  faint: "rgba(238,243,255,0.4)",
  accent: "#5b9dff",
  accent2: "#8ab8ff",
  good: "#3dd6a0",
  line: "rgba(150,180,255,0.18)",
};
export const display = "OutfitV, system-ui, sans-serif";
export const sans = "FigtreeV, system-ui, sans-serif";

export type Word = { text: string; start: number; end: number };
export type Line = { key: string; text: string; words: Word[] };
export const LINES = voiceover as Line[];

export type ScenePlan =
  | { type: "live"; from: number; title: string; eyebrow: string }
  | { type: "card"; title: string; eyebrow: string }
  | { type: "stills"; title: string; eyebrow: string; shots: string[] };
export const PLAN = plan as unknown as { recording: string; scenes: Record<string, ScenePlan> };

const voFrames = (l: Line) => Math.ceil((l.words[l.words.length - 1]?.end ?? 1) * FPS);
let cursor = 0;
export const SCENES = LINES.map((l) => {
  const dur = LEAD + voFrames(l) + TAIL;
  const s = { key: l.key, start: cursor, dur, line: l, plan: PLAN.scenes[l.key] };
  cursor += dur;
  return s;
});
export const TOTAL = cursor;
