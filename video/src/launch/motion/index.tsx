import React from "react";
import {
  AbsoluteFill, Easing, OffthreadVideo, interpolate, spring, useCurrentFrame,
} from "remotion";
import { CameraMotionBlur } from "@remotion/motion-blur";
import { COLORS, FPS, FONT_DISPLAY, FONT_UI } from "../theme";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.bezier(0.16, 1, 0.3, 1);

export const BlurText: React.FC<{ words: string[]; accentIndex: number; at?: number; size?: number }> = ({ words, accentIndex, at = 0, size = 100 }) => {
  const frame = useCurrentFrame();
  return <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "0 0.27em", fontFamily: FONT_DISPLAY, fontSize: size, fontWeight: 600, letterSpacing: "-0.025em", lineHeight: 1.06 }}>
    {words.map((word, i) => {
      const start = at + i * 3;
      const op = interpolate(frame, [start, start + 12], [0, 1], { ...clamp, easing: ease });
      const blur = interpolate(frame, [start, start + 12], [14, 0], clamp);
      const y = interpolate(frame, [start, start + 12], [12, 0], { ...clamp, easing: ease });
      return <span key={`${word}-${i}`} style={{ color: i === accentIndex ? COLORS.flare : COLORS.text, opacity: op, filter: `blur(${blur}px)`, transform: `translateY(${y}px)` }}>{word}</span>;
    })}
  </div>;
};

export type HeadlineSwap = { text: string; accentWord: string; from: number; to: number };
export const SwapHeadline: React.FC<{ items: HeadlineSwap[]; size?: number }> = ({ items, size = 104 }) => {
  const frame = useCurrentFrame();
  const active = items.find((item) => frame >= item.from && frame < item.to);
  if (!active) return null;
  const words = active.text.split(/\s+/);
  const accentIndex = words.lastIndexOf(active.accentWord);
  const local = frame - active.from;
  const entry = interpolate(local, [0, 12], [0, 1], { ...clamp, easing: ease });
  const exit = interpolate(frame, [active.to - 8, active.to], [1, 0], clamp);
  return <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: Math.min(entry, exit), filter: `blur(${(1 - Math.min(entry, exit)) * 14}px)` }}>
    <BlurText words={words} accentIndex={accentIndex < 0 ? words.length - 1 : accentIndex} size={size} />
  </AbsoluteFill>;
};

export const Glow: React.FC<{ x: number; y: number; r: number; color: string; intensity?: number; breathe?: boolean }> = ({ x, y, r, color, intensity = 0.65, breathe = false }) => {
  const frame = useCurrentFrame();
  const pulse = breathe ? 0.9 + (Math.sin((frame / 160) * Math.PI * 2) + 1) * 0.05 : 1;
  return <div style={{ position: "absolute", left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: "50%", background: `radial-gradient(circle, ${color} 0%, transparent 70%)`, opacity: intensity * pulse, mixBlendMode: "screen", pointerEvents: "none" }} />;
};

export const Arc: React.FC<{ x: number; y: number; r: number; color?: string; start?: number; duration?: number; rotation?: number }> = ({ x, y, r, color = COLORS.core, start = 0, duration = 60, rotation = 0 }) => {
  const frame = useCurrentFrame();
  const length = Math.PI * 2 * r;
  const draw = interpolate(frame, [start, start + duration], [length, 0], clamp);
  const opacity = interpolate(frame, [start, start + 8, start + duration - 8, start + duration], [0, 1, 1, 0], clamp);
  return <svg style={{ position: "absolute", left: x - r, top: y - r, transform: `rotate(${rotation}deg)`, overflow: "visible", opacity }} width={r * 2} height={r * 2}>
    <circle cx={r} cy={r} r={r - 2} fill="none" stroke={color} strokeWidth="3" strokeDasharray={length} strokeDashoffset={draw} strokeLinecap="round" />
    <circle cx={r} cy={r} r={r - 2} fill="none" stroke={color} strokeWidth="11" strokeDasharray={length} strokeDashoffset={draw} strokeLinecap="round" filter="blur(8px)" opacity="0.55" />
  </svg>;
};

