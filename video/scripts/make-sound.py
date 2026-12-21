#!/usr/bin/env python3
import json
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

RATE = 48_000
SEED = 229
ROOT = Path(__file__).resolve().parents[1]
SFX_DIR = ROOT / "public" / "launch" / "sfx"
PUBLIC = ROOT / "public" / "launch"
ASSETS = ROOT / "src" / "launch" / "assets.json"
RNG = np.random.default_rng(SEED)


def normalize(audio, peak):
    maximum = float(np.max(np.abs(audio)))
    if maximum == 0:
        return audio.astype(np.float32)
    return (audio / maximum * peak).astype(np.float32)


def pink_noise(length):
    white = RNG.normal(0, 1, length)
    spectrum = np.fft.rfft(white)
    frequencies = np.fft.rfftfreq(length, 1 / RATE)
    spectrum[1:] /= np.sqrt(np.maximum(frequencies[1:], 1))
    result = np.fft.irfft(spectrum, n=length)
    return result / max(float(np.max(np.abs(result))), 1e-8)


def band_noise(duration, low_start, low_end, high_start, high_end):
    count = round(duration * RATE)
    source = pink_noise(count)
    result = np.zeros(count)
    block = round(RATE * 0.075)
    for start in range(0, count, block):
        end = min(start + block, count)
        t = (start + end) / (2 * count)
        low = low_start * (low_end / low_start) ** t
        high = high_start * (high_end / high_start) ** t
        sos = butter(3, [low, min(high, RATE * 0.48)], btype="bandpass", fs=RATE, output="sos")
        result[start:end] = sosfilt(sos, source[start:end])
    return result


def tail(audio):
    wet_length = round(0.8 * RATE)
    impulse = np.zeros(wet_length)
    impulse[0] = 1
    noise = RNG.normal(0, 1, wet_length)
    impulse += noise * np.exp(-np.arange(wet_length) / (RATE * 0.16)) * 0.012
    reverbed = fftconvolve(audio, impulse)[: len(audio)]
    return audio * 0.88 + reverbed * 0.12


def tone(freq, duration, phase=0):
    t = np.arange(round(duration * RATE)) / RATE
    return np.sin(2 * np.pi * freq * t + phase)


def reflections(audio):
    output = audio.copy()
    for delay, gain in ((0.023, 0.12), (0.041, 0.07)):
        offset = round(delay * RATE)
        output[offset:] += audio[:-offset] * gain
    return output


def swept_lowpass(audio, start_hz, end_hz):
    output = np.empty_like(audio)
    block = round(RATE * 0.075)
    for start in range(0, len(audio), block):
        end = min(start + block, len(audio))
        amount = (start + end) / (2 * len(audio))
        cutoff = start_hz * (end_hz / start_hz) ** amount
        output[start:end] = sosfilt(butter(3, min(cutoff, RATE * 0.48), fs=RATE, output="sos"), audio[start:end])
    return output


