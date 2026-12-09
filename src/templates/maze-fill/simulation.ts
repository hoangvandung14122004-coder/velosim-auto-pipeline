import type { MathRaceJob, MazeFillConfig } from "../../planner/schemas.js";
import type { AudioEvent } from "../math-race-3d/simulation.js";

export const DIR_N = 1;
export const DIR_E = 2;
export const DIR_S = 4;
export const DIR_W = 8;

export type CupId = "A" | "B" | "C";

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

export class MazeFillSimulation {
  public readonly config: MazeFillConfig;
  public readonly fps: number;
  public readonly cols: number;
  public readonly rows: number;
  public readonly centerCol: number;
  public readonly activeMask: boolean[];
  public readonly passages: number[];
  public readonly fillLevels: number[];
  public readonly exitCols: { A: number; B: number; C: number } | null;

  public time = 0;
  public frame = 0;
  public done = false;
  public tankLevel = 1.0;
  public percentFilled = 0;
  public cupFill: Record<CupId, number> = { A: 0, B: 0, C: 0 };
  public winningCup: CupId | null = null;
  public audioEvents: AudioEvent[] = [];

  public readonly introSec = 1.8;
  private readonly fillDurationSec: number;
  private readonly outroHoldSec = 3.2;

  private readonly cellStartNorm: number[];
  private readonly cellEndNorm: number[];
  private readonly exitNorms: Record<CupId, number> | null = null;
  private readonly cupFillWindow: number = 0.08;
  private readonly activeIndices: number[] = [];

  private lastWaterTime = -1;
  private lastPianoTime = -2;
  private revealSoundFired = false;
  private rng: () => number;

  constructor(private readonly job: MathRaceJob) {
    if (!job.mazeFillConfig) {
      throw new Error(`Job ${job.jobId} missing mazeFillConfig`);
    }
    this.config = job.mazeFillConfig;
    this.fps = job.targetFps;
    this.cols = this.config.cols;
    this.rows = this.config.rows;
    this.centerCol = Math.floor(this.cols / 2);
    this.rng = createRng(`${job.matchupId}::${this.config.mazeSeed}`);

    const total = this.cols * this.rows;
    this.activeMask = new Array(total).fill(false);
    this.passages = new Array(total).fill(0);
    this.fillLevels = new Array(total).fill(0);
    this.cellStartNorm = new Array(total).fill(1);
    this.cellEndNorm = new Array(total).fill(1);

    this.buildShapeMask();
    this.carveSpanningMaze();

    if (this.config.mode === "abc-cups") {
      this.exitCols = {
        A: Math.max(1, Math.floor(this.cols * 0.18)),
        B: this.centerCol,
        C: Math.min(this.cols - 2, Math.floor(this.cols * 0.82)),
      };
    } else {
      this.exitCols = null;
    }

    // Calibrate fill duration cleanly to 52..58s so total video averages ~60s (57..63s)
    this.fillDurationSec = 52.0 + (Math.abs(this.config.mazeSeed) % 7);

    const exitResult = this.precomputeFloodTimeline();
    if (this.exitCols && exitResult) {
      this.exitNorms = exitResult;
      const earliest = Math.min(exitResult.A, exitResult.B, exitResult.C);
      this.cupFillWindow = Math.max(0.025, Math.min(0.09, 0.98 - earliest));
    }
  }

  private idx(r: number, c: number): number {
    return r * this.cols + c;
  }

  private buildShapeMask(): void {
    const halfCols = Math.floor(this.cols / 2);

    for (let r = 0; r < this.rows; r++) {
      let halfSpan = halfCols;

      if (this.config.mode === "hourglass-fill") {
        const ny = (r / Math.max(1, this.rows - 1)) * 2 - 1; // -1..+1
        const ratio = 0.24 + 0.76 * Math.pow(Math.abs(ny), 1.45);
        halfSpan = Math.max(2, Math.round(ratio * halfCols));
      } else if (this.config.mode === "oval-fill") {
        const ry = (r - (this.rows - 1) * 0.5) / (this.rows * 0.5);
        const underSqrt = Math.max(0, 1 - ry * ry * 0.94);
        halfSpan = Math.max(1, Math.round(Math.sqrt(underSqrt) * halfCols));
      }

      for (let c = 0; c < this.cols; c++) {
        if (Math.abs(c - this.centerCol) <= halfSpan) {
          const id = this.idx(r, c);
          this.activeMask[id] = true;
          this.activeIndices.push(id);
        }
      }
    }
  }

