#!/usr/bin/env python3
"""
Zero-dependency procedural ASMR audio synthesizer for MathPulse 3D simulations.
Reads audio_events.json, synthesizes 48kHz stereo WAV, normalizes to -14 LUFS,
and muxes with video_silent.mp4 into final.mp4 via ffmpeg.
"""

import array
import json
import math
import os
import random
import subprocess
import sys
import wave

SAMPLE_RATE = 48000

SCALES = {
    "pentatonic": [
        261.63, 293.66, 329.63, 392.00, 440.00,
        523.25, 587.33, 659.25, 783.99, 880.00, 1046.50,
    ],
    "major": [
        261.63, 293.66, 329.63, 349.23, 392.00,
        440.00, 493.88, 523.25, 587.33, 659.25, 783.99,
    ],
    "lydian": [
        261.63, 293.66, 329.63, 369.99, 392.00,
        440.00, 493.88, 523.25, 587.33, 659.25, 739.99,
    ],
}


def add_marimba_hit(
    left_buf: list[float],
    right_buf: list[float],
    start_sample: int,
    freq: float,
    amp: float,
    pan: float,
    dur_sec: float = 0.20,
) -> None:
    total = len(left_buf)
    n_samples = int(dur_sec * SAMPLE_RATE)
    attack_samples = int(0.003 * SAMPLE_RATE)

    # Constant-power stereo pan (-1 left .. +1 right)
    angle = (pan + 1.0) * 0.25 * math.pi
    g_l = math.cos(angle)
    g_r = math.sin(angle)

    two_pi = 2.0 * math.pi
    inv_sr = 1.0 / SAMPLE_RATE

    for i in range(n_samples):
        idx = start_sample + i
        if idx >= total:
            break
        t = i * inv_sr
        env = math.exp(-t * 19.0)
        if i < attack_samples:
            env *= i / max(1, attack_samples)
        # Warm marimba/kalimba timbre: fundamental + 2nd + 4th partials
        sig = (
            0.72 * math.sin(two_pi * freq * t)
            + 0.20 * math.sin(two_pi * (freq * 2.0) * t) * math.exp(-t * 28.0)
            + 0.08 * math.sin(two_pi * (freq * 4.0) * t) * math.exp(-t * 45.0)
        )
        val = sig * env * amp
        left_buf[idx] += val * g_l
        right_buf[idx] += val * g_r


def add_plate_break(
    left_buf: list[float],
    right_buf: list[float],
    start_sample: int,
    freq: float,
    amp: float,
    pan: float,
    rng: random.Random,
) -> None:
    total = len(left_buf)
    n_samples = int(0.36 * SAMPLE_RATE)
    angle = (pan + 1.0) * 0.25 * math.pi
    g_l = math.cos(angle)
    g_r = math.sin(angle)

    two_pi = 2.0 * math.pi
    inv_sr = 1.0 / SAMPLE_RATE

    for i in range(n_samples):
        idx = start_sample + i
        if idx >= total:
            break
        t = i * inv_sr
        # Low punch + crystalline glass/chime partials + decaying crackle noise
        punch = 0.45 * math.sin(two_pi * 110.0 * math.exp(-t * 14.0) * t) * math.exp(-t * 22.0)
        chime = (
            0.35 * math.sin(two_pi * freq * 2.0 * t) * math.exp(-t * 11.0)
            + 0.22 * math.sin(two_pi * freq * 3.17 * t) * math.exp(-t * 15.0)
        )
        crackle = 0.28 * (rng.random() * 2.0 - 1.0) * math.exp(-t * 26.0)
        val = (punch + chime + crackle) * amp
        left_buf[idx] += val * g_l
        right_buf[idx] += val * g_r


def add_win_fanfare(
    left_buf: list[float],
    right_buf: list[float],
    start_sample: int,
    scale: list[float],
) -> None:
    # Ascending bright arpeggio chord
    notes = [scale[0], scale[2], scale[4], scale[5], scale[7], scale[9]]
    for idx_n, freq in enumerate(notes):
        offset = start_sample + int(idx_n * 0.085 * SAMPLE_RATE)
        pan = -0.3 + idx_n * 0.12
        add_marimba_hit(
            left_buf,
            right_buf,
            offset,
            freq,
            amp=0.45,
            pan=pan,
            dur_sec=0.85,
        )


def write_stereo_wav(wav_path: str, left_buf: list[float], right_buf: list[float]) -> None:
    pcm = array.array("h")
    for l_val, r_val in zip(left_buf, right_buf):
        # Soft tanh saturation to prevent harsh clipping when many balls hit at once
        sl = math.tanh(l_val * 0.85)
        sr = math.tanh(r_val * 0.85)
        pcm.append(max(-32767, min(32767, int(sl * 31000.0))))
        pcm.append(max(-32767, min(32767, int(sr * 31000.0))))

    with wave.open(wav_path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(pcm.tobytes())


def main() -> None:
    if len(sys.argv) < 4:
        print(
            "Usage: synth_audio.py <audio_events.json> <video_silent.mp4> <final.mp4>",
            file=sys.stderr,
        )
        sys.exit(1)

    events_path, silent_video_path, final_video_path = sys.argv[1:4]
    with open(events_path, "r", encoding="utf-8") as f:
        payload = json.load(f)

    duration_sec = float(payload["durationSec"])
    scale_name = payload.get("musicalScale", "pentatonic")
    scale = SCALES.get(scale_name, SCALES["pentatonic"])
    events = payload.get("events", [])

    total_samples = max(SAMPLE_RATE, int((duration_sec + 0.1) * SAMPLE_RATE))
    left_buf = [0.0] * total_samples
    right_buf = [0.0] * total_samples
    rng = random.Random(42)

    for ev in events:
        t = float(ev.get("time", 0.0))
        ev_type = ev.get("type", "hit")
        level = max(1, min(9, int(ev.get("level", 1))))
        intensity = max(0.1, min(1.0, float(ev.get("intensity", 0.5))))
        pan = max(-1.0, min(1.0, float(ev.get("pan", 0.0))))
        start_sample = max(0, int(t * SAMPLE_RATE))

        note_idx = min(len(scale) - 1, level - 1 + (1 if ev.get("side") == "right" else 0))
        freq = scale[note_idx]

        if ev_type == "hit":
            add_marimba_hit(
                left_buf,
                right_buf,
                start_sample,
                freq=freq,
                amp=0.22 + 0.22 * intensity,
                pan=pan,
            )
        elif ev_type == "break":
            add_plate_break(
                left_buf,
                right_buf,
                start_sample,
                freq=freq,
                amp=0.38 + 0.25 * intensity,
                pan=pan,
                rng=rng,
            )
        elif ev_type == "win":
            add_win_fanfare(left_buf, right_buf, start_sample, scale)

    wav_path = os.path.join(os.path.dirname(final_video_path), "audio_raw.wav")
    write_stereo_wav(wav_path, left_buf, right_buf)

    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        silent_video_path,
        "-i",
        wav_path,
        "-filter_complex",
        "[1:a]loudnorm=I=-14:TP=-1.5:LRA=11[aout]",
        "-map",
        "0:v:0",
        "-map",
        "[aout]",
        "-c:v",
        "copy",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-ar",
        str(SAMPLE_RATE),
        "-shortest",
        "-movflags",
        "+faststart",
        final_video_path,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print(res.stderr, file=sys.stderr)
        sys.exit(res.returncode)


if __name__ == "__main__":
    main()
