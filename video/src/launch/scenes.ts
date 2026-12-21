import { FPS } from "./theme";
import type { CoverageItem } from "./coverage";
import timing from "./timing.json";

export type Scene = {
  id: string;
  act: 1 | 2 | 3 | 4 | 5;
  from: number;
  dur: number;
  title: string;
  accentWord: string;
  narration: string;
  clip?: string;
  extraClips?: string[];
  callouts: { at: number; label: string; x: number; y: number; to?: number }[];
  covers: CoverageItem[];
};

const covers = {
  issue: ["Jira issue triage, duplicates, sourced answer and similar resolved requests", "Automatic triage on work item create, update and comment"],
  abstain: ["Abstention when no knowledge source fits"],
  byline: ["Confluence suggested and resolved byline counts"],
  status: ["Jira status synchronization"],
  sync: ["Hourly and on-demand Confluence knowledge sync"],
  console: ["Console: shift handoff, incidents, customer risk and integrity", "Hash-chained audit log and external anchor"],
  gadget: ["Kairos Support Radar dashboard gadget"],
  agents: ["Rovo agent with seven actions", "rovo:mcp server with seven tools", "graph:connector Teamwork Graph module", "Scheduled knowledge sync, audit anchor and graph sync"],
  landing: ["Landing page in French, English and Spanish"],
  dashboard: ["Dashboard and SLA forecast"],
  requests: ["Request queue with predicted priority and component"],
  copilot: ["Copilot citations and abstention"],
  analyses: ["All 48 named analyses and four drill-downs", "No paid language model calls"],
  knowledge: ["Knowledge health, decay and gaps"],
  team: ["Channels, direct messages, quoted replies, attachments and search"],
  customer: ["Customer segments, automation, webhooks and integrations", "Two-factor authentication, API keys and OAuth", "Strict upload checks, SSRF protection and signed webhooks"],
  mobile: ["Installable PWA and dark/light themes"],
  trust: ["Per-site Forge invocation isolation", "Reversible PII masking before analysis", "Refresh-token rotation, lockout and two-factor authentication", "201 automated tests", "Kairos Brain model capabilities, monitoring and quality gate"],
} satisfies Record<string, CoverageItem[]>;