export const Streaks: React.FC<{ x?: number; y?: number; count?: number; reverse?: boolean }> = ({ x = 960, y = 540, count = 48, reverse = false }) => {
  const frame = useCurrentFrame();
  const progress = interpolate(frame, [0, 42], reverse ? [0.92, 0] : [0, 0.92], { ...clamp, easing: Easing.bezier(0.65, 0, 0.35, 1) });
  return <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} viewBox="0 0 1920 1080">
    <defs><linearGradient id="launch-streak"><stop stopColor={COLORS.flare} stopOpacity="0" /><stop offset="1" stopColor={COLORS.flare} stopOpacity=".9" /></linearGradient></defs>
    {Array.from({ length: count }, (_, i) => {
      const seed = i * 127.1;
      const angle = ((seed % 360) * Math.PI) / 180;
      const radius = 120 + (i % 9) * 112;
      const endX = x + Math.cos(angle) * radius;
      const endY = y + Math.sin(angle) * radius;
      const p = reverse ? 1 - progress : progress;
      const sx = endX + (960 - endX) * p;
      const sy = endY + (540 - endY) * p;
      const ex = sx + Math.cos(angle) * (80 + i % 45);
      const ey = sy + Math.sin(angle) * (80 + i % 45);
      return <line key={i} x1={sx} y1={sy} x2={ex} y2={ey} stroke="url(#launch-streak)" strokeWidth={i % 4 === 0 ? 2 : 1} opacity={Math.sin(progress * Math.PI)} />;
    })}
  </svg>;
};

export const FocusPull: React.FC<{ children: React.ReactNode; at?: number }> = ({ children, at = 0 }) => {
  const frame = useCurrentFrame();
  const focus = interpolate(frame, [at, at + 22], [24, 0], clamp);
  const edge = interpolate(frame, [at, at + 22], [-100, 110], { ...clamp, easing: ease });
  return <div style={{ position: "relative", display: "inline-block", filter: `blur(${focus}px)` }}>
    {children}
    <div style={{ position: "absolute", top: -24, bottom: -24, width: 40, left: `${edge}%`, background: `linear-gradient(90deg, transparent, ${COLORS.flare}, transparent)`, opacity: interpolate(frame, [at, at + 20, at + 28], [0.9, 0.9, 0], clamp), mixBlendMode: "screen" }} />
  </div>;
};

export const Counter: React.FC<{ value: number; suffix?: string; at?: number; duration?: number }> = ({ value, suffix = "", at = 0, duration = 36 }) => {
  const frame = useCurrentFrame();
  const n = Math.round(interpolate(frame, [at, at + duration], [0, value], { ...clamp, easing: ease }));
  const bounce = frame >= at + duration ? spring({ frame: frame - at - duration, fps: FPS, config: { damping: 14, stiffness: 160 } }) : 1;
  const blur = frame < at + duration ? 2 : 0;
  return <span style={{ display: "inline-block", transform: `scale(${0.98 + bounce * 0.02})`, filter: `blur(${blur}px)`, fontVariantNumeric: "tabular-nums" }}>{n}{suffix}</span>;
};

export const Callout: React.FC<{ label: string; x: number; y: number; at: number; to?: number }> = ({ label, x, y, at, to }) => {
  const frame = useCurrentFrame();
  const p = spring({ frame: frame - at, fps: FPS, config: { damping: 18, stiffness: 140 } });
  const line = interpolate(frame, [at, at + 10], [0, 1], clamp);
  const opacity = to ? p * interpolate(frame, [to - 8, to], [1, 0], clamp) : p;
  return <div style={{ position: "absolute", left: x, top: y, display: "flex", alignItems: "center", gap: 12, opacity, transform: `translateY(${(1 - p) * 10}px)` }}>
    <div style={{ width: 20, height: 20, borderRadius: "50%", border: `2px solid ${COLORS.flare}`, boxShadow: `0 0 0 ${line * 4}px rgba(127,168,255,0.12)` }} />
    <div style={{ width: 44 * line, height: 1, background: COLORS.flare }} />
    <div style={{ border: `1px solid ${COLORS.flare}`, borderRadius: 3, background: COLORS.ink, color: COLORS.text, padding: "10px 16px", font: `600 24px ${FONT_UI}`, whiteSpace: "nowrap" }}>{label}</div>
  </div>;
};

