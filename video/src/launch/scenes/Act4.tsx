import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import type { Scene } from "../scenes";
import { COLORS, FONT_DISPLAY, FONT_UI } from "../theme";
import { Arc, BlurText, Counter, Glow } from "../motion";

const LABELS = ["One organisation per Atlassian site", "Tamper-evident audit log", "Personal data masked before analysis", "Strict upload checks", "201 automated tests · refresh-token rotation · lockout · 2FA · Google/GitHub OAuth"];
const QualityGate: React.FC = () => {
  const frame = useCurrentFrame();
  const width = interpolate(frame, [90, 150], [0, 580], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return <div style={{ position: "absolute", right: 170, bottom: 145, width: 660, height: 120, border: "1px solid rgba(127,168,255,.4)", padding: 22, boxSizing: "border-box", color: COLORS.text, font: `500 20px ${FONT_UI}` }}>
    Brain quality gate <span style={{ color: COLORS.muted }}>— serve only above baseline</span>
    <div style={{ position: "relative", marginTop: 24, height: 2, background: "repeating-linear-gradient(90deg,rgba(244,247,255,.55) 0 8px,transparent 8px 14px)" }}>
      <div style={{ position: "absolute", left: 0, top: -5, width, height: 10, background: COLORS.core, boxShadow: `0 0 18px ${COLORS.core}` }} />
    </div>
  </div>;
};

export const Act4: React.FC<{ scene: Scene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const active = Math.min(4, Math.floor(frame / (scene.dur / 5)));
  const tamper = active === 1 && frame % 90 > 60;
  return <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
    <Glow x={960} y={600} r={740} color={tamper ? COLORS.alert : COLORS.deep} intensity={0.35} />
    <div style={{ position: "absolute", top: 84 }}><BlurText words={scene.title.split(" ")} accentIndex={2} size={82} /></div>
    {active === 0 && <div style={{ display: "flex", gap: 160, marginTop: 40 }}>{["SITE A", "SITE B"].map((name) => <div key={name} style={{ width: 250, height: 230, border: `2px solid ${COLORS.flare}`, transform: "rotateX(12deg) rotateY(-12deg)", display: "grid", placeItems: "center", color: COLORS.text, font: `600 28px ${FONT_DISPLAY}` }}>{name}<small style={{ color: COLORS.ok, font: `500 18px ${FONT_UI}` }}>SEALED</small></div>)}</div>}
    {active === 1 && <div style={{ display: "flex", gap: 18, marginTop: 40 }}>{Array.from({ length: 6 }, (_, i) => <div key={i} style={{ width: 150, height: 100, background: COLORS.ink, border: `1px solid ${tamper && i >= 3 ? COLORS.alert : COLORS.flare}`, display: "grid", placeItems: "center", color: tamper && i >= 3 ? COLORS.alert : COLORS.ok, font: `600 20px ${FONT_UI}` }}>HASH {i + 1}</div>)}</div>}
    {active === 2 && <div style={{ marginTop: 50, color: COLORS.text, font: `600 40px ${FONT_UI}` }}>alex.morgan@example.com <span style={{ color: COLORS.alert }}>→</span> a••••@example.com</div>}
    {active === 3 && <div style={{ marginTop: 50, border: `2px solid ${COLORS.alert}`, padding: 36, color: COLORS.alert, font: `600 32px ${FONT_UI}` }}>upload.svg — REJECTED</div>}
    {active === 4 && <div style={{ marginTop: 55, color: COLORS.ok, font: `600 58px ${FONT_DISPLAY}` }}><Counter value={201} at={Math.floor(scene.dur * 0.8)} duration={25} /> tests passed</div>}
    <div style={{ position: "absolute", left: 150, bottom: 170, maxWidth: active === 4 ? 900 : undefined, color: COLORS.text, font: `500 ${active === 4 ? 20 : 24}px ${FONT_UI}` }}>{LABELS[active]}</div>
    <QualityGate />
    <Arc x={960} y={600} r={330} color={tamper ? COLORS.alert : COLORS.core} start={0} duration={80} />
  </AbsoluteFill>;
};
