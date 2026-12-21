import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS, FONT_DISPLAY, FONT_UI } from "../theme";

// A tilted desk of real-looking support requests (same idea as a table of live widgets):
// every tile carries content, sits at its own depth and is softly out of focus away from the
// focus line, and the camera never stops: one continuous eased dolly for the whole scene.

const COLS = 8;
const ROWS = 5;
const W = 196;
const H = 122;
const GAP = 24;
const SUBJECTS = [
  "SSO login fails after the weekend", "Invoice PDF shows the wrong VAT", "API returns 429 on bulk import", "Cannot reset my password",
  "Webhook deliveries keep failing", "CSV export times out", "Duplicate charge on my card", "Mobile app crashes on launch",
  "Dashboard loads very slowly", "Refund still pending", "SAML assertion is invalid", "Cannot invite a teammate",
  "Where is my invoice history?", "Two-factor code never arrives", "Upload rejected without a reason", "Wrong language in e-mails",
  "Can I change the billing owner?", "Integration stopped syncing", "Search returns nothing", "Export my data, please",
];
const PEOPLE = ["AM", "BL", "CN", "DK", "EV", "FR", "GT", "HS", "IL", "JP"];
const HUES = ["#7FA8FF", "#26D9A1", "#FFB347", "#B58CFF", "#5FD0F0"];
const PRIORITY = [
  { label: "LOW", color: "#6E7BA8" },
  { label: "MED", color: "#7FA8FF" },
  { label: "HIGH", color: "#FFB347" },
];

const tilePos = (i: number) => ({ col: i % COLS, row: Math.floor(i / COLS) });
const GRID_W = COLS * W + (COLS - 1) * GAP;
const GRID_H = ROWS * H + (ROWS - 1) * GAP;

const Tile: React.FC<{ i: number; frame: number; progress: number; sceneId: string }> = ({ i, frame, progress, sceneId }) => {
  const { fps } = useVideoConfig();
  const { col, row } = tilePos(i);
  const subject = SUBJECTS[(i * 7) % SUBJECTS.length];
  const priority = PRIORITY[(i * 5 + 1) % 3];
  const hue = HUES[i % HUES.length];
  const waiting = 6 + ((i * 17) % 52);
  const isAlert = i === 14;
  // Later scenes warm the board up: more and more requests drift toward their SLA.
  const warm = sceneId === "1.3" ? interpolate(progress, [0.25, 0.9], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;
  const hot = isAlert || (warm > 0 && (i * 13) % 40 < warm * 14);
  const enter = spring({ frame: frame - (col + row * 1.2) * 2.4, fps, config: { damping: 22, stiffness: 120 } });
  // Focus line sweeps across the board; the farther a tile is from it, the softer it looks.
  const focusCol = interpolate(progress, [0, 1], [1.2, 6.4]);
  const blur = Math.min(2.4, Math.abs(col - focusCol) * 0.55 + Math.abs(row - 2) * 0.18);
  const lift = (i % 5) * 7 + (hot ? 18 : 0);
  const glow = hot ? "rgba(255,59,71,.38)" : "rgba(47,91,255,.14)";
  const sla = hot ? 0.9 : 0.25 + ((i * 11) % 50) / 100;
  return <div style={{
    position: "absolute", left: col * (W + GAP), top: row * (H + GAP), width: W, height: H, boxSizing: "border-box", padding: "13px 15px",
    borderRadius: 16, background: "linear-gradient(160deg, rgba(20,28,62,.96), rgba(8,11,28,.96))",
    border: `1px solid ${hot ? "rgba(255,59,71,.75)" : "rgba(127,168,255,.22)"}`,
    boxShadow: `0 ${18 + lift}px ${38 + lift}px rgba(0,0,0,.55), 0 0 ${hot ? 46 : 24}px ${glow}, inset 0 1px 0 rgba(244,247,255,.1)`,
    transform: `translateZ(${lift * enter}px) translateY(${(1 - enter) * 40}px)`, opacity: Math.min(1, enter * 1.2) * (0.62 + (hot ? 0.38 : 0.2 * (1 - blur / 2.4) + 0.18)),
    filter: `blur(${blur}px)`, fontFamily: FONT_UI, color: COLORS.text, overflow: "hidden",
  }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, letterSpacing: ".12em", color: "rgba(244,247,255,.55)" }}>
      <span>ACM-{140 + i * 3}</span>
      <span style={{ color: hot ? COLORS.alert : priority.color, border: `1px solid ${hot ? COLORS.alert : priority.color}`, borderRadius: 999, padding: "1px 8px", fontWeight: 700 }}>{hot ? "SLA" : priority.label}</span>
    </div>
    <div style={{ marginTop: 9, fontSize: 15.5, fontWeight: 600, lineHeight: 1.22, height: 38, overflow: "hidden" }}>{subject}</div>
    <div style={{ marginTop: 11, display: "flex", alignItems: "center", gap: 9 }}>
      <div style={{ width: 22, height: 22, borderRadius: "50%", background: hue, color: "#04050B", display: "grid", placeItems: "center", fontSize: 9.5, fontWeight: 800 }}>{PEOPLE[i % PEOPLE.length]}</div>
      <div style={{ flex: 1, height: 4, borderRadius: 4, background: "rgba(127,168,255,.16)" }}>
        <div style={{ width: `${sla * 100}%`, height: "100%", borderRadius: 4, background: hot ? COLORS.alert : hue, boxShadow: hot ? "0 0 10px rgba(255,59,71,.8)" : "none" }} />
      </div>
      <span style={{ fontSize: 11, color: hot ? COLORS.alert : "rgba(244,247,255,.55)", fontWeight: 600 }}>{hot ? "12 min" : `${waiting} min`}</span>
    </div>
  </div>;
};

