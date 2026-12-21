import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { COLORS } from "./theme";

const seeded = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const DUST = Array.from({ length: 46 }, (_, i) => ({ x: seeded(i) * 1920, y: seeded(i + 90) * 1080, r: 1 + seeded(i + 7) * 2.2, speed: 0.12 + seeded(i + 33) * 0.4, phase: seeded(i + 55) * 6.28 }));

export const Backdrop: React.FC<{ total: number }> = ({ total }) => {
  const frame = useCurrentFrame();
  const t = frame / 30;
  const warm = interpolate(frame, [0, total * 0.12, total * 0.2, total], [0.1, 0.1, 0.05, 0.05], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const spin = frame * 0.06;
  return <AbsoluteFill style={{ pointerEvents: "none" }}>
    <AbsoluteFill style={{ background: `radial-gradient(ellipse 900px 560px at ${30 + Math.sin(t / 3.1) * 9}% ${62 + Math.cos(t / 4.2) * 7}%, rgba(47,91,255,.30), transparent 70%)` }} />
    <AbsoluteFill style={{ background: `radial-gradient(ellipse 760px 500px at ${76 + Math.cos(t / 3.7) * 8}% ${28 + Math.sin(t / 2.9) * 8}%, rgba(11,23,96,.65), transparent 72%)` }} />
    <AbsoluteFill style={{ background: `radial-gradient(ellipse 520px 360px at ${88 + Math.sin(t / 5) * 4}% ${92 + Math.cos(t / 4) * 3}%, rgba(255,59,71,${warm}), transparent 70%)` }} />
    <div style={{ position: "absolute", left: -400, right: -400, bottom: -330, height: 900, transform: "perspective(900px) rotateX(72deg)", transformOrigin: "50% 100%", backgroundImage: "linear-gradient(rgba(127,168,255,.20) 1px, transparent 1px), linear-gradient(90deg, rgba(127,168,255,.16) 1px, transparent 1px)", backgroundSize: "96px 96px", backgroundPosition: `${t * 6}px ${t * 34}px`, WebkitMaskImage: "linear-gradient(to top, rgba(0,0,0,.9), transparent 78%)", maskImage: "linear-gradient(to top, rgba(0,0,0,.9), transparent 78%)", opacity: 0.55 }} />
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, opacity: 0.5, filter: "drop-shadow(0 0 14px rgba(127,168,255,.55))" }}>
      <defs>
        <linearGradient id="bd-arc" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={COLORS.flare} stopOpacity="0" />
          <stop offset="0.5" stopColor={COLORS.flare} stopOpacity="0.9" />
          <stop offset="1" stopColor={COLORS.core} stopOpacity="0" />
        </linearGradient>
      </defs>
      <g transform={`rotate(${spin} 960 540)`}>
        <circle cx={960} cy={540} r={760} fill="none" stroke="url(#bd-arc)" strokeWidth={2} strokeDasharray="1200 3600" />
        <circle cx={960} cy={540} r={640} fill="none" stroke="url(#bd-arc)" strokeWidth={1.2} strokeDasharray="700 3300" transform={`rotate(${-spin * 2.2} 960 540)`} />
      </g>
    </svg>
    {DUST.map((d, i) => {
      const y = (d.y - t * d.speed * 40 + 1080 * 4) % 1080;
      const x = d.x + Math.sin(t * d.speed + d.phase) * 18;
      return <div key={i} style={{ position: "absolute", left: x, top: y, width: d.r, height: d.r, borderRadius: "50%", background: i % 9 === 0 ? COLORS.ember : COLORS.flare, opacity: 0.18 + Math.abs(Math.sin(t * d.speed * 2 + d.phase)) * 0.4, boxShadow: `0 0 ${d.r * 5}px rgba(127,168,255,.6)` }} />;
    })}
  </AbsoluteFill>;
};
