# Kairos launch film: implementation brief for Copilot

You write the code. A second reviewer (Claude) goes over your output before anything is rendered, so do not cut corners and
do not leave anything "to be refined later". Everything below is a requirement unless marked optional. Read the whole file
before writing a line.

Deliverable: `video/out/kairos-launch.mp4`, 1920x1080, 30 fps, H.264, AAC, **4:40 maximum (280 s, hard limit 4:50)**,
spoken and written in **English only**. Built with Remotion 4 in `video/` (already installed: `remotion`, `@remotion/cli`,
`@remotion/transitions`, `@remotion/motion-blur`, `playwright-core`, `react 19`). New composition id: `KairosLaunch`,
registered in `video/src/Root.tsx`. Do not touch the old compositions.

---------------------------------------------------------------------------------------------------------------------------

## 0. What went wrong before (do not repeat it)

The previous version was rejected for four reasons. They are the acceptance criteria of this one.

1. **Static screenshots with a zoom.** Unacceptable. Every product surface must be shown as **real moving video** (a
   recorded session with a visible cursor, typing, scrolling, state changes), not a still image. Stills are allowed only
   as a 0.4 s flash inside a transition, never as the content of a scene.
2. **Pale, washed-out "AI" colours.** Banned: white or light-grey backgrounds, pastel gradients, purple-to-pink gradients,
   frosted blobs, generic glassmorphism cards, emoji, stock 3D icons. The film is **dark and saturated**, see section 3.
3. **Approximate motion design.** Everything must be choreographed to the frame: easing, overlap, camera, blur, sound.
4. **Sound effects that do not fit.** The stock `whoosh.wav`/`click.wav`/`pop.wav` are thin and random. They are replaced by a
   synthesised sound library with a cue sheet locked to frames, see section 7.

---------------------------------------------------------------------------------------------------------------------------

## 1. The two reference films: what to copy

Both are in the repo root: `Ils vous cherchent. Ils vous trouvent..mp4` (23.7 s, 9:16) and
`do you think Claude would like it.mp4` (12.0 s, 16:9). Watch both, several times, frame by frame
(`ffmpeg -i <file> -vf fps=4 frames/%03d.png`). Measured facts:

### Reference A ("Ils vous cherchent...", the story film)

* **One idea per beat, told by a headline that changes in place.** The headline sits in the same top position and is
  *replaced*, not stacked: "Vendredi, 21 h." -> "Ils ont faim." -> "Ils tapent votre nom." -> "Votre site s'ouvre." ->
  "Ils réservent." -> "Trois coups suffisent." Each is 2 to 4 words. The **last word of each headline takes the accent colour**
  ("21 h.", "faim.", "votre nom.", "s'ouvre.", "réservent."). Words enter with a **blur-in** (blur 14px -> 0, 12 px upward
  travel, opacity 0 -> 1, about 10 frames) and leave with a blur-out. The text never slides sideways and never bounces.
* **The world is a 3D table.** Cards/widgets are tilted rounded rectangles on a plane seen in perspective; the camera is a
  rig that **pushes in, rotates and re-frames between beats** (not a cut). The phone rises into the frame and the camera
  settles onto the screen, the screen content plays, then the camera pulls back out to the full table.
* **Story first, product second.** The product only appears once the *problem* has been felt (Friday 21 h, friends text
  "where do we eat?", they search a name). Then the product does the job, then a payoff line, then the logo.
* **Micro-interactions are shown, not described:** the typing indicator "...", the keyboard keys pressing, the +/- stepper
  ticking, the time chip being selected with a visible touch ripple, the payment sheet sliding up, the checkmark drawing.
* **Ending:** the composition pulls back to a dense "everything at once" wall of the product's surfaces (the final
  "Trois coups suffisent." shot), then everything blurs and dissolves into the logo lockup with its tagline. Total
  calm: no motion except the logo settling.
* Audio level is flat and quiet (about -20 dB RMS), a soft bed under tiny interface sounds. No stingers.

### Reference B ("do you think Claude would like it", the brand film)

* **Black stage, one source of light.** Deep red energy: thin glowing arcs and rings that sweep the frame, a soft red
  floor glow at the bottom, an ember-like bright core. Nothing is flat; everything has a glow falloff.
* **The logo is forged by light:** an arc draws around a small spark, rings expand, the wordmark is revealed by a left-to-right
  focus pull (blurred -> sharp) while a bright edge sweeps across it.
* **UI is a prop, not the subject:** a prompt box rises from the glow, text is typed live, a model dropdown opens, one option is
  picked (the label recolours to the accent), the box is sent, and the whole UI **dissolves into streaks of light** which re-form as
  the next scene (a block of text, blurred and glowing at the bottom, resolving to sharp).
* **Typographic finale with word swaps:** "Claude Code" -> "Claude Build" -> "Claude Learn": the first word stays, the second
  word cross-fades with blur and a small vertical drift. A serif display face for the brand moments, a clean sans for UI.
