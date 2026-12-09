import type { MathRaceJob, WreckingRevealConfig } from "../../planner/schemas.js";
import type { AudioEvent } from "../math-race-3d/simulation.js";
import { getArtworkGrid } from "./artworks.js";

export interface BrickInstance {
  id: number;
  col: number;
  row: number;
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  state: "intact" | "falling" | "settled";
  shade: number;
}

export const WALL_WIDTH = 7.4;
export const WALL_HEIGHT = 9.2;
export const FLOOR_Y = -4.85;
export const WALL_BOTTOM_Y = FLOOR_Y + 0.14;
export const PIVOT_Y = 7.4;

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seedStr: string): () => number {
  let a = hashSeed(seedStr) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class WreckingRevealSimulation {
  public readonly config: WreckingRevealConfig;
  public readonly fps: number;
  public readonly artworkGrid: string[][];
  public readonly brickW: number;
  public readonly brickH: number;
  public readonly brickD = 0.28;

  public bricks: BrickInstance[] = [];
  public time = 0;
  public frame = 0;
  public done = false;

  public phase: "intro" | "swinging" | "reveal" = "intro";
  public currentSwing = 0; // 1..totalSwings
  public percentShowing = 0;
  public pivotX = 0;
  public ballX = 0;
  public ballY = 2.6;
  public ballZ = 3.2;
  public readonly ballRadius = 0.72;

  public audioEvents: AudioEvent[] = [];

  private rng: () => number;
  private readonly introSec = 2.2;
  private readonly swingDurationSec = 7.55;
  private readonly revealHoldSec = 3.8;
  private lastPianoTime = -2.0;
  private lastClatterTime = -1.0;
  private revealSoundFired = false;
  private swingImpacted: boolean[] = [];

  constructor(private readonly job: MathRaceJob) {
    if (!job.wreckingRevealConfig) {
      throw new Error(`Job ${job.jobId} missing wreckingRevealConfig`);
    }
    this.config = job.wreckingRevealConfig;
    this.fps = job.targetFps;
    this.rng = createRng(job.matchupId);
    this.artworkGrid = getArtworkGrid(
      this.config.artworkId,
      this.config.gridCols,
      this.config.gridRows
    );

    this.brickW = WALL_WIDTH / this.config.gridCols;
    this.brickH = WALL_HEIGHT / this.config.gridRows;
    this.swingImpacted = new Array(this.config.totalSwings).fill(false);

    let id = 0;
    for (let r = 0; r < this.config.gridRows; r++) {
      const stagger = r % 2 === 0 ? 0 : this.brickW * 0.25;
      for (let c = 0; c < this.config.gridCols; c++) {
        const homeX =
          -WALL_WIDTH * 0.5 + (c + 0.5) * this.brickW + stagger - this.brickW * 0.12;
        const homeY = WALL_BOTTOM_Y + (r + 0.5) * this.brickH;
        this.bricks.push({
          id: id++,
          col: c,
          row: r,
          homeX,
          homeY,
          x: homeX,
          y: homeY,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          rx: 0,
          ry: 0,
          rz: 0,
          vrx: 0,
          vry: 0,
          vrz: 0,
          state: "intact",
          shade: 0.92 + this.rng() * 0.16,
        });
      }
    }
  }

  public step(): AudioEvent[] {
    if (this.done) return [];

    const dt = 1 / this.fps;
    this.frame += 1;
    this.time = this.frame * dt;

    const frameEvents: AudioEvent[] = [];
    const totalSwingSec = this.config.totalSwings * this.swingDurationSec;
    const revealStartSec = this.introSec + totalSwingSec;

    // Gentle felt-piano ambient chord progression
    if (this.time - this.lastPianoTime >= 2.15 && this.phase !== "reveal") {
      this.lastPianoTime = this.time;
      frameEvents.push({
        time: this.time,
        type: "piano",
        side: "center",
        level: Math.max(1, Math.min(9, this.currentSwing + 1)),
        intensity: 0.48,
        pan: (this.rng() - 0.5) * 0.4,
      });
    }

    if (this.time < this.introSec) {
      this.phase = "intro";
      this.currentSwing = 0;
      this.pivotX = 0;
      const startTarget = this.getSwingTarget(0);
      const ease = Math.sin((this.time / this.introSec) * Math.PI * 0.5);
      this.pivotX = startTarget.pivotX * ease;
      this.ballX = startTarget.pivotX * ease;
      this.ballY = startTarget.hitY + 1.4;
      this.ballZ = 3.6;
    } else if (this.time < revealStartSec) {
      this.phase = "swinging";
      const elapsedSwing = this.time - this.introSec;
      const swingIdx = Math.min(
        this.config.totalSwings - 1,
        Math.floor(elapsedSwing / this.swingDurationSec)
      );
      this.currentSwing = swingIdx + 1;
      const localT = (elapsedSwing % this.swingDurationSec) / this.swingDurationSec;
      const target = this.getSwingTarget(swingIdx);

      // Smooth swing: back (+Z) -> smash through wall (Z=0) -> follow through (-Z) -> return
      const dir = swingIdx % 2 === 0 ? 1 : -1;
      const arcPhase = localT * Math.PI * 2;
      const theta = Math.cos(arcPhase) * 0.72 * dir; // max ~41 deg pendulum swing
      const ropeLen = PIVOT_Y - target.hitY;

      this.pivotX = target.pivotX;
      this.ballX = target.pivotX + Math.sin(localT * Math.PI) * target.sweepX;
      this.ballZ = Math.sin(theta) * ropeLen * 0.68;
      this.ballY = PIVOT_Y - Math.cos(theta) * ropeLen;

      // Impact detection around z crossing 0
      if (Math.abs(this.ballZ) < 1.15) {
        this.knockBricksNearBall(frameEvents, swingIdx);
      }

      // Guarantee each swing leaves clean visual progress and final swing clears 100%
      if (localT >= 0.46 && !this.swingImpacted[swingIdx]) {
        this.swingImpacted[swingIdx] = true;
        this.applySwingCollapse(swingIdx);
      }
    } else {
      this.phase = "reveal";
      this.currentSwing = this.config.totalSwings;
      // Ensure 100% cleared
      for (const b of this.bricks) {
        if (b.state === "intact") {
          this.dislodgeBrick(b, 0, -1.2);
        }
      }
      if (!this.revealSoundFired) {
        this.revealSoundFired = true;
        frameEvents.push({
          time: this.time,
          type: "reveal",
          side: "center",
          level: 9,
          intensity: 0.8,
          pan: 0,
        });
      }
      if (this.time >= revealStartSec + this.revealHoldSec) {
        this.done = true;
      }
    }

    this.stepFallingBricks(dt, frameEvents);
    this.updatePercentShowing();

    if (frameEvents.length > 0) {
      this.audioEvents.push(...frameEvents);
    }
    return frameEvents;
  }

  private getSwingTarget(swingIdx: number): {
    pivotX: number;
    hitY: number;
    sweepX: number;
    radius: number;
  } {
    const n = this.config.totalSwings;
    // Varied horizontal lanes & heights mimicking sample video #2
    const lanes = [0.0, 1.85, -2.1, 2.2, -1.0, 0.85, -0.35, 0.0];
    const heights = [2.2, 1.6, 0.6, -0.5, -1.8, -2.5, -1.4, -2.2];
    const sweeps = [0.2, 0.65, -0.65, 0.8, -0.9, 1.1, -1.1, 0.4];
    const idx = swingIdx % lanes.length;
    const isFinal = swingIdx >= n - 1;
    return {
      pivotX: isFinal ? 0 : lanes[idx],
      hitY: isFinal ? -1.4 : heights[idx],
      sweepX: sweeps[idx],
      radius: isFinal ? 2.2 : 1.38 + (swingIdx / n) * 0.45,
    };
  }

  private knockBricksNearBall(frameEvents: AudioEvent[], swingIdx: number): void {
    const target = this.getSwingTarget(swingIdx);
    let knocked = 0;

    for (const b of this.bricks) {
      if (b.state !== "intact") continue;
      const dx = b.homeX - this.ballX;
      const dy = b.homeY - this.ballY;
      const dist = Math.hypot(dx, dy);
      if (dist <= target.radius) {
        this.dislodgeBrick(b, dx * 1.4, this.ballZ >= 0 ? -1.8 : 1.8);
        knocked += 1;
      }
    }

    if (knocked > 0) {
      frameEvents.push({
        time: this.time,
        type: "crumble",
        side: "center",
        level: Math.max(1, Math.min(9, swingIdx + 2)),
        intensity: Math.min(1, 0.35 + knocked * 0.015),
        pan: Math.max(-0.7, Math.min(0.7, this.ballX / 4)),
      });
    }
  }

  private applySwingCollapse(swingIdx: number): void {
    const isFinal = swingIdx >= this.config.totalSwings - 1;
    if (isFinal) {
      for (const b of this.bricks) {
        if (b.state === "intact") {
          this.dislodgeBrick(b, (b.homeX - this.ballX) * 0.8, -1.5);
        }
      }
      return;
    }

    // Unsupported bricks above holes have a natural gravity cascade
    const cols = this.config.gridCols;
    const rows = this.config.gridRows;
    const intactAt = (r: number, c: number) => {
      if (r < 0 || c < 0 || r >= rows || c >= cols) return false;
      return this.bricks[r * cols + c].state === "intact";
    };

    for (let r = 1; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const b = this.bricks[r * cols + c];
        if (b.state !== "intact") continue;
        const hasBelow =
          intactAt(r - 1, c) || intactAt(r - 1, c - 1) || intactAt(r - 1, c + 1);
        if (!hasBelow) {
          this.dislodgeBrick(b, (this.rng() - 0.5) * 0.7, (this.rng() - 0.5) * 0.9);
        }
      }
    }
  }

  private dislodgeBrick(b: BrickInstance, pushX: number, pushZ: number): void {
    b.state = "falling";
    b.vx = pushX + (this.rng() - 0.5) * 1.4;
    b.vy = (this.rng() - 0.3) * 1.2;
    b.vz = pushZ + (this.rng() - 0.5) * 2.4;
    b.vrx = (this.rng() - 0.5) * 7;
    b.vry = (this.rng() - 0.5) * 7;
    b.vrz = (this.rng() - 0.5) * 7;
  }

  private stepFallingBricks(dt: number, frameEvents: AudioEvent[]): void {
    const gravity = -16.5;
    let clatteredThisStep = false;

    for (const b of this.bricks) {
      if (b.state !== "falling") continue;
      b.vy += gravity * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.rx += b.vrx * dt;
      b.ry += b.vry * dt;
      b.rz += b.vrz * dt;

      const restY = FLOOR_Y + this.brickH * 0.6 + (b.id % 5) * 0.035;
      if (b.y <= restY) {
        b.y = restY;
        if (Math.abs(b.vy) > 2.2) {
          b.vy = -b.vy * 0.28;
          b.vx *= 0.65;
          b.vz *= 0.65;
          b.vrx *= 0.5;
          b.vry *= 0.5;
          b.vrz *= 0.5;
          clatteredThisStep = true;
        } else {
          b.state = "settled";
          b.vx = 0;
          b.vy = 0;
          b.vz = 0;
        }
      }
    }

    if (clatteredThisStep && this.time - this.lastClatterTime >= 0.09) {
      this.lastClatterTime = this.time;
      frameEvents.push({
        time: this.time,
        type: "clatter",
        side: "center",
        level: Math.max(1, Math.min(9, this.currentSwing + 1)),
        intensity: 0.45,
        pan: (this.rng() - 0.5) * 0.9,
      });
    }
  }

  private updatePercentShowing(): void {
    let cleared = 0;
    for (const b of this.bricks) {
      if (b.state !== "intact") cleared += 1;
    }
    this.percentShowing = Math.min(
      100,
      Math.round((cleared / Math.max(1, this.bricks.length)) * 100)
    );
  }

  public get standingBricks(): number {
    let intact = 0;
    for (const b of this.bricks) {
      if (b.state === "intact") intact += 1;
    }
    return intact;
  }

  public get totalBricks(): number {
    return this.bricks.length;
  }
}
