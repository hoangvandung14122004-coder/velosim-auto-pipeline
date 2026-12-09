import { evaluateExpr } from "../../planner/mathMatchups.js";
import type { MathRaceJob, MatchupSide } from "../../planner/schemas.js";

export type SideId = "left" | "right";

export interface SimBall {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
}

export interface ShatterShard {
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
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  side: SideId;
  life: number;
}

export interface Shockwave {
  x: number;
  y: number;
  z: number;
  side: SideId;
  age: number;
  maxAge: number;
  maxRadius: number;
}

export interface AudioEvent {
  time: number;
  type:
    | "hit"
    | "break"
    | "powerup"
    | "win"
    | "pop"
    | "gear"
    | "shatter"
    | "piano"
    | "crumble"
    | "clatter"
    | "reveal"
    | "water";
  side: SideId | "center";
  level: number;
  intensity: number;
  pan: number;
}

export interface PlateState {
  index: number;
  y: number;
  maxHp: number;
  hp: number;
  broken: boolean;
  flash: number;
}

export interface ShaftState {
  side: SideId;
  centerX: number;
  level: number; // 1..9, or 10 when finished
  finished: boolean;
  finishTime: number | null;
  totalBalls: number;
  powerPerBall: number;
  balls: SimBall[];
  plates: PlateState[];
  lastAudioHitTime: number;
  hitCountThisLevel: number;
}

export const SHAFT_HALF_WIDTH = 1.28;
export const SHAFT_HALF_DEPTH = 1.15;
export const LEFT_SHAFT_X = -2.0;
export const RIGHT_SHAFT_X = 2.0;
export const PLATE_Y_START = -0.6;
export const PLATE_Y_STEP = 2.15;
export const PLATE_HALF_THICKNESS = 0.08;
export const FINISH_FLOOR_Y = PLATE_Y_START - 9 * PLATE_Y_STEP + 0.2;
export const MAX_VISUAL_BALLS = 420;

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function formatCompactNumber(val: number): string {
  const rounded = Math.max(0, Math.round(val));
  return rounded.toLocaleString("en-US");
}

export class MathRaceSimulation {
  public readonly job: MathRaceJob;
  public readonly dt: number;
  public time = 0;
  public frame = 0;
  public left: ShaftState;
  public right: ShaftState;
  public shards: ShatterShard[] = [];
  public shockwaves: Shockwave[] = [];
  public audioEvents: AudioEvent[] = [];
  public winner: SideId | null = null;
  public winTime: number | null = null;
  public cameraY = -6.0;
  public done = false;

  private rng: () => number;
  private postWinHoldSec = 3.2;
  private leftSide: MatchupSide;
  private rightSide: MatchupSide;
  private plateHPs: number[];

  constructor(job: MathRaceJob) {
    if (!job.left || !job.right || !job.plateHPs) {
      throw new Error(`Job ${job.jobId} missing math-race-3d left/right/plateHPs`);
    }
    this.job = job;
    this.leftSide = job.left;
    this.rightSide = job.right;
    this.plateHPs = job.plateHPs;
    this.dt = 1 / job.targetFps;
    this.rng = createRng(hashString(job.jobId + "::" + job.matchupId));

    this.left = this.createShaft("left", LEFT_SHAFT_X, this.leftSide);
    this.right = this.createShaft("right", RIGHT_SHAFT_X, this.rightSide);
    this.cameraY = this.computeTargetCameraY();
  }

  private createShaft(
    side: SideId,
    centerX: number,
    config: MatchupSide
  ): ShaftState {
    const plates: PlateState[] = this.plateHPs.map((hp, index) => ({
      index,
      y: PLATE_Y_START - index * PLATE_Y_STEP,
      maxHp: hp,
      hp,
      broken: false,
      flash: 0,
    }));

    const totalBalls = evaluateExpr(config.ballsExpr, 1);
    const powerPerBall = evaluateExpr(config.powerExpr, 1);
    const shaft: ShaftState = {
      side,
      centerX,
      level: 1,
      finished: false,
      finishTime: null,
      totalBalls,
      powerPerBall,
      balls: [],
      plates,
      lastAudioHitTime: -1,
      hitCountThisLevel: 0,
    };

    this.syncVisualBalls(shaft, true);
    return shaft;
  }

  private getBallRadius(totalBalls: number): number {
    if (totalBalls === 1) return 0.24;
    if (totalBalls <= 10) return 0.16;
    if (totalBalls <= 100) return 0.115;
    if (totalBalls <= 1000) return 0.085;
    return 0.068;
  }