* Audio ramps from silence (-27 dB) to a full, warm bed (-10 dB) within 3 s of the first light arc: **the sound swells with
  the light**, then holds.

### What this means for Kairos

Take A's **storytelling, kinetic headline system, 3D table camera and micro-interactions**; take B's **black stage, glow,
light-streak transitions and brand reveal**. Kairos uses the *dark* treatment of both (A's choreography on B's palette).
Do not use A's light-grey table.

---------------------------------------------------------------------------------------------------------------------------

## 2. Story and structure (total 280 s)

Narrative: *a Friday-evening queue, the answer already exists but nobody can find it, Kairos finds it at the right moment,
inside the tools the team already uses, and you can trust it.* Five acts. All timecodes are targets; sync to the voice-over.

| Act | Time | Purpose |
|---|---|---|
| 1. Problem | 0:00 - 0:34 | Make the viewer feel the queue, then reveal Kairos |
| 2. Inside Atlassian (live) | 0:34 - 2:44 | Every Forge surface working on a real Jira + Confluence site |
| 3. The web workspace | 2:44 - 3:52 | Everything that does not fit inside Jira |
| 4. Trust | 3:52 - 4:18 | Isolation, audit chain, privacy, tests |
| 5. Finale | 4:18 - 4:40 | Wall of capabilities, logo, install |

### Act 1: Problem (0:00 - 0:34)

