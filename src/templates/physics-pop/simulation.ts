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

  constructor(private readonly job: MathRaceJob) {
    if (!job.physicsPopConfig) {
      throw new Error(`Job ${job.jobId} missing physicsPopConfig`);
    }
    this.config = job.physicsPopConfig;
    this.fps = job.targetFps;
    this.rng = createRng(job.matchupId);

    this.initVariantGeometry();
    this.balls.push({
      x: 0.0,
      y: -0.42,
      vx: 0.45,
      vy: 0.05,
      r: 0.025,
      color: this.config.ballPalette[0],
    });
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
    const substeps = 2;
    const subDt = dt / substeps;

    for (let s = 0; s < substeps; s++) {
      this.stepMechanics(subDt, frameEvents);
      this.stepBalls(subDt, frameEvents);
      this.resolveBallCollisions();
      this.stepEffects(subDt);
    }

    // Climax shatter check (smoothly paced to happen around 54s..60s -> ~57..63s total)
    if (!this.shattered) {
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

  private stepBalls(dt: number, frameEvents: AudioEvent[]): void {
    const gravity = 2.45;
    const outerLimit =
      this.config.variant === "shrinking-polygon"
        ? 0.89 * this.polygonScale
        : 0.885;

    for (const b of this.balls) {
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
  }
}