const rows: Omit<Scene, "from" | "dur">[] = [
  { id: "1.1", act: 1, title: "Friday. Almost six.", accentWord: "six.", narration: "It's Friday, almost six. Forty requests are still waiting. And the answer to most of them? It already exists.", callouts: [], covers: [] },
  { id: "1.2", act: 1, title: "Nobody can find it.", accentWord: "it.", narration: "The problem isn't knowledge. It's the moment. Your agent searches, opens the wrong page, starts again, and ends up writing the same answer one more time.", callouts: [], covers: [] },
  { id: "1.3", act: 1, title: "Seven minutes lost.", accentWord: "lost.", narration: "Seven minutes lost on every search. One request in five is a duplicate. And nothing warns you before the SLA breaks. Every one of those minutes is a customer, waiting.", callouts: [], covers: [] },
  { id: "1.4", act: 1, title: "Kairos. Right on time.", accentWord: "time.", narration: "Meet Kairos. In Greek, it means the right moment. And that is exactly what it delivers.", callouts: [], covers: [] },
  { id: "2.1", act: 2, title: "One app. Two surfaces.", accentWord: "surfaces.", narration: "Kairos is one Forge app, installed in Jira and in Confluence. Your help articles become its knowledge base, synced every hour, or on demand whenever you need it.", clip: "atl/live/2.1.mp4", callouts: [{ at: 100, label: "Confluence knowledge base", x: 1470, y: 360, to: 205 }, { at: 230, label: "Hourly + on-demand sync", x: 1470, y: 470, to: 335 }], covers: covers.sync },
  { id: "2.2", act: 2, title: "Triage, with sources.", accentWord: "sources.", narration: "Here, a customer writes in. The moment the work item is created, Kairos triages it in under three seconds. It checks for duplicates, proposes an answer with its source and a confidence score, and shows similar requests that were already resolved.", clip: "atl/live/2.2.mp4", callouts: [{ at: 390, label: "Triaged in under 3 s", x: 1430, y: 350, to: 225 }, { at: 440, label: "Duplicate check", x: 1430, y: 445, to: 335 }, { at: 490, label: "Answer cites its source", x: 1430, y: 540, to: 445 }, { at: 540, label: "Similar resolved requests", x: 1430, y: 635, to: 555 }], covers: covers.issue },
  { id: "2.3", act: 2, title: "It knows when.", accentWord: "when.", narration: "And when no article fits, it says so. Instead of inventing an answer, it shows you the gap, so you know exactly which documentation is missing.", clip: "atl/live/2.3.mp4", callouts: [{ at: 100, label: "I don't know", x: 1410, y: 530 }], covers: covers.abstain },
  { id: "2.4", act: 2, title: "Knowledge that helps.", accentWord: "helps.", narration: "Back in Confluence, every article now shows how often it was suggested, and how often it actually helped. Your knowledge base finally has a feedback loop.", clip: "atl/live/2.4.mp4", callouts: [{ at: 100, label: "Suggested / resolved", x: 1480, y: 420 }], covers: covers.byline },
  { id: "2.5", act: 2, title: "Jira stays synced.", accentWord: "synced.", narration: "Move the work item to done, and the count in Confluence updates by itself. Jira stays the source of truth, and nobody enters anything twice.", clip: "atl/live/2.5.mp4", callouts: [{ at: 100, label: "Status sync", x: 1440, y: 510 }], covers: covers.status },
  { id: "2.6", act: 2, title: "The team's cockpit.", accentWord: "cockpit.", narration: "The console is the team's cockpit. It spots emerging incidents as they form, lists the customers at risk, and writes the shift handoff for you. And an integrity check proves that the audit log was never rewritten.", clip: "atl/live/2.6.mp4", callouts: [{ at: 100, label: "Emerging incidents", x: 1450, y: 350, to: 205 }, { at: 215, label: "Customers at risk", x: 1450, y: 435, to: 385 }, { at: 480, label: "Shift handoff", x: 1450, y: 520, to: 565 }, { at: 660, label: "Externally anchored audit", x: 1450, y: 605, to: 745 }], covers: covers.console },
  { id: "2.7", act: 2, title: "Queue health, in view.", accentWord: "view.", narration: "The dashboard gadget brings queue health and SLA risk to the page everyone already looks at, so nobody has to open another tab.", clip: "atl/live/2.7.mp4", callouts: [{ at: 100, label: "Support Radar", x: 1430, y: 420 }], covers: covers.gadget },
  { id: "2.8", act: 2, title: "Seven actions. One logic.", accentWord: "logic.", narration: "Under the hood, it's seven actions and one logic, shared by every agent. A Rovo agent, an MCP server and a Teamwork Graph connector ship with the app, ready for your site admin to enable.", clip: "atl/live/2.8.mp4", callouts: [], covers: covers.agents },
  { id: "3.1", act: 3, title: "Three languages. One workspace.", accentWord: "workspace.", narration: "Outside Jira, the web workspace speaks French, English and Spanish, so every team works in its own language.", clip: "launch/web/landing.mp4", callouts: [], covers: covers.landing },
  { id: "3.2", act: 3, title: "Queue health, forecast.", accentWord: "forecast.", narration: "The dashboard shows the whole queue at a glance, and forecasts the SLA before it breaks, not after.", clip: "launch/web/dashboard.mp4", callouts: [], covers: covers.dashboard },
  { id: "3.3", act: 3, title: "Pre-triaged before reading.", accentWord: "reading.", narration: "Every request arrives already pre-triaged, with a predicted priority and component, before anyone has read a single word.", clip: "launch/web/requests.mp4", callouts: [], covers: covers.requests },
  { id: "3.4", act: 3, title: "Sources. Or silence.", accentWord: "silence.", narration: "The copilot answers with its sources, and stays silent when it doesn't know. A confident wrong answer is worse than no answer.", clip: "launch/web/copilot.mp4", callouts: [], covers: covers.copilot },
  { id: "3.5", act: 3, title: "48 analyses. No LLM.", accentWord: "LLM.", narration: "Forty-eight analyses, from burnout radar to churn risk, and not a single one calls a paid language model. Insight, without the per-token bill.", clip: "launch/web/intelligence.mp4", callouts: [], covers: covers.analyses },
  { id: "3.6", act: 3, title: "Knowledge health.", accentWord: "health.", narration: "Knowledge health shows which articles are decaying, and which topics have no article at all, so you know exactly what to write next.", clip: "launch/web/knowledge.mp4", callouts: [], covers: covers.knowledge },
  { id: "3.7", act: 3, title: "Team chat, built in.", accentWord: "in.", narration: "The team can also chat, reply to each other and share files, with strict upload checks, right where the work happens.", clip: "launch/web/team.mp4", callouts: [], covers: covers.team },
  { id: "3.8", act: 3, title: "Customers. Rules. Webhooks.", accentWord: "Webhooks.", narration: "Customers are segmented, rules automate the routine, and webhooks connect everything else, with two-factor authentication and API keys built in.", clip: "launch/web/customers.mp4", extraClips: ["launch/web/automation.mp4", "launch/web/integrations.mp4", "launch/web/settings.mp4"], callouts: [], covers: covers.customer },
  { id: "3.9", act: 3, title: "PWA. Dark or light.", accentWord: "light.", narration: "And it installs as an app on your phone, in dark mode or light, wherever the next request finds you.", clip: "launch/web/mobile.mp4", extraClips: ["launch/web/theme.mp4"], callouts: [], covers: covers.mobile },
  { id: "4", act: 4, title: "Trust is built.", accentWord: "built.", narration: "Trust is built in, not bolted on. One organisation per Atlassian site. A hash-chained audit log, anchored outside the database. Personal data masked before any analysis. Strict upload checks. And two hundred and one automated tests.", callouts: [], covers: covers.trust },
  { id: "5", act: 5, title: "Find the right moment.", accentWord: "moment.", narration: "Kairos. The right answer, at the right moment. Install it from the Devpost page, and read the code on GitHub.", callouts: [], covers: [] },
];

type Timing = { durations: Record<string, number>; rates: Record<string, Record<string, number>> };
const { durations, rates } = timing as Timing;
let cursor = 0;
export const clipRate = (sceneId: string, clip?: string): number => (clip ? rates[sceneId]?.[clip] ?? 1 : 1);
export const SCENES: Scene[] = rows.map((scene) => {
  const dur = durations[scene.id];
  if (!dur) throw new Error(`No duration for scene ${scene.id}; run npm run gen:timing.`);
  const rate = clipRate(scene.id, scene.clip);
  // Callout times are authored against the raw clip; the clip may be sped up to fit the narration.
  const callouts = scene.callouts.map((item) => ({ ...item, at: Math.max(24, Math.round(item.at / rate)) }));
  const out = { ...scene, callouts, from: cursor, dur };
  cursor += dur;
  return out;
});
export const TOTAL_FRAMES = cursor;

if (cursor > 290 * FPS) {
  throw new Error(`Voice-derived launch timeline exceeds the 290-second hard limit (${cursor} frames).`);
}
