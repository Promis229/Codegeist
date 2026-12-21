import React from "react";
import {
  AbsoluteFill, Audio, Easing, Img, OffthreadVideo, Sequence, cancelRender, continueRender, delayRender, interpolate,
  spring, staticFile, useCurrentFrame,
} from "remotion";
import { C, FPS, H, LEAD, SCENES, TAIL, TOTAL, W, display, sans, PLAN } from "./theme";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.bezier(0.16, 1, 0.3, 1);

const useFonts = () => {
  const [handle] = React.useState(() => delayRender("fonts"));
  React.useEffect(() => {
    const faces = [
      new FontFace("OutfitV", `url(${staticFile("fonts/outfit-latin-wght-normal.woff2")})`, { weight: "100 900" }),
      new FontFace("FigtreeV", `url(${staticFile("fonts/figtree-latin-wght-normal.woff2")})`, { weight: "300 900" }),
    ];
    Promise.all(faces.map((f) => f.load())).then((l) => { l.forEach((f) => document.fonts.add(f)); continueRender(handle); }).catch((e) => cancelRender(e));
  }, [handle]);
};

/** Dark blue backdrop with two slow light pools: the same identity as the product, cheap to render. */
const Backdrop: React.FC = () => {
  const f = useCurrentFrame();
  const a = Math.sin(f / 220) * 90, b = Math.cos(f / 260) * 70;
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <AbsoluteFill style={{ background: `radial-gradient(900px 600px at ${300 + a}px ${180 + b}px, rgba(40,90,220,0.38), transparent 70%), radial-gradient(900px 700px at ${1600 - a}px ${940 - b}px, rgba(30,130,220,0.26), transparent 70%)` }} />
      <AbsoluteFill style={{ opacity: 0.35, backgroundImage: `linear-gradient(${C.line} 1px, transparent 1px), linear-gradient(90deg, ${C.line} 1px, transparent 1px)`, backgroundSize: "96px 96px", WebkitMaskImage: "radial-gradient(ellipse 80% 60% at 50% 40%, #000, transparent 80%)" }} />
    </AbsoluteFill>
  );
};

/** Narration as lower-third subtitles: a sliding window of words, the spoken one highlighted. */
const Captions: React.FC<{ index: number }> = ({ index }) => {
  const frame = useCurrentFrame();
  // The voice spells "M C P" letter by letter: show it as one word.
  const words = SCENES[index].line.words.reduce<typeof SCENES[number]["line"]["words"]>((acc, w, i, all) => {
    if (acc.length && acc[acc.length - 1].text === "MCP" && (w.text === "C" || w.text === "P") && i > 0) { acc[acc.length - 1].end = w.end; return acc; }
    if (w.text === "M" && all[i + 1]?.text === "C" && all[i + 2]?.text === "P") { acc.push({ text: "MCP", start: w.start, end: w.end }); return acc; }
    acc.push({ ...w }); return acc;
  }, []);
  const t = (frame - LEAD) / FPS;
  if (t < -0.2) return null;
  let cur = words.findIndex((w) => t >= w.start && t < w.end + 0.05);
  if (cur < 0) cur = Math.max(0, words.findIndex((w) => w.start > t) - 1);
  if (cur < 0) cur = words.length - 1;
  const from = Math.max(0, Math.min(cur - 5, words.length - 13)), to = Math.min(words.length, from + 13);
  const op = interpolate(frame, [LEAD - 4, LEAD + 6, SCENES[index].dur - 14, SCENES[index].dur - 2], [0, 1, 1, 0], clamp);
  return (
    <div style={{ position: "absolute", left: 160, right: 160, bottom: 56, textAlign: "center", fontFamily: sans, fontSize: 40, fontWeight: 600, lineHeight: 1.3, opacity: op, textShadow: "0 2px 18px rgba(0,0,0,0.65)" }}>
      {words.slice(from, to).map((w, i) => {
        const k = from + i;
        return <span key={k} style={{ color: k === cur ? C.text : k < cur ? C.muted : C.faint, marginRight: 10 }}>{w.text}</span>;
      })}
    </div>
  );
};