  private carveSpanningMaze(): void {
    const total = this.cols * this.rows;
    const visited = new Array(total).fill(false);
    const startId = this.idx(0, this.centerCol);
    visited[startId] = true;
    const stack: number[] = [startId];

    const dirs = [
      { dr: -1, dc: 0, bit: DIR_N, opp: DIR_S },
      { dr: 0, dc: 1, bit: DIR_E, opp: DIR_W },
      { dr: 1, dc: 0, bit: DIR_S, opp: DIR_N },
      { dr: 0, dc: -1, bit: DIR_W, opp: DIR_E },
    ];

    while (stack.length > 0) {
      const curr = stack[stack.length - 1];
      const r = Math.floor(curr / this.cols);
      const c = curr % this.cols;

      const candidates: Array<{ next: number; bit: number; opp: number }> = [];
      for (const d of dirs) {
        const nr = r + d.dr;
        const nc = c + d.dc;
        if (nr < 0 || nr >= this.rows || nc < 0 || nc >= this.cols) continue;
        const nid = this.idx(nr, nc);
        if (!this.activeMask[nid] || visited[nid]) continue;
        candidates.push({ next: nid, bit: d.bit, opp: d.opp });
      }

      if (candidates.length === 0) {
        stack.pop();
        continue;
      }

      const pick = candidates[Math.floor(this.rng() * candidates.length)];
      this.passages[curr] |= pick.bit;
      this.passages[pick.next] |= pick.opp;
      visited[pick.next] = true;
      stack.push(pick.next);
    }
  }

  private precomputeFloodTimeline(): Record<CupId, number> | null {
    const total = this.cols * this.rows;
    const simFill = new Array(total).fill(0);
    const startRaw = new Array(total).fill(-1);
    const endRaw = new Array(total).fill(-1);
    const startId = this.idx(0, this.centerCol);

    startRaw[startId] = 0;
    const activeCount = this.activeIndices.length;

    const dirs = [
      { dr: 1, dc: 0, bit: DIR_S, threshold: 0.22, rate: 4.8 }, // down: fast gravity flow
      { dr: 0, dc: 1, bit: DIR_E, threshold: 0.55, rate: 2.3 }, // right: medium
      { dr: 0, dc: -1, bit: DIR_W, threshold: 0.55, rate: 2.3 }, // left: medium
      { dr: -1, dc: 0, bit: DIR_N, threshold: 0.96, rate: 1.5 }, // up: U-bend must pool first
    ];

    const dt = 0.02;
    let simTime = 0;
    let filledCount = 0;
    const maxSteps = 20000;

    for (let step = 0; step < maxSteps; step++) {
      simTime += dt;
      // Top tank inflow
      if (simFill[startId] < 1) {
        simFill[startId] = Math.min(1, simFill[startId] + dt * 5.2);
        if (simFill[startId] >= 1 && endRaw[startId] < 0) {
          endRaw[startId] = simTime;
          filledCount += 1;
        }
      }

      // Propagate across passages
      const delta = new Array(total).fill(0);
      for (let i = 0; i < this.activeIndices.length; i++) {
        const u = this.activeIndices[i];
        const uf = simFill[u];
        if (uf <= 0.01) continue;

        const r = Math.floor(u / this.cols);
        const c = u % this.cols;
        const pMask = this.passages[u];

        for (const d of dirs) {
          if ((pMask & d.bit) === 0) continue;
          if (uf < d.threshold) continue;
          const v = this.idx(r + d.dr, c + d.dc);
          if (simFill[v] >= 1) continue;
          if (startRaw[v] < 0) {
            startRaw[v] = simTime;
          }
          delta[v] += dt * d.rate * (0.45 + 0.55 * uf);
        }
      }

      for (let i = 0; i < this.activeIndices.length; i++) {
        const u = this.activeIndices[i];
        if (delta[u] > 0 && simFill[u] < 1) {
          simFill[u] = Math.min(1, simFill[u] + delta[u]);
          if (simFill[u] >= 1 && endRaw[u] < 0) {
            endRaw[u] = simTime;
            filledCount += 1;
          }
        }
      }

      if (filledCount >= activeCount) {
        break;
      }
    }

    const totalRawTime = Math.max(0.1, simTime);
    for (const u of this.activeIndices) {
      const s = startRaw[u] >= 0 ? startRaw[u] / totalRawTime : 0.95;
      const e = endRaw[u] >= 0 ? endRaw[u] / totalRawTime : 1.0;
      this.cellStartNorm[u] = Math.min(0.985, Math.max(0, s));
      this.cellEndNorm[u] = Math.min(1.0, Math.max(this.cellStartNorm[u] + 0.012, e));
    }

    if (!this.exitCols) return null;

    const bottomRow = this.rows - 1;
    const normAt = (col: number) => {
      const id = this.idx(bottomRow, col);
      return (this.cellStartNorm[id] + this.cellEndNorm[id]) * 0.5;
    };
    return {
      A: normAt(this.exitCols.A),
      B: normAt(this.exitCols.B),
      C: normAt(this.exitCols.C),
    };
  }