export const DeviceFrame: React.FC<{ src?: string; duration: number; mobile?: boolean; compact?: boolean; frameWidth?: number; frameHeight?: number; label?: string; rate?: number }> = ({ src, duration, mobile = false, compact = false, frameWidth, frameHeight, label = "LIVE CLIP MISSING", rate = 1 }) => {
  const frame = useCurrentFrame();
  const scale = interpolate(frame, [0, duration], [0.99, 1.02], { ...clamp, easing: Easing.bezier(0.65, 0, 0.35, 1) });
  const width = frameWidth ?? (mobile ? (compact ? 320 : 430) : (compact ? 760 : 1560));
  const height = frameHeight ?? (mobile ? (compact ? 694 : 932) : (compact ? 385 : 790));
  const opacity = spring({ frame, fps: FPS, config: { damping: 200 } });
  return <div style={{ width, height, position: "relative", overflow: "hidden", borderRadius: mobile ? 42 : 28, background: COLORS.ink, border: "2px solid rgba(127,168,255,.55)", boxShadow: "inset 0 1px 0 rgba(244,247,255,.35), 0 32px 100px rgba(0,0,0,.7), 0 0 140px rgba(47,91,255,.26), 0 0 36px rgba(127,168,255,.18)", transform: `perspective(1800px) translateY(${interpolate(frame, [0, 22], [46, 0], { ...clamp, easing: ease })}px) rotateX(${interpolate(frame, [0, 26], [9, 2], { ...clamp, easing: ease })}deg) scale(${scale})`, opacity, margin: "0 auto" }}>
    {src ? <OffthreadVideo src={src} muted playbackRate={rate} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <div style={{ height: "100%", display: "grid", placeItems: "center", color: COLORS.alert, font: `700 28px ${FONT_UI}`, letterSpacing: ".18em" }}>{label}</div>}
    <div style={{ position: "absolute", inset: 0, background: "linear-gradient(112deg, transparent 38%, rgba(244,247,255,.05) 49%, transparent 60%)", backgroundSize: "220% 100%", backgroundPositionX: `${interpolate(frame, [0, duration * 0.72, duration], [0, 100, 120], clamp)}%`, opacity: interpolate(frame, [0, duration * 0.1, duration * 0.75, duration], [0, 0.7, 0, 0], clamp), pointerEvents: "none" }} />
  </div>;
};

export type CameraKeyframe = { at: number; x: number; y: number; z: number; rotX: number; rotZ: number; scale: number; move?: "move" | "settle" };
const DEFAULT_CAMERA: CameraKeyframe[] = [
  { at: 0, x: 0, y: 0, z: 0, rotX: 52, rotZ: -24, scale: 1, move: "move" },
  { at: 28, x: -42, y: 18, z: 120, rotX: 49, rotZ: -22, scale: 1.06, move: "settle" },
  { at: 150, x: -38, y: 12, z: 105, rotX: 50, rotZ: -23, scale: 1.04, move: "move" },
  { at: 180, x: 0, y: 0, z: 0, rotX: 52, rotZ: -24, scale: 1, move: "settle" },
];

export const Rig: React.FC<{ children: React.ReactNode; keyframes?: CameraKeyframe[] }> = ({ children, keyframes = DEFAULT_CAMERA }) => {
  const frame = useCurrentFrame();
  const keyframeIndex = keyframes.findIndex((keyframe, i) => frame >= keyframe.at && frame < (keyframes[i + 1]?.at ?? Infinity));
  const index = keyframeIndex < 0 ? keyframes.length - 1 : keyframeIndex;
  const from = keyframes[index];
  const to = keyframes[Math.min(index + 1, keyframes.length - 1)];
  const easeCamera = from.move === "settle" ? Easing.bezier(0.16, 1, 0.3, 1) : Easing.bezier(0.65, 0, 0.35, 1);
  const value = (key: "x" | "y" | "z" | "rotX" | "rotZ" | "scale") => interpolate(frame, [from.at, Math.max(from.at + 1, to.at)], [from[key], to[key]], { ...clamp, easing: easeCamera });
  const camera = { x: value("x"), y: value("y"), z: value("z"), rotX: value("rotX"), rotZ: value("rotZ"), scale: value("scale") };
  const hasCameraDelta = from.x !== to.x || from.y !== to.y || from.z !== to.z || from.rotX !== to.rotX || from.rotZ !== to.rotZ || from.scale !== to.scale;
  const moving = hasCameraDelta && keyframes.some((keyframe) => Math.abs(frame - keyframe.at) <= 14) && from.at !== to.at;
  const plane = <div style={{ position: "absolute", width: "100%", height: "100%", transformStyle: "preserve-3d", transform: `translate3d(${camera.x}px,${camera.y}px,${camera.z}px) rotateX(${camera.rotX}deg) rotateZ(${camera.rotZ}deg) scale(${camera.scale})` }}>{children}</div>;
  return <div style={{ position: "absolute", inset: -160, perspective: 1800, overflow: "hidden" }}>{moving ? <CameraMotionBlur samples={8} shutterAngle={180}>{plane}</CameraMotionBlur> : plane}</div>;
};

const noise = `url("data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.82' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.5'/%3E%3C/svg%3E")`;
export const Grain: React.FC = () => {
  const frame = useCurrentFrame();
  return <AbsoluteFill style={{ pointerEvents: "none", opacity: 0.04, backgroundImage: noise, backgroundSize: "180px 180px", transform: `translate(${frame % 2}px,${(frame + 1) % 2}px)` }} />;
};