def make_sfx():
    SFX_DIR.mkdir(parents=True, exist_ok=True)
    sfx = {}

    duration = 0.9
    t = np.arange(round(duration * RATE)) / RATE
    env = np.minimum(t / 0.75, 1) * np.minimum((duration - t) / 0.15, 1)
    sfx["swell"] = reflections(band_noise(duration, 300, 300, 900, 3500) * env + tone(90 + 130 * t / duration, duration) * 0.11)

    duration = 0.5
    t = np.arange(round(duration * RATE)) / RATE
    env = np.exp(-((t - 0.24) / 0.12) ** 2)
    sfx["whoosh-soft"] = band_noise(duration, 700, 700, 2500, 2500) * env * 0.32

    duration = 1.4
    t = np.arange(round(duration * RATE)) / RATE
    hz = np.where(t < 0.06, 90 - 35 * t / 0.06, 55)
    phase = 2 * np.pi * np.cumsum(hz) / RATE
    hit = np.sin(phase) * np.exp(-t / 0.52)
    hit[: round(0.02 * RATE)] += RNG.normal(0, 0.18, round(0.02 * RATE))
    sfx["hit-low"] = np.tanh(hit * 1.7)

    duration = 1.6
    t = np.arange(round(duration * RATE)) / RATE
    shimmer = sum(np.sin(2 * np.pi * (1200 + i * 720 + i * 7) * t + i) for i in range(6)) / 6
    envelope = np.sin(np.pi * np.minimum(t / duration, 1)) ** 0.8 * (0.8 + 0.2 * np.sin(2 * np.pi * 5 * t))
    sfx["shimmer"] = shimmer * envelope

    for index, cents in enumerate((-4, -1, 2, 4), start=1):
        duration = 0.05
        t = np.arange(round(duration * RATE)) / RATE
        frequency = 2600 * (2 ** (cents / 1200))
        tick = np.sin(2 * np.pi * frequency * t) * np.exp(-t * 150)
        tick[0] += 0.55
        sfx[f"tick-{index}"] = tick

    duration = 0.09
    t = np.arange(round(duration * RATE)) / RATE
    click = tone(180, duration) * np.exp(-t * 90) * 0.8
    click[: round(0.004 * RATE)] += tone(3500, 0.004) * 0.55
    sfx["click"] = click

    duration = 0.25
    t = np.arange(round(duration * RATE)) / RATE
    pop_hz = 520 + 360 * np.minimum(t / 0.08, 1)
    sfx["pop"] = np.sin(2 * np.pi * np.cumsum(pop_hz) / RATE) * np.exp(-t * 15)

    duration = 0.6
    t = np.arange(round(duration * RATE)) / RATE
    bell = np.sin(2 * np.pi * 659.25 * t) * np.exp(-t * 6)
    offset = round(0.07 * RATE)
    bell[offset:] += np.sin(2 * np.pi * 987.77 * t[:-offset]) * np.exp(-t[:-offset] * 6)
    sfx["confirm"] = bell

    duration = 0.7
    t = np.arange(round(duration * RATE)) / RATE
    pulse = ((t < 0.05) | ((t >= 0.14) & (t < 0.19))).astype(float)
    raw = np.sign(np.sin(2 * np.pi * 330 * t)) * pulse
    sfx["alert"] = sosfilt(butter(4, 1000, fs=RATE, output="sos"), raw)

    duration = 3.0
    t = np.arange(round(duration * RATE)) / RATE
    noise = RNG.normal(0, 1, len(t))
    saw = 2 * ((t * (80 + 320 * t / duration)) % 1) - 1
    rising = np.linspace(0, 1, len(t)) ** 1.4
    sfx["riser"] = noise * rising * 0.4 + saw * rising * 0.25
    sfx["riser"] = swept_lowpass(sfx["riser"], 200, 9000)
    sfx["riser"][-round(0.08 * RATE):] *= np.linspace(1, 0, round(0.08 * RATE))

    sfx["reverse-tail"] = sfx["shimmer"][::-1]
    peaks = {"hit-low": 10 ** (-8 / 20), "riser": 10 ** (-8 / 20)}
    for name, audio in sfx.items():
        reverbed = tail(audio)
        peak = peaks.get(name, 10 ** (-12 / 20))
        normalized = normalize(reverbed, peak)
        stereo = np.column_stack((normalized, np.roll(normalized, round(0.004 * RATE)) * 0.96))
        wavfile.write(SFX_DIR / f"{name}.wav", RATE, stereo.astype(np.float32))
    print(f"Wrote {len(sfx)} seeded SFX assets at {RATE} Hz (IEEE float32 WAV).")


def midi(number):
    return 440 * 2 ** ((number - 69) / 12)


