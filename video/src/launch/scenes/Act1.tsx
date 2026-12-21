import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import type { Scene } from "../scenes";
import { COLORS, FONT_DISPLAY, FONT_UI } from "../theme";
import { Arc, BlurText, Counter, FocusPull, Glow, Rig, Streaks, SwapHeadline, type CameraKeyframe } from "../motion";

const QueuePlane: React.FC<{ sceneId: string }> = ({ sceneId }) => {
  const camera: CameraKeyframe[] = sceneId === "1.1" ? [
    { at: 0, x: 0, y: 0, z: 0, rotX: 52, rotZ: -24, scale: 1, move: "settle" },
    { at: 20, x: 0, y: 0, z: 0, rotX: 52, rotZ: -24, scale: 1, move: "move" },
    { at: 50, x: -28, y: -8, z: 90, rotX: 54, rotZ: -22, scale: 1.05, move: "settle" },
    { at: 82, x: -28, y: -8, z: 90, rotX: 54, rotZ: -22, scale: 1.05, move: "move" },
    { at: 120, x: 36, y: 12, z: 30, rotX: 51, rotZ: -26, scale: 0.98, move: "settle" },
    { at: 154, x: 36, y: 12, z: 30, rotX: 51, rotZ: -26, scale: 0.98, move: "move" },
    { at: 194, x: 0, y: 0, z: 0, rotX: 52, rotZ: -24, scale: 1, move: "settle" },
    { at: 210, x: 0, y: 0, z: 0, rotX: 52, rotZ: -24, scale: 1, move: "settle" },
  ] : [
    { at: 0, x: 0, y: 0, z: 0, rotX: 52, rotZ: -24, scale: 1, move: "settle" },
    { at: sceneId === "1.2" ? 26 : 24, x: 0, y: 0, z: 0, rotX: 52, rotZ: -24, scale: 1, move: "move" },
    { at: 90, x: -38, y: 12, z: 105, rotX: 50, rotZ: -23, scale: 1.04, move: "move" },
    { at: 160, x: 36, y: 12, z: 30, rotX: 51, rotZ: -26, scale: 0.98, move: "move" },
    { at: sceneId === "1.2" ? 375 : 225, x: 0, y: 0, z: 0, rotX: 52, rotZ: -24, scale: 1, move: "settle" },
  ];
  return <Rig keyframes={camera}>
    <div style={{ position: "absolute", inset: "18% 16%", transformStyle: "preserve-3d", display: "grid", gridTemplateColumns: "repeat(8,1fr)", gap: 18 }}>
      {Array.from({ length: 40 }, (_, i) => <div key={i} style={{ height: 58, border: `1px solid ${i === 6 ? COLORS.alert : "rgba(127,168,255,.2)"}`, borderRadius: 8, background: i === 6 ? "rgba(255,59,71,.16)" : "rgba(10,14,31,.84)", transform: `translateZ(${(i % 5) * 6}px)`, opacity: 0.3 + ((i * 13) % 7) / 12 }} />)}
    </div>
  </Rig>;
};

const ProblemStats: React.FC = () => <div style={{ position: "absolute", left: 190, right: 190, bottom: 260, display: "flex", justifyContent: "space-between", color: COLORS.text, font: `600 54px ${FONT_DISPLAY}` }}>
  <div><Counter value={7} suffix=" min" at={10} /> <small style={{ display: "block", color: COLORS.muted, font: `500 22px ${FONT_UI}` }}>LOST PER SEARCH</small></div>
  <div><Counter value={1} suffix=" in 5" at={10} /> <small style={{ display: "block", color: COLORS.muted, font: `500 22px ${FONT_UI}` }}>DUPLICATE REQUESTS</small></div>
  <div><Counter value={0} at={10} /> <small style={{ display: "block", color: COLORS.muted, font: `500 22px ${FONT_UI}` }}>WARNING BEFORE SLA</small></div>
</div>;

export const Act1: React.FC<{ scene: Scene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const reveal = scene.id === "1.4";
  const words = scene.title.split(/\s+/);
  const blur = interpolate(frame, [0, 12], [14, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) });
  return <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", overflow: "hidden" }}>
    <Glow x={960} y={690} r={650} color={reveal ? COLORS.alert : COLORS.deep} intensity={0.5} breathe />
    {scene.id !== "1.4" && <QueuePlane sceneId={scene.id} />}
    {scene.id === "1.1" && <SwapHeadline items={[
      { text: "Friday, 5:58 PM.", accentWord: "PM.", from: 0, to: 62 },
      { text: "Forty requests wait.", accentWord: "wait.", from: 56, to: 134 },
      { text: "The answer already exists.", accentWord: "exists.", from: 128, to: 210 },
    ]} />}
    {scene.id === "1.2" && <div style={{ position: "absolute", left: 230, top: 220, maxWidth: 1320 }}><BlurText words={words} accentIndex={words.length - 1} size={98} /><p style={{ color: COLORS.muted, font: `500 34px ${FONT_UI}`, textAlign: "center", marginTop: 36 }}>Search. Open the wrong page. Start again.</p></div>}
    {scene.id === "1.3" && <><div style={{ position: "absolute", top: 210 }}><BlurText words={words} accentIndex={words.length - 1} size={92} /></div><ProblemStats /></>}
    {reveal && <><Streaks count={72} /><Arc x={960} y={510} r={250} color={COLORS.alert} start={0} duration={65} /><Glow x={960} y={510} r={270} color={COLORS.ember} intensity={0.7} /><div style={{ position: "absolute", top: 370, textAlign: "center", color: COLORS.text, font: `600 148px ${FONT_DISPLAY}`, letterSpacing: "-.04em", filter: `blur(${blur}px)` }}><FocusPull at={0}>Kairos</FocusPull></div><div style={{ position: "absolute", top: 560, color: COLORS.muted, font: `500 32px ${FONT_UI}`, opacity: interpolate(frame, [14, 32], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>The right answer, at the right moment.</div></>}
  </AbsoluteFill>;
};
