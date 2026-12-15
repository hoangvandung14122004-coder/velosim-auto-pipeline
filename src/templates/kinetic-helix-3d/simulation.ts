import type { KineticHelixConfig, MathRaceJob } from "../../planner/schemas.js";
import type { AudioEvent } from "../math-race-3d/simulation.js";

export const HELIX_COLUMN_HEIGHT = 4.6;

export interface SliceState {
  index: number;
  yOffset: number;
  rotY: number;
  locked: boolean;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export class KineticHelixSimulation {
  public readonly config: KineticHelixConfig;
  public readonly fps: number;
  public time = 0;
  public frame = 0;
  public done = false;
  public winner: string | null = null;

  public cycle: 1 | 2 | 3 = 1;
  public stress = 0;
  public slices: SliceState[] = [];
  public augerY = HELIX_COLUMN_HEIGHT + 0.6;
  public augerRotY = 0;
  public cameraAzimuth = 0.52;
  public cameraElevation = 0.42;
  public cameraDistance = 9.4;
  public lightSweep = 0;
  public audioEvents: AudioEvent[] = [];

  private prevLocked: boolean[] = [];
  private lastGearAudioTime = -1;
  private cycle1SeatPlayed = false;
  private cycle2SeatPlayed = false;
  private cycle3SeatPlayed = false;

  constructor(private readonly job: MathRaceJob) {
    if (!job.kineticHelixConfig) {
      throw new Error(`Job ${job.jobId} missing kineticHelixConfig`);
    }
    this.config = job.kineticHelixConfig;
    this.fps = job.targetFps;

    const n = this.config.sliceCount;
    for (let i = 0; i < n; i++) {
      this.slices.push({
        index: i,
        yOffset: 0,
        rotY: 0,
        locked: false,
      });
      this.prevLocked.push(false);
    }

    this.evaluateAtTime(0, []);
  }

  public step(): AudioEvent[] {
    if (this.done) return [];

    const dt = 1 / this.fps;
    this.frame += 1;
    this.time = this.frame * dt;

    const frameEvents: AudioEvent[] = [];
    this.evaluateAtTime(this.time, frameEvents);

    if (this.time >= 46.5) {
      this.winner = "locked";
      this.done = true;
    }

    if (frameEvents.length > 0) {
      this.audioEvents.push(...frameEvents);
    }
    return frameEvents;
  }

  private computeAugerRotation(y: number): number {
    // Coupled directly to helix pitch so flutes visibly thread cleanly into the bore
    return -(y / HELIX_COLUMN_HEIGHT) * this.config.helixTwistTurns * Math.PI * 2;
  }

  private evaluateAtTime(t: number, frameEvents: AudioEvent[]): void {
    const n = this.config.sliceCount;
    const maxAugerY = HELIX_COLUMN_HEIGHT + 0.65;
    this.stress = clamp01(t / 43.5);

    if (t < 14.5) {
      this.cycle = 1;
      // Cycle 1: 0..7.6s reassemble slices, 7.6..8.2s beat, 8.2..13.0s auger inserts, 13.0..14.5s hold
      this.cameraAzimuth = 0.54 + 0.14 * Math.sin(clamp01(t / 14.5) * Math.PI);
      this.cameraElevation = 0.42;
      this.cameraDistance = 9.3;
      this.lightSweep = 0;

      const isAugerMoving = t >= 8.2 && t < 13.0;
      if (t < 8.2) {
        this.augerY = maxAugerY;
      } else if (t < 13.0) {
        const p = easeInOutCubic((t - 8.2) / 4.8);
        this.augerY = maxAugerY * (1 - p);
      } else {
        this.augerY = 0;
        if (!this.cycle1SeatPlayed && t >= 13.0) {
          this.cycle1SeatPlayed = true;
          this.emitSeatChord(frameEvents, 5);
        }
      }

      if (isAugerMoving && t - this.lastGearAudioTime >= 0.44) {
        this.lastGearAudioTime = t;
        frameEvents.push({
          time: t,
          type: "gear",
          side: "center",
          level: 4,
          intensity: 0.34,
          pan: 0,
        });
      }

      this.updateSlicesLockWave(t, 0.0, 7.6, 0.45, 0.38, frameEvents);
    } else if (t < 30.0) {
      this.cycle = 2;
      const localT = t - 14.5;
      // Orbit smoothly toward side profile and back
      this.cameraAzimuth = 0.54 + 0.68 * Math.sin(clamp01(localT / 15.5) * Math.PI);
      this.cameraElevation = 0.42 + 0.1 * Math.sin(clamp01(localT / 15.5) * Math.PI);
      this.cameraDistance = 9.5;
      this.lightSweep = 0;

      if (localT < 3.0) {
        // 14.5..17.5: Auger unscrews and rises
        const p = easeInOutCubic(localT / 3.0);
        this.augerY = maxAugerY * p;
        for (let i = 0; i < n; i++) {
          this.slices[i].yOffset = 0;
          this.slices[i].rotY = 0;
          this.slices[i].locked = true;
        }
      } else if (localT < 5.7) {
        // 17.5..20.2: Slices expand upward into staircase
        this.augerY = maxAugerY;
        const p = easeOutCubic((localT - 3.0) / 2.7);
        for (let i = 0; i < n; i++) {
          const frac = (i + 1) / n;
          this.slices[i].yOffset = p * (0.28 + frac * 3.1);
          this.slices[i].rotY = p * ((i % 2 === 0 ? 1 : -1) * 0.25 + frac * 1.45);
          this.slices[i].locked = false;
          this.prevLocked[i] = false;
        }
      } else if (localT < 10.5) {
        // 20.2..25.0: Fast cascading wave reassembly
        this.augerY = maxAugerY;
        this.updateSlicesLockWave(localT, 5.7, 10.5, 0.34, 1.45, frameEvents, true);
      } else if (localT < 14.7) {
        // 25.0..29.2: Auger threads back in
        this.lockAllSlices();
        const p = easeInOutCubic((localT - 10.5) / 4.2);
        this.augerY = maxAugerY * (1 - p);
        if (t - this.lastGearAudioTime >= 0.4) {
          this.lastGearAudioTime = t;
          frameEvents.push({
            time: t,
            type: "gear",
            side: "center",
            level: 6,
            intensity: 0.42,
            pan: 0,
          });
        }
      } else {
        this.lockAllSlices();
        this.augerY = 0;
        if (!this.cycle2SeatPlayed) {
          this.cycle2SeatPlayed = true;
          this.emitSeatChord(frameEvents, 7);
        }
      }
    } else {
      this.cycle = 3;
      const localT = t - 30.0;
      // Cycle 3: 30..33s unscrew, 33..38.2s dramatic counter-twist lock, 38.2..43.3s final auger seat, 43.3..46.5s hero light sweep
      this.cameraAzimuth =
        localT < 8.2
          ? 0.54 - 0.38 * Math.sin(clamp01(localT / 8.2) * Math.PI)
          : 0.48 + 0.06 * Math.sin(clamp01((localT - 8.2) / 8.3) * Math.PI);
      this.cameraElevation = 0.4 + 0.08 * clamp01(localT / 16.5);
      this.cameraDistance = localT < 8.2 ? 9.8 : 9.1;

      if (localT < 3.0) {
        // Unscrew auger & pre-expand slices cleanly
        const p = easeInOutCubic(localT / 3.0);
        this.augerY = (maxAugerY + 0.2) * p;
        const exp = easeOutCubic(clamp01((localT - 0.9) / 2.1));
        for (let i = 0; i < n; i++) {
          const frac = (i + 1) / n;
          this.slices[i].yOffset = exp * (0.4 + frac * 3.8);
          this.slices[i].rotY = exp * (1.9 - frac * 0.9);
          this.slices[i].locked = exp <= 0.01;
          this.prevLocked[i] = this.slices[i].locked;
        }
      } else if (localT < 8.2) {
        // 33.0..38.2: Synchronized counter-twist cascade
        this.augerY = maxAugerY + 0.2;
        this.updateSlicesLockWave(localT, 3.0, 8.2, 0.4, 1.9, frameEvents, false);
      } else if (localT < 13.3) {
        // 38.2..43.3: Final auger insertion
        this.lockAllSlices();
        const p = easeInOutCubic((localT - 8.2) / 5.1);
        this.augerY = (maxAugerY + 0.2) * (1 - p);
        if (t - this.lastGearAudioTime >= 0.38) {
          this.lastGearAudioTime = t;
          frameEvents.push({
            time: t,
            type: "gear",
            side: "center",
            level: 8,
            intensity: 0.48,
            pan: 0,
          });
        }
      } else {
        // 43.3..46.5: Flush final lock + studio light sweep
        this.lockAllSlices();
        this.augerY = 0;
        this.lightSweep = clamp01((localT - 13.3) / 2.6);
        if (!this.cycle3SeatPlayed) {
          this.cycle3SeatPlayed = true;
          this.emitSeatChord(frameEvents, 9);
          frameEvents.push({
            time: t + 0.08,
            type: "win",
            side: "center",
            level: 9,
            intensity: 1.0,
            pan: 0,
          });
        }
      }
    }

    this.augerRotY = this.computeAugerRotation(this.augerY);
  }

  private lockAllSlices(): void {
    for (const s of this.slices) {
      s.yOffset = 0;
      s.rotY = 0;
      s.locked = true;
    }
  }

  private updateSlicesLockWave(
    clock: number,
    startClock: number,
    endClock: number,
    ySpreadPerSlice: number,
    maxTwist: number,
    frameEvents: AudioEvent[],
    alternateSpin = false
  ): void {
    const n = this.config.sliceCount;
    const totalDur = Math.max(0.5, endClock - startClock);
    const sliceAnimDur = Math.min(1.65, totalDur * 0.38);
    const staggerSpan = Math.max(0.2, totalDur - sliceAnimDur);

    for (let i = 0; i < n; i++) {
      const frac = n > 1 ? i / (n - 1) : 0;
      const sliceStart = startClock + frac * staggerSpan;
      const localP = clamp01((clock - sliceStart) / sliceAnimDur);
      const eased = easeInOutCubic(localP);
      const rem = 1 - eased;

      const baseOffset = (i + 1) * ySpreadPerSlice;
      const spinDir = alternateSpin && i % 2 === 1 ? -1 : 1;
      const baseRot = spinDir * (maxTwist + (1 - frac) * 0.55);

      this.slices[i].yOffset = baseOffset * rem;
      this.slices[i].rotY = baseRot * rem;
      const lockedNow = localP >= 0.999;
      this.slices[i].locked = lockedNow;

      if (lockedNow && !this.prevLocked[i]) {
        this.prevLocked[i] = true;
        const noteLevel = 1 + ((i * 2 + this.cycle) % 9);
        frameEvents.push({
          time: this.time,
          type: "piano",
          side: "center",
          level: noteLevel,
          intensity: 0.5 + 0.35 * frac,
          pan: Math.max(-0.7, Math.min(0.7, (frac - 0.5) * 1.2)),
        });
      }
    }
  }

  private emitSeatChord(frameEvents: AudioEvent[], level: number): void {
    frameEvents.push({
      time: this.time,
      type: "hit",
      side: "center",
      level,
      intensity: 0.9,
      pan: 0,
    });
    frameEvents.push({
      time: this.time + 0.04,
      type: "piano",
      side: "center",
      level,
      intensity: 0.85,
      pan: 0,
    });
  }
}
