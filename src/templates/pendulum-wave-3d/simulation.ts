import type { MathRaceJob, PendulumWaveConfig } from "../../planner/schemas.js";
import type { AudioEvent } from "../math-race-3d/simulation.js";

export const PENDULUM_Z_STEP = 0.72;
export const PENDULUM_MAX_SWING_RAD = 0.56;
export const PENDULUM_LOCK_DURATION_SEC = 2.2;

export interface PendulumState {
  index: number;
  zPos: number;
  angle: number;
  prevAngle: number;
  lit: boolean;
  tiltAngle: number;
  glow: number;
  flash: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export class PendulumWaveSimulation {
  public readonly config: PendulumWaveConfig;
  public readonly fps: number;
  public readonly totalDurationSec: number;
  public time = 0;
  public frame = 0;
  public done = false;
  public winner: string | null = null;

  public pendulums: PendulumState[] = [];
  public cameraAzimuth = 1.18;
  public cameraElevation = 0.44;
  public cameraDistance = 10.6;
  public lightSweep = 0;
  public audioEvents: AudioEvent[] = [];

  private halfCycleHitPlayed = false;
  private finalSyncPlayed = false;

  constructor(private readonly job: MathRaceJob) {
    if (!job.pendulumWaveConfig) {
      throw new Error(`Job ${job.jobId} missing pendulumWaveConfig`);
    }
    this.config = job.pendulumWaveConfig;
    this.fps = job.targetFps;
    this.totalDurationSec = this.config.cycleDurationSec + PENDULUM_LOCK_DURATION_SEC;

    const n = this.config.pendulumCount;
    for (let i = 0; i < n; i++) {
      const zPos = (i - (n - 1) * 0.5) * PENDULUM_Z_STEP;
      this.pendulums.push({
        index: i,
        zPos,
        angle: PENDULUM_MAX_SWING_RAD,
        prevAngle: PENDULUM_MAX_SWING_RAD,
        lit: true,
        tiltAngle: 0.28,
        glow: 1,
        flash: 0,
      });
    }

    this.updateCamera(0);
  }

  public step(): AudioEvent[] {
    if (this.done) return [];

    const dt = 1 / this.fps;
    this.frame += 1;
    this.time = this.frame * dt;

    const frameEvents: AudioEvent[] = [];
    this.evaluateAtTime(this.time, dt, frameEvents);

    if (this.time >= this.totalDurationSec) {
      this.winner = "synced";
      this.done = true;
    }

    if (frameEvents.length > 0) {
      this.audioEvents.push(...frameEvents);
    }
    return frameEvents;
  }

  private updateCamera(t: number): void {
    const progress = clamp01(t / this.totalDurationSec);
    this.cameraAzimuth = 1.18 + 0.14 * Math.sin(progress * Math.PI * 2);
    this.cameraElevation = 0.44 + 0.05 * Math.sin(progress * Math.PI);
    this.cameraDistance = 10.6 - 0.55 * Math.sin(progress * Math.PI);
  }

  private evaluateAtTime(t: number, dt: number, frameEvents: AudioEvent[]): void {
    const n = this.config.pendulumCount;
    const cycleDur = this.config.cycleDurationSec;
    const tiltLerp = 1 - Math.exp(-18 * dt);
    const glowLerp = 1 - Math.exp(-16 * dt);
    const flashDecay = Math.exp(-8 * dt);

    this.updateCamera(t);

    if (t <= cycleDur) {
      this.lightSweep = 0;
      let pianoEmittedThisFrame = 0;

      for (let i = 0; i < n; i++) {
        const p = this.pendulums[i];
        p.prevAngle = p.angle;
        const cycles = this.config.baseCycles + i;
        const omega = (Math.PI * 2 * cycles) / cycleDur;
        p.angle = PENDULUM_MAX_SWING_RAD * Math.cos(omega * t);

        const crossedCenter =
          (p.prevAngle > 0 && p.angle <= 0) || (p.prevAngle < 0 && p.angle >= 0);

        if (crossedCenter) {
          p.lit = !p.lit;
          p.flash = 1;

          if (pianoEmittedThisFrame < 3) {
            pianoEmittedThisFrame += 1;
            const frac = n > 1 ? i / (n - 1) : 0.5;
            const level = 1 + ((i + (p.lit ? 2 : 0)) % 9);
            frameEvents.push({
              time: t,
              type: "piano",
              side: p.angle >= 0 ? "right" : "left",
              level,
              intensity: p.lit ? 0.62 : 0.42,
              pan: Math.max(-0.75, Math.min(0.75, (frac - 0.5) * 1.25)),
            });
          }
        } else {
          p.flash *= flashDecay;
        }

        const targetTilt = p.lit ? 0.28 : -0.28;
        const targetGlow = p.lit ? 1 : 0;
        p.tiltAngle += (targetTilt - p.tiltAngle) * tiltLerp;
        p.glow += (targetGlow - p.glow) * glowLerp;
      }

      if (!this.halfCycleHitPlayed && t >= cycleDur * 0.5) {
        this.halfCycleHitPlayed = true;
        frameEvents.push({
          time: t,
          type: "hit",
          side: "center",
          level: 6,
          intensity: 0.72,
          pan: 0,
        });
      }
    } else {
      const lockProgress = easeInOutCubic((t - cycleDur) / PENDULUM_LOCK_DURATION_SEC);
      this.lightSweep = lockProgress;
      const easedAngle = PENDULUM_MAX_SWING_RAD * (1 - lockProgress);

      for (let i = 0; i < n; i++) {
        const p = this.pendulums[i];
        p.prevAngle = p.angle;
        p.angle = easedAngle;
        p.lit = true;
        p.flash *= flashDecay;
        p.tiltAngle += (0.28 - p.tiltAngle) * tiltLerp;
        p.glow += (1 - p.glow) * glowLerp;
      }

      if (!this.finalSyncPlayed) {
        this.finalSyncPlayed = true;
        for (const p of this.pendulums) {
          p.flash = 1;
        }
        frameEvents.push({
          time: t,
          type: "win",
          side: "center",
          level: 9,
          intensity: 1.0,
          pan: 0,
        });
        frameEvents.push({
          time: t + 0.05,
          type: "piano",
          side: "center",
          level: 9,
          intensity: 0.9,
          pan: 0,
        });
      }
    }
  }
}
