# Build and capture notes

- The new composition is isolated in `src/launch`; the existing compositions are left unchanged.
- Product and Atlassian footage cannot be fabricated. Until `record-web.mjs` runs against the local disposable demo stack and the user records/splits the real Atlassian session, those shots intentionally show explicit missing-media labels. No still-image fallback is used.
- The Rovo/MCP/Teamwork Graph section is an architecture diagram, not a simulated Rovo interface. Its terminal clip is produced only from an actual local `/forge/triage` HTTP response.
- Voice generation requires the Python `edge-tts` package and network access to its voice service. The attempted service connection closed before returning audio, so the complete narration and word timings are not available yet. Retry `python scripts/voiceover-launch.py` when the service is reachable; incomplete scene audio is removed and never added to the asset manifest.
- The local web recordings still require the disposable demo stack and owner credentials. Jira and Confluence recordings must be captured on the user's test site using the cue sheet. No preview or final video has been rendered because these recorded inputs and the complete narration are missing.
- SFX and music are generated from seeded NumPy/SciPy synthesis. IEEE float32 is used for WAV output because 24-bit floating-point WAV is not a standard PCM encoding; 48 kHz is preserved.
- An audio LUFS/true-peak audit requires a rendered preview and FFmpeg with the `ebur128` filter. No final film is rendered by these changes.
