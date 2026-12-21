"""Voice-over for the Atlassian walkthrough (edge-tts) with word-level timings.
Writes public/vo-atl/<key>.mp3 and src/atl/voiceover.json. Only new or edited lines are regenerated.
Run with the edge-tts virtualenv:  ~/G-WEB-500-COT-5-1-dashboard-9/video-tts-venv/bin/python scripts/voiceover-atl.py"""
import asyncio, json, pathlib
import edge_tts

VOICE = "en-US-AvaNeural"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "vo-atl"
LINES = [
    ("hook", "Support agents don't lack knowledge. They lack the right moment. The answer exists, in an article, in an old ticket. It just arrives too late."),
    ("intro", "This is Kairos, a Forge app for Jira and Confluence. One installation, and the support team gets the right answer, in the right place, at the right moment."),
    ("confluence", "It starts with what you already have: your Confluence help articles. Kairos reads them when the app is installed, and again whenever a request arrives, so the knowledge base is never stale."),
    ("panel", "A customer writes that nobody can sign in with single sign-on. Open the work item, and the Kairos Copilot panel does the triage. Frustration is sixty percent. A similar request was already resolved, and it tells you which one. The article that answers it is linked, with one hundred percent relevance. All of it in the language of the user."),
    ("byline", "The loop closes in Confluence. The Kairos byline under the page tells how many requests this article was suggested for, and how many of them were resolved. You see which documentation actually works."),
    ("console", "The Kairos console in Jira gives the team its shift handoff: what was created, what is resolved, and which customers are tense. Emerging incidents and customers at risk are detected from your own tickets."),
    ("gadget", "And a dashboard gadget, the Kairos Support Radar, keeps the same signals in front of the whole team."),
    ("agent", "The same logic is available to Rovo. A Rovo agent with seven actions, and an Atlassian M C P server that exposes the same seven tools, so any agent can triage a request, answer with sources, or prepare the handoff. A Teamwork Graph connector publishes the support summaries into the graph."),
    ("trust", "Trust is designed in. Every site gets its own isolated organization, derived from the signed Forge invocation token. No shared key. The audit log is a hash chain, anchored every hour in Forge storage, outside our database. Rewriting history is detected."),
    ("web", "Behind the app there is a full workspace, with a calm new design. Dashboards, a request queue, forty-eight analyses without any paid language model, and the sourced copilot. Every sentence is cited, with a confidence score. Below forty percent, it says it does not know."),
    ("outro", "Kairos. The right answer, at the right moment. Install it with the link on the Devpost page."),
]


async def one(key, text):
    com = edge_tts.Communicate(text, VOICE, rate="+0%", boundary="WordBoundary")
    words, audio = [], bytearray()
    async for chunk in com.stream():
        if chunk["type"] == "audio":
            audio += chunk["data"]
        elif chunk["type"] == "WordBoundary":
            start = chunk["offset"] / 1e7
            words.append({"text": chunk["text"], "start": round(start, 3), "end": round(start + chunk["duration"] / 1e7, 3)})
    (OUT / f"{key}.mp3").write_bytes(audio)
    return {"key": key, "text": text, "words": words}


async def with_retry(key, text):
    for attempt in range(8):
        try:
            return await asyncio.wait_for(one(key, text), timeout=60)
        except Exception as exc:
            print(f"{key}: attempt {attempt + 1} failed ({type(exc).__name__})", flush=True)
            await asyncio.sleep(4 * (attempt + 1))
    raise RuntimeError(f"voice-over failed for {key}")


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    js = ROOT / "src" / "atl" / "voiceover.json"
    js.parent.mkdir(parents=True, exist_ok=True)
    cached = {d["key"]: d for d in json.loads(js.read_text())} if js.exists() else {}
    data = []
    for k, t in LINES:
        if k in cached and cached[k]["text"] == t and (OUT / f"{k}.mp3").exists():
            data.append(cached[k]); print(f"{k}: cached"); continue
        d = await with_retry(k, t)
        data.append(d); print(f"{k}: {d['words'][-1]['end']:.1f}s", flush=True)
    js.write_text(json.dumps(data, indent=1))


asyncio.run(main())
