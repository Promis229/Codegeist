#!/usr/bin/env python3
import asyncio
import json
import re
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parents[1]
SCENES = ROOT / "src" / "launch" / "scenes.ts"
OUTPUT = ROOT / "public" / "launch" / "voice"
TIMINGS = ROOT / "src" / "launch" / "voiceover-launch.json"
ASSETS = ROOT / "src" / "launch" / "assets.json"
SCENE_PATTERN = re.compile(
    r'\{ id: "([^"]+)", act: [1-5], title: "[^"]+", accentWord: "[^"]+", narration: ("(?:[^"\\]|\\.)*")'
)


def read_scenes():
    source = SCENES.read_text(encoding="utf-8")
    scenes = [(scene_id, json.loads(text)) for scene_id, text in SCENE_PATTERN.findall(source)]
    if len(scenes) != 23:
        raise RuntimeError(f"Expected 23 scene narration lines; found {len(scenes)}.")
    return scenes


async def synthesize(scene_id, text, voice):
    output = OUTPUT / f"{scene_id}.mp3"
    temporary = OUTPUT / f"{scene_id}.partial.mp3"
    communicator = edge_tts.Communicate(text, voice, rate="-4%", pitch="-2Hz", boundary="WordBoundary")
    words = []
    try:
        with temporary.open("wb") as audio_file:
            async for message in communicator.stream():
                if message["type"] == "audio":
                    audio_file.write(message["data"])
                elif message["type"] == "WordBoundary":
                    start = message["offset"] / 10_000_000
                    end = start + message["duration"] / 10_000_000
                    words.append({"text": message["text"], "start": round(start, 3), "end": round(end, 3)})
        if not words:
            raise RuntimeError(f"Voice service returned no word timing events for scene {scene_id}.")
        temporary.replace(output)
    finally:
        temporary.unlink(missing_ok=True)
    return {"id": scene_id, "text": text, "words": words}


async def main():
    import argparse

    parser = argparse.ArgumentParser(description="Generate the English Kairos launch narration and word timings.")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--voice", choices=("en-US-AndrewNeural", "en-US-AriaNeural"), default="en-US-AndrewNeural")
    args = parser.parse_args()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    lines = []
    cached = {}
    if TIMINGS.exists():
        cached = {line["id"]: line for line in json.loads(TIMINGS.read_text(encoding="utf-8"))}
    for scene_id, text in read_scenes():
        previous = cached.get(scene_id)
        if previous and previous.get("text") == text and (OUTPUT / f"{scene_id}.mp3").exists() and not args.force:
            lines.append(previous)
            print(f"Reused narration {scene_id}", flush=True)
            continue
        for attempt in range(1, 9):
            try:
                lines.append(await asyncio.wait_for(synthesize(scene_id, text, args.voice), timeout=45))
                break
            except Exception as error:  # the speech service is occasionally flaky; retry the scene only
                print(f"Retry {scene_id} ({attempt}): {type(error).__name__}", flush=True)
                await asyncio.sleep(3)
        else:
            raise RuntimeError(f"Could not synthesize scene {scene_id}.")
        print(f"Generated narration {scene_id}", flush=True)
    TIMINGS.write_text(json.dumps(lines, indent=2) + "\n", encoding="utf-8")
    manifest = json.loads(ASSETS.read_text(encoding="utf-8"))
    manifest["voice"] = [line["id"] for line in lines]
    ASSETS.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(lines)} narration tracks and word-timing records.")


asyncio.run(main())
