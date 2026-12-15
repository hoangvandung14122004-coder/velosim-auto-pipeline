import type { MathRaceJob, PhysicsPopConfig } from "../../planner/schemas.js";
import type { AudioEvent } from "../math-race-3d/simulation.js";

export interface PopBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
}

export interface PopRingFx {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
  color: string;
}

export interface PopSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export interface ClawTrail {
  x: number;
  y: number;
  px: number;
  py: number;
  color: string;
  alpha: number;
}

export interface PendulumBlock {
  id: number;
  x: number;
  y: number;
  size: number;
  angle: number;
  color: string;
  appearTime: number;
  hitTime: number;
  broken: boolean;
  breakAnim: number;
}

export interface PendulumFlake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  color: string;
  settled: boolean;
  alpha: number;
}

export interface PendulumTrailPt {
  x: number;
  y: number;
  alpha: number;
}

export interface GearShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  innerR: number;
  outerR: number;
  arcSpan: number;
  teeth: number;
  color: string;
}

export interface InnerEscapeRing {
  radius: number;
  angle: number;
  speed: number;
  gapAngle: number;
  gapWidth: number;
  intact: boolean;
  color: string;
}

export interface GearBody {
  x: number;
  y: number;
  r: number;
  angle: number;
  teeth: number;
}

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

export class PhysicsPopSimulation {
  public readonly config: PhysicsPopConfig;
  public readonly fps: number;
  public time = 0;
  public frame = 0;
  public done = false;

  public readonly outerRadius = 1.0;
  public outerAngle = 0;
  public innerGears: GearBody[] = [];
  public escapeRings: InnerEscapeRing[] = [];
  public polygonAngle = 0;
  public polygonScale = 1.0;
  public pistonY = -0.78;

  public balls: PopBall[] = [];
  public popRings: PopRingFx[] = [];
  public sparks: PopSpark[] = [];
  public shards: GearShard[] = [];
  public clawTrails: ClawTrail[] = [];

  public clawTotalGrabs = 12;
  public clawGrabsCompleted = 0;
  public clawLogicalBalls = 1;
  public clawLastGrabDelta = 0;
  public clawRodY = -0.78;
  public clawOpenAngle = 0.82;
  public clawPhase: "descend" | "clamp" | "lift" | "release" = "descend";
  public clawCycleProgress = 0;

  public pendulumPivot = { x: 0, y: -0.18 };
  public pendulumJoint = { x: 0, y: 0 };
  public pendulumTip = { x: 0, y: 0 };
  public pendulumTrail: PendulumTrailPt[] = [];
  public pendulumBlocks: PendulumBlock[] = [];
  public pendulumFlakes: PendulumFlake[] = [];
  public pendulumPile: number[] = [];
  public pendulumBlocksBroken = 0;
  public pendulumTotalBlocks = 84;
  public pendulumRound = 1;

  public stress = 0;
  public shattered = false;
  public shatterTime: number | null = null;
  public totalPoppedCount = 1;
  public audioEvents: AudioEvent[] = [];

  private rng: () => number;
  private nextSpawnAt = 0.85;
  private lastAudioPopTime = -1;
  private lastGearTickTime = -1;
  private orbitPhase = 0;
  private spatialBuckets = new Map<number, number[]>();
  private clawCycleDuration = 3.29;
  private clawCycleElapsed = 0;
  private clawClampAudioPlayed = false;
  private clawReleaseTriggered = false;

  private pendTheta1 = 2.45;
  private pendTheta2 = -2.25;
  private pendOmega1 = 0.8;
  private pendOmega2 = -1.2;
  private pendInitState = { t1: 2.45, t2: -2.25, w1: 0.8, w2: -1.2 };
  private pendL1 = 0.48;
  private pendL2 = 0.48;
  private pendGravity = 9.81;
  private pendBaseEnergy = 0;
  private pendNextBlockIdx = 0;

  constructor(private readonly job: MathRaceJob) {
    if (!job.physicsPopConfig) {
      throw new Error(`Job ${job.jobId} missing physicsPopConfig`);
    }
    this.config = job.physicsPopConfig;
    this.fps = job.targetFps;
    this.rng = createRng(job.matchupId);

    this.initVariantGeometry();
    if (this.config.variant === "double-pendulum") {
      // Double pendulum tracks blocks & flakes without bouncing balls
    } else if (this.config.variant === "claw-grabber") {
      this.balls.push({
        x: 0.0,
        y: 0.38,
        vx: 0.16,
        vy: -0.05,
        r: 0.068,
        color: this.config.ballPalette[0],
      });
    } else {
      this.balls.push({
        x: 0.0,
        y: -0.42,
        vx: 0.45,
        vy: 0.05,
        r: 0.025,
        color: this.config.ballPalette[0],
      });
    }
  }