  private syncVisualBalls(shaft: ShaftState, initial = false): void {
    const targetVisual = Math.min(MAX_VISUAL_BALLS, Math.max(1, shaft.totalBalls));
    const radius = this.getBallRadius(shaft.totalBalls);
    const currentFloorY =
      shaft.level <= 9
        ? shaft.plates[shaft.level - 1].y + PLATE_HALF_THICKNESS
        : FINISH_FLOOR_Y;

    for (const b of shaft.balls) {
      b.radius = radius;
    }

    if (shaft.balls.length < targetVisual) {
      const toAdd = targetVisual - shaft.balls.length;
      const baseY = initial ? currentFloorY + 1.15 : currentFloorY + 1.45;
      for (let i = 0; i < toAdd; i++) {
        const spreadX = (this.rng() - 0.5) * (SHAFT_HALF_WIDTH * 1.45);
        const spreadZ = (this.rng() - 0.5) * (SHAFT_HALF_DEPTH * 1.35);
        const jitterY = initial ? (this.rng() - 0.5) * 0.35 : this.rng() * 0.55;
        const vx =
          shaft.totalBalls === 1
            ? 0
            : (this.rng() - 0.5) * 2.4;
        const vz =
          shaft.totalBalls === 1
            ? 0
            : (this.rng() - 0.5) * 2.0;
        const vy = initial ? -0.4 - this.rng() * 0.8 : -0.6 - this.rng() * 1.4;

        shaft.balls.push({
          x: shaft.centerX + (shaft.totalBalls === 1 ? 0 : spreadX),
          y: baseY + jitterY,
          z: shaft.totalBalls === 1 ? 0 : spreadZ,
          vx,
          vy,
          vz,
          radius,
        });
      }
    } else if (shaft.balls.length > targetVisual) {
      shaft.balls.length = targetVisual;
    }
  }

  public step(): AudioEvent[] {
    if (this.done) return [];

    const frameEvents: AudioEvent[] = [];
    const substeps = 2;
    const subDt = this.dt / substeps;

    for (let s = 0; s < substeps; s++) {
      this.time += subDt;
      this.stepShaft(this.left, this.leftSide, subDt, frameEvents);
      this.stepShaft(this.right, this.rightSide, subDt, frameEvents);
      this.stepShards(subDt);
      this.stepShockwaves(subDt);
    }

    // Smooth camera tracking following the active frontrunner
    const targetCamY = this.computeTargetCameraY();
    this.cameraY += (targetCamY - this.cameraY) * Math.min(1, this.dt * 3.8);

    this.frame += 1;

    if (this.winTime !== null && this.time - this.winTime >= this.postWinHoldSec) {
      this.done = true;
    }

    this.audioEvents.push(...frameEvents);
    return frameEvents;
  }

  private computeTargetCameraY(): number {
    const activeYLeft =
      this.left.level <= 9 ? this.left.plates[this.left.level - 1].y : FINISH_FLOOR_Y;
    const activeYRight =
      this.right.level <= 9 ? this.right.plates[this.right.level - 1].y : FINISH_FLOOR_Y;
    const leadY = Math.min(activeYLeft, activeYRight);
    // Keep overview centered smoothly between upper plates and lead plate
    const desired = Math.max(-12.2, Math.min(-6.8, leadY + 2.8));
    return desired;
  }

