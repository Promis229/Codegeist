import React from "react";
import { AbsoluteFill, interpolate, staticFile, useCurrentFrame } from "remotion";
import type { Scene } from "../scenes";
import assets from "../asset-manifest";
import { COLORS } from "../theme";
import { BlurText, DeviceFrame, Glow } from "../motion";

const analysisNames = [
  "SLA forecast", "Emerging incidents", "Answer quality", "Triage priority", "Assignment fit", "Duplicate clusters",
  "Backlog forecast", "Capacity forecast", "Team burnout", "Team mood", "Bus factor", "Fairness", "Churn risk",
  "Customer segments", "Deploy risk", "Regressions", "ROI", "Stale tickets", "Effort estimate", "Shift handoff",
  "Runbooks", "Macros", "Next-best action", "Knowledge decay", "Knowledge gaps", "Knowledge impact", "Experts",
  "Coverage gaps", "Emerging terms", "Topics", "Volume change points", "Component lead-lag", "Language routing",
  "Routing counterfactual", "PII redact", "PII reveal", "PII audit", "Reply guard", "Request fingerprint",
  "Resolution time", "Reopening risk", "Semantic search", "Sentiment shift", "SLA breach risk", "Customer effort",
  "Queue balance", "Escalation risk", "Incident blast radius",
];

export const Act3: React.FC<{ scene: Scene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const clips = [scene.clip, ...(scene.extraClips ?? [])].filter((clip): clip is string => Boolean(clip));
  const present = clips.every((clip) => {
    const clipId = clip.split("/").pop()?.replace(".mp4", "") ?? "";
    return assets.web.includes(clipId);
  });
  const isMobile = scene.id === "3.9";
  const compact = clips.length > 1 && !isMobile;
  const isFourPanel = clips.length === 4;
  const panelWidth = isFourPanel ? 680 : clips.length === 3 ? 508 : 760;
  const panelHeight = isFourPanel ? 350 : clips.length === 3 ? 265 : 385;
  const isAnalysis = scene.id === "3.5";
  return <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
    <Glow x={520} y={700} r={440} color={COLORS.core} intensity={0.18} breathe />
    <div style={{ position: "absolute", top: 72, left: 120, width: 1500, display: "flex" }}>
      <BlurText words={scene.title.split(/\s+/)} accentIndex={scene.title.split(/\s+/).lastIndexOf(scene.accentWord)} size={52} />
    </div>
    {isAnalysis && <div style={{ position: "absolute", left: 210, right: 210, top: 200, zIndex: 2, opacity: interpolate(frame, [0, 45, 54, 66], [1, 1, 0, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }), display: "grid", gridTemplateColumns: "repeat(8,1fr)", gap: 8 }}>
      {analysisNames.map((name, i) => <div key={name} style={{ height: 38, border: `1px solid ${i < 4 ? COLORS.flare : "rgba(127,168,255,.22)"}`, color: i < 4 ? COLORS.flare : COLORS.muted, background: COLORS.ink, display: "grid", placeItems: "center", fontSize: 14 }}>{name}</div>)}
      <div style={{ position: "absolute", bottom: -34, right: 0, color: COLORS.alert, fontSize: 14 }}>48 analyses / full capability map</div>
    </div>}
    {isAnalysis && frame >= 54 && <div style={{ position: "absolute", top: 210, right: 120, zIndex: 3, display: "grid", gap: 8, color: COLORS.flare, fontSize: 15 }}>
      {["OPEN · SLA forecast", "OPEN · Emerging incidents", "OPEN · Burnout radar", "OPEN · Churn risk"].map((item) => <div key={item} style={{ padding: "8px 12px", border: "1px solid rgba(127,168,255,.35)", background: "rgba(4,5,11,.88)" }}>{item}</div>)}
    </div>}
    <div style={{ marginTop: isAnalysis ? 185 : 90, display: isFourPanel ? "grid" : "flex", gridTemplateColumns: isFourPanel ? `repeat(2, ${panelWidth}px)` : undefined, gridTemplateRows: isFourPanel ? `repeat(2, ${panelHeight}px)` : undefined, gap: clips.length > 1 ? 18 : 0, alignItems: "center" }}>
      {clips.map((clip) => {
        const clipId = clip.split("/").pop()?.replace(".mp4", "") ?? "";
        const available = clip.includes("/atl/") ? assets.live.includes(clipId) : assets.web.includes(clipId);
        const mobileClip = clipId === "mobile";
        const useCompact = compact || (isMobile && !mobileClip);
        const isThreePanel = clips.length === 3;
        return <DeviceFrame key={clip} src={available ? staticFile(clip) : undefined} duration={scene.dur} mobile={mobileClip} compact={useCompact} frameWidth={isThreePanel ? panelWidth : undefined} frameHeight={isThreePanel ? panelHeight : undefined} />;
      })}
    </div>
    {!present && <div style={{ position: "absolute", top: 150, left: 0, right: 0, textAlign: "center", color: COLORS.alert, fontSize: 17, fontWeight: 700, letterSpacing: ".14em" }}>WEB RECORDING MISSING — capture from the local demo stack</div>}
  </AbsoluteFill>;
};
