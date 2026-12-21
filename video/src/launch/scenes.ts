import { FPS } from "./theme";
import type { CoverageItem } from "./coverage";
import voiceData from "./voiceover-launch.json";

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
  { id: "1.1", act: 1, title: "Friday. Almost six.", accentWord: "six.", narration: "It is Friday, almost six. Forty requests are waiting. And the answer to most of them already exists.", callouts: [], covers: [] },
  { id: "1.2", act: 1, title: "Nobody can find it.", accentWord: "it.", narration: "The problem is not knowledge. It is the moment. Your agent searches, opens the wrong page, and writes the same answer again.", callouts: [], covers: [] },
  { id: "1.3", act: 1, title: "Seven minutes lost.", accentWord: "lost.", narration: "Seven minutes lost on every search. One request in five is a duplicate. And nothing warns you before the SLA breaks.", callouts: [], covers: [] },
  { id: "1.4", act: 1, title: "Kairos. Right on time.", accentWord: "time.", narration: "Kairos. The right answer, at the right moment.", callouts: [], covers: [] },
  { id: "2.1", act: 2, title: "One app. Two surfaces.", accentWord: "surfaces.", narration: "Kairos is one Forge app, installed in Jira and Confluence. Your help articles become the knowledge base, synced every hour and on demand.", clip: "atl/live/2.1.mp4", callouts: [{ at: 100, label: "Confluence knowledge base", x: 1470, y: 360, to: 205 }, { at: 230, label: "Hourly + on-demand sync", x: 1470, y: 470, to: 335 }], covers: covers.sync },
  { id: "2.2", act: 2, title: "Triage, with sources.", accentWord: "sources.", narration: "A customer writes in. The moment the work item is created, Kairos triages it, checks for duplicates, and proposes an answer with its source and a confidence score.", clip: "atl/live/2.2.mp4", callouts: [{ at: 140, label: "Triaged in under 3 s", x: 1430, y: 350, to: 225 }, { at: 250, label: "Duplicate check", x: 1430, y: 445, to: 335 }, { at: 360, label: "Answer cites its source", x: 1430, y: 540, to: 445 }, { at: 470, label: "Similar resolved requests", x: 1430, y: 635, to: 555 }], covers: covers.issue },
  { id: "2.3", act: 2, title: "It knows when.", accentWord: "when.", narration: "And when there is no article that fits, it says so. It shows the gap instead of making something up.", clip: "atl/live/2.3.mp4", callouts: [{ at: 100, label: "I don't know", x: 1410, y: 530 }], covers: covers.abstain },
  { id: "2.4", act: 2, title: "Knowledge that helps.", accentWord: "helps.", narration: "Back in Confluence, every article shows how often it was suggested, and how often it actually helped.", clip: "atl/live/2.4.mp4", callouts: [{ at: 100, label: "Suggested / resolved", x: 1480, y: 420 }], covers: covers.byline },
  { id: "2.5", act: 2, title: "Jira stays synced.", accentWord: "synced.", narration: "Move the work item to done, and the count updates by itself. Jira stays the source of truth.", clip: "atl/live/2.5.mp4", callouts: [{ at: 100, label: "Status sync", x: 1440, y: 510 }], covers: covers.status },
  { id: "2.6", act: 2, title: "The team's cockpit.", accentWord: "cockpit.", narration: "The console is the team's cockpit. Shift handoff written for you. Incidents spotted as they form. Customers at risk. And an integrity check on the audit log.", clip: "atl/live/2.6.mp4", callouts: [{ at: 110, label: "Shift handoff", x: 1450, y: 350, to: 205 }, { at: 290, label: "Emerging incidents", x: 1450, y: 435, to: 385 }, { at: 470, label: "Customers at risk", x: 1450, y: 520, to: 565 }, { at: 650, label: "Externally anchored audit", x: 1450, y: 605, to: 745 }], covers: covers.console },
  { id: "2.7", act: 2, title: "Queue health, in view.", accentWord: "view.", narration: "The dashboard gadget brings queue health and SLA risk to the page everyone already looks at.", clip: "atl/live/2.7.mp4", callouts: [{ at: 100, label: "Support Radar", x: 1430, y: 420 }], covers: covers.gadget },
  { id: "2.8", act: 2, title: "Seven actions. One logic.", accentWord: "logic.", narration: "Seven actions, one logic, for every agent. A Rovo agent, an MCP server, and a Teamwork Graph connector are part of the app, ready for the site admin to enable.", clip: "atl/live/2.8.mp4", callouts: [], covers: covers.agents },
  { id: "3.1", act: 3, title: "Three languages. One workspace.", accentWord: "workspace.", narration: "Outside Jira, the web workspace speaks French, English and Spanish.", clip: "launch/web/landing.mp4", callouts: [], covers: covers.landing },
  { id: "3.2", act: 3, title: "Queue health, forecast.", accentWord: "forecast.", narration: "The dashboard shows the whole queue and forecasts the SLA before it breaks.", clip: "launch/web/dashboard.mp4", callouts: [], covers: covers.dashboard },
  { id: "3.3", act: 3, title: "Pre-triaged before reading.", accentWord: "reading.", narration: "Each request arrives with a predicted priority and component.", clip: "launch/web/requests.mp4", callouts: [], covers: covers.requests },
  { id: "3.4", act: 3, title: "Sources. Or silence.", accentWord: "silence.", narration: "The copilot answers with sources, or stays silent when it does not know.", clip: "launch/web/copilot.mp4", callouts: [], covers: covers.copilot },
  { id: "3.5", act: 3, title: "48 analyses. No LLM.", accentWord: "LLM.", narration: "Forty-eight analyses, from burnout radar to churn, and not one calls a paid language model.", clip: "launch/web/intelligence.mp4", callouts: [], covers: covers.analyses },
  { id: "3.6", act: 3, title: "Knowledge health.", accentWord: "health.", narration: "Knowledge health shows which articles are decaying and which topics have no article at all.", clip: "launch/web/knowledge.mp4", callouts: [], covers: covers.knowledge },
  { id: "3.7", act: 3, title: "Team chat, built in.", accentWord: "in.", narration: "The team chats, replies and shares files, with strict upload checks.", clip: "launch/web/team.mp4", callouts: [], covers: covers.team },
  { id: "3.8", act: 3, title: "Customers. Rules. Webhooks.", accentWord: "Webhooks.", narration: "Customers are segmented, rules automate the routine, and webhooks connect the rest.", clip: "launch/web/customers.mp4", extraClips: ["launch/web/automation.mp4", "launch/web/integrations.mp4", "launch/web/settings.mp4"], callouts: [], covers: covers.customer },
  { id: "3.9", act: 3, title: "PWA. Dark or light.", accentWord: "light.", narration: "It installs as an app on your phone, in dark or light.", clip: "launch/web/mobile.mp4", extraClips: ["launch/web/theme.mp4"], callouts: [], covers: covers.mobile },
  { id: "4", act: 4, title: "Trust is built.", accentWord: "built.", narration: "Trust is built in. One organisation per Atlassian site. A hash-chained audit log, anchored outside the database. Personal data masked before analysis. And two hundred and one automated tests.", callouts: [], covers: covers.trust },
  { id: "5", act: 5, title: "Find the right moment.", accentWord: "moment.", narration: "Kairos. Install it from the Devpost page, and read the code on GitHub.", callouts: [], covers: [] },
];

const targetSeconds = [7, 13, 8, 6, 12, 20, 10, 12, 10, 30, 10, 26, 10, 8, 6, 10, 12, 6, 6, 6, 4, 26, 22];
type VoiceTiming = { id: string; words: { end: number }[] };
const voiceTimings = voiceData as VoiceTiming[];
let cursor = 0;
export const SCENES: Scene[] = rows.map((scene, index) => {
  const words = voiceTimings.find((line) => line.id === scene.id)?.words ?? [];
  const speechEnd = words[words.length - 1]?.end ?? 0;
  const voiceWithBreaths = speechEnd > 0 ? Math.ceil((speechEnd + 0.35) * FPS) + 8 : 0;
  const dur = Math.max(targetSeconds[index] * FPS, voiceWithBreaths);
  const out = { ...scene, from: cursor, dur };
  cursor += dur;
  return out;
});
export const TOTAL_FRAMES = cursor;

if (cursor > 290 * FPS) {
  throw new Error(`Voice-derived launch timeline exceeds the 290-second hard limit (${cursor} frames).`);
}
