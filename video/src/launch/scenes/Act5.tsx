import React from "react";
import { AbsoluteFill, OffthreadVideo, interpolate, staticFile, useCurrentFrame } from "remotion";
import assets from "../asset-manifest";
import { COVERAGE_ITEMS, type CoverageItem } from "../coverage";
import { SCENES } from "../scenes";
import { COLORS, FONT_SERIF, FONT_UI } from "../theme";
import { FocusPull, Glow, Streaks } from "../motion";

const mediaByCoverage: Partial<Record<CoverageItem, string>> = {
  "Customer segments, automation, webhooks and integrations": "launch/web/integrations.mp4",
  "Two-factor authentication, API keys and OAuth": "launch/web/settings.mp4",
  "Hash-chained audit log and external anchor": "atl/live/2.6.mp4",
  "Strict upload checks, SSRF protection and signed webhooks": "launch/web/team.mp4",
  "Refresh-token rotation, lockout and two-factor authentication": "launch/web/settings.mp4",
  "Kairos Brain model capabilities, monitoring and quality gate": "launch/web/intelligence.mp4",
  "No paid language model calls": "launch/web/intelligence.mp4",
};

const sources = COVERAGE_ITEMS.map((coverage) => {
  const scene = SCENES.find((entry) => entry.id !== "5" && entry.covers.includes(coverage));
  if (!scene) throw new Error(`No scene is assigned to the final-wall tile "${coverage}".`);
  const rawPath = mediaByCoverage[coverage] ?? scene.clip;
  const path = rawPath === "atl/live/2.8.mp4" ? "atl/live/2.8-terminal.mp4" : rawPath;
  return { coverage, path, source: path?.startsWith("atl/") ? "live" : path ? "web" : "graphic" };
});

const populated = sources.map((item) => item.coverage);
if (populated.length !== COVERAGE_ITEMS.length || new Set(populated).size !== COVERAGE_ITEMS.length) {
  throw new Error("The final wall must contain one unique tile for every coverage item.");
}

const TileVideo: React.FC<{ src: string }> = ({ src }) => <OffthreadVideo src={staticFile(src)} muted style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: 0.72 }} />;

export const Act5: React.FC = () => {
  const frame = useCurrentFrame();
  const zoom = interpolate(frame, [0, 45, 80], [0.8, 1, 0.02], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const showBrand = frame >= 80;
  return <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", overflow: "hidden" }}>
    {!showBrand && <div style={{ position: "absolute", inset: 96, display: "grid", gridTemplateColumns: "repeat(6,1fr)", gridTemplateRows: "repeat(5,1fr)", gap: 10, transform: `perspective(1800px) rotateX(7deg) scale(${zoom})`, transformOrigin: "center" }}>
      {sources.map((item) => {
        const assetId = item.path?.split("/").pop()?.replace(/\.mp4$/, "") ?? "";
        const present = item.source === "graphic" || (item.source === "live" ? assets.live.includes(assetId) : assets.web.includes(assetId));
        return <div key={item.coverage} style={{ border: `1px solid ${present ? "rgba(127,168,255,.45)" : "rgba(255,59,71,.6)"}`, background: COLORS.ink, display: "grid", placeItems: "center", color: present ? COLORS.text : COLORS.alert, font: `500 14px ${FONT_UI}`, lineHeight: 1.2, textAlign: "center", padding: 8, boxSizing: "border-box", position: "relative", overflow: "hidden" }}>
          {present && item.path && <TileVideo src={item.path} />}
          <span style={{ position: "relative", zIndex: 1, maxWidth: "100%", background: item.path ? "rgba(4,5,11,.82)" : "transparent", padding: "4px 6px" }}>{item.coverage}{!present ? " · CLIP NEEDED" : null}</span>
        </div>;
      })}
    </div>}
    {showBrand && <><Streaks count={80} reverse /><Glow x={960} y={490} r={320} color={COLORS.alert} intensity={0.42} /><div style={{ color: COLORS.text, font: `500 132px ${FONT_SERIF}`, letterSpacing: "-.04em" }}><FocusPull at={80}>Kairos</FocusPull></div><div style={{ marginTop: 22, color: COLORS.muted, font: `500 26px ${FONT_UI}` }}>Install it from the Devpost page. Read the code on GitHub.</div><div style={{ marginTop: 12, color: COLORS.flare, font: `500 24px ${FONT_UI}` }}>github.com/Promis229/Codegeist</div></>}
  </AbsoluteFill>;
};
