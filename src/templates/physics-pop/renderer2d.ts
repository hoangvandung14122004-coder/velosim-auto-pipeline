import type { MathRaceJob } from "../../planner/schemas.js";
import type { AudioEvent } from "../math-race-3d/simulation.js";
import { PhysicsPopSimulation } from "./simulation.js";

export class PhysicsPopSceneController {
  private ctx!: CanvasRenderingContext2D;
  private canvas!: HTMLCanvasElement;
  private sim!: PhysicsPopSimulation;
  private job!: MathRaceJob;
  private readonly dpr = 1.5;

  public init(job: MathRaceJob): void {
    this.job = job;
    this.sim = new PhysicsPopSimulation(job);

    this.canvas = document.getElementById("canvas-2d") as HTMLCanvasElement;
    this.canvas.width = Math.round(job.width * this.dpr);
    this.canvas.height = Math.round(job.height * this.dpr);
    this.ctx = this.canvas.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = "high";

    if (
      this.sim.config.minimalHud ||
      this.sim.config.variant === "claw-grabber" ||
      this.sim.config.variant === "double-pendulum"
    ) {
      const popHud = document.getElementById("hud-physics-pop");
      const titleEl = document.getElementById("hud-title");
      if (popHud) popHud.style.display = "none";
      if (titleEl) titleEl.style.display = "none";
    }

    if (
      this.sim.config.variant === "claw-grabber" ||
      this.sim.config.variant === "double-pendulum"
    ) {
      const bottomBar = document.getElementById("bottom-brand-bar");
      if (bottomBar) {
        bottomBar.style.bottom = "2.6%";
        bottomBar.style.padding = "5px 14px";
      }
    }

    this.draw();
  }

  public renderFrame(frameIndex: number): {
    done: boolean;
    time: number;
    winner: string | null;
    audioEvents: AudioEvent[];
  } {
    let frameEvents: AudioEvent[] = [];
    while (this.sim.frame <= frameIndex && !this.sim.done) {
      frameEvents = this.sim.step();
    }

    this.draw();

    return {
      done: this.sim.done,
      time: this.sim.time,
      winner: this.sim.shattered ? "shatter" : null,
      audioEvents: frameEvents,
    };
  }

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const w = this.job.width;
    const h = this.job.height;

    if (this.sim.config.variant === "claw-grabber") {
      this.drawClawGrabberScene(ctx, w, h);
      return;
    }

    if (this.sim.config.variant === "double-pendulum") {
      this.drawDoublePendulumScene(ctx, w, h);
      return;
    }

    const cx = w * 0.5;
    const cy = h * 0.55;
    const scale = w * 0.42;

    // 1. Studio black background with rising pressure aura
    ctx.fillStyle = "#03050a";
    ctx.fillRect(0, 0, w, h);