  public step(): AudioEvent[] {
    if (this.done) return [];

    const dt = 1 / this.fps;
    this.frame += 1;
    this.time = this.frame * dt;

    const frameEvents: AudioEvent[] = [];
    const fillEndSec = this.introSec + this.fillDurationSec;

    // Gentle felt-piano ambient notes
    if (this.time - this.lastPianoTime >= 2.8 && this.time < fillEndSec) {
      this.lastPianoTime = this.time;
      frameEvents.push({
        time: this.time,
        type: "piano",
        side: "center",
        level: Math.max(1, Math.min(9, 1 + Math.floor((this.percentFilled / 100) * 7))),
        intensity: 0.42,
        pan: (this.rng() - 0.5) * 0.35,
      });
    }

    if (this.time < this.introSec) {
      this.tankLevel = 1.0;
      this.percentFilled = 0;
    } else if (this.time < fillEndSec) {
      const p = Math.min(1, (this.time - this.introSec) / this.fillDurationSec);
      this.tankLevel = Math.max(0, 1 - p);

      let sumFill = 0;
      let newCellTicks = 0;
      for (const u of this.activeIndices) {
        const prev = this.fillLevels[u];
        const s = this.cellStartNorm[u];
        const e = this.cellEndNorm[u];
        const next = Math.max(0, Math.min(1, (p - s) / Math.max(0.01, e - s)));
        this.fillLevels[u] = next;
        sumFill += next;
        if (prev < 0.25 && next >= 0.25) {
          newCellTicks += 1;
        }
      }
      this.percentFilled = Math.min(
        100,
        Math.round((sumFill / Math.max(1, this.activeIndices.length)) * 100)
      );

      if (this.exitNorms) {
        const cups: CupId[] = ["A", "B", "C"];
        for (const cup of cups) {
          const val = Math.max(
            0,
            Math.min(1, (p - this.exitNorms[cup]) / this.cupFillWindow)
          );
          this.cupFill[cup] = val;
          if (val >= 1 && this.winningCup === null) {
            this.winningCup = cup;
          }
        }
      }

      if (newCellTicks > 0 && this.time - this.lastWaterTime >= 0.14) {
        this.lastWaterTime = this.time;
        frameEvents.push({
          time: this.time,
          type: "water",
          side: "center",
          level: Math.max(1, Math.min(9, 1 + Math.floor((this.percentFilled / 100) * 8))),
          intensity: Math.min(0.85, 0.28 + newCellTicks * 0.08),
          pan: (this.rng() - 0.5) * 0.65,
        });
      }
    } else {
      this.tankLevel = 0;
      for (const u of this.activeIndices) {
        this.fillLevels[u] = 1;
      }
      this.percentFilled = 100;

      if (this.exitNorms) {
        const cups: CupId[] = ["A", "B", "C"];
        let fastestCup: CupId = "A";
        let fastestVal = this.exitNorms.A;
        for (const cup of cups) {
          if (this.exitNorms[cup] < fastestVal) {
            fastestVal = this.exitNorms[cup];
            fastestCup = cup;
          }
          this.cupFill[cup] = Math.max(this.cupFill[cup], 1);
        }
        if (this.winningCup === null) {
          this.winningCup = fastestCup;
        }
      }

      if (!this.revealSoundFired) {
        this.revealSoundFired = true;
        frameEvents.push({
          time: this.time,
          type: "reveal",
          side: "center",
          level: 8,
          intensity: 0.72,
          pan: 0,
        });
      }

      if (this.time >= fillEndSec + this.outroHoldSec) {
        this.done = true;
      }
    }

    if (frameEvents.length > 0) {
      this.audioEvents.push(...frameEvents);
    }
    return frameEvents;
  }
}