export const QueuePlane: React.FC<{ sceneId: string; dur: number }> = ({ sceneId, dur }) => {
  const frame = useCurrentFrame();
  const progress = interpolate(frame, [0, dur], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  // One continuous, eased move (no stops): the camera glides across the whole scene.
  const eased = interpolate(progress, [0, 1], [0, 1], { easing: Easing.inOut(Easing.sin) });
  const dir = sceneId === "1.2" ? -1 : sceneId === "1.3" ? 0.6 : 1;
  const rotX = interpolate(eased, [0, 1], [58, 49]);
  const rotZ = interpolate(eased, [0, 1], [-30 * dir, -14 * dir]) + Math.sin(frame / 95) * 0.9;
  const x = interpolate(eased, [0, 1], [-190 * dir, 150 * dir]);
  const y = interpolate(eased, [0, 1], [120, -70]) + Math.cos(frame / 120) * 6;
  const z = interpolate(eased, [0, 1], [-60, 130]);
  const scale = interpolate(eased, [0, 1], [0.92, 1.1]);

  // 1.2: a search spotlight jumps between wrong tiles (the answer is never where you look).
  const hops = [5, 19, 11, 30, 22, 36, 9];
  const hopLen = Math.max(24, Math.floor(dur / hops.length));
  const hopIndex = Math.min(hops.length - 1, Math.floor(frame / hopLen));
  const prev = hops[Math.max(0, hopIndex - 1)];
  const cur = hops[hopIndex];
  const t = interpolate(frame - hopIndex * hopLen, [0, 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) });
  const a = tilePos(prev);
  const b = tilePos(cur);
  const sx = (a.col + (b.col - a.col) * t) * (W + GAP);
  const sy = (a.row + (b.row - a.row) * t) * (H + GAP);

  // Dark veil behind the headline of each scene so the type always reads cleanly over the board.
  const veil = sceneId === "1.1"
    ? "radial-gradient(ellipse 900px 240px at 50% 50%, rgba(4,5,11,.88), rgba(4,5,11,.45) 55%, transparent 80%)"
    : sceneId === "1.2"
      ? "radial-gradient(ellipse 1150px 300px at 36% 24%, rgba(4,5,11,.9), rgba(4,5,11,.5) 55%, transparent 82%)"
      : "radial-gradient(ellipse 1000px 260px at 50% 24%, rgba(4,5,11,.9), rgba(4,5,11,.45) 55%, transparent 82%), radial-gradient(ellipse 1500px 260px at 50% 70%, rgba(4,5,11,.8), transparent 80%)";
  return <div style={{ position: "absolute", inset: 0, perspective: 2000, perspectiveOrigin: "50% 46%", overflow: "hidden" }}>
    <div style={{ position: "absolute", left: "50%", top: "50%", width: GRID_W, height: GRID_H, marginLeft: -GRID_W / 2, marginTop: -GRID_H / 2, transformStyle: "preserve-3d", transform: `translate3d(${x}px,${y}px,${z}px) rotateX(${rotX}deg) rotateZ(${rotZ}deg) scale(${scale})` }}>
      {Array.from({ length: COLS * ROWS }, (_, i) => <Tile key={i} i={i} frame={frame} progress={progress} sceneId={sceneId} />)}
      {sceneId === "1.2" && <div style={{ position: "absolute", left: sx - 8, top: sy - 8, width: W + 16, height: H + 16, borderRadius: 22, border: `2px solid ${COLORS.flare}`, boxShadow: `0 0 40px rgba(127,168,255,.7), inset 0 0 24px rgba(127,168,255,.25)`, transform: "translateZ(34px)", pointerEvents: "none" }}>
        <div style={{ position: "absolute", left: 14, bottom: -34, font: `600 15px ${FONT_DISPLAY}`, color: COLORS.flare, letterSpacing: ".08em" }}>NOT THE RIGHT PAGE</div>
      </div>}
    </div>
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: veil }} />
  </div>;
};