    if (this.sim.stress > 0.3) {
      const auraAlpha = this.sim.shattered ? 0.25 : (this.sim.stress - 0.3) * 0.28;
      const grad = ctx.createRadialGradient(cx, cy, scale * 0.2, cx, cy, scale * 1.25);
      grad.addColorStop(
        0,
        this.sim.shattered
          ? `rgba(239, 68, 68, ${auraAlpha})`
          : `rgba(56, 189, 248, ${auraAlpha * 0.7})`
      );
      grad.addColorStop(1, "rgba(3, 5, 10, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.save();
    ctx.translate(cx, cy);

    // 2. Outer chamber / gears / rings / polygon
    if (!this.sim.shattered) {
      const cfg = this.sim.config;
      if (cfg.variant === "planetary-gear" || cfg.variant === "pendulum-mixer") {
        this.drawToothedOuterRing(ctx, scale, this.sim.outerAngle, cfg.outerTeeth);
        for (const gear of this.sim.innerGears) {
          this.drawSunGear(
            ctx,
            gear.x * scale,
            gear.y * scale,
            gear.r * scale,
            gear.angle,
            gear.teeth
          );
        }
      } else if (cfg.variant === "twin-gear-crusher") {
        this.drawSmoothOuterRing(ctx, scale, cfg.metalColorHex);
        for (const gear of this.sim.innerGears) {
          this.drawSunGear(
            ctx,
            gear.x * scale,
            gear.y * scale,
            gear.r * scale,
            gear.angle,
            gear.teeth
          );
        }
      } else if (cfg.variant === "hydraulic-press") {
        this.drawSmoothOuterRing(ctx, scale, cfg.metalColorHex);
        this.drawHydraulicPiston(ctx, scale, this.sim.pistonY, cfg.metalColorHex);
      } else if (cfg.variant === "escape-rings") {
        this.drawSmoothOuterRing(ctx, scale, cfg.metalColorHex);
        for (const ring of this.sim.escapeRings) {
          if (!ring.intact) continue;
          ctx.beginPath();
          ctx.arc(
            0,
            0,
            ring.radius * scale,
            ring.angle + ring.gapWidth * 0.5,
            ring.angle + Math.PI * 2 - ring.gapWidth * 0.5
          );
          ctx.strokeStyle = ring.color;
          ctx.lineWidth = Math.max(5, scale * 0.025);
          ctx.lineCap = "round";
          ctx.stroke();
        }
      } else if (cfg.variant === "shrinking-polygon") {
        this.drawPolygonChamber(
          ctx,
          0.91 * this.sim.polygonScale * scale,
          cfg.polygonSides,
          this.sim.polygonAngle,
          cfg.metalColorHex,
          cfg.accentHex
        );
      }
    } else {
      // Flying broken metallic shards
      for (const sh of this.sim.shards) {
        ctx.save();
        ctx.translate(sh.x * scale, sh.y * scale);
        ctx.rotate(sh.angle);
        ctx.beginPath();
        ctx.arc(0, 0, sh.outerR * scale * 0.28, -sh.arcSpan * 0.5, sh.arcSpan * 0.5);
        ctx.strokeStyle = sh.color;
        ctx.lineWidth = Math.max(8, scale * 0.065);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 3. Expanding pop rings
    for (const pr of this.sim.popRings) {
      ctx.beginPath();
      ctx.arc(pr.x * scale, pr.y * scale, pr.r * scale, 0, Math.PI * 2);
      ctx.strokeStyle = pr.color;
      ctx.globalAlpha = Math.max(0, pr.alpha);
      ctx.lineWidth = Math.max(1.5, scale * 0.005);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 4. Balls
    for (const b of this.sim.balls) {
      const bx = b.x * scale;
      const by = b.y * scale;
      const br = Math.max(2.5, b.r * scale);
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = b.color;
      ctx.fill();
      ctx.lineWidth = Math.max(0.8, br * 0.12);
      ctx.strokeStyle = "rgba(0, 0, 0, 0.28)";
      ctx.stroke();

      // Primary glossy specular highlight + soft secondary shine
      ctx.beginPath();
      ctx.arc(bx - br * 0.28, by - br * 0.28, br * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.58)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(bx + br * 0.22, by + br * 0.26, br * 0.14, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
      ctx.fill();
    }

    // 5. Sparks
    for (const sp of this.sim.sparks) {
      ctx.beginPath();
      ctx.arc(sp.x * scale, sp.y * scale, Math.max(2, scale * 0.011), 0, Math.PI * 2);
      ctx.fillStyle = sp.color;
      ctx.globalAlpha = Math.max(0, sp.life);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // 6. Sync Physics-Pop HUD values
    const countEl = document.getElementById("pop-ball-count");
    if (countEl) countEl.textContent = this.sim.balls.length.toLocaleString("en-US");

    const pressureEl = document.getElementById("pop-pressure-pct");
    if (pressureEl) {
      const pct = Math.min(100, Math.round(this.sim.stress * 100));
      pressureEl.textContent = this.sim.shattered ? "SHATTERED!" : `${pct}%`;
      pressureEl.style.color =
        this.sim.shattered || pct >= 85 ? "#f87171" : "#38bdf8";
    }
  }

  private drawSmoothOuterRing(
    ctx: CanvasRenderingContext2D,
    scale: number,
    metalHex: string
  ): void {
    const grad = ctx.createLinearGradient(-scale, -scale, scale, scale);
    grad.addColorStop(0, "#f8fafc");
    grad.addColorStop(0.5, metalHex);
    grad.addColorStop(1, "#475569");
    ctx.beginPath();
    ctx.arc(0, 0, 0.91 * scale, 0, Math.PI * 2);
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(10, scale * 0.052);
    ctx.stroke();
  }

  private drawToothedOuterRing(
    ctx: CanvasRenderingContext2D,
    scale: number,
    angle: number,
    teeth: number
  ): void {
    ctx.save();
    ctx.rotate(angle);

    const outerR = 0.99 * scale;
    const innerR = 0.905 * scale;
    const toothTipR = 0.872 * scale;

    const grad = ctx.createLinearGradient(-outerR, -outerR, outerR, outerR);
    grad.addColorStop(0, "#e2e8f0");
    grad.addColorStop(0.5, "#94a3b8");
    grad.addColorStop(1, "#475569");

    // Outer metallic ring band
    ctx.beginPath();
    ctx.arc(0, 0, (outerR + innerR) * 0.5, 0, Math.PI * 2);
    ctx.strokeStyle = grad;
    ctx.lineWidth = outerR - innerR;
    ctx.stroke();

    // Inner gear teeth facing inward
    ctx.fillStyle = "#cbd5e1";
    const step = (Math.PI * 2) / teeth;
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.24;
      const a2 = a0 + step * 0.42;
      const a3 = a0 + step * 0.66;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      ctx.lineTo(Math.cos(a1) * toothTipR, Math.sin(a1) * toothTipR);
      ctx.lineTo(Math.cos(a2) * toothTipR, Math.sin(a2) * toothTipR);
      ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  private drawSunGear(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    angle: number,
    teeth: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    const rootR = r * 0.86;
    const tipR = r * 1.02;
    const step = (Math.PI * 2) / teeth;

    ctx.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.2;
      const a2 = a0 + step * 0.5;
      const a3 = a0 + step * 0.7;
      if (i === 0) ctx.moveTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
      else ctx.lineTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
      ctx.lineTo(Math.cos(a1) * tipR, Math.sin(a1) * tipR);
      ctx.lineTo(Math.cos(a2) * tipR, Math.sin(a2) * tipR);
      ctx.lineTo(Math.cos(a3) * rootR, Math.sin(a3) * rootR);
    }
    ctx.closePath();

    const grad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, tipR);
    grad.addColorStop(0, "#f1f5f9");
    grad.addColorStop(0.7, "#94a3b8");
    grad.addColorStop(1, "#475569");
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner bearing axle details
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = "#1e293b";
    ctx.fill();
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = "#94a3b8";
    ctx.fill();

    ctx.restore();
  }

  private drawPolygonChamber(
    ctx: CanvasRenderingContext2D,
    radius: number,
    sides: number,
    angle: number,
    metalHex: string,
    accentHex: string
  ): void {
    ctx.save();
    ctx.rotate(angle);

    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides;
      const px = Math.cos(a) * radius;
      const py = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = metalHex;
    ctx.lineWidth = Math.max(8, radius * 0.045);
    ctx.stroke();

    // Corner glowing bumper bolts
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * radius, Math.sin(a) * radius, Math.max(5, radius * 0.028), 0, Math.PI * 2);
      ctx.fillStyle = accentHex;
      ctx.fill();
    }

    ctx.restore();
  }

  private drawHydraulicPiston(
    ctx: CanvasRenderingContext2D,
    scale: number,
    pistonY: number,
    metalHex: string
  ): void {
    ctx.save();
    // Clip to interior of the circular drum
    ctx.beginPath();
    ctx.arc(0, 0, 0.885 * scale, 0, Math.PI * 2);
    ctx.clip();

    const py = pistonY * scale;
    const halfW = 0.92 * scale;
    const barH = 0.16 * scale;
    const toothH = 0.045 * scale;

    // Vertical hydraulic ram shaft
    const shaftW = 0.18 * scale;
    const shaftGrad = ctx.createLinearGradient(-shaftW * 0.5, 0, shaftW * 0.5, 0);
    shaftGrad.addColorStop(0, "#475569");
    shaftGrad.addColorStop(0.5, "#e2e8f0");
    shaftGrad.addColorStop(1, "#475569");
    ctx.fillStyle = shaftGrad;
    ctx.fillRect(-shaftW * 0.5, -scale * 1.1, shaftW, py - barH + scale * 1.1);

    // Main horizontal brushed-steel piston head
    const headGrad = ctx.createLinearGradient(0, py - barH, 0, py);
    headGrad.addColorStop(0, "#f1f5f9");
    headGrad.addColorStop(0.5, metalHex);
    headGrad.addColorStop(1, "#475569");
    ctx.fillStyle = headGrad;
    ctx.fillRect(-halfW, py - barH, halfW * 2, barH);
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 2;
    ctx.strokeRect(-halfW, py - barH, halfW * 2, barH);

    // Serrated crushing teeth along bottom edge
    const teethCount = 12;
    const step = (halfW * 2) / teethCount;
    ctx.fillStyle = "#94a3b8";
    for (let i = 0; i < teethCount; i++) {
      const tx = -halfW + i * step;
      ctx.beginPath();
      ctx.moveTo(tx, py);
      ctx.lineTo(tx + step * 0.5, py + toothH);
      ctx.lineTo(tx + step, py);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  private drawClawGrabberScene(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number
  ): void {
    const cfg = this.sim.config;
    const bgTop = cfg.chamberBgTopHex ?? "#091124";
    const bgBottom = cfg.chamberBgBottomHex ?? "#122342";
    const clawHex = cfg.clawColorHex ?? "#38bdf8";
    const bumperHex = cfg.bumperColorHex ?? "#f97316";

    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, bgTop);
    bgGrad.addColorStop(1, bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.495;
    const scale = w * 0.435;

    if (this.sim.stress > 0.25) {
      const auraAlpha = this.sim.shattered ? 0.24 : (this.sim.stress - 0.25) * 0.24;
      const aura = ctx.createRadialGradient(cx, cy, scale * 0.15, cx, cy, scale * 1.35);
      aura.addColorStop(0, this.hexToRgba(cfg.accentHex, auraAlpha));
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, w, h);
    }

    // Top hook title above the chamber
    this.drawWrappedHookTitle(ctx, this.job.hook || this.job.title, w, h * 0.145);

    ctx.save();
    ctx.translate(cx, cy);

    // 1. Frosted tall chamber outline + angled funnel base
    const chamberPath = () => {
      ctx.beginPath();
      ctx.moveTo(-0.84 * scale, -0.96 * scale);
      ctx.lineTo(0.84 * scale, -0.96 * scale);
      ctx.lineTo(0.84 * scale, 0.5 * scale);
      ctx.lineTo(0.28 * scale, 0.86 * scale);
      ctx.lineTo(-0.28 * scale, 0.86 * scale);
      ctx.lineTo(-0.84 * scale, 0.5 * scale);
      ctx.closePath();
    };

    chamberPath();
    ctx.fillStyle = "rgba(255, 255, 255, 0.035)";
    ctx.fill();

    ctx.save();
    ctx.shadowColor = this.hexToRgba(cfg.accentHex, 0.45);
    ctx.shadowBlur = Math.max(8, scale * 0.035);
    chamberPath();
    ctx.strokeStyle = "rgba(226, 232, 240, 0.82)";
    ctx.lineWidth = Math.max(4, scale * 0.022);
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();

    // 2. Central 3D-beveled bottom bumper
    const bx = -0.28 * scale;
    const by = 0.74 * scale;
    const bw = 0.56 * scale;
    const bh = 0.12 * scale;
    const bmpGrad = ctx.createLinearGradient(0, by, 0, by + bh);
    bmpGrad.addColorStop(0, "#ffffff");
    bmpGrad.addColorStop(0.22, bumperHex);
    bmpGrad.addColorStop(1, "#0f172a");
    ctx.fillStyle = bmpGrad;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, Math.max(4, scale * 0.025));
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
    ctx.lineWidth = Math.max(1.5, scale * 0.006);
    ctx.stroke();

    // 3. Glowing motion trails
    for (const tr of this.sim.clawTrails) {
      ctx.beginPath();
      ctx.moveTo(tr.px * scale, tr.py * scale);
      ctx.lineTo(tr.x * scale, tr.y * scale);
      ctx.strokeStyle = this.hexToRgba(tr.color, Math.max(0, tr.alpha * 0.55));
      ctx.lineWidth = Math.max(2, scale * 0.014);
      ctx.lineCap = "round";
      ctx.stroke();
    }

    // 4. Articulated 2-arm mechanical claw
    this.drawMechanicalClaw(ctx, scale, this.sim.clawRodY, this.sim.clawOpenAngle, clawHex, cfg.metalColorHex);

    // 5. Pop rings
    for (const pr of this.sim.popRings) {
      ctx.beginPath();
      ctx.arc(pr.x * scale, pr.y * scale, pr.r * scale, 0, Math.PI * 2);
      ctx.strokeStyle = pr.color;
      ctx.globalAlpha = Math.max(0, pr.alpha);
      ctx.lineWidth = Math.max(2, scale * 0.008);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 6. Glossy balls
    for (const b of this.sim.balls) {
      const bxBall = b.x * scale;
      const byBall = b.y * scale;
      const br = Math.max(2.5, b.r * scale);
      ctx.beginPath();
      ctx.arc(bxBall, byBall, br, 0, Math.PI * 2);
      ctx.fillStyle = b.color;
      ctx.fill();
      ctx.lineWidth = Math.max(0.8, br * 0.12);
      ctx.strokeStyle = "rgba(0, 0, 0, 0.28)";
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(bxBall - br * 0.28, byBall - br * 0.28, br * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.62)";
      ctx.fill();
    }

    // 7. Sparks
    for (const sp of this.sim.sparks) {
      ctx.beginPath();
      ctx.arc(sp.x * scale, sp.y * scale, Math.max(2, scale * 0.012), 0, Math.PI * 2);
      ctx.fillStyle = sp.color;
      ctx.globalAlpha = Math.max(0, sp.life);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // 8. Bottom 3-Column HUD: BALLS | GRABS | LAST GRAB
    this.drawClawBottomHud(ctx, w, h);
  }

  private drawMechanicalClaw(
    ctx: CanvasRenderingContext2D,
    scale: number,
    rodY: number,
    openAngle: number,
    clawHex: string,
    metalHex: string
  ): void {
    const hubY = rodY * scale;
    const topY = -0.96 * scale;

    // Vertical suspension rod
    const rodW = Math.max(5, scale * 0.036);
    const rodGrad = ctx.createLinearGradient(-rodW * 0.5, 0, rodW * 0.5, 0);
    rodGrad.addColorStop(0, "#475569");
    rodGrad.addColorStop(0.5, "#f8fafc");
    rodGrad.addColorStop(1, "#475569");
    ctx.fillStyle = rodGrad;
    ctx.fillRect(-rodW * 0.5, topY, rodW, Math.max(4, hubY - topY));

    const upperLen = 0.29 * scale;
    const lowerLen = 0.26 * scale;
    const spread = 0.28 + openAngle * 0.92;
    const inward = 0.52 - openAngle * 0.25;

    for (const dir of [-1, 1] as const) {
      const elbowX = dir * Math.sin(spread) * upperLen;
      const elbowY = hubY + Math.cos(spread) * upperLen;
      const tipX = elbowX - dir * Math.sin(inward) * lowerLen;
      const tipY = elbowY + Math.cos(inward) * lowerLen;

      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Translucent outer glow + main glossy arm
      ctx.beginPath();
      ctx.moveTo(0, hubY);
      ctx.lineTo(elbowX, elbowY);
      ctx.lineTo(tipX, tipY);
      ctx.strokeStyle = this.hexToRgba(clawHex, 0.85);
      ctx.lineWidth = Math.max(8, scale * 0.056);
      ctx.stroke();

      // Inner specular highlight line
      ctx.beginPath();
      ctx.moveTo(0, hubY);
      ctx.lineTo(elbowX, elbowY);
      ctx.lineTo(tipX, tipY);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
      ctx.lineWidth = Math.max(2, scale * 0.015);
      ctx.stroke();

      // Elbow joint pin
      ctx.beginPath();
      ctx.arc(elbowX, elbowY, Math.max(4, scale * 0.032), 0, Math.PI * 2);
      ctx.fillStyle = metalHex;
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // Center hub collar
    ctx.beginPath();
    ctx.arc(0, hubY, Math.max(7, scale * 0.052), 0, Math.PI * 2);
    ctx.fillStyle = metalHex;
    ctx.fill();
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  private drawWrappedHookTitle(
    ctx: CanvasRenderingContext2D,
    text: string,
    w: number,
    centerY: number
  ): void {
    const fontSize = Math.round(w * 0.048);
    ctx.save();
    ctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = 10;

    const maxWidth = w * 0.84;
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const probe = current ? `${current} ${word}` : word;
      if (ctx.measureText(probe).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = probe;
      }
    }
    if (current) lines.push(current);

    const trimmed = lines.slice(0, 2);
    const lineHeight = fontSize * 1.22;
    const startY = centerY - ((trimmed.length - 1) * lineHeight) * 0.5;
    trimmed.forEach((line, idx) => {
      ctx.fillText(line, w * 0.5, startY + idx * lineHeight);
    });
    ctx.restore();
  }

  private drawClawBottomHud(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number
  ): void {
    const yVal = h * 0.81;
    const yLbl = h * 0.848;
    const cols = [
      {
        x: w * 0.22,
        value: this.sim.clawLogicalBalls.toLocaleString("en-US"),
        label: "BALLS",
        color: "#ffffff",
      },
      {
        x: w * 0.5,
        value: `${this.sim.clawGrabsCompleted}/${this.sim.clawTotalGrabs}`,
        label: "GRABS",
        color: "#ffffff",
      },
      {
        x: w * 0.78,
        value: `+${this.sim.clawLastGrabDelta.toLocaleString("en-US")}`,
        label: "LAST GRAB",
        color: this.sim.config.accentHex,
      },
    ];

    const valSize = Math.round(w * 0.056);
    const lblSize = Math.round(w * 0.022);

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const col of cols) {
      ctx.font = `900 ${valSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif`;
      ctx.fillStyle = col.color;
      ctx.fillText(col.value, col.x, yVal);

      ctx.font = `700 ${lblSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif`;
      ctx.fillStyle = "#94a3b8";
      ctx.fillText(col.label, col.x, yLbl);
    }
    ctx.restore();
  }

  private drawDoublePendulumScene(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number
  ): void {
    const cfg = this.sim.config;
    const bgTop = cfg.chamberBgTopHex ?? "#140914";
    const bgBottom = cfg.chamberBgBottomHex ?? "#26101c";
    const pendHex = cfg.pendulumColorHex ?? "#fff3d6";
    const pileHex = cfg.pileColorHex ?? "#fb923c";
    const pileShadow = cfg.pileShadowHex ?? "#7c2d12";
    const blockShape = cfg.blockShape ?? "hex";
    const progress =
      this.sim.pendulumTotalBlocks > 0
        ? this.sim.pendulumBlocksBroken / this.sim.pendulumTotalBlocks
        : 0;

    // 1. Deep gradient backdrop + subtle warm radial bloom
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, bgTop);
    bgGrad.addColorStop(1, bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const scale = w * 0.46;

    const aura = ctx.createRadialGradient(
      cx,
      cy - 0.18 * scale,
      scale * 0.08,
      cx,
      cy,
      scale * 1.65
    );
    aura.addColorStop(0, this.hexToRgba(cfg.accentHex, 0.08 + progress * 0.14));
    aura.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    // Subtle ambient drifting particles
    ctx.save();
    for (let i = 0; i < 28; i++) {
      const px = ((i * 197.3 + this.sim.time * (8 + (i % 5) * 3)) % w + w) % w;
      const py = ((i * 311.7 + this.sim.time * (14 + (i % 4) * 5)) % h + h) % h;
      const r = 0.8 + (i % 3) * 0.55;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = this.hexToRgba("#ffffff", 0.08 + (i % 4) * 0.03);
      ctx.fill();
    }
    ctx.restore();

    // 2. Corner fractal crystalline tendrils growing with progress
    this.drawCornerTendrils(ctx, w, h, progress, cfg.accentHex);

    // 3. Playfield space (blocks, rings, flakes, pendulum, rising dune)
    ctx.save();
    ctx.translate(cx, cy);

    // 3a. Target crystal prisms
    for (const blk of this.sim.pendulumBlocks) {
      if (blk.broken || this.sim.time < blk.appearTime) continue;
      const age = this.sim.time - blk.appearTime;
      const popIn = Math.min(1, age / 0.32);
      const easeScale = 0.4 + 0.6 * (1 - Math.pow(1 - popIn, 3));
      const bx = blk.x * scale;
      const by = blk.y * scale;
      const br = blk.size * scale * easeScale;

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(blk.angle);
      ctx.globalAlpha = Math.min(1, age / 0.25);

      const traceShape = () => {
        ctx.beginPath();
        if (blockShape === "hex") {
          for (let s = 0; s < 6; s++) {
            const a = (s / 6) * Math.PI * 2;
            const px = Math.cos(a) * br;
            const py = Math.sin(a) * br;
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
        } else if (blockShape === "diamond") {
          ctx.moveTo(0, -br * 1.15);
          ctx.lineTo(br * 0.88, 0);
          ctx.lineTo(0, br * 1.15);
          ctx.lineTo(-br * 0.88, 0);
          ctx.closePath();
        } else {
          const half = br * 0.84;
          ctx.roundRect(-half, -half, half * 2, half * 2, br * 0.22);
        }
      };

      ctx.shadowColor = this.hexToRgba(blk.color, 0.55);
      ctx.shadowBlur = Math.max(6, br * 0.55);
      traceShape();
      ctx.fillStyle = this.hexToRgba(blk.color, 0.34);
      ctx.fill();

      // Diagonal specular sheen clipped inside prism
      ctx.save();
      traceShape();
      ctx.clip();
      ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
      ctx.rotate(-0.65);
      ctx.fillRect(-br * 0.55, -br * 1.5, br * 0.28, br * 3.0);
      ctx.fillRect(br * 0.05, -br * 1.5, br * 0.14, br * 3.0);
      ctx.restore();

      ctx.shadowBlur = 0;
      traceShape();
      ctx.strokeStyle = this.hexToRgba(blk.color, 0.95);
      ctx.lineWidth = Math.max(1.5, scale * 0.008);
      ctx.stroke();

      ctx.restore();
    }

    // 3b. Expanding shockwave rings
    for (const pr of this.sim.popRings) {
      ctx.beginPath();
      ctx.arc(pr.x * scale, pr.y * scale, pr.r * scale, 0, Math.PI * 2);
      ctx.strokeStyle = pr.color;
      ctx.globalAlpha = Math.max(0, pr.alpha);
      ctx.lineWidth = Math.max(2, scale * 0.01);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 3c. Falling ember/crystal star flakes
    for (const fl of this.sim.pendulumFlakes) {
      const fx = fl.x * scale;
      const fy = fl.y * scale;
      const fs = Math.max(2.2, fl.size * scale);
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(fl.rot);
      ctx.globalAlpha = fl.alpha;
      ctx.fillStyle = fl.color;
      ctx.beginPath();
      for (let p = 0; p < 4; p++) {
        const a = (p / 4) * Math.PI * 2;
        const aMid = a + Math.PI / 4;
        if (p === 0) ctx.moveTo(Math.cos(a) * fs, Math.sin(a) * fs);
        else ctx.lineTo(Math.cos(a) * fs, Math.sin(a) * fs);
        ctx.lineTo(Math.cos(aMid) * fs * 0.36, Math.sin(aMid) * fs * 0.36);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 3d. Rising bottom ember/crystal dune
    this.drawPendulumPile(ctx, w, h, scale, pileHex, pileShadow, bgBottom);

    // 3e. Chaotic double pendulum (trail + rods + glowing joints)
    const trail = this.sim.pendulumTrail;
    if (trail.length > 1) {
      ctx.save();
      ctx.lineCap = "round";
      for (let i = 1; i < trail.length; i++) {
        const prev = trail[i - 1];
        const curr = trail[i];
        ctx.beginPath();
        ctx.moveTo(prev.x * scale, prev.y * scale);
        ctx.lineTo(curr.x * scale, curr.y * scale);
        ctx.strokeStyle = this.hexToRgba(cfg.accentHex, curr.alpha * 0.45);
        ctx.lineWidth = Math.max(1.5, scale * 0.016 * curr.alpha);
        ctx.stroke();
      }
      ctx.restore();
    }

    const px = this.sim.pendulumPivot.x * scale;
    const py = this.sim.pendulumPivot.y * scale;
    const jx = this.sim.pendulumJoint.x * scale;
    const jy = this.sim.pendulumJoint.y * scale;
    const tx = this.sim.pendulumTip.x * scale;
    const ty = this.sim.pendulumTip.y * scale;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = this.hexToRgba(pendHex, 0.8);
    ctx.shadowBlur = Math.max(10, scale * 0.045);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(jx, jy);
    ctx.lineTo(tx, ty);
    ctx.strokeStyle = pendHex;
    ctx.lineWidth = Math.max(4, scale * 0.024);
    ctx.stroke();

    // Inner bright filament core
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(jx, jy);
    ctx.lineTo(tx, ty);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(1.8, scale * 0.009);
    ctx.stroke();

    // Pivot cap, mid-joint orb, and glowing tip bob
    const drawOrb = (ox: number, oy: number, r: number, color: string) => {
      ctx.beginPath();
      ctx.arc(ox, oy, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = Math.max(1.2, r * 0.22);
      ctx.stroke();
    };
    drawOrb(px, py, Math.max(5, scale * 0.028), "#e2e8f0");
    drawOrb(jx, jy, Math.max(6, scale * 0.032), pendHex);
    ctx.shadowColor = this.hexToRgba(cfg.accentHex, 0.9);
    ctx.shadowBlur = Math.max(12, scale * 0.055);
    drawOrb(tx, ty, Math.max(7, scale * 0.038), "#ffffff");
    ctx.restore();

    ctx.restore();

    // 4. Minimal Top-Center HUD (Hook subtitle + live prism counter)
    this.drawPendulumTopHud(ctx, w, h, cfg.accentHex, cfg.hookSubtitle);
  }

  private drawCornerTendrils(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    progress: number,
    accentHex: string
  ): void {
    const growth = Math.min(1, 0.08 + progress * 0.95);
    const maxLen = w * 0.24 * growth;
    const alpha = 0.16 + progress * 0.34;

    const drawBranch = (
      x: number,
      y: number,
      angle: number,
      len: number,
      depth: number
    ) => {
      if (depth <= 0 || len < 4) return;
      const nx = x + Math.cos(angle) * len;
      const ny = y + Math.sin(angle) * len;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(nx, ny);
      ctx.lineWidth = Math.max(0.8, depth * 0.9);
      ctx.strokeStyle = this.hexToRgba(accentHex, alpha * (depth / 3));
      ctx.stroke();

      drawBranch(nx, ny, angle - 0.42, len * 0.68, depth - 1);
      drawBranch(nx, ny, angle + 0.38, len * 0.64, depth - 1);
    };

    ctx.save();
    ctx.lineCap = "round";
    // Top-left cluster
    drawBranch(0, h * 0.03, 0.62, maxLen, 3);
    drawBranch(w * 0.06, 0, 1.05, maxLen * 0.85, 3);
    // Top-right cluster
    drawBranch(w, h * 0.03, Math.PI - 0.62, maxLen, 3);
    drawBranch(w * 0.94, 0, Math.PI - 1.05, maxLen * 0.85, 3);
    ctx.restore();
  }

  private drawPendulumPile(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    scale: number,
    pileHex: string,
    pileShadow: string,
    bgBottom: string
  ): void {
    const pile = this.sim.pendulumPile;
    if (pile.length === 0) return;

    const baseBottomY = 1.62;
    const minX = -1.12 * scale;
    const maxX = 1.12 * scale;
    const bottomEdgeY = h * 0.55;
    const stepX = (maxX - minX) / (pile.length - 1);

    const pts = pile.map((val, i) => ({
      x: minX + i * stepX,
      y: (baseBottomY - val) * scale,
    }));

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, bottomEdgeY);
    ctx.lineTo(pts[0].x, pts[0].y);
    for (let i = 0; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) * 0.5;
      const my = (pts[i].y + pts[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    ctx.lineTo(pts[pts.length - 1].x, bottomEdgeY);
    ctx.closePath();

    const minPeakY = Math.min(...pts.map((p) => p.y));
    const duneGrad = ctx.createLinearGradient(0, minPeakY, 0, bottomEdgeY);
    duneGrad.addColorStop(0, pileHex);
    duneGrad.addColorStop(0.45, pileShadow);
    duneGrad.addColorStop(1, bgBottom);
    ctx.fillStyle = duneGrad;
    ctx.fill();

    // Bright crest highlight along top edge
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 0; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) * 0.5;
      const my = (pts[i].y + pts[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    ctx.lineWidth = Math.max(1.5, w * 0.003);
    ctx.stroke();
    ctx.restore();
  }

  private drawPendulumTopHud(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    accentHex: string,
    hookSubtitle?: string
  ): void {
    const broken = this.sim.pendulumBlocksBroken;
    const total = this.sim.pendulumTotalBlocks;

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Intro two-line hook fading out after the first few hits
    const hookAlpha = broken <= 5 ? 1 : Math.max(0, 1 - (broken - 5) / 5);
    if (hookAlpha > 0.01) {
      const subText =
        hookSubtitle ?? "Every prism it shatters\nturns to golden embers.";
      const lines = subText.split("\n").slice(0, 2);
      const hookSize = Math.round(w * 0.044);
      ctx.globalAlpha = hookAlpha;
      ctx.font = `800 ${hookSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif`;
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
      ctx.shadowBlur = 10;
      const startY = h * 0.072;
      lines.forEach((line, idx) => {
        ctx.fillText(line, w * 0.5, startY + idx * hookSize * 1.24);
      });
    }

    // Live prism counter
    ctx.globalAlpha = 1;
    const numStr = `${broken}`;
    const unitStr = ` / ${total} prisms`;
    const numSize = Math.round(w * 0.068);
    const unitSize = Math.round(w * 0.042);

    ctx.font = `900 ${numSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif`;
    const numW = ctx.measureText(numStr).width;
    ctx.font = `700 ${unitSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif`;
    const unitW = ctx.measureText(unitStr).width;
    const startX = w * 0.5 - (numW + unitW) * 0.5;
    const counterY = h * 0.165;

    ctx.textAlign = "left";
    ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
    ctx.shadowBlur = 8;
    ctx.font = `900 ${numSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif`;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(numStr, startX, counterY);

    ctx.font = `700 ${unitSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif`;
    ctx.fillStyle = this.hexToRgba(accentHex, 0.9);
    ctx.fillText(unitStr, startX + numW, counterY + 2);

    // Subtle Round 2 / Shattered indicator pill
    if (this.sim.shattered || this.sim.pendulumRound === 2) {
      const badgeText = this.sim.shattered ? "ALL PRISMS SHATTERED" : "PHASE 2 · HARMONIC CASCADE";
      const badgeSize = Math.round(w * 0.025);
      ctx.textAlign = "center";
      ctx.font = `800 ${badgeSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif`;
      ctx.fillStyle = this.sim.shattered ? "#fde047" : this.hexToRgba(accentHex, 0.85);
      ctx.fillText(badgeText, w * 0.5, h * 0.212);
    }

    ctx.restore();
  }

  private hexToRgba(hex: string, alpha: number): string {
    const clean = hex.replace("#", "");
    const r = parseInt(clean.slice(0, 2), 16) || 255;
    const g = parseInt(clean.slice(2, 4), 16) || 255;
    const b = parseInt(clean.slice(4, 6), 16) || 255;
    return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
  }
}
