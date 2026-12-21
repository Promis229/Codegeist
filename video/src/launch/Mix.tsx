import React from "react";
import { Audio, staticFile, useCurrentFrame } from "remotion";
import assets from "./asset-manifest";
import voiceData from "./voiceover-launch.json";
import { SCENES } from "./scenes";
import { FPS } from "./theme";

type WordTiming = { start: number; end: number };
type VoiceTiming = { id: string; words: WordTiming[] };
const timings = voiceData as VoiceTiming[];

export const MusicMix: React.FC = () => {
  const frame = useCurrentFrame();
  if (!assets.music) return null;
  const voiceLevel = timings.reduce((maximum, line) => {
    const scene = SCENES.find((entry) => entry.id === line.id);
    if (!scene || !line.words.length) return maximum;
    const start = scene.from + 8 + Math.round((line.words[0].start - 0.27) * FPS);
    const end = scene.from + 8 + Math.round((line.words[line.words.length - 1].end + 0.6) * FPS);
    const level = Math.max(0, Math.min(1, (frame - start) / 8, (end + 18 - frame) / 18));
    return Math.max(maximum, level);
  }, 0);
  const fade = Math.min(1, Math.max(0, (8400 - frame) / 180));
  const duck = 1 - voiceLevel * (1 - 0.447);
  return <Audio src={staticFile("launch/music.wav")} volume={0.28 * duck * fade} />;
};
