# Kairos launch film

The `KairosLaunch` Remotion 4 composition is 1920x1080, 30 fps, and exactly 280 seconds. Existing compositions remain available and unchanged. The launch composition never substitutes still screenshots for product video: until a recording exists, it renders an explicit missing-clip card.

## Capture and media generation

Install the project's dependencies once with `npm install`. Start the disposable local demo stack with `SEED_DEMO=true` and `DEMO_LOGIN=true`; configure `APP_URL` to its local frontend and `CHROME` to the Remotion headless Chrome binary. Recording refuses non-local URLs and fails if a scene loads empty content. The integrations and security-settings clips require `DEMO_ADMIN_EMAIL` and `DEMO_ADMIN_PASSWORD`; authentication happens in a separate, unrecorded browser context, so credentials never appear in the video or event log.

```bash
SEED_DEMO=true DEMO_LOGIN=true APP_URL=http://localhost:5174 CHROME=/path/to/chrome DEMO_ADMIN_EMAIL=owner@example.test DEMO_ADMIN_PASSWORD='local-demo-password' npm run record:web
python scripts/voiceover-launch.py
python scripts/make-sound.py
npm run gen:cues
npm run check:coverage
```

`record:web` creates one WebM and H.264 MP4 per web scene, plus timestamped click and keystroke events. `voiceover-launch.py` needs `edge-tts`; it generates the English per-scene MP3s and word-boundary timings. The seeded NumPy/SciPy synthesizer writes the 48 kHz score and SFX as float32 WAV.

Record Jira and Confluence on the user's actual test site by following [LIVE-CUE-SHEET.md](./LIVE-CUE-SHEET.md). Copy `live-marks.example.json` to `live-marks.json`, set marker/action times, then split the capture:

```bash
npm run split:live -- path/to/atlassian-recording.mp4 live-marks.json
```

The 2.8 terminal segment is an actual local backend call and requires `KAIROS_TOOL_ENDPOINT`, `KAIROS_DEMO_TOKEN`, and `CHROME`. Playwright captures the real `forge-app/manifest.yml` excerpts and HTTP response in a local xterm.js terminal. The token is passed privately to curl and is never displayed; the clip masks it as `***`. Rovo is not depicted as live because it is not enabled on the test site.

## Review render

The review command checks feature coverage and regenerates the SFX cue sheet before rendering a half-scale preview. Do not render a final master before reviewer approval.

```bash
npm run render:preview
npx remotion render src/index.ts KairosLaunch out/preview.mp4 --scale=0.5 --codec=h264 --crf=16 --pixel-format=yuv420p --concurrency=4
bash scripts/contact-sheet.sh out/preview.mp4
bash scripts/audit-motion.sh out/preview.mp4
bash scripts/check-audio.sh out/preview.mp4
```

The full-resolution final render, after approval, is:

```bash
npx remotion render src/index.ts KairosLaunch out/kairos-launch.mp4 --codec=h264 --crf=16 --pixel-format=yuv420p --concurrency=4
```

The narration, music, and filmed clips are generated/recorded inputs and are not checked into this source-only implementation. See [NOTES.md](./NOTES.md) for what must be recorded before review.