def make_music():
    duration = 285
    count = duration * RATE
    music = np.zeros(count, dtype=np.float32)
    chord_notes = ([38, 53, 57, 60, 64], [34, 58, 62, 65, 69], [41, 53, 57, 60, 64], [36, 55, 60, 62, 64])
    bar = 60 / 72 * 4
    chord_seconds = bar * 2
    for chord_index, start in enumerate(np.arange(0, duration, chord_seconds)):
        end = min(duration, start + chord_seconds)
        first, last = round(start * RATE), round(end * RATE)
        t = np.arange(last - first, dtype=np.float32) / RATE
        notes = chord_notes[chord_index % len(chord_notes)]
        lfo = 0.75 + 0.25 * np.sin(2 * np.pi * 0.05 * (t + start))
        attack = np.minimum(t / 4, 1)
        release = np.minimum((end - start - t) / 1.2, 1)
        pad = np.zeros_like(t)
        for note in notes[:4]:
            frequency = midi(note + 12)
            for cents in (-7, 0, 7):
                f = frequency * 2 ** (cents / 1200)
                partials = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t) + 0.1 * np.sin(6 * np.pi * f * t)
                pad += partials * (0.11 + 0.03 * lfo)
        music[first:last] += (pad * attack * release / 12).astype(np.float32)
        if start >= 34:
            root = midi(notes[0])
            music[first:last] += (np.sin(2 * np.pi * root * t) * 0.055).astype(np.float32)

    step = 60 / 72 / 2
    arpeggio = [62, 65, 69, 72, 76, 72, 69, 65]
    for index, start in enumerate(np.arange(34, duration, step)):
        first = round(start * RATE)
        length = min(round(0.34 * RATE), count - first)
        if length <= 0:
            continue
        t = np.arange(length, dtype=np.float32) / RATE
        note = midi(arpeggio[index % len(arpeggio)] + (12 if start >= 245 else 0))
        amplitude = 0.055 if start < 245 else 0.11
        pluck = (np.sin(2 * np.pi * note * t) * np.exp(-t * 9) * amplitude).astype(np.float32)
        music[first:first + length] += pluck
        delay = round(step * 3 * RATE)
        for repeat in range(1, 4):
            echo_start = first + delay * repeat
            echo_end = min(echo_start + length, count)
            if echo_start < count:
                music[echo_start:echo_end] += pluck[:echo_end - echo_start] * (0.3 ** repeat)

    bell_notes = (74, 77, 81, 84)
    for bar_index, start in enumerate(np.arange(0, duration, bar * 8)):
        first = round(start * RATE)
        length = min(round(0.9 * RATE), count - first)
        t = np.arange(length) / RATE
        frequency = midi(bell_notes[bar_index % len(bell_notes)])
        bell = np.sin(2 * np.pi * frequency * t) * np.exp(-t * 3.5) * 0.035
        music[first:first + length] += bell.astype(np.float32)
    noise = RNG.normal(0, 0.004, count).astype(np.float32)
    music += noise * np.sin(np.pi * np.minimum(np.arange(count) / RATE / 285, 1)).astype(np.float32)
    build_start = 245 * RATE
    music[build_start:] *= np.linspace(1, 1.6, count - build_start, dtype=np.float32)
    logo = 258 * RATE
    chord_t = np.arange(RATE) / RATE
    chord = sum(np.sin(2 * np.pi * midi(note) * chord_t) for note in (50, 62, 65, 69)) * np.hanning(RATE) * 0.08
    music[logo:logo + RATE] += chord.astype(np.float32)
    initial = np.minimum(np.arange(count) / (RATE * 10), 1)
    music *= (10 ** (-27 / 20) + (10 ** (-14 / 20) - 10 ** (-27 / 20)) * initial).astype(np.float32)
    fade_start = 274 * RATE
    music[fade_start:] *= np.linspace(1, 0, count - fade_start, dtype=np.float32)
    peak = float(np.max(np.abs(music)))
    if peak > 0.4:
        music *= 0.4 / peak
    left = music
    right = np.roll(music, round(0.013 * RATE)) * 0.94
    wavfile.write(PUBLIC / "music.wav", RATE, np.column_stack((left, right)).astype(np.float32))
    manifest = json.loads(ASSETS.read_text(encoding="utf-8"))
    manifest["music"] = True
    ASSETS.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {duration}s D-minor music bed at {RATE} Hz.")


if __name__ == "__main__":
    PUBLIC.mkdir(parents=True, exist_ok=True)
    make_sfx()
    make_music()
