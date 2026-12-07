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


def add_bubble_pop(
    left_buf: list[float],
    right_buf: list[float],
    start_sample: int,
    freq: float,
    amp: float,
    pan: float,
) -> None:
    total = len(left_buf)
    n_samples = int(0.065 * SAMPLE_RATE)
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
        prog = i / max(1, n_samples)
        sweep_freq = freq * (0.95 + 0.85 * prog)
        env = math.sin(math.pi * min(1.0, prog * 1.15)) * math.exp(-t * 36.0)
        val = math.sin(two_pi * sweep_freq * t) * env * amp
        left_buf[idx] += val * g_l
        right_buf[idx] += val * g_r


def add_gear_tick(
    left_buf: list[float],
    right_buf: list[float],
    start_sample: int,
    amp: float,
    pan: float,
    rng: random.Random,
) -> None:
    total = len(left_buf)
    n_samples = int(0.025 * SAMPLE_RATE)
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
        click = (
            0.55 * math.sin(two_pi * 1250.0 * t)
            + 0.45 * (rng.random() * 2.0 - 1.0)
        ) * math.exp(-t * 145.0)
        val = click * amp * 0.45
        left_buf[idx] += val * g_l
        right_buf[idx] += val * g_r


def add_ring_shatter(
    left_buf: list[float],
    right_buf: list[float],
    start_sample: int,
    freq: float,
    amp: float,
    rng: random.Random,
) -> None:
    total = len(left_buf)
    n_samples = int(0.75 * SAMPLE_RATE)
    two_pi = 2.0 * math.pi
    inv_sr = 1.0 / SAMPLE_RATE

    for i in range(n_samples):
        idx = start_sample + i
        if idx >= total:
            break
        t = i * inv_sr
        sub = 0.65 * math.sin(two_pi * (85.0 * math.exp(-t * 8.0) + 32.0) * t) * math.exp(-t * 7.5)
        metal = (
            0.32 * math.sin(two_pi * freq * 1.41 * t) * math.exp(-t * 6.5)
            + 0.25 * math.sin(two_pi * freq * 2.83 * t) * math.exp(-t * 9.0)
        )
        burst = 0.35 * (rng.random() * 2.0 - 1.0) * math.exp(-t * 14.0)
        val = (sub + metal + burst) * amp
        left_buf[idx] += val * 0.72
        right_buf[idx] += val * 0.72


def add_felt_piano(
    left_buf: list[float],
    right_buf: list[float],
    start_sample: int,
    freq: float,
    amp: float,
    pan: float,
    dur_sec: float = 1.8,
) -> None:
    total = len(left_buf)
    n_samples = int(dur_sec * SAMPLE_RATE)
    attack_samples = int(0.025 * SAMPLE_RATE)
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
        env = math.exp(-t * 2.3)
        if i < attack_samples:
            env *= i / max(1, attack_samples)
        sig = (
            0.76 * math.sin(two_pi * freq * t)
            + 0.18 * math.sin(two_pi * (freq * 2.0) * t) * math.exp(-t * 4.2)
            + 0.06 * math.sin(two_pi * (freq * 3.0) * t) * math.exp(-t * 7.5)
        )
        val = sig * env * amp
        left_buf[idx] += val * g_l
        right_buf[idx] += val * g_r


def add_brick_crumble(
    left_buf: list[float],
    right_buf: list[float],
    start_sample: int,
    amp: float,
    pan: float,
    rng: random.Random,
) -> None:
    total = len(left_buf)
    n_samples = int(0.24 * SAMPLE_RATE)
    angle = (pan + 1.0) * 0.25 * math.pi
    g_l = math.cos(angle)
    g_r = math.sin(angle)
    two_pi = 2.0 * math.pi
    inv_sr = 1.0 / SAMPLE_RATE

    # 10 micro stone clacks across 240ms
    for grain in range(10):
        offset = int(grain * 0.022 * SAMPLE_RATE + rng.random() * 400)
        f_stone = 260.0 + rng.random() * 520.0
        g_len = int(0.045 * SAMPLE_RATE)
        g_amp = amp * (0.4 + rng.random() * 0.6) * (1.0 - grain * 0.06)
        for j in range(g_len):
            idx = start_sample + offset + j
            if idx >= total:
                break
            t = j * inv_sr
            tone = (
                0.55 * math.sin(two_pi * f_stone * t)
                + 0.45 * (rng.random() * 2.0 - 1.0)
            ) * math.exp(-t * 75.0)
            val = tone * g_amp * 0.5
            left_buf[idx] += val * g_l
            right_buf[idx] += val * g_r


def add_reveal_chord(
    left_buf: list[float],
    right_buf: list[float],
    start_sample: int,
    scale: list[float],
) -> None:
    chord = [scale[0] * 0.5, scale[2], scale[4], scale[7]]
    for idx_n, freq in enumerate(chord):
        add_felt_piano(
            left_buf,
            right_buf,
            start_sample + int(idx_n * 0.07 * SAMPLE_RATE),
            freq=freq,
            amp=0.36,
            pan=-0.25 + idx_n * 0.16,
            dur_sec=2.0,
        )


def add_water_droplet(
    left_buf: list[float],
    right_buf: list[float],
    start_sample: int,
    freq: float,
    amp: float,
    pan: float,
) -> None:
    total = len(left_buf)
    n_samples = int(0.085 * SAMPLE_RATE)
    angle = (pan + 1.0) * 0.25 * math.pi
    g_l = math.cos(angle)
    g_r = math.sin(angle)
    two_pi = 2.0 * math.pi
    inv_sr = 1.0 / SAMPLE_RATE
    base_f = max(320.0, min(980.0, freq * 1.15))

    for i in range(n_samples):
        idx = start_sample + i
        if idx >= total:
            break
        t = i * inv_sr
        prog = i / max(1, n_samples)
        sweep_f = base_f * (1.0 + 0.65 * prog * prog)
        env = math.sin(math.pi * min(1.0, prog * 1.1)) * math.exp(-t * 28.0)
        val = math.sin(two_pi * sweep_f * t) * env * amp * 0.42
        left_buf[idx] += val * g_l
        right_buf[idx] += val * g_r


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
        elif ev_type == "pop":
            add_bubble_pop(
                left_buf,
                right_buf,
                start_sample,
                freq=freq * 1.25,
                amp=0.25 + 0.20 * intensity,
                pan=pan,
            )
        elif ev_type == "gear":
            add_gear_tick(
                left_buf,
                right_buf,
                start_sample,
                amp=0.18 + 0.18 * intensity,
                pan=pan,
                rng=rng,
            )
        elif ev_type == "shatter":
            add_ring_shatter(
                left_buf,
                right_buf,
                start_sample,
                freq=freq,
                amp=0.65,
                rng=rng,
            )
        elif ev_type == "piano":
            add_felt_piano(
                left_buf,
                right_buf,
                start_sample,
                freq=freq * 0.5,
                amp=0.28 + 0.14 * intensity,
                pan=pan,
            )
        elif ev_type in ("crumble", "clatter"):
            add_brick_crumble(
                left_buf,
                right_buf,
                start_sample,
                amp=0.30 + 0.25 * intensity,
                pan=pan,
                rng=rng,
            )
        elif ev_type == "reveal":
            add_reveal_chord(left_buf, right_buf, start_sample, scale)
        elif ev_type == "water":
            add_water_droplet(
                left_buf,
                right_buf,
                start_sample,
                freq=freq,
                amp=0.20 + 0.18 * intensity,
                pan=pan,
            )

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
        "256k",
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