  private stepShaft(
    shaft: ShaftState,
    config: MatchupSide,
    dt: number,
    frameEvents: AudioEvent[]
  ): void {
    const gravity = -26.0;
    const activePlate = shaft.level <= 9 ? shaft.plates[shaft.level - 1] : null;
    const floorY = activePlate
      ? activePlate.y + PLATE_HALF_THICKNESS
      : FINISH_FLOOR_Y;

    for (const plate of shaft.plates) {
      if (plate.flash > 0) {
        plate.flash = Math.max(0, plate.flash - dt * 5.5);
      }
    }

    const visualCount = Math.max(1, shaft.balls.length);
    const damagePerBallHit = (shaft.totalBalls / visualCount) * shaft.powerPerBall;
    const pan = shaft.side === "left" ? -0.45 : 0.45;
    let bouncedThisSubstep = false;
    let plateJustBroke = false;

    for (const ball of shaft.balls) {
      ball.vy += gravity * dt;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.z += ball.vz * dt;

      // Wall collisions
      const minX = shaft.centerX - SHAFT_HALF_WIDTH + ball.radius;
      const maxX = shaft.centerX + SHAFT_HALF_WIDTH - ball.radius;
      if (ball.x < minX) {
        ball.x = minX;
        ball.vx = Math.abs(ball.vx) * 0.9;
      } else if (ball.x > maxX) {
        ball.x = maxX;
        ball.vx = -Math.abs(ball.vx) * 0.9;
      }

      const minZ = -SHAFT_HALF_DEPTH + ball.radius;
      const maxZ = SHAFT_HALF_DEPTH - ball.radius;
      if (ball.z < minZ) {
        ball.z = minZ;
        ball.vz = Math.abs(ball.vz) * 0.9;
      } else if (ball.z > maxZ) {
        ball.z = maxZ;
        ball.vz = -Math.abs(ball.vz) * 0.9;
      }

      // Floor / plate collision
      const targetBallY = floorY + ball.radius;
      if (ball.y <= targetBallY) {
        ball.y = targetBallY;
        if (ball.vy < -0.4) {
          // Consistent energetic bounce (~1.3m height)
          const bounceSpeed = 6.5 + (this.rng() - 0.5) * 0.9;
          ball.vy = Math.max(5.6, Math.min(8.2, Math.abs(ball.vy) * 0.88, bounceSpeed));
          if (shaft.totalBalls > 1) {
            ball.vx += (this.rng() - 0.5) * 1.1;
            ball.vz += (this.rng() - 0.5) * 1.0;
          }

          if (activePlate && !activePlate.broken) {
            bouncedThisSubstep = true;
            activePlate.hp = Math.max(0, activePlate.hp - damagePerBallHit);
            activePlate.flash = 1.0;

            if (activePlate.hp <= 0 && !activePlate.broken) {
              activePlate.broken = true;
              plateJustBroke = true;
            }
          }
        } else {
          ball.vy = 0;
        }
      }
    }

    if (bouncedThisSubstep && !plateJustBroke) {
      if (this.time - shaft.lastAudioHitTime >= 0.045) {
        shaft.lastAudioHitTime = this.time;
        shaft.hitCountThisLevel += 1;
        const intensity = Math.min(1, 0.35 + (shaft.level / 9) * 0.55);
        frameEvents.push({
          time: this.time,
          type: "hit",
          side: shaft.side,
          level: shaft.level,
          intensity,
          pan,
        });

        if (shaft.totalBalls === 1 && shaft.powerPerBall >= 12) {
          this.shockwaves.push({
            x: shaft.centerX,
            y: floorY + 0.05,
            z: 0,
            side: shaft.side,
            age: 0,
            maxAge: 0.38,
            maxRadius: 1.45,
          });
        }
      }
    }

    if (plateJustBroke && activePlate) {
      this.spawnShatterShards(shaft.centerX, activePlate.y, shaft.side);
      this.shockwaves.push({
        x: shaft.centerX,
        y: activePlate.y,
        z: 0,
        side: shaft.side,
        age: 0,
        maxAge: 0.48,
        maxRadius: 1.85,
      });

      frameEvents.push({
        time: this.time,
        type: "break",
        side: shaft.side,
        level: shaft.level,
        intensity: Math.min(1, 0.55 + shaft.level * 0.05),
        pan,
      });

      // Advance level
      shaft.level += 1;
      shaft.hitCountThisLevel = 0;
      shaft.lastAudioHitTime = this.time;

      if (shaft.level <= 9) {
        shaft.totalBalls = evaluateExpr(config.ballsExpr, shaft.level);
        shaft.powerPerBall = evaluateExpr(config.powerExpr, shaft.level);
        this.syncVisualBalls(shaft, false);
      } else if (!shaft.finished) {
        shaft.finished = true;
        shaft.finishTime = this.time;
        if (this.winner === null) {
          this.winner = shaft.side;
          this.winTime = this.time;
          frameEvents.push({
            time: this.time,
            type: "win",
            side: shaft.side,
            level: 9,
            intensity: 1.0,
            pan: 0,
          });
        }
      }
    }
  }

  private spawnShatterShards(centerX: number, plateY: number, side: SideId): void {
    const count = 16;
    for (let i = 0; i < count; i++) {
      const ox = (this.rng() - 0.5) * SHAFT_HALF_WIDTH * 1.7;
      const oz = (this.rng() - 0.5) * SHAFT_HALF_DEPTH * 1.6;
      this.shards.push({
        x: centerX + ox,
        y: plateY,
        z: oz,
        vx: ox * 1.4 + (this.rng() - 0.5) * 2.2,
        vy: -0.6 - this.rng() * 2.5,
        vz: oz * 1.4 + (this.rng() - 0.5) * 2.2,
        rx: this.rng() * Math.PI,
        ry: this.rng() * Math.PI,
        rz: this.rng() * Math.PI,
        vrx: (this.rng() - 0.5) * 10,
        vry: (this.rng() - 0.5) * 10,
        vrz: (this.rng() - 0.5) * 10,
        scaleX: 0.16 + this.rng() * 0.28,
        scaleY: 0.05 + this.rng() * 0.06,
        scaleZ: 0.16 + this.rng() * 0.28,
        side,
        life: 1.0,
      });
    }
  }

  private stepShards(dt: number): void {
    const g = -18.0;
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.vy += g * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.rx += s.vrx * dt;
      s.ry += s.vry * dt;
      s.rz += s.vrz * dt;
      s.life -= dt * 1.2;
      if (s.life <= 0 || s.y < FINISH_FLOOR_Y - 2) {
        this.shards.splice(i, 1);
      }
    }
  }

  private stepShockwaves(dt: number): void {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      if (sw.age >= sw.maxAge) {
        this.shockwaves.splice(i, 1);
      }
    }
  }
}
