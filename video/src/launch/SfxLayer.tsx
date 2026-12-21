import React from "react";
import { Audio, Sequence, staticFile } from "remotion";
import cues from "./sfx-cues.json";
import voiceData from "./voiceover-launch.json";
import { SCENES } from "./scenes";
import { FPS } from "./theme";

type SoundName = "swell" | "whoosh-soft" | "hit-low" | "shimmer" | "tick-1" | "tick-2" | "tick-3" | "tick-4" | "click" | "pop" | "confirm" | "alert" | "riser" | "reverse-tail";
type Cue = { frame: number; sound: SoundName; gain: number; rate: number; pan: number };
type VoiceTiming = { id: string; words: { start: number; end: number }[] };
const CUES = cues as Cue[];
const VOICE_TIMINGS = voiceData as VoiceTiming[];

const CueAudio: React.FC<{ cue: Cue }> = ({ cue }) => {
  const active = VOICE_TIMINGS.some((line) => {
    const scene = SCENES.find((entry) => entry.id === line.id);
    if (!scene || !line.words.length) return false;
    const absolute = cue.frame;
    const start = scene.from + 8 + Math.floor((line.words[0].start - 0.27) * FPS);
    const end = scene.from + 8 + Math.ceil((line.words[line.words.length - 1].end + 0.6) * FPS);
    return absolute >= start && absolute <= end;
  });
  return <Audio src={staticFile(`launch/sfx/${cue.sound}.wav`)} volume={cue.gain * (active ? 0.63 : 1)} playbackRate={cue.rate} />;
};

export const SfxLayer: React.FC = () => <>{CUES.map((cue, index) => <Sequence key={`${cue.frame}-${cue.sound}-${index}`} from={cue.frame} premountFor={0}>
  <CueAudio cue={cue} />
</Sequence>)}</>;