const Heading: React.FC<{ eyebrow: string; title: string; size?: number; center?: boolean }> = ({ eyebrow, title, size = 54, center }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [4, 26], [0, 1], { ...clamp, easing: ease });
  return (
    <div style={{ opacity: p, transform: `translateY(${(1 - p) * 18}px)`, textAlign: center ? "center" : "left" }}>
      <div style={{ fontFamily: sans, fontSize: 22, letterSpacing: "0.18em", textTransform: "uppercase", color: C.accent2, fontWeight: 700 }}>{eyebrow}</div>
      <div style={{ fontFamily: display, fontSize: size, fontWeight: 600, letterSpacing: "-0.02em", lineHeight: 1.08, marginTop: 8, color: C.text }}>{title}</div>
    </div>
  );
};

/** A window onto the real recording: rounded frame, soft shadow, slow push-in. */
const Live: React.FC<{ index: number; from: number }> = ({ index, from }) => {
  const frame = useCurrentFrame();
  const dur = SCENES[index].dur;
  const sc = interpolate(frame, [0, dur], [1, 1.03], clamp);
  const pop = spring({ frame, fps: FPS, config: { damping: 200 } });
  const BOX = { w: 1640, h: 690 };
  return (
    <>
      <div style={{ position: "absolute", left: 140, top: 56 }}><Heading eyebrow={PLAN.scenes[SCENES[index].key].eyebrow} title={PLAN.scenes[SCENES[index].key].title} size={46} /></div>
      <div style={{ position: "absolute", left: (W - BOX.w) / 2, top: 180, width: BOX.w, height: BOX.h, borderRadius: 22, overflow: "hidden", background: "#0b0f18", border: `1px solid ${C.line}`, boxShadow: "0 50px 120px -40px rgba(0,0,0,0.85), 0 0 80px -20px rgba(60,120,255,0.35)", transform: `scale(${sc * (0.97 + 0.03 * pop)})`, opacity: pop }}>
        <OffthreadVideo src={staticFile(PLAN.recording)} startFrom={Math.round(from * FPS)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top center" }} muted />
      </div>
    </>
  );
};

const Stills: React.FC<{ index: number; shots: string[] }> = ({ index, shots }) => {
  const frame = useCurrentFrame();
  const dur = SCENES[index].dur;
  const seg = dur / shots.length;
  const BOX = { w: 1640, h: 690 };
  return (
    <>
      <div style={{ position: "absolute", left: 140, top: 56 }}><Heading eyebrow={PLAN.scenes[SCENES[index].key].eyebrow} title={PLAN.scenes[SCENES[index].key].title} size={46} /></div>
      <div style={{ position: "absolute", left: (W - BOX.w) / 2, top: 180, width: BOX.w, height: BOX.h, borderRadius: 22, overflow: "hidden", border: `1px solid ${C.line}`, boxShadow: "0 50px 120px -40px rgba(0,0,0,0.85), 0 0 80px -20px rgba(60,120,255,0.35)", background: "#0b0f18" }}>
        {shots.map((s, i) => {
          const a = i * seg, b = (i + 1) * seg;
          const op = interpolate(frame, [a - 8, a + 8, b - 8, b + 8], [i === 0 ? 1 : 0, 1, 1, i === shots.length - 1 ? 1 : 0], clamp);
          const z = interpolate(frame, [a, b], [1, 1.07], clamp);
          return <Img key={s} src={staticFile(s)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "top left", transform: `scale(${z})`, transformOrigin: "30% 20%", opacity: op }} />;
        })}
      </div>
    </>
  );
};

const Chip: React.FC<{ label: string; at: number; x: number; y: number; tone?: "a" | "g" }> = ({ label, at, x, y, tone = "a" }) => {
  const frame = useCurrentFrame();
  const p = spring({ frame: frame - at, fps: FPS, config: { damping: 18, stiffness: 140 } });
  return (
    <div style={{ position: "absolute", left: x, top: y, transform: `scale(${p}) translateY(${(1 - p) * 14}px)`, opacity: p, padding: "14px 22px", borderRadius: 16, fontFamily: sans, fontSize: 28, fontWeight: 600, color: C.text, background: tone === "g" ? "rgba(61,214,160,0.14)" : "rgba(91,157,255,0.16)", border: `1px solid ${tone === "g" ? "rgba(61,214,160,0.5)" : "rgba(91,157,255,0.5)"}` }}>{label}</div>
  );
};