| Scene | Time | Content |
|---|---|---|
| 1.1 Cold open | 0:00 - 0:07 | Black. A single amber spark. Headline swaps in place: **"Friday, 5:58 PM."** -> **"Forty requests wait."** -> **"The answer already exists."** (last word accent). Behind, the Jira queue is a 3D tilted card wall drifting slowly; one card turns red (SLA about to breach) with a ticking ring. |
| 1.2 The search | 0:07 - 0:20 | Camera pushes into a *real recorded clip* of an agent searching Confluence, scrolling, opening wrong pages (the wasted minutes counter runs 00:00 -> 07:42 in the corner). Headline: **"Nobody can find it."** Second line: **"So they write it again."** A duplicate ticket is shown being created. |
| 1.3 The cost | 0:20 - 0:28 | Three big numbers count up with blur-to-sharp digits: **"7 min"** lost per search, **"1 in 5"** requests a duplicate, **"0"** warning before the SLA breaks. Deep red glow rises from the floor. |
| 1.4 Reveal | 0:28 - 0:34 | Everything is pulled into one point by light streaks; arcs draw; ring expands; wordmark **Kairos** is revealed by a focus pull with a bright edge sweep (copy reference B's logo reveal). Tagline types in under it: *The right answer, at the right moment.* |

### Act 2: Inside Atlassian, live recordings (0:34 - 2:44)

All scenes in this act use the **real recording** `video/public/atl/live/*.mp4` (section 5). The browser window is placed
on the 3D table inside a thin device frame (dark aluminium, 2 px edge light), camera framing follows the cursor. Every scene
has a headline in the top-left that swaps in place, a lower-third caption with the spoken words (existing karaoke-style
captions component may be reused), and **callout annotations** that appear with a spring when the thing they point at appears
on screen (ring, thin line, label).

| Scene | Time | What the recording shows | Callouts |
|---|---|---|---|
| 2.1 One app | 0:34 - 0:46 | Confluence space "Support" with 8 help articles; the app in Jira's "Apps" menu; Forge install screen with both products ticked. Then articles fly as cards into a glowing index ring. | "Confluence = your knowledge base", "Hourly + on-demand sync" |
| 2.2 Request arrives | 0:46 - 1:06 | In Jira create work item KAN-xx (typed live): "Customers cannot reset their password after enabling SSO". Submit. Cut-free push-in to the issue view; within seconds the **Kairos panel** populates: priority, component, **duplicate check**, **sourced answer citing the SSO article with a confidence score**, similar *resolved* requests. | "Trigger: work item created", "Triaged in under 3 s", "Answer cites its source", "Similar requests already handled" |
| 2.3 Abstention | 1:06 - 1:16 | Create a second request on a topic with no article ("Can you add a dark mode to the invoice PDF?"). Panel says **it does not know** and shows the knowledge gap instead of inventing. | "It says 'I don't know'" in accent colour |
| 2.4 Byline | 1:16 - 1:28 | Open the SSO article in Confluence: the byline reads "Suggested for N requests (M resolved)". Click it: usage and linked work items. | "Which articles actually work" |
| 2.5 Status sync | 1:28 - 1:38 | Back in Jira, transition the item to Done. Reload the article: counts increment (resolved +1). | "Jira status -> Kairos, automatically" |
| 2.6 Console | 1:38 - 2:08 | Kairos global page. Walk the tabs at a steady pace: **Shift handoff** (written summary, open items), **Emerging incidents** (cluster of similar requests), **Customers at risk**, **Integrity** (external anchor "consistent"). | Per tab one label. For Integrity: "Hash-chained audit, anchored externally" |
| 2.7 Gadget | 2:08 - 2:18 | Jira dashboard with the **Kairos Support Radar** gadget (queue health, SLA risk, incidents). Hover a tile. | "Dashboard gadget" |
| 2.8 Agents | 2:18 - 2:44 | **Not a live recording** (be honest, see 2.8 note). Motion-graphics: the seven actions orbit a central core as glowing nodes (Triage a request, Answer with sources, Customers at risk, Emerging incidents, Shift handoff, Check a reply, Find similar cases). The ring splits into three lanes: **Rovo agent**, **MCP server** (`rovo:mcp`), **Teamwork Graph connector** (`graph:connector`). A terminal clip (real, recorded) calls the MCP tool `triage-request` and prints the JSON. Then the manifest (`forge-app/manifest.yml`) scrolls with the module keys highlighted. | "Same logic for every agent", "7 tools" |

**Note 2.8 (honesty, mandatory):** the Rovo agent, MCP server and Teamwork Graph connector are implemented and pass
`forge lint`, but Atlassian has not enabled Rovo on our test sites, so we cannot record them running inside Rovo chat.
The scene must **not** fake a Rovo chat window. Show the architecture, the real manifest and a real terminal call to the
backend tools. Use the label **"Deployed with the app. Enabled per site by Atlassian."** in small type.

### Act 3: The web workspace (2:44 - 3:52)

Real recorded clips (section 4) of `https://kairos-web-pi-lilac.vercel.app` (or the local demo stack), each 5 to 9 s, played
on the 3D table with the same device frame. Language switcher is demonstrated once (FR -> EN -> ES).

| Scene | Time | Clip | Headline |
|---|---|---|---|
| 3.1 Landing + 3 languages | 2:44 - 2:54 | `landing.mp4`: scroll, then click FR / EN / ES, text and screenshots change | "French. English. Spanish." |
| 3.2 Dashboard | 2:54 - 3:02 | `dashboard.mp4`: KPIs counting, SLA forecast chart drawing | "The whole queue, at a glance." |
| 3.3 Request queue | 3:02 - 3:08 | `requests.mp4`: filter, sort, open a ticket with predicted priority | "Triage before a human reads it." |
| 3.4 Copilot | 3:08 - 3:18 | `copilot.mp4`: type a question, sourced answer streams with citations, second question gets abstention | "Answers with sources. Or silence." |
| 3.5 Intelligence | 3:18 - 3:30 | `intelligence.mp4`: tile wall of the **48 analyses**, open 4 (SLA forecast, emerging incident, burnout radar, churn) | "48 analyses. No paid LLM." |
| 3.6 Knowledge | 3:30 - 3:36 | `knowledge.mp4`: article health, decay, gaps | "Know which articles rot." |
| 3.7 Team | 3:36 - 3:42 | `team.mp4`: channel chat, quoted reply, attachment upload | "Team chat built in." |
| 3.8 Customers + Automation | 3:42 - 3:48 | `customers.mp4`, `automation.mp4`: segments, a rule firing | "Customers, rules, webhooks." |
| 3.9 Everywhere | 3:48 - 3:52 | `mobile.mp4` (installable PWA, 430x932 phone frame) then `theme.mp4` dark/light | "Installable. Dark or light." |

### Act 4: Trust (3:52 - 4:18)

Motion graphics with real data overlays (no stills): (a) two sites as two sealed cubes, requests cannot cross: **"One organisation per Atlassian site."**
(b) a hash chain of blocks building, one block is tampered, the chain turns red and the integrity badge flips: **"Tamper-evident audit log."**
(c) an email/phone is typed and instantly masked: **"Personal data masked before analysis."** (d) an upload of `.svg` is rejected: **"Strict upload checks."**
(e) a terminal prints `201 tests passed` (use the real count from `backend`'s last run). Also show the Brain quality gate:
a model bar that must beat a dashed baseline line to be served.

### Act 5: Finale (4:18 - 4:40)

The camera pulls back from the table to the **"everything at once" wall**: 24 small live clips/panels tiled in 3D (reference A's last shot) with every
surface from the checklist in section 8. Then streaks of light pull it into the point, the logo lockup returns, followed by the lines:
**"Install Kairos from the Devpost page."** and **github.com/Promis229/Codegeist**. Hold 2 s of calm, fade audio.

---------------------------------------------------------------------------------------------------------------------------

## 3. Art direction (non-negotiable)

**Palette** (replace `video/src/atl/theme.ts` colours; keep the structure):

```
stage        #04050B   near black, never pure #000
ink          #0A0E1F   panels
deep         #0B1760   deep blue pool light
core         #2F5BFF   brand electric blue (glow cores, links)
flare        #7FA8FF   highlights, edge lights
alert        #FF3B47   SLA breach, tamper (the "red energy" of reference B)
ember        #FFB347   the single warm spark (cold open, logo spark)
ok           #26D9A1   resolved / consistent / passed
text         #F4F7FF   headlines
muted        rgba(244,247,255,0.62)
```

Rules: backgrounds are always `stage`/`ink` with coloured light falling off from a source; **accent colour appears on one
word at a time**; a scene uses at most one hue plus `text`, with `alert`/`ok` only as semantic signals. Glows are radial-gradient
layers with `mix-blend-mode: screen`, never CSS `box-shadow` blobs alone. Add a very fine film grain (static noise PNG, 4%
opacity, jittered every 2 frames) and a soft vignette to the whole film so it reads as photographed light, not flat vector.

**Type:** headlines in **Outfit** (already in `public/fonts`), 600, tight tracking (-0.025em); small brand/finale moments may use a
serif display (add `Fraunces` or `Instrument Serif` woff2 to `public/fonts`, load it the same way as `useFonts`). UI labels in **Figtree**.
Headline size 96-120 px for single-line story beats, 54 px for scene titles. Never more than 5 words per headline.

**Browser/phone frames:** dark titanium bezel, 2 px top-edge light, rounded 28 px, inner shadow, reflection gradient sweeping
once per scene. Real recorded video inside. No fake UI drawn in code except where noted (Act 4 diagrams, Act 2.8 diagram).

**3D table:** a `<Rig>` component: `perspective: 1800px`, plane rotated `rotateX(52deg) rotateZ(-24deg)` by default, children
positioned in a 3D grid with `translateZ`. A keyframed camera (`x, y, z, rotX, rotZ, scale`) drives the plane transform using
`interpolate` with `Easing.bezier(0.65, 0, 0.35, 1)` for moves and `Easing.bezier(0.16, 1, 0.3, 1)` for settles. Camera moves
**overlap** scene boundaries by 12 to 18 frames, so there is never a hard cut. Add `<CameraMotionBlur>` or `<Trail>` from
`@remotion/motion-blur` on the rig during fast moves (samples 8, shutter angle 180).

---------------------------------------------------------------------------------------------------------------------------

## 4. Motion language (write these as reusable components in `video/src/launch/motion/`)

1. `BlurText` : props `words`, `accentIndex`, `at`. Per word: opacity 0->1, `filter: blur(14px)->blur(0)`, `translateY(12px)->0`, stagger 3 frames,
   ease `bezier(0.16,1,0.3,1)`, 12 frames. Exit mirrors it in 8 frames. Used for every headline.
2. `SwapHeadline` : holds an array of `{text, accentWord, from, to}`, crossfades with blur in place (same x/y, never stacked); 6-frame overlap.
3. `Glow` : radial gradient + `mix-blend-mode: screen`, parameters `x, y, r, color, intensity`, optional slow breathing (sin, period 160 frames).
4. `Arc` : SVG circle stroke with `strokeDasharray` draw-on, round caps, blur filter duplicate underneath for glow, rotation, fade.
   Used for the logo forge, the SLA ring, the agent orbit.
5. `Streaks` : 30 to 80 particles, each a thin gradient line with motion blur along its path, spawn along the outline of an element
   (rect mask) and converge to a point: the **UI-to-light transition** from reference B. Reverse for the re-forming effect.
6. `FocusPull` : blur 24 -> 0 with a bright 40 px vertical edge sweeping over the text (mask-image animated), for wordmark reveals.
7. `Counter` : digits roll with blur at the changing place, final value lands with a 4 px overshoot spring (damping 14).
8. `Cursor` : only if a clip has no native cursor. All recorded clips are captured **with a visible cursor** (section 5), so this is rarely needed.
9. `Callout` : ring (pulse once), 1 px connector line drawing in 10 frames, label pill (ink background, 1 px `flare` border, 26 px text). Appears at the
   frame the target appears in the clip (see `callouts` in the scene config) and disappears with the scene.
10. `DeviceFrame` : see section 3.
11. `Transition` : three only, used consistently: (a) **camera move** (preferred), (b) **light streak dissolve** (UI to light to next UI), (c)
    **blur dissolve** (headline swaps). No wipes, no slides, no zoom-blur cliches, no spinning cubes.

Timing rules: nothing moves linearly; nothing eases with the default; every element enters 4 to 8 frames *before* it is mentioned by the
voice; a scene never holds a static frame longer than 20 frames (breathing glow, slow push, grain count as motion but do not rely on them alone).
Maximum **one hero movement at a time**: if the camera is moving, text is still, and vice versa.

---------------------------------------------------------------------------------------------------------------------------

## 5. Recorded footage (the film is made of this)

### 5.1 Web workspace clips (you can automate these now)

Write `video/scripts/record-web.mjs` using `playwright-core` with **`recordVideo: { dir, size: {width:1920,height:1080} }`**, viewport 1920x1080,
Remotion's headless Chrome (path used in `scripts/cap-landing-shots.mjs`), against the **local disposable demo stack** (`SEED_DEMO=true`,
`DEMO_LOGIN=true`, never the production DB). Requirements:

* Inject a **custom visible cursor** (SVG arrow, 28 px, soft shadow, click ripple ring) via `page.addInitScript`, and move the mouse with
  `page.mouse.move(x, y, { steps: 40 })` using eased intermediate points so motion looks human (no teleporting). Ripple on every click.
* Type with `page.keyboard.type(text, { delay: 55 })` (variance +-20 ms).
* Smooth scrolling: `window.scrollBy({top, behavior:'smooth'})` with pauses, never jumps.
* Theme **dark** by default; the `theme.mp4` clip toggles dark/light.
* One output file per scene in section 2 Act 3 (`landing`, `dashboard`, `requests`, `copilot`, `intelligence`, `knowledge`, `team`, `customers`,
  `automation`, `mobile` (viewport 430x932, `isMobile`, touch ripple), `theme`) in `video/public/launch/web/*.webm`, then convert to mp4 (H.264, 30 fps, yuv420p, crf 16).
* Each clip must contain: a 0.5 s hold at start, the choreographed action, a 0.5 s hold at end, and **no loading spinners or empty states**
  (wait for network idle, assert content exists before moving on).
* Reuse the existing `video/public/clips/*.mp4` (1440x900) only as a fallback; the new ones replace them.

### 5.2 Atlassian live clips (ALREADY RECORDED, do not re-record or replace them)

**Status update:** the real-product screen recordings are done. They were filmed on the real site `promisfangnon.atlassian.net` (English UI, dark Jira theme),
cropped to remove the browser chrome, scaled to 1920 px wide (about 1920x748, 30 fps, silent) and saved in `video/public/atl/live/`:

| File | What it shows | Use in Act 2 |
|---|---|---|
| `create-issue.mp4` | Create dialog, typing the title, submit | 2.1 customer writes in |
| `jira-panel.mp4` | KAN-15 issue: Kairos panel with frustration %, suggested priority, relevant knowledge | 2.2 panel |
| `jira-panel-new.mp4` | KAN-18: opening "View app actions", enabling Kairos Copilot, panel fills in ("API returns 429 ... 100 %") | 2.2 panel / 2.3 |
| `confluence-byline.mp4` | Confluence article, Kairos byline popover "Suggested for 2 support requests (1 resolved)" | 2.4 Confluence |
| `status-sync.mp4` | KAN-18 moved to Done, then the Confluence article byline now says "(1 resolved)" and the "not synchronised yet" hint | 2.5 status sync |
| `console.mp4` | Kairos console tabs: Emerging incidents, Customers at risk, Shift handoff, Components, Integrity & security ("Audit log intact", "External anchor consistent"); about 70 s with idle time, **trim to the useful parts** | 2.6 console / trust |
| `gadget.mp4` | Dashboard gadget "Kairos Support Radar" | 2.7 gadget |
| `2.8-terminal.mp4` | Terminal clip (see 5.3), already recorded from the real local backend | 2.8 agent / MCP / graph |

Known, accepted limits (do not try to hide them, handle them in the edit): the Confluence article page is light-themed (cut to it with a quick dark
flash transition and a slight darkening grade, never fake a dark Confluence); a thin white cursor is visible in the clips; **Rovo agent, Rovo MCP server
and Teamwork Graph connector cannot be filmed live** because Atlassian enables them per site. For scene 2.8 use the terminal clip plus a motion-graphics
architecture diagram and the honest label **"Deployed with the app. Enabled per site by Atlassian."** Never show a fake Rovo chat.

The files above are not subject to the "LIVE CLIP MISSING" placeholder rule; wire them directly (use `OffthreadVideo`, `startFrom`/`endAt` for trims,
and `playbackRate` only between 1 and 1.25). Additional live sections of the composition may still use the placeholder rule below.

Original instructions kept for reference (only relevant if a scene has no file above): do **not** try to automate Atlassian logins (the user does them). Instead produce
**`video/LIVE-CUE-SHEET.md`**: for each Act 2 scene, the exact click-by-click script with durations, the exact text to type, what must be visible, and
a **2-second clap marker** protocol (before each scene the user holds the cursor still for 2 s, then performs it). Also provide
`video/scripts/split-live.mjs` that cuts the single long recording into `video/public/atl/live/<scene>.mp4` from a `live-marks.json` of start/end seconds
(ffmpeg, re-encode, 30 fps, 1920x1080 crop of the region). The composition reads those files; **if a file is missing, the scene falls back to a clearly
marked placeholder card ("LIVE CLIP MISSING")**, never silently to a screenshot, so a missing clip is noticed in review.

### 5.3 Terminal clip (Act 2.8)

Real recording or deterministic synthesis: a script that actually runs `curl` against the Kairos backend tool endpoint with a demo token
(never print the token; show `Authorization: Bearer ***`), prints the real JSON, with typewriter output at 90 chars/s. Capture it with
`playwright` driving an `xterm.js` page, or `asciinema` + `agg` converted to mp4, dark theme matching the palette.

---------------------------------------------------------------------------------------------------------------------------

## 6. Voice-over (English)

Voice: keep `edge-tts` (`scripts/voiceover-atl.py` is the model; new script `scripts/voiceover-launch.py`, voice `en-US-AndrewNeural`
or `en-US-AriaNeural`, rate -4%, pitch -2Hz). Produce one mp3 per scene plus `voiceover-launch.json` of word timings (same schema as `src/atl/voiceover.json`).
The scene durations are **derived from the voice** (existing `LEAD`/`TAIL` approach), with a per-scene `minDur` for scenes that must hold for visuals.
Place a 0.25 s breath before and 0.35 s after each line. Total spoken text about 650 words.

Script (one block per scene id; do not add or remove sentences without telling the reviewer):

```
1.1  It is Friday, almost six. Forty requests are waiting. And the answer to most of them already exists.
1.2  The problem is not knowledge. It is the moment. Your agent searches, opens the wrong page, and writes the same answer again.
1.3  Seven minutes lost on every search. One request in five is a duplicate. And nothing warns you before the SLA breaks.
1.4  Kairos. The right answer, at the right moment.
2.1  Kairos is one Forge app, installed in Jira and Confluence. Your help articles become the knowledge base, synced every hour and on demand.
2.2  A customer writes in. The moment the work item is created, Kairos triages it, checks for duplicates, and proposes an answer with its source and a confidence score.
2.3  And when there is no article that fits, it says so. It shows the gap instead of making something up.
2.4  Back in Confluence, every article shows how often it was suggested, and how often it actually helped.
2.5  Move the work item to done, and the count updates by itself. Jira stays the source of truth.
2.6  The console is the team's cockpit. Shift handoff written for you. Incidents spotted as they form. Customers at risk. And an integrity check on the audit log.
2.7  The dashboard gadget brings queue health and SLA risk to the page everyone already looks at.
2.8  Seven actions, one logic, for every agent. A Rovo agent, an MCP server, and a Teamwork Graph connector are part of the app, ready for the site admin to enable.
3.1  Outside Jira, the web workspace speaks French, English and Spanish.
3.2  The dashboard shows the whole queue and forecasts the SLA before it breaks.
3.3  Each request arrives with a predicted priority and component.
3.4  The copilot answers with sources, or stays silent when it does not know.
3.5  Forty-eight analyses, from burnout radar to churn, and not one calls a paid language model.
3.6  Knowledge health shows which articles are decaying and which topics have no article at all.
3.7  The team chats, replies and shares files, with strict upload checks.
3.8  Customers are segmented, rules automate the routine, and webhooks connect the rest.
3.9  It installs as an app on your phone, in dark or light.
4.   Trust is built in. One organisation per Atlassian site. A hash-chained audit log, anchored outside the database. Personal data masked before analysis. And two hundred and one automated tests.
5.   Kairos. Install it from the Devpost page, and read the code on GitHub.
```

Captions: reuse the existing lower-third component but restyle it to the new typography; captions are burnt in for every spoken line.

---------------------------------------------------------------------------------------------------------------------------

## 7. Sound design and music (the part that was wrong before)

Create `video/scripts/make-sound.py` (numpy + scipy only, plus `ffmpeg` for mp3/wav) that **synthesises** every sound into `video/public/launch/sfx/*.wav`
(48 kHz, 24-bit float, normalised per sound) and the music bed into `video/public/launch/music.wav`. Seeded random so renders are reproducible.

### 7.1 SFX library and recipes

| File | Used for | Recipe |
|---|---|---|
| `swell.wav` (0.9 s) | camera moves, UI-to-light transitions | pink noise, band-pass sweeping 300 Hz -> 3.5 kHz (exponential), amplitude envelope rising 0.75 s then a 0.15 s soft fall, plus a sine glide 90 -> 220 Hz at -18 dB, 2-tap early reflection (23 ms, 41 ms) |
| `whoosh-soft.wav` (0.5 s) | headline swaps, card entries | filtered noise, band-pass 700 Hz -> 2.5 kHz, Gaussian envelope, low-pass at 6 kHz, -10 dB relative to swell |
| `hit-low.wav` (1.4 s) | logo reveal, big number landing | sine 55 Hz with pitch drop from 90 Hz (60 ms), exponential decay 1.2 s, plus filtered noise burst 20 ms, soft-clip tanh |
| `shimmer.wav` (1.6 s) | glow arcs, light streaks forming | 6 detuned sine partials (1200-4800 Hz), slow tremolo 5 Hz, long fade, stereo widened |
| `tick.wav` (0.05 s) | typing, counters | 2.6 kHz sine burst 8 ms, click transient, random pitch +-4% per instance (use 4 variants) |
| `click.wav` (0.09 s) | mouse clicks | two-stage: 180 Hz thump 15 ms + 3.5 kHz tick 4 ms, -6 dB |
| `pop.wav` (0.25 s) | callouts, chips appearing | sine 520 Hz -> 880 Hz glide 80 ms, soft envelope, tiny reverb |
| `confirm.wav` (0.6 s) | resolved / consistent / passed | two sines (E5, B5) 70 ms apart, bell-like decay 0.5 s, `ok` mood |
| `alert.wav` (0.7 s) | SLA red, tamper | square-ish 330 Hz low-passed, two short pulses 140 ms apart, slight dissonant fifth |
| `riser.wav` (3.0 s) | before the logo reveal | noise + saw 80 -> 400 Hz, filter cutoff 200 Hz -> 9 kHz, crescendo ending in silence 80 ms before the hit |
| `reverse-tail.wav` (1.0 s) | before streak dissolves | reversed reverb tail of `shimmer` |

Rules: every sound is **designed with a tail** (convolve with a synthetic 0.8 s decaying-noise impulse response at 12% wet) so nothing sounds dry or cut;
**no sound is played twice identically in a row** (use the variants and +-3% playback rate); layer **two** sounds for any hero moment
(e.g. camera move = `swell` + `whoosh-soft` 40 ms later at -8 dB); each SFX peaks at -12 dBFS max, hero hits at -8 dBFS.

### 7.2 Cue sheet and component

All sounds are placed by a frame-accurate file `video/src/launch/sfx-cues.json`:
`[{ "frame": 412, "sound": "swell", "gain": 0.8, "rate": 1.0, "pan": -0.2 }, ...]`. Write `<SfxLayer/>` that maps it to `<Sequence from><Audio .../></Sequence>` with
`playbackRate` and `volume`. **Generate the cue sheet programmatically from the scene config** (every camera move, headline swap, callout, click event in a recording's
`events.json`, counter, transition) and then allow a manual `sfx-overrides.json`. Web clips emit `events.json` (timestamps of clicks and typing, written by `record-web.mjs`) so
that clicks and keystrokes are **sound-synced to the real recording**. Typing ticks: one tick per keystroke from the events file, at -22 dB.

### 7.3 Music

Soft, warm, cinematic, slow, no drums for the first 34 s, then a very light pulse. Synthesised in `make-sound.py`:
key **D minor**, 72 BPM, 4/4, length 285 s; chord loop Dm9 - Bbmaj7 - Fmaj7 - Cadd9 (2 bars each).
Layers: (1) **pad**: 3 detuned saws per note, low-passed at 1.4 kHz with a slow LFO on the cutoff (0.05 Hz), wide stereo chorus, 4 s attack; (2) **sub**: sine on the chord root,
-14 dB, enters at 0:34; (3) **pluck arpeggio**: soft sine+triangle plucks, 8th notes, enters at 0:34 at -24 dB, pattern changes every 4 bars, delay 3/8 at 30% feedback;
(4) **air**: filtered noise sheet with a slow swell on every chord change; (5) a **piano-like bell** motif (D5, F5, A5, C6) once per 8 bars, with long reverb. Add a build from 4:05 to 4:18
(filter opens, plucks double), a full chord hit at the logo (4:18), and a 6 s fade-out ending at 4:40. Dynamics follow reference B: it starts at about -27 dB RMS, reaches about -12 dB
by 0:10 and sits at -14 dB under the voice.

### 7.4 Mix

Do it in Remotion with volume curves, plus an offline normalisation pass:
* music 100% baseline; **side-chain ducking**: -7 dB whenever voice-over is active (derive the speech envelope from `voiceover-launch.json` word timings, attack 8 frames, release 18 frames);
* SFX -4 dB under voice, full level in silences; voice at 0 dB reference; global target **-16 LUFS integrated, true peak below -1.5 dBTP**; check it with `ffmpeg -af ebur128`
  and fail the build script if it is outside +-1.5 LU. `video/scripts/check-audio.sh` must do this and print the numbers.

---------------------------------------------------------------------------------------------------------------------------

## 8. Feature coverage checklist (everything implemented must appear on screen)

Each item needs the scene that shows it. The final wall (scene 5) must also show a tile for each. Tick them in `video/COVERAGE.md` (generated by a script that reads a
`covers: []` array on each scene config and prints any missing item; the render script refuses to run if anything is missing).

**Atlassian surfaces**
- [ ] Jira issue panel with triage, duplicates, sourced answer, similar resolved requests (2.2)
- [ ] Automatic triage on work item created / updated / commented (2.2, 2.5, trigger labels)
- [ ] Abstention ("I don't know") (2.3)
- [ ] Confluence byline with suggested/resolved counts (2.4)
- [ ] Jira status -> Kairos sync (2.5)
- [ ] Confluence knowledge sync, hourly and on-demand (2.1)
- [ ] Kairos console: shift handoff, emerging incidents, customers at risk, integrity (2.6)
- [ ] Dashboard gadget "Support Radar" (2.7)
- [ ] Rovo agent with 7 actions (2.8)
- [ ] MCP server `rovo:mcp` exposing the same 7 tools, usable by external clients (2.8)
- [ ] Teamwork Graph connector `graph:connector` (2.8)
- [ ] Scheduled jobs: knowledge sync, audit anchor, graph sync (2.8 manifest scroll)
- [ ] Per-site isolation through Forge Invocation Tokens, no shared API key (4)

**Web workspace**
- [ ] Landing page, 3 languages with matching screenshots (3.1)
- [ ] Dashboard, SLA forecast (3.2); request queue, predicted priority and component (3.3)
- [ ] Copilot with citations and abstention (3.4)
- [ ] The 48 analyses: SLA forecast, emerging incidents, answer, triage priority, assignment, duplicates clusters, backlog forecast, capacity forecast, team burnout, team mood,
      bus factor, fairness, churn / customers at risk, customer segments, deploy risk, regressions, ROI, stale tickets, effort, handoff, runbooks, macros, next-best action,
      knowledge decay, knowledge gaps, knowledge impact, experts, coverage gaps, emerging terms, topics, volume change points, components lead-lag, language routing, routing counterfactual,
      PII redact / reveal / audit, reply guard, fingerprint (3.5: show the full wall of all 48 names for 1.5 s, then open four)
- [ ] Knowledge base health (3.6)
- [ ] Team chat: channels, DMs, quoted replies, attachments, search (3.7)
- [ ] Customers, automation rules, webhooks and integrations (3.8)
- [ ] Settings: 2FA (TOTP), API keys, OAuth Google/GitHub (flash in 3.8 or 4)
- [ ] Installable PWA, dark/light (3.9)
- [ ] Kairos Brain (ML): embedding model, priority/component/resolution-time/reopening, semantic search, **quality gate vs baseline**, monitoring (4)

**Trust**
- [ ] Hash-chained audit log + external anchor (2.6, 4)
- [ ] PII masking with reversible vault (4)
- [ ] Strict upload checks (4); SSRF protection and signed webhooks (one line in 3.8)
- [ ] Refresh-token rotation, lockout, 2FA (one flash in 4)
- [ ] 201 automated tests (4)
- [ ] No data sent to a paid LLM (3.5, 4)

---------------------------------------------------------------------------------------------------------------------------

## 9. Files to create

```
video/src/launch/Launch.tsx              composition KairosLaunch (reads scenes.ts)
video/src/launch/scenes.ts               typed scene config: id, from, dur (derived), clip, callouts[], covers[], camera keyframes
video/src/launch/theme.ts                palette, fonts, FPS, sizes
video/src/launch/motion/*.tsx            BlurText, SwapHeadline, Glow, Arc, Streaks, FocusPull, Counter, Callout, DeviceFrame, Rig, Grain
video/src/launch/scenes/*.tsx            one file per act or scene family (Act1.tsx ... Act5.tsx)
video/src/launch/SfxLayer.tsx, Mix.tsx   cue sheet playback and ducking
video/src/launch/sfx-cues.json           generated (do not hand edit), sfx-overrides.json for manual changes
video/src/launch/voiceover-launch.json   generated
video/scripts/record-web.mjs             Playwright recorder (section 5.1) + events.json
video/scripts/split-live.mjs             cuts the user's live recording (5.2)
video/scripts/make-sound.py              SFX + music synthesis (7)
video/scripts/voiceover-launch.py        TTS + timings
video/scripts/gen-cues.mjs               builds sfx-cues.json from scenes + events
video/scripts/check-audio.sh             LUFS / peak check
video/scripts/check-coverage.mjs         section 8 coverage gate
video/scripts/contact-sheet.sh           ffmpeg contact sheet of the render, 2 fps, 8 columns
video/LIVE-CUE-SHEET.md                  instructions for the user's live Atlassian recording
video/COVERAGE.md                        generated
```

Registration: in `video/src/Root.tsx` add `<Composition id="KairosLaunch" component={KairosLaunch} durationInFrames={TOTAL} fps={30} width={1920} height={1080} />`.
Render command to document in `video/README.md`: `npx remotion render src/index.ts KairosLaunch out/kairos-launch.mp4 --codec=h264 --crf=16 --pixel-format=yuv420p --concurrency=4`.

---------------------------------------------------------------------------------------------------------------------------

## 10. Quality bar and self-check (do this before handing back)

1. `npm run lint` in `video/` passes (eslint + tsc). No `any`, no unused code, comments in English.
2. Open Remotion Studio and scrub every scene. For each, confirm: headline in place and swapped (never stacked), blur-in present, a callout lands on the
   frame its target appears, the camera never moves at the same time as a headline swap, no element crosses the safe margins (96 px sides, 72 px top/bottom).
3. Export a contact sheet (`contact-sheet.sh`) and check **colour**: no frame has an average luminance above 35% outside the 12 s of "light theme" in 3.9.
4. Check **audio**: run `check-audio.sh`; listen for any whoosh without a visual cause, any cue before its visual, any clipping.
5. Run `check-coverage.mjs`; it must print `0 missing`.
6. Run a still-frame audit: sample 1 frame per second and fail if two consecutive samples are identical outside the final 2 s hold.
7. Do **not** render the final film yourself; render at `--scale=0.5` for review (`out/preview.mp4`) and hand back. The reviewer will request fixes, then the final render is done.
8. When something in this brief is impossible with the available tools, **say so explicitly in `video/NOTES.md`** with what you did instead. Do not silently simplify.
9. Never read, print or commit credentials. Recorded terminal output uses `***` for tokens. No emojis anywhere in text or code.
