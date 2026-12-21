# Atlassian live recording cue sheet

Record one continuous 1920x1080, 30 fps capture on the real test Jira and Confluence site. Use English UI, hide browser bookmarks and personal notifications, and do not expose credentials, customer PII, or private URLs. Keep the pointer visible. Before **each** scene, hold the pointer completely still for two seconds; that is the clap marker. Start the scene action only after the marker. Leave two seconds between scenes. The split script uses the clap as the start mark and removes it from the exported scene.

Use the screen recorder's full-display capture, not screenshots. Verify each feature exists on the site before recording. If a listed capability is unavailable, stop and note it rather than staging a false result. Scene durations below are target action time after the two-second marker.

| Scene | Action after the marker | Exact text / interaction | Must be visible | Target |
|---|---|---|---|---:|
| 2.1 | Open Confluence Support space, show its article list, then open Jira Apps and the Forge install details. | Click **Support**, then **Apps**; show Jira and Confluence selected on the install screen. | Eight help articles, both products installed, hourly and on-demand knowledge sync. | 14 s |
| 2.2 | In Jira create a work item, submit it, then let the Kairos panel load. | `Customers cannot reset their password after enabling SSO` | New issue key, priority/component, duplicate results, sourced SSO answer with confidence, similar resolved requests. Wait for the panel to finish. | 22 s |
| 2.3 | Create a separate request and open its Kairos panel. | `Can you add a dark mode to the invoice PDF?` | A visible abstention / knowledge gap, explicitly not a fabricated answer. | 12 s |
| 2.4 | Open the SSO article in Confluence and click the Kairos byline. | No typing. Click the suggested/resolved counts. | Byline counts and linked Jira work items. | 14 s |
| 2.5 | Return to the Jira item from 2.2, transition it to Done, then refresh the article. | Select **Done** and confirm the transition. | Jira status and the updated resolved count on the article. | 12 s |
| 2.6 | Open Kairos from the Jira Apps menu. Visit Shift handoff, Emerging incidents, Customers at risk, then Integrity. | Click each tab once, pausing long enough to read its data. | Open work items, incident cluster, customer risk, hash-chain status and external anchor. | 32 s |
| 2.7 | Open a Jira dashboard containing Kairos Support Radar. Hover the queue/SLA tile. | No typing. | Gadget title, queue health, SLA risk and incident indicators. | 12 s |
| 2.8 | Show no Rovo chat. Record the app module manifest in an editor, then record `node video/scripts/record-terminal.mjs` against the local demo backend. | The terminal script calls `/forge/triage` with the SSO request; keep its response intact. | Seven manifest actions, `rovo:agent`, `rovo:mcp`, `graph:connector`, scheduled triggers; terminal JSON from the real endpoint. Overlay text in the film: **Deployed with the app. Enabled per site by Atlassian.** | 24 s |

The terminal recording requires `KAIROS_TOOL_ENDPOINT` (a localhost URL ending in `/forge/triage`), `KAIROS_DEMO_TOKEN`, and `CHROME`; the token is never printed and the visible authorization header is `Bearer ***`.

## Split the continuous capture

Copy `live-marks.example.json` to `live-marks.json`, replace each `start` with the beginning of its two-second marker and `end` with the end of its action, and optionally add a pixel crop object (`x`, `y`, `width`, `height`) for the recorded display. The splitter removes the marker. Record the 2.8 terminal response separately with the script above; do not include it in the long recording.

```bash
npm run split:live -- path/to/atlassian-recording.mp4 live-marks.json
```

The script re-encodes each marked section as 1920x1080 H.264 at 30 fps. Missing or unmarked scenes remain visibly labelled `LIVE CLIP MISSING` in review.