const ACTIONS = ["Triage a request", "Answer with sources", "Customers at risk", "Emerging incidents", "Shift handoff", "Check a reply", "Find similar cases"];

const AgentCard: React.FC<{ index: number }> = ({ index }) => {
  const e = PLAN.scenes[SCENES[index].key];
  return (
    <>
      <div style={{ position: "absolute", left: 140, top: 56 }}><Heading eyebrow={e.eyebrow} title={e.title} size={54} /></div>
      <div style={{ position: "absolute", left: 140, top: 250, fontFamily: sans, fontSize: 26, color: C.muted, letterSpacing: "0.12em", textTransform: "uppercase", fontWeight: 700 }}>7 actions, one Rovo agent and one MCP server</div>
      {ACTIONS.map((a, i) => <Chip key={a} label={a} at={LEAD + 8 + i * 6} x={140 + (i % 3) * 560} y={310 + Math.floor(i / 3) * 96} />)}
      <div style={{ position: "absolute", left: 140, top: 640, fontFamily: sans, fontSize: 26, color: C.muted, letterSpacing: "0.12em", textTransform: "uppercase", fontWeight: 700 }}>Forge modules in production</div>
      {["rovo:agent", "rovo:mcp", "graph:connector", "jira:issuePanel", "jira:globalPage", "jira:dashboardGadget", "confluence:contentBylineItem"].map((m, i) => (
        <Chip key={m} label={m} at={LEAD + 60 + i * 5} x={140 + (i % 4) * 430} y={700 + Math.floor(i / 4) * 92} tone="g" />
      ))}
    </>
  );
};

const TitleCard: React.FC<{ index: number; lines?: string[] }> = ({ index, lines }) => {
  const frame = useCurrentFrame();
  const e = PLAN.scenes[SCENES[index].key];
  const p = interpolate(frame, [0, 40], [0, 1], { ...clamp, easing: ease });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", textAlign: "center", padding: "0 220px" }}>
      <div style={{ opacity: p, transform: `translateY(${(1 - p) * 30}px)` }}>
        <div style={{ fontFamily: sans, fontSize: 26, letterSpacing: "0.22em", textTransform: "uppercase", color: C.accent2, fontWeight: 700 }}>{e.eyebrow}</div>
        <div style={{ fontFamily: display, fontSize: 88, fontWeight: 600, letterSpacing: "-0.025em", lineHeight: 1.06, marginTop: 18, color: C.text }}>{e.title}</div>
        {lines?.map((l) => <div key={l} style={{ fontFamily: sans, fontSize: 34, color: C.muted, marginTop: 18 }}>{l}</div>)}
      </div>
    </AbsoluteFill>
  );
};

const Scene: React.FC<{ index: number }> = ({ index }) => {
  const s = SCENES[index];
  const frame = useCurrentFrame();
  const p = s.plan;
  const out = interpolate(frame, [s.dur - 8, s.dur], [1, 0], clamp);
  return (
    <AbsoluteFill style={{ opacity: out }}>
      {p.type === "live" && <Live index={index} from={p.from} />}
      {p.type === "stills" && <Stills index={index} shots={p.shots} />}
      {p.type === "card" && s.key === "agent" && <AgentCard index={index} />}
      {p.type === "card" && s.key === "hook" && <TitleCard index={index} />}
      {p.type === "card" && s.key === "outro" && <TitleCard index={index} lines={["Install link on the Devpost page", "github.com/Promis229/Codegeist"]} />}
      <Captions index={index} />
      <Sequence from={LEAD}><Audio src={staticFile(`vo-atl/${s.key}.mp3`)} /></Sequence>
    </AbsoluteFill>
  );
};

export const KairosAtlassian: React.FC = () => {
  useFonts();
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <Backdrop />
      <Audio src={staticFile("audio/music.mp3")} volume={(f) => interpolate(f, [0, 60, TOTAL - 90, TOTAL], [0, 0.1, 0.1, 0], clamp)} />
      {SCENES.map((s, i) => (
        <Sequence key={s.key} from={s.start} durationInFrames={s.dur}><Scene index={i} /></Sequence>
      ))}
    </AbsoluteFill>
  );
};

export { TOTAL, FPS, W, H, TAIL };