  private initVariantGeometry(): void {
    const { variant, innerTeeth, ringCount, ballPalette } = this.config;
    if (variant === "planetary-gear") {
      this.innerGears = [
        {
          x: 0,
          y: 0.61,
          r: 0.29,
          angle: 0,
          teeth: innerTeeth,
        },
      ];
    } else if (variant === "pendulum-mixer") {
      this.innerGears = [
        {
          x: -0.34,
          y: 0.0,
          r: 0.22,
          angle: 0,
          teeth: innerTeeth,
        },
        {
          x: 0.34,
          y: 0.0,
          r: 0.22,
          angle: Math.PI / innerTeeth,
          teeth: innerTeeth,
        },
      ];
    } else if (variant === "twin-gear-crusher") {
      this.innerGears = [
        {
          x: -0.30,
          y: 0.28,
          r: 0.28,
          angle: 0,
          teeth: innerTeeth,
        },
        {
          x: 0.30,
          y: 0.28,
          r: 0.28,
          angle: Math.PI / innerTeeth,
          teeth: innerTeeth,
        },
      ];
    } else if (variant === "hydraulic-press") {
      this.innerGears = [];
      this.pistonY = -0.78;
    } else if (variant === "claw-grabber") {
      this.innerGears = [];
      this.clawTotalGrabs = this.config.totalGrabs ?? 12;
      this.clawCycleDuration = 43.0 / this.clawTotalGrabs;
      this.clawCycleElapsed = 0;
      this.clawRodY = -0.78;
      this.clawOpenAngle = 0.82;
      this.clawPhase = "descend";
      this.clawLogicalBalls = 1;
      this.clawGrabsCompleted = 0;
      this.clawLastGrabDelta = 0;
    } else if (variant === "double-pendulum") {
      this.innerGears = [];
      this.initDoublePendulum();
    } else if (variant === "escape-rings") {
      this.escapeRings = [];
      for (let i = 0; i < ringCount; i++) {
        const frac = (i + 1) / (ringCount + 1);
        this.escapeRings.push({
          radius: 0.28 + frac * 0.56,
          angle: i * 1.1,
          speed: (i % 2 === 0 ? 1 : -1) * (0.95 + i * 0.18),
          gapAngle: 0,
          gapWidth: 0.56,
          intact: true,
          color: ballPalette[i % ballPalette.length],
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
    if (this.config.variant === "double-pendulum") {
      this.stepDoublePendulum(dt, frameEvents);
      if (this.shattered && this.shatterTime !== null && this.time - this.shatterTime >= 3.2) {
        this.done = true;
      }
      if (frameEvents.length > 0) {
        this.audioEvents.push(...frameEvents);
      }
      return frameEvents;
    }

    const substeps = 2;
    const subDt = dt / substeps;

    for (let s = 0; s < substeps; s++) {
      this.stepMechanics(subDt, frameEvents);
      this.stepBalls(subDt, frameEvents);
      this.resolveBallCollisions();
      this.stepEffects(subDt);
    }

    // Climax shatter check (smoothly paced to happen around 54s..60s -> ~57..63s total)
    if (this.config.variant === "claw-grabber") {
      if (this.shattered && this.shatterTime !== null && this.time - this.shatterTime >= 3.6) {
        this.done = true;
      }
    } else if (!this.shattered) {
      const ratio = this.balls.length / this.config.breakThreshold;
      const timeStress = Math.max(0, (this.time - 32) / 28);
      this.stress = Math.min(1, Math.max(ratio * 0.92, timeStress * 0.85));

      if (this.balls.length >= this.config.breakThreshold || this.time >= 62.0) {
        this.triggerShatter(frameEvents);
      }
    } else if (this.shatterTime !== null && this.time - this.shatterTime >= 3.2) {
      this.done = true;
    }

    if (frameEvents.length > 0) {
      this.audioEvents.push(...frameEvents);
    }
    return frameEvents;
  }

  private stepMechanics(dt: number, frameEvents: AudioEvent[]): void {
    if (this.shattered) return;

    const { variant } = this.config;
    if (variant === "claw-grabber") {
      this.stepClawGrabberMechanics(dt, frameEvents);
      return;
    }

    this.outerAngle += dt * 0.52;
    this.orbitPhase += dt * 1.15;

    if (variant === "planetary-gear" && this.innerGears.length === 1) {
      const orbitR = 0.61;
      const g = this.innerGears[0];
      g.x = Math.cos(this.orbitPhase - Math.PI / 2) * orbitR;
      g.y = Math.sin(this.orbitPhase - Math.PI / 2) * orbitR;
      g.angle -= dt * 2.4;
    } else if (variant === "pendulum-mixer" && this.innerGears.length === 2) {
      const g0 = this.innerGears[0];
      const g1 = this.innerGears[1];
      g0.x = Math.cos(this.orbitPhase) * 0.38;
      g0.y = Math.sin(this.orbitPhase) * 0.38;
      g0.angle += dt * 2.6;
      g1.x = Math.cos(this.orbitPhase + Math.PI) * 0.38;
      g1.y = Math.sin(this.orbitPhase + Math.PI) * 0.38;
      g1.angle -= dt * 2.6;
    } else if (variant === "twin-gear-crusher" && this.innerGears.length === 2) {
      this.innerGears[0].angle += dt * 3.1;
      this.innerGears[1].angle -= dt * 3.1;
    } else if (variant === "hydraulic-press") {
      this.pistonY = -0.78 + this.stress * 0.94;
    } else if (variant === "escape-rings") {
      for (const ring of this.escapeRings) {
        if (ring.intact) {
          ring.angle += ring.speed * dt;
        }
      }
    } else if (variant === "shrinking-polygon") {
      this.polygonAngle += dt * 0.72;
      this.polygonScale = Math.max(0.74, 1.0 - this.stress * 0.22);
    }

    // Periodic gentle mechanical gear click
    if (this.time - this.lastGearTickTime >= 0.34) {
      this.lastGearTickTime = this.time;
      frameEvents.push({
        time: this.time,
        type: "gear",
        side: "center",
        level: Math.max(1, Math.min(9, Math.ceil(this.stress * 9))),
        intensity: 0.25 + this.stress * 0.35,
        pan: 0,
      });
    }

    // Exponential ball growth wave calibrated to reach breakThreshold in ~54-59s (~60s total)
    if (this.time >= this.nextSpawnAt && this.balls.length < this.config.maxVisualBalls) {
      const progress = this.balls.length / this.config.breakThreshold;
      const interval = Math.max(0.24, 1.24 - progress * 0.9);
      this.nextSpawnAt = this.time + interval;

      const batchSize =
        this.balls.length < 16
          ? 2
          : this.balls.length < 80
            ? Math.max(2, Math.round(this.balls.length * 0.12))
            : Math.min(36, Math.max(5, Math.round(this.balls.length * 0.072)));

      this.spawnWave(batchSize, frameEvents);
    }
  }

  private spawnWave(count: number, frameEvents: AudioEvent[]): void {
    const palette = this.config.ballPalette;
    const radius = this.balls.length > 350 ? 0.017 : this.balls.length > 120 ? 0.02 : 0.023;
    let added = 0;

    for (let i = 0; i < count && this.balls.length < this.config.maxVisualBalls; i++) {
      const src = this.balls[Math.floor(this.rng() * this.balls.length)];
      const angle = this.rng() * Math.PI * 2;
      const offset = 0.018;
      let nx = src.x + Math.cos(angle) * offset;
      let ny = src.y + Math.sin(angle) * offset;

      const dist = Math.hypot(nx, ny);
      if (dist > 0.72) {
        nx *= 0.72 / dist;
        ny *= 0.72 / dist;
      }

      const color = palette[(this.totalPoppedCount + i) % palette.length];
      this.balls.push({
        x: nx,
        y: ny,
        vx: Math.cos(angle) * (0.45 + this.rng() * 0.45),
        vy: Math.sin(angle) * (0.45 + this.rng() * 0.45) - 0.22,
        r: radius,
        color,
      });
      this.totalPoppedCount += 1;
      added += 1;

      if (this.popRings.length < 48 && i % 3 === 0) {
        this.popRings.push({
          x: nx,
          y: ny,
          r: radius * 0.9,
          maxR: 0.065 + this.rng() * 0.04,
          alpha: 0.9,
          color,
        });
      }
    }

    if (added > 0 && this.time - this.lastAudioPopTime >= 0.045) {
      this.lastAudioPopTime = this.time;
      const lvl = Math.max(1, Math.min(9, Math.ceil((this.balls.length / this.config.breakThreshold) * 9)));
      frameEvents.push({
        time: this.time,
        type: "pop",
        side: "center",
        level: lvl,
        intensity: Math.min(1, 0.35 + added * 0.025),
        pan: Math.max(-0.8, Math.min(0.8, (this.rng() - 0.5) * 1.4)),
      });
    }
  }

  private stepClawGrabberMechanics(dt: number, frameEvents: AudioEvent[]): void {
    this.clawCycleElapsed += dt;
    const p = Math.min(1, this.clawCycleElapsed / this.clawCycleDuration);
    this.clawCycleProgress = p;

    const easeInOut = (t: number) =>
      t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

    if (p < 0.32) {
      this.clawPhase = "descend";
      const k = easeInOut(p / 0.32);
      this.clawRodY = -0.78 + k * (0.24 - -0.78);
      this.clawOpenAngle = 0.82;
    } else if (p < 0.56) {
      this.clawPhase = "clamp";
      const k = easeInOut((p - 0.32) / 0.24);
      this.clawRodY = 0.24;
      this.clawOpenAngle = 0.82 - k * (0.82 - 0.16);
      if (!this.clawClampAudioPlayed) {
        this.clawClampAudioPlayed = true;
        frameEvents.push({
          time: this.time,
          type: "gear",
          side: "center",
          level: Math.max(1, Math.min(9, Math.ceil(((this.clawGrabsCompleted + 1) / this.clawTotalGrabs) * 9))),
          intensity: 0.48,
          pan: 0,
        });
      }
    } else if (p < 0.76) {
      this.clawPhase = "lift";
      const k = easeInOut((p - 0.56) / 0.2);
      this.clawRodY = 0.24 - k * (0.24 - -0.08);
      this.clawOpenAngle = 0.16;
    } else {
      this.clawPhase = "release";
      const k = easeInOut((p - 0.76) / 0.24);
      this.clawOpenAngle = 0.16 + Math.min(1, k * 2.2) * (0.86 - 0.16);
      this.clawRodY = -0.08 - k * (0.78 - 0.08);

      if (!this.clawReleaseTriggered) {
        this.clawReleaseTriggered = true;
        this.triggerClawGrabRelease(frameEvents);
      }
    }

    // Gently pull balls inside claw pocket during clamp & lift
    if (this.clawPhase === "clamp" || this.clawPhase === "lift") {
      const pocketX = 0;
      const pocketY = this.clawRodY + 0.24;
      for (const b of this.balls) {
        const dx = pocketX - b.x;
        const dy = pocketY - b.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.42 && d > 1e-4) {
          const pull = this.clawPhase === "clamp" ? 3.2 : 5.4;
          b.vx += (dx / d) * pull * dt;
          b.vy += (dy / d) * pull * dt;
        }
      }
    }

    if (this.clawCycleElapsed >= this.clawCycleDuration && !this.shattered) {
      this.clawCycleElapsed = 0;
      this.clawClampAudioPlayed = false;
      this.clawReleaseTriggered = false;
    }
  }

  private triggerClawGrabRelease(frameEvents: AudioEvent[]): void {
    this.clawGrabsCompleted += 1;
    const grabIdx = this.clawGrabsCompleted;
    this.stress = Math.min(1, grabIdx / this.clawTotalGrabs);

    const factor =
      1.05 +
      Math.max(0, this.config.multiplyFactor - 2) * 0.35 +
      this.rng() * 0.18;
    const growth = Math.max(2, Math.round(this.clawLogicalBalls * factor));
    this.clawLastGrabDelta = growth;
    this.clawLogicalBalls += growth;

    const palette = this.config.ballPalette;
    const genColor = palette[grabIdx % palette.length];
    const progress = grabIdx / this.clawTotalGrabs;
    const targetVisualCount = Math.min(
      this.config.maxVisualBalls,
      Math.round(Math.pow(progress, 2.2) * this.config.maxVisualBalls) + grabIdx * 3
    );
    const toSpawn = Math.max(
      2,
      Math.min(140, targetVisualCount - this.balls.length)
    );
    const radius = Math.max(0.017, 0.058 - progress * 0.041);
    const originX = 0;
    const originY = this.clawRodY + 0.22;

    for (let i = 0; i < toSpawn && this.balls.length < this.config.maxVisualBalls; i++) {
      const ang = this.rng() * Math.PI * 2;
      const spd = 0.85 + this.rng() * (1.2 + progress * 0.9);
      const nx = Math.max(-0.78, Math.min(0.78, originX + Math.cos(ang) * 0.05));
      const ny = Math.max(-0.9, Math.min(0.65, originY + Math.sin(ang) * 0.05));
      this.balls.push({
        x: nx,
        y: ny,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.25,
        r: radius,
        color: genColor,
      });
      this.totalPoppedCount += 1;
    }

    // Crisp white spark burst + expanding pop rings
    const sparkCount = Math.min(36, 10 + grabIdx * 2);
    for (let s = 0; s < sparkCount && this.sparks.length < 220; s++) {
      const sa = this.rng() * Math.PI * 2;
      const spd = 1.0 + this.rng() * 1.9;
      this.sparks.push({
        x: originX,
        y: originY,
        vx: Math.cos(sa) * spd,
        vy: Math.sin(sa) * spd - 0.2,
        life: 0.9,
        color: "#ffffff",
      });
    }
    if (this.popRings.length < 48) {
      this.popRings.push({
        x: originX,
        y: originY,
        r: 0.06,
        maxR: 0.26 + progress * 0.2,
        alpha: 0.95,
        color: genColor,
      });
    }

    const lvl = Math.max(1, Math.min(9, Math.ceil(progress * 9)));
    frameEvents.push({
      time: this.time,
      type: grabIdx % 3 === 0 ? "break" : "pop",
      side: "center",
      level: lvl,
      intensity: Math.min(1, 0.45 + progress * 0.55),
      pan: 0,
    });

    if (grabIdx >= this.clawTotalGrabs) {
      this.triggerClawClimax(frameEvents);
    }
  }

  private triggerClawClimax(frameEvents: AudioEvent[]): void {
    this.shattered = true;
    this.shatterTime = this.time;
    this.stress = 1;

    frameEvents.push({
      time: this.time,
      type: "shatter",
      side: "center",
      level: 9,
      intensity: 1,
      pan: 0,
    });

    for (const b of this.balls) {
      const ang = Math.atan2(b.y - 0.1, b.x) + (this.rng() - 0.5) * 0.45;
      const spd = 1.5 + this.rng() * 2.1;
      b.vx = Math.cos(ang) * spd;
      b.vy = Math.sin(ang) * spd - 0.55;
    }

    for (let s = 0; s < 140; s++) {
      const ang = this.rng() * Math.PI * 2;
      const spd = 1.1 + this.rng() * 2.6;
      this.sparks.push({
        x: (this.rng() - 0.5) * 0.35,
        y: 0.12 + (this.rng() - 0.5) * 0.25,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.2,
        life: 1.0,
        color: s % 3 === 0 ? "#ffffff" : this.config.accentHex,
      });
    }
  }

  private stepBalls(dt: number, frameEvents: AudioEvent[]): void {
    const gravity = 2.45;
    const outerLimit =
      this.config.variant === "shrinking-polygon"
        ? 0.89 * this.polygonScale
        : 0.885;

    for (const b of this.balls) {
      const prevX = b.x;
      const prevY = b.y;
      b.vy += gravity * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // Damping / speed cap for stability
      const speed = Math.hypot(b.vx, b.vy);
      if (speed > 2.8) {
        const s = 2.8 / speed;
        b.vx *= s;
        b.vy *= s;
      }

      if (this.config.variant === "claw-grabber") {
        this.collideBallInClawChamber(b);
        if (speed > 0.65 && this.clawTrails.length < 240 && this.rng() < 0.35) {
          this.clawTrails.push({
            x: b.x,
            y: b.y,
            px: prevX,
            py: prevY,
            color: b.color,
            alpha: 0.72,
          });
        }
        continue;
      }

      if (!this.shattered) {
        // 1. Outer chamber boundary
        const dist = Math.hypot(b.x, b.y) || 1e-6;
        const maxDist = outerLimit - b.r;
        if (dist > maxDist) {
          const nx = b.x / dist;
          const ny = b.y / dist;
          b.x = nx * maxDist;
          b.y = ny * maxDist;
          const dot = b.vx * nx + b.vy * ny;
          if (dot > 0) {
            b.vx -= 1.84 * dot * nx;
            b.vy -= 1.84 * dot * ny;
            // Tangential spin boost from rotating outer ring
            b.vx += -ny * 0.22;
            b.vy += nx * 0.22;
          }
        }

        // 2. Inner gear collisions (planetary-gear & pendulum-mixer)
        for (const gear of this.innerGears) {
          const dx = b.x - gear.x;
          const dy = b.y - gear.y;
          const d = Math.hypot(dx, dy) || 1e-6;
          const minDist = gear.r + b.r;
          if (d < minDist) {
            const nx = dx / d;
            const ny = dy / d;
            b.x = gear.x + nx * minDist;
            b.y = gear.y + ny * minDist;
            const dot = b.vx * nx + b.vy * ny;
            if (dot < 0) {
              b.vx -= 1.9 * dot * nx;
              b.vy -= 1.9 * dot * ny;
            }
            // Gear tooth scoop impulse
            b.vx += -ny * 0.35 + (this.rng() - 0.5) * 0.15;
            b.vy += nx * 0.35 - 0.15;

            if (this.config.variant === "twin-gear-crusher") {
              // Pull balls gently toward the center crushing throat & emit crisp white sparks
              b.vx += -b.x * 0.25;
              if (this.sparks.length < 180 && this.rng() < 0.25) {
                const sa = this.rng() * Math.PI * 2;
                this.sparks.push({
                  x: b.x,
                  y: b.y,
                  vx: Math.cos(sa) * (0.9 + this.rng() * 1.4),
                  vy: Math.sin(sa) * (0.9 + this.rng() * 1.4),
                  life: 0.75,
                  color: "#ffffff",
                });
              }
            }
          }
        }

        // 2b. Hydraulic toothed piston collision
        if (this.config.variant === "hydraulic-press" && b.y < this.pistonY + b.r) {
          b.y = this.pistonY + b.r;
          if (b.vy < 0) {
            b.vy = Math.abs(b.vy) * 0.65 + 0.35;
          } else {
            b.vy += 0.35;
          }
          b.vx += (this.rng() - 0.5) * 0.22;
          if (this.stress > 0.35 && this.sparks.length < 180 && this.rng() < 0.18) {
            const sa = this.rng() * Math.PI;
            this.sparks.push({
              x: b.x,
              y: this.pistonY,
              vx: Math.cos(sa) * (0.7 + this.rng() * 1.1),
              vy: Math.abs(Math.sin(sa)) * 1.1,
              life: 0.65,
              color: "#ffffff",
            });
          }
        }

        // 3. Escape rings progressive breach
        if (this.config.variant === "escape-rings") {
          for (const ring of this.escapeRings) {
            if (!ring.intact) continue;
            const d = Math.hypot(b.x, b.y) || 1e-6;
            if (Math.abs(d - ring.radius) < b.r + 0.015) {
              const ang = Math.atan2(b.y, b.x);
              const rel = Math.atan2(
                Math.sin(ang - ring.angle),
                Math.cos(ang - ring.angle)
              );
              if (Math.abs(rel) < ring.gapWidth * 0.5) {
                ring.intact = false;
                frameEvents.push({
                  time: this.time,
                  type: "break",
                  side: "center",
                  level: 6,
                  intensity: 0.75,
                  pan: Math.max(-0.7, Math.min(0.7, b.x)),
                });
                for (let k = 0; k < 10 && this.sparks.length < 180; k++) {
                  const sa = this.rng() * Math.PI * 2;
                  this.sparks.push({
                    x: b.x,
                    y: b.y,
                    vx: Math.cos(sa) * (0.9 + this.rng() * 1.1),
                    vy: Math.sin(sa) * (0.9 + this.rng() * 1.1),
                    life: 1.0,
                    color: ring.color,
                  });
                }
              } else {
                const nx = b.x / d;
                const ny = b.y / d;
                const sign = d < ring.radius ? -1 : 1;
                b.x = nx * (ring.radius + sign * (b.r + 0.016));
                b.y = ny * (ring.radius + sign * (b.r + 0.016));
                const dot = b.vx * nx + b.vy * ny;
                b.vx -= 1.82 * dot * nx;
                b.vy -= 1.82 * dot * ny;
              }
            }
          }
        }
      }
    }
  }

  private collideBallInClawChamber(b: PopBall): void {
    const leftWall = -0.84;
    const rightWall = 0.84;
    const topWall = -0.96;
    const bottomWall = 0.86;
    const rest = 0.82;

    if (b.x - b.r < leftWall) {
      b.x = leftWall + b.r;
      if (b.vx < 0) b.vx = -b.vx * rest;
    } else if (b.x + b.r > rightWall) {
      b.x = rightWall - b.r;
      if (b.vx > 0) b.vx = -b.vx * rest;
    }

    if (b.y - b.r < topWall) {
      b.y = topWall + b.r;
      if (b.vy < 0) b.vy = -b.vy * rest;
    } else if (b.y + b.r > bottomWall) {
      b.y = bottomWall - b.r;
      if (b.vy > 0) b.vy = -b.vy * rest;
    }

    // Angled bottom funnel segments: left (-0.84, 0.50)->(-0.28, 0.86) and right (0.84, 0.50)->(0.28, 0.86)
    const segments: Array<[number, number, number, number]> = [
      [-0.84, 0.5, -0.28, 0.86],
      [0.84, 0.5, 0.28, 0.86],
    ];
    for (const [x1, y1, x2, y2] of segments) {
      const sx = x2 - x1;
      const sy = y2 - y1;
      const lenSq = sx * sx + sy * sy;
      const t = Math.max(0, Math.min(1, ((b.x - x1) * sx + (b.y - y1) * sy) / lenSq));
      const cx = x1 + t * sx;
      const cy = y1 + t * sy;
      const dx = b.x - cx;
      const dy = b.y - cy;
      const dist = Math.hypot(dx, dy) || 1e-6;
      const minD = b.r + 0.015;
      if (dist < minD) {
        const nx = dx / dist;
        const ny = dy / dist;
        b.x = cx + nx * minD;
        b.y = cy + ny * minD;
        const dot = b.vx * nx + b.vy * ny;
        if (dot < 0) {
          b.vx -= (1 + rest) * dot * nx;
          b.vy -= (1 + rest) * dot * ny;
        }
      }
    }

    // Central rectangular bumper: x in [-0.28, 0.28], y in [0.74, 0.86]
    const bxMin = -0.28;
    const bxMax = 0.28;
    const byMin = 0.74;
    const byMax = 0.86;
    const closestX = Math.max(bxMin, Math.min(bxMax, b.x));
    const closestY = Math.max(byMin, Math.min(byMax, b.y));
    const dx = b.x - closestX;
    const dy = b.y - closestY;
    const d = Math.hypot(dx, dy);
    if (d < b.r) {
      let nx = 0;
      let ny = -1;
      if (d > 1e-5) {
        nx = dx / d;
        ny = dy / d;
      }
      b.x = closestX + nx * b.r;
      b.y = closestY + ny * b.r;
      const dot = b.vx * nx + b.vy * ny;
      if (dot < 0) {
        b.vx -= 1.88 * dot * nx;
        b.vy -= 1.88 * dot * ny;
      }
    }
  }

  private resolveBallCollisions(): void {
    const n = this.balls.length;
    if (n < 2) return;

    const cellSize = 0.05;
    this.spatialBuckets.clear();

    for (let i = 0; i < n; i++) {
      const b = this.balls[i];
      const gx = Math.floor((b.x + 1.5) / cellSize);
      const gy = Math.floor((b.y + 1.5) / cellSize);
      const key = (gx + 100) * 1000 + (gy + 100);
      let bucket = this.spatialBuckets.get(key);
      if (!bucket) {
        bucket = [];
        this.spatialBuckets.set(key, bucket);
      }
      bucket.push(i);
    }

    for (let i = 0; i < n; i++) {
      const a = this.balls[i];
      const gx = Math.floor((a.x + 1.5) / cellSize);
      const gy = Math.floor((a.y + 1.5) / cellSize);

      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const key = (gx + ox + 100) * 1000 + (gy + oy + 100);
          const bucket = this.spatialBuckets.get(key);
          if (!bucket) continue;

          for (let k = 0; k < bucket.length; k++) {
            const j = bucket[k];
            if (j <= i) continue;
            const b = this.balls[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const minDist = a.r + b.r;
            const distSq = dx * dx + dy * dy;
            if (distSq > 0 && distSq < minDist * minDist) {
              const dist = Math.sqrt(distSq);
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = (minDist - dist) * 0.5;
              a.x -= nx * overlap;
              a.y -= ny * overlap;
              b.x += nx * overlap;
              b.y += ny * overlap;

              const rvx = b.vx - a.vx;
              const rvy = b.vy - a.vy;
              const velAlongNormal = rvx * nx + rvy * ny;
              if (velAlongNormal < 0) {
                const imp = -0.82 * velAlongNormal;
                a.vx -= imp * nx;
                a.vy -= imp * ny;
                b.vx += imp * nx;
                b.vy += imp * ny;
              }
            }
          }
        }
      }
    }
  }

  private triggerShatter(frameEvents: AudioEvent[]): void {
    this.shattered = true;
    this.shatterTime = this.time;
    this.stress = 1;

    frameEvents.push({
      time: this.time,
      type: "shatter",
      side: "center",
      level: 9,
      intensity: 1,
      pan: 0,
    });

    // Blast all balls outward dramatically
    for (const b of this.balls) {
      const ang = Math.atan2(b.y, b.x) + (this.rng() - 0.5) * 0.5;
      const spd = 1.6 + this.rng() * 2.2;
      b.vx = Math.cos(ang) * spd;
      b.vy = Math.sin(ang) * spd - 0.4;
    }

    // Break outer ring / gear into flying metallic shards
    const shardCount = 12;
    const span = (Math.PI * 2) / shardCount;
    for (let i = 0; i < shardCount; i++) {
      const ang = i * span + this.outerAngle;
      const spd = 0.9 + this.rng() * 1.1;
      this.shards.push({
        x: Math.cos(ang) * 0.92,
        y: Math.sin(ang) * 0.92,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.35,
        angle: ang,
        vAngle: (this.rng() - 0.5) * 6.5,
        innerR: 0.87,
        outerR: 1.02,
        arcSpan: span * 0.82,
        teeth: Math.max(2, Math.round(this.config.outerTeeth / shardCount)),
        color: this.config.metalColorHex,
      });
    }

    for (let s = 0; s < 140; s++) {
      const ang = this.rng() * Math.PI * 2;
      const spd = 1.2 + this.rng() * 2.8;
      this.sparks.push({
        x: Math.cos(ang) * 0.85,
        y: Math.sin(ang) * 0.85,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 1.0,
        color: s % 2 === 0 ? "#ef4444" : "#fb923c",
      });
    }
  }

  private stepEffects(dt: number): void {
    for (let i = this.popRings.length - 1; i >= 0; i--) {
      const ring = this.popRings[i];
      ring.r += dt * 0.35;
      ring.alpha -= dt * 2.6;
      if (ring.alpha <= 0 || ring.r >= ring.maxR) {
        this.popRings.splice(i, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 1.6 * dt;
      sp.life -= dt * 1.1;
      if (sp.life <= 0) {
        this.sparks.splice(i, 1);
      }
    }

    for (const sh of this.shards) {
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.vy += 1.8 * dt;
      sh.angle += sh.vAngle * dt;
    }

    for (let i = this.clawTrails.length - 1; i >= 0; i--) {
      const tr = this.clawTrails[i];
      tr.alpha -= dt * 3.8;
      if (tr.alpha <= 0) {
        this.clawTrails.splice(i, 1);
      }
    }
  }

  private computePendulumEnergy(t1: number, t2: number, w1: number, w2: number): number {
    const l1 = this.pendL1;
    const l2 = this.pendL2;
    const g = this.pendGravity;
    const v1Sq = (l1 * w1) ** 2;
    const v2Sq = v1Sq + (l2 * w2) ** 2 + 2 * l1 * l2 * w1 * w2 * Math.cos(t1 - t2);
    const ke = 0.5 * v1Sq + 0.5 * v2Sq;
    const y1 = -l1 * Math.cos(t1);
    const y2 = y1 - l2 * Math.cos(t2);
    const pe = g * (y1 + y2);
    return ke + pe;
  }

  private pendulumDerivs(
    t1: number,
    t2: number,
    w1: number,
    w2: number
  ): [number, number, number, number] {
    const m1 = 1.0;
    const m2 = 1.0;
    const l1 = this.pendL1;
    const l2 = this.pendL2;
    const g = this.pendGravity;
    const delta = t1 - t2;
    const sinD = Math.sin(delta);
    const cosD = Math.cos(delta);
    const denomBase = 2 * m1 + m2 - m2 * Math.cos(2 * delta);

    const num1 =
      -g * (2 * m1 + m2) * Math.sin(t1) -
      m2 * g * Math.sin(t1 - 2 * t2) -
      2 * sinD * m2 * (w2 * w2 * l2 + w1 * w1 * l1 * cosD);
    const a1 = num1 / (l1 * denomBase);

    const num2 =
      2 *
      sinD *
      (w1 * w1 * l1 * (m1 + m2) +
        g * (m1 + m2) * Math.cos(t1) +
        w2 * w2 * l2 * m2 * cosD);
    const a2 = num2 / (l2 * denomBase);

    return [w1, w2, a1, a2];
  }

  private integratePendulumStep(dt: number): void {
    const substeps = 3;
    const h = dt / substeps;
    for (let s = 0; s < substeps; s++) {
      const t1 = this.pendTheta1;
      const t2 = this.pendTheta2;
      const w1 = this.pendOmega1;
      const w2 = this.pendOmega2;

      const k1 = this.pendulumDerivs(t1, t2, w1, w2);
      const k2 = this.pendulumDerivs(
        t1 + 0.5 * h * k1[0],
        t2 + 0.5 * h * k1[1],
        w1 + 0.5 * h * k1[2],
        w2 + 0.5 * h * k1[3]
      );
      const k3 = this.pendulumDerivs(
        t1 + 0.5 * h * k2[0],
        t2 + 0.5 * h * k2[1],
        w1 + 0.5 * h * k2[2],
        w2 + 0.5 * h * k2[3]
      );
      const k4 = this.pendulumDerivs(
        t1 + h * k3[0],
        t2 + h * k3[1],
        w1 + h * k3[2],
        w2 + h * k3[3]
      );

      this.pendTheta1 += (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
      this.pendTheta2 += (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
      this.pendOmega1 += (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
      this.pendOmega2 += (h / 6) * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3]);

      // Mild energy stabilization so chaotic swinging stays energetic and NaN-free
      const curE = this.computePendulumEnergy(
        this.pendTheta1,
        this.pendTheta2,
        this.pendOmega1,
        this.pendOmega2
      );
      const diff = this.pendBaseEnergy - curE;
      if (Math.abs(diff) > 0.05) {
        const keNow =
          0.5 * (this.pendL1 * this.pendOmega1) ** 2 +
          0.5 * (this.pendL2 * this.pendOmega2) ** 2;
        if (keNow > 0.15) {
          const factor = Math.max(0.96, Math.min(1.04, 1 + diff * 0.04));
          this.pendOmega1 *= factor;
          this.pendOmega2 *= factor;
        }
      }

      this.pendOmega1 = Math.max(-16, Math.min(16, this.pendOmega1));
      this.pendOmega2 = Math.max(-18, Math.min(18, this.pendOmega2));
    }

    this.updatePendulumJoints();
  }

  private updatePendulumJoints(): void {
    const jx = this.pendulumPivot.x + this.pendL1 * Math.sin(this.pendTheta1);
    const jy = this.pendulumPivot.y + this.pendL1 * Math.cos(this.pendTheta1);
    const tx = jx + this.pendL2 * Math.sin(this.pendTheta2);
    const ty = jy + this.pendL2 * Math.cos(this.pendTheta2);
    this.pendulumJoint = { x: jx, y: jy };
    this.pendulumTip = { x: tx, y: ty };
  }

  private initDoublePendulum(): void {
    this.pendulumTotalBlocks = this.config.totalBlocks ?? 84;
    this.pendulumBlocksBroken = 0;
    this.pendulumRound = 1;
    this.pendulumBlocks = [];
    this.pendulumFlakes = [];
    this.pendulumTrail = [];
    this.pendulumPile = new Array(64).fill(0);
    this.pendNextBlockIdx = 0;

    const t1 = 2.38 + (this.rng() - 0.5) * 0.34;
    const t2 = -2.18 + (this.rng() - 0.5) * 0.42;
    const w1 = (this.rng() > 0.5 ? 1 : -1) * (0.85 + this.rng() * 0.35);
    const w2 = -1.15 + (this.rng() - 0.5) * 0.4;
    this.pendInitState = { t1, t2, w1, w2 };
    this.pendTheta1 = t1;
    this.pendTheta2 = t2;
    this.pendOmega1 = w1;
    this.pendOmega2 = w2;
    this.pendBaseEnergy = this.computePendulumEnergy(t1, t2, w1, w2);
    this.updatePendulumJoints();

    // Pre-compute deterministic trajectory samples so every target block sits directly on the chaotic path
    const dt = 1 / this.fps;
    const totalSimTime = 44.6;
    const totalFrames = Math.ceil(totalSimTime * this.fps);
    const trajectory: Array<{ time: number; x: number; y: number }> = [];
    for (let f = 1; f <= totalFrames; f++) {
      this.integratePendulumStep(dt);
      trajectory.push({
        time: f * dt,
        x: this.pendulumTip.x,
        y: this.pendulumTip.y,
      });
    }

    const total = this.pendulumTotalBlocks;
    const palette = this.config.ballPalette;
    const tStart = 0.65;
    const tEnd = 44.2;

    for (let k = 0; k < total; k++) {
      const u = k / Math.max(1, total - 1);
      const uPaced =
        u < 0.5
          ? u * 1.04
          : 0.52 + Math.pow((u - 0.5) / 0.5, 0.92) * 0.48;
      const targetT = tStart + uPaced * (tEnd - tStart);
      const centerIdx = Math.max(
        0,
        Math.min(trajectory.length - 1, Math.round(targetT * this.fps) - 1)
      );

      // Search a tiny window around targetT to avoid overlap with immediate neighbors & keep inside visible playfield
      let chosenIdx = centerIdx;
      let bestScore = -1e9;
      const windowFrames = Math.max(1, Math.round(0.18 * this.fps));
      for (
        let idx = Math.max(0, centerIdx - windowFrames);
        idx <= Math.min(trajectory.length - 1, centerIdx + windowFrames);
        idx++
      ) {
        const pt = trajectory[idx];
        const distPivot = Math.hypot(
          pt.x - this.pendulumPivot.x,
          pt.y - this.pendulumPivot.y
        );
        const insideBounds =
          Math.abs(pt.x) <= 0.88 && pt.y >= -0.96 && pt.y <= 0.78;
        let minNeighborDist = 1.0;
        for (let prev = Math.max(0, k - 4); prev < k; prev++) {
          const pb = this.pendulumBlocks[prev];
          minNeighborDist = Math.min(
            minNeighborDist,
            Math.hypot(pt.x - pb.x, pt.y - pb.y)
          );
        }
        const timePenalty = Math.abs(idx - centerIdx) * 0.04;
        const score =
          (insideBounds ? 10 : -10) +
          Math.min(0.45, distPivot) * 2 +
          Math.min(0.22, minNeighborDist) * 18 -
          timePenalty;
        if (score > bestScore) {
          bestScore = score;
          chosenIdx = idx;
        }
      }

      // Ensure monotonic hitTime ordering
      const minAllowedIdx =
        k > 0
          ? Math.min(
              trajectory.length - 1,
              Math.round(this.pendulumBlocks[k - 1].hitTime * this.fps) + 1
            )
          : 0;
      if (chosenIdx < minAllowedIdx) {
        chosenIdx = minAllowedIdx;
      }

      const sample = trajectory[chosenIdx];
      const color = palette[Math.floor((k / total) * palette.length * 2) % palette.length];
      this.pendulumBlocks.push({
        id: k,
        x: sample.x,
        y: sample.y,
        size: 0.056,
        angle: (k * 0.41) % (Math.PI * 2),
        color,
        appearTime: k < 14 ? 0 : Math.max(0, sample.time - 5.2),
        hitTime: sample.time,
        broken: false,
        breakAnim: 0,
      });
    }

    // Reset pendulum to exact initial state for live step()
    this.pendTheta1 = this.pendInitState.t1;
    this.pendTheta2 = this.pendInitState.t2;
    this.pendOmega1 = this.pendInitState.w1;
    this.pendOmega2 = this.pendInitState.w2;
    this.updatePendulumJoints();
  }

  private stepDoublePendulum(dt: number, frameEvents: AudioEvent[]): void {
    this.integratePendulumStep(dt);

    this.pendulumTrail.push({
      x: this.pendulumTip.x,
      y: this.pendulumTip.y,
      alpha: 1,
    });
    if (this.pendulumTrail.length > 32) {
      this.pendulumTrail.shift();
    }
    for (let i = 0; i < this.pendulumTrail.length; i++) {
      this.pendulumTrail[i].alpha = (i + 1) / this.pendulumTrail.length;
    }

    // Trigger block hits deterministically at their sampled hitTime
    const melodyPattern = [1, 3, 5, 6, 5, 4, 2, 3, 5, 7, 8, 6, 5, 4, 3, 2];
    while (this.pendNextBlockIdx < this.pendulumBlocks.length) {
      const blk = this.pendulumBlocks[this.pendNextBlockIdx];
      if (this.time + 1e-6 < blk.hitTime) break;

      blk.broken = true;
      blk.breakAnim = 1;
      this.pendNextBlockIdx += 1;
      this.pendulumBlocksBroken += 1;
      this.pendulumRound =
        this.pendulumBlocksBroken >= Math.ceil(this.pendulumTotalBlocks * 0.5) ? 2 : 1;
      this.stress = Math.min(1, this.pendulumBlocksBroken / this.pendulumTotalBlocks);

      this.popRings.push({
        x: blk.x,
        y: blk.y,
        r: blk.size * 0.7,
        maxR: 0.24,
        alpha: 0.95,
        color: blk.color,
      });

      for (let f = 0; f < 14; f++) {
        const ang = (f / 14) * Math.PI * 2 + this.rng() * 0.4;
        const spd = 0.22 + this.rng() * 0.55;
        this.pendulumFlakes.push({
          x: blk.x + Math.cos(ang) * 0.02,
          y: blk.y + Math.sin(ang) * 0.02,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 0.12,
          size: 0.015 + this.rng() * 0.014,
          rot: this.rng() * Math.PI * 2,
          vRot: (this.rng() - 0.5) * 6.0,
          color: f % 3 === 0 ? "#ffffff" : blk.color,
          settled: false,
          alpha: 0.95,
        });
      }

      const noteLevel =
        melodyPattern[(this.pendulumBlocksBroken - 1) % melodyPattern.length];
      frameEvents.push({
        time: this.time,
        type: "piano",
        side: "center",
        level: Math.max(1, Math.min(9, noteLevel + (this.pendulumRound === 2 ? 1 : 0))),
        intensity: 0.58 + this.stress * 0.34,
        pan: Math.max(-0.85, Math.min(0.85, blk.x)),
      });

      if (this.pendulumBlocksBroken >= this.pendulumTotalBlocks && !this.shattered) {
        this.shattered = true;
        this.shatterTime = this.time;
        frameEvents.push({
          time: this.time,
          type: "shatter",
          side: "center",
          level: 9,
          intensity: 1.0,
          pan: 0,
        });
        frameEvents.push({
          time: this.time + 0.06,
          type: "win",
          side: "center",
          level: 9,
          intensity: 1.0,
          pan: 0,
        });
        for (let r = 0; r < 3; r++) {
          this.popRings.push({
            x: blk.x,
            y: blk.y,
            r: 0.06 + r * 0.08,
            maxR: 0.65 + r * 0.2,
            alpha: 1.0,
            color: this.config.accentHex,
          });
        }
        for (let f = 0; f < 40; f++) {
          const ang = this.rng() * Math.PI * 2;
          const spd = 0.4 + this.rng() * 1.1;
          this.pendulumFlakes.push({
            x: blk.x,
            y: blk.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 0.3,
            size: 0.018 + this.rng() * 0.016,
            rot: this.rng() * Math.PI * 2,
            vRot: (this.rng() - 0.5) * 8.0,
            color: this.config.ballPalette[f % this.config.ballPalette.length],
            settled: false,
            alpha: 1.0,
          });
        }
      }
    }

    // Drift falling flakes downward and accumulate into bottom pile
    const pileCols = this.pendulumPile.length;
    const baseBottomY = 1.62;
    for (let i = this.pendulumFlakes.length - 1; i >= 0; i--) {
      const fl = this.pendulumFlakes[i];
      fl.vx *= 1 - 1.4 * dt;
      fl.vx += Math.sin(this.time * 4.5 + i) * 0.16 * dt;
      fl.vy = Math.min(0.95, fl.vy + 1.05 * dt);
      fl.x += fl.vx * dt;
      fl.y += fl.vy * dt;
      fl.rot += fl.vRot * dt;

      if (fl.x < -1.04) {
        fl.x = -1.04;
        fl.vx = Math.abs(fl.vx) * 0.5;
      } else if (fl.x > 1.04) {
        fl.x = 1.04;
        fl.vx = -Math.abs(fl.vx) * 0.5;
      }

      const colF = ((fl.x + 1.05) / 2.1) * (pileCols - 1);
      const col = Math.max(0, Math.min(pileCols - 1, Math.round(colF)));
      const surfaceY = baseBottomY - this.pendulumPile[col];
      if (fl.y >= surfaceY) {
        // Deposit ember/snow mass smoothly across neighboring columns
        for (let dc = -2; dc <= 2; dc++) {
          const ci = col + dc;
          if (ci >= 0 && ci < pileCols) {
            const weight = dc === 0 ? 0.0046 : Math.abs(dc) === 1 ? 0.0028 : 0.0012;
            this.pendulumPile[ci] = Math.min(0.62, this.pendulumPile[ci] + weight);
          }
        }
        this.pendulumFlakes.splice(i, 1);
      }
    }

    this.stepEffects(dt);
  }
}
