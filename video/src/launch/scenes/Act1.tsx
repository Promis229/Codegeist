import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import type { Scene } from "../scenes";
import { COLORS, FONT_DISPLAY, FONT_UI } from "../theme";
import { Arc, BlurText, Counter, FocusPull, Glow, Streaks, SwapHeadline } from "../motion";
import { QueuePlane } from "./QueuePlane";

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
    {scene.id !== "1.4" && <QueuePlane sceneId={scene.id} dur={scene.dur} />}
    {scene.id === "1.1" && <SwapHeadline items={[
      { text: "Friday, 5:58 PM.", accentWord: "PM.", from: 0, to: 62 },
      { text: "Forty requests wait.", accentWord: "wait.", from: 56, to: 134 },
      { text: "The answer already exists.", accentWord: "exists.", from: 128, to: 210 },
    ]} />}
    {scene.id === "1.2" && <div style={{ position: "absolute", left: 230, top: 220, maxWidth: 1320 }}><BlurText words={words} accentIndex={words.length - 1} size={98} /><p style={{ color: COLORS.muted, font: `500 34px ${FONT_UI}`, textAlign: "center", marginTop: 36 }}>Search. Open the wrong page. Start again.</p></div>}
    {scene.id === "1.3" && <><div style={{ position: "absolute", top: 210 }}><BlurText words={words} accentIndex={words.length - 1} size={92} /></div><ProblemStats /></>}
    {reveal && <><Streaks count={72} /><Arc x={960} y={510} r={250} color={COLORS.alert} start={0} duration={65} /><Glow x={960} y={510} r={270} color={COLORS.ember} intensity={0.7} /><div style={{ position: "absolute", top: 370, textAlign: "center", color: COLORS.text, font: `600 148px ${FONT_DISPLAY}`, letterSpacing: "-.04em", filter: `blur(${blur}px)` }}><FocusPull at={0}>Kairos</FocusPull></div><div style={{ position: "absolute", top: 790, color: COLORS.muted, font: `500 32px ${FONT_UI}`, opacity: interpolate(frame, [14, 32], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>The right answer, at the right moment.</div></>}
  </AbsoluteFill>;
};
