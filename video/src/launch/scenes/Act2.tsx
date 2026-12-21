import React from "react";
import { AbsoluteFill } from "remotion";
import { OffthreadVideo, staticFile, useCurrentFrame } from "remotion";
import { clipRate, type Scene } from "../scenes";
import assets from "../asset-manifest";
import { COLORS, FONT_DISPLAY, FONT_UI } from "../theme";
import { BlurText, Callout, DeviceFrame, Glow } from "../motion";

const ACTIONS = ["Triage a request", "Answer with sources", "Customers at risk", "Emerging incidents", "Shift handoff", "Check a reply", "Find similar cases"];
const MODULES = ["rovo:agent", "rovo:mcp", "graph:connector", "triage-request", "answer-with-sources", "customers-at-risk", "emerging-incidents", "shift-handoff", "check-reply", "find-similar"];

export const Act2: React.FC<{ scene: Scene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const hasVideo = scene.clip ? assets.live.includes(scene.clip.replace("atl/live/", "").replace(".mp4", "")) : false;
  const isArchitecture = scene.id === "2.8";
  const hasTerminal = assets.live.includes("2.8-terminal");
  return <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
    <Glow x={1300} y={650} r={500} color={COLORS.core} intensity={0.22} breathe />
    {!isArchitecture && <DeviceFrame src={hasVideo && scene.clip ? staticFile(scene.clip) : undefined} duration={scene.dur} rate={clipRate(scene.id, scene.clip)} />}
    {isArchitecture && <div style={{ width: 1500, height: 700, position: "relative", border: "1px solid rgba(127,168,255,.24)", background: "rgba(10,14,31,.9)", padding: 48, boxSizing: "border-box" }}>
      <div style={{ font: `600 30px ${FONT_DISPLAY}`, color: COLORS.text, marginBottom: 26 }}>One backend. Three agent surfaces.</div>
      <div style={{ display: "flex", gap: 18, marginBottom: 42 }}>{["Rovo agent", "MCP server", "Teamwork Graph"].map((item) => <div key={item} style={{ flex: 1, border: "1px solid rgba(127,168,255,.4)", padding: 24, color: COLORS.flare, font: `600 24px ${FONT_UI}` }}>{item}</div>)}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12, marginBottom: 24 }}>{ACTIONS.map((action) => <div key={action} style={{ color: COLORS.text, background: COLORS.ink, padding: 14, font: `500 18px ${FONT_UI}` }}>{action}</div>)}</div>
      <div style={{ display: "flex", gap: 28, height: 208 }}>
        <div style={{ flex: 1, display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 8, alignContent: "start" }}>{MODULES.map((module) => <span key={module} style={{ borderBottom: `1px solid rgba(127,168,255,${0.18 + Math.abs(Math.sin(frame / 24)) * 0.18})`, color: COLORS.muted, font: `500 16px ${FONT_UI}`, padding: "8px 0" }}>{module}</span>)}</div>
        <div style={{ flex: 1, minWidth: 0, border: "1px solid rgba(127,168,255,.28)", background: COLORS.stage, position: "relative", overflow: "hidden", color: COLORS.alert, font: `600 15px ${FONT_UI}` }}>
          {hasTerminal ? <OffthreadVideo src={staticFile("atl/live/2.8-terminal.mp4")} muted style={{ position: "absolute", left: 0, top: 0, width: "230%", height: "auto", transform: "translate(-3%, -7%)" }} /> : "REAL TERMINAL CLIP MISSING"}
        </div>
      </div>
      <div style={{ marginTop: 18, color: COLORS.muted, font: `500 17px ${FONT_UI}` }}>Deployed with the app. Enabled per site by Atlassian.</div>
    </div>}
    {!isArchitecture && !hasVideo && <div style={{ position: "absolute", bottom: 100, left: 180, color: COLORS.alert, font: `700 18px ${FONT_UI}`, letterSpacing: ".16em" }}>LIVE CLIP MISSING — record on your Atlassian site</div>}
    {scene.callouts.map((item) => <Callout key={item.label} {...item} />)}
    <div style={{ position: "absolute", top: 72, left: 120, width: 1300, justifyContent: "flex-start", display: "flex" }}>
      <BlurText words={scene.title.split(/\s+/)} accentIndex={scene.title.split(/\s+/).lastIndexOf(scene.accentWord)} size={54} />
    </div>
  </AbsoluteFill>;
};
