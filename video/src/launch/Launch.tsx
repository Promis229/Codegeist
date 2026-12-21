import React from "react";
import { AbsoluteFill, Audio, Composition, Sequence, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import assets from "./asset-manifest";
import { COVERAGE_ITEMS } from "./coverage";
import { SCENES, TOTAL_FRAMES, type Scene } from "./scenes";
import { COLORS, FONT_UI } from "./theme";
import voiceData from "./voiceover-launch.json";
import { Act1 } from "./scenes/Act1";
import { Act2 } from "./scenes/Act2";
import { Act3 } from "./scenes/Act3";
import { Act4 } from "./scenes/Act4";
import { Act5 } from "./scenes/Act5";
import { Grain } from "./motion";
import { SfxLayer } from "./SfxLayer";
import { MusicMix } from "./Mix";
import { Backdrop } from "./Backdrop";
import { FPS, WIDTH, HEIGHT } from "./theme";

const used = new Set(SCENES.flatMap((scene) => scene.covers));
const missing = COVERAGE_ITEMS.filter((item) => !used.has(item));
if (missing.length) throw new Error(`KairosLaunch coverage incomplete: ${missing.join("; ")}`);

type VoiceWord = { text: string; start: number; end: number };
type VoiceLine = { id: string; words: VoiceWord[] };
const voiceLines = voiceData as VoiceLine[];

const SceneContent: React.FC<{ scene: Scene }> = ({ scene }) => {
  if (scene.act === 1) return <Act1 scene={scene} />;
  if (scene.act === 2) return <Act2 scene={scene} />;
  if (scene.act === 3) return <Act3 scene={scene} />;
  if (scene.act === 4) return <Act4 scene={scene} />;
  return <Act5 />;
};

const Captions: React.FC<{ scene: Scene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const words = scene.narration.split(/\s+/);
  const timings = voiceLines.find((line) => line.id === scene.id)?.words;
  const seconds = Math.max(0, (frame - 8) / FPS);
  const found = timings?.length
    ? timings.findIndex((word) => seconds >= word.start && seconds < word.end)
    : Math.min(words.length - 1, Math.floor((frame / scene.dur) * words.length));
  const active = found < 0 ? words.length - 1 : found;
  const normalizedActive = active < 0 ? words.length - 1 : active;
  const first = Math.max(0, normalizedActive - 5);
  const visible = words.slice(first, Math.min(words.length, first + 12));
  const opacity = frame < 8 ? frame / 8 : frame > scene.dur - 12 ? (scene.dur - frame) / 12 : 1;
  return <div style={{ position: "absolute", bottom: 72, left: 140, right: 140, zIndex: 30, textAlign: "center", fontFamily: FONT_UI, fontSize: 27, fontWeight: 600, lineHeight: 1.3, opacity, textShadow: "0 2px 18px rgba(0,0,0,.8)" }}>
    {visible.map((word, i) => {
      const index = first + i;
      return <span key={`${word}-${index}`} style={{ color: index === normalizedActive ? COLORS.text : COLORS.muted, marginRight: 8 }}>{word}</span>;
    })}
  </div>;
};

const SceneLayer: React.FC<{ scene: Scene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const enter = Math.min(1, frame / 14);
  const exit = Math.min(1, Math.max(0, (scene.dur - frame) / 10));
  const k = Math.min(enter, exit);
  const eased = 1 - Math.pow(1 - k, 3);
  const slide = (1 - Math.min(1, Math.pow(enter, 0.6))) * 34;
  const grow = (1 - exit) * 0.025;
  return <AbsoluteFill style={{ opacity: eased, filter: k < 1 ? `blur(${(1 - eased) * 9}px)` : undefined, transform: `translateY(${slide}px) scale(${1 + grow})` }}>
    <SceneContent scene={scene} />
    <Captions scene={scene} />
    <div style={{ position: "absolute", top: 72, right: 96, color: COLORS.muted, font: `600 16px ${FONT_UI}`, letterSpacing: ".18em" }}>KAIROS · {scene.id}</div>
  </AbsoluteFill>;
};

const Stage: React.FC = () => {
  return <AbsoluteFill style={{ background: COLORS.stage, color: COLORS.text, overflow: "hidden" }}>
    <Backdrop total={TOTAL_FRAMES} />
    {SCENES.map((scene) => <Sequence key={scene.id} from={scene.from} durationInFrames={scene.dur} premountFor={18}>
      <SceneLayer scene={scene} />
    </Sequence>)}
    <AbsoluteFill style={{ pointerEvents: "none", background: "radial-gradient(ellipse 90% 86% at 50% 45%, transparent 58%, rgba(0,0,0,.54) 100%)", zIndex: 60 }} />
    <Grain />
  </AbsoluteFill>;
};

export const KairosLaunch: React.FC = () => {
  const [handle] = React.useState(() => delayRender("launch-fonts"));
  React.useEffect(() => {
    const faces = [
      new FontFace("OutfitLaunch", `url(${staticFile("fonts/outfit-latin-wght-normal.woff2")})`, { weight: "100 900" }),
      new FontFace("FigtreeLaunch", `url(${staticFile("fonts/figtree-latin-wght-normal.woff2")})`, { weight: "300 900" }),
      new FontFace("FrauncesLaunch", `url(${staticFile("fonts/fraunces-latin-wght-normal.woff2")})`, { weight: "100 900" }),
    ];
    Promise.all(faces.map((face) => face.load())).then((loaded) => {
      loaded.forEach((face) => document.fonts.add(face));
      continueRender(handle);
    }).catch((error: unknown) => cancelRender(error instanceof Error ? error : new Error(String(error))));
  }, [handle]);
  return <AbsoluteFill>
    <Stage />
    {assets.music && <MusicMix />}
    <SfxLayer />
    {[...new Set(assets.voice)].map((id) => {
      const scene = SCENES.find((entry) => entry.id === id);
      return scene ? <Sequence key={id} from={scene.from + 8} durationInFrames={scene.dur}><Audio src={staticFile(`launch/voice/${id}.mp3`)} /></Sequence> : null;
    })}
  </AbsoluteFill>;
};

export const LaunchComposition = () => <Composition id="KairosLaunchPreview" component={KairosLaunch} durationInFrames={TOTAL_FRAMES} fps={FPS} width={WIDTH} height={HEIGHT} />;
