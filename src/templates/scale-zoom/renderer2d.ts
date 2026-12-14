import type { MathRaceJob } from "../../planner/schemas.js";
import type { AudioEvent } from "../math-race-3d/simulation.js";
import {
  formatDistanceMm,
  SCALE_LANDMARKS,
  ScaleZoomSimulation,
  type ScaleLandmark,
} from "./simulation.js";

interface Star {
  x: number;
  y: number;
  r: number;
  alpha: number;
  phase: number;
}

export class ScaleZoomSceneController {
  private ctx!: CanvasRenderingContext2D;
  private canvas!: HTMLCanvasElement;
  private sim!: ScaleZoomSimulation;
  private job!: MathRaceJob;
  private stars: Star[] = [];
  private readonly dpr = 1.5;

  public init(job: MathRaceJob): void {
    this.job = job;
    this.sim = new ScaleZoomSimulation(job);

    this.canvas = document.getElementById("canvas-2d") as HTMLCanvasElement;
    this.canvas.width = Math.round(job.width * this.dpr);
    this.canvas.height = Math.round(job.height * this.dpr);
    this.ctx = this.canvas.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = "high";

    for (const id of ["hud-title", "hud-physics-pop", "hud-maze-fill", "hud-wrecking-reveal"]) {
      const el = document.getElementById(id);
      if (el) el.style.display = "none";
    }
    const bottomBar = document.getElementById("bottom-brand-bar");
    if (bottomBar) {
      bottomBar.style.bottom = "2.2%";
      bottomBar.style.padding = "5px 14px";
    }

    this.stars = [];
    for (let i = 0; i < 85; i++) {
      this.stars.push({
        x: ((i * 73 + 19) % 1000) / 1000,
        y: ((i * 197 + 41) % 1000) / 1000,
        r: 0.7 + (i % 3) * 0.55,
        alpha: 0.25 + (i % 5) * 0.12,
        phase: i * 0.7,
      });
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
      winner: this.sim.winner,
      audioEvents: frameEvents,
    };
  }

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const w = this.job.width;
    const h = this.job.height;
    const cfg = this.sim.config;

    // 1. Deep space gradient + twinkling starfield
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, cfg.bgTopHex);
    bgGrad.addColorStop(0.52, cfg.bgBottomHex);
    bgGrad.addColorStop(1, cfg.bgTopHex);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    for (const s of this.stars) {
      const twinkle = 0.6 + 0.4 * Math.sin(this.sim.time * 1.8 + s.phase);
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r * (w / 720), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(226, 232, 240, ${(s.alpha * twinkle).toFixed(3)})`;
      ctx.fill();
    }

    // 2. Top Hook Title, Live Readout & Milestone Progress Bar
    this.drawHookTitle(ctx, this.job.hook || this.job.title, w, h * 0.125);
    this.drawLiveCounter(ctx, w, h * 0.192);
    this.drawProgressBar(ctx, w, h * 0.236);

    // 3. Scale Viewport bounds
    const topY = h * 0.285;
    const baseY = h * 0.755;
    const span = baseY - topY;
    const colX = w * 0.46;

    const stackRatio = Math.min(1.06, this.sim.thicknessMm / this.sim.viewHeightMm);
    const stackY = baseY - stackRatio * span;

    // 4. Left Vertical Ruler
    this.drawRuler(ctx, w, topY, baseY, stackY);

    // 5. Horizon Baseline / Curved Earth Globe
    this.drawBaselineOrEarth(ctx, colX, baseY, w);

    // 6. Visible Landmarks
    this.drawVisibleLandmarks(ctx, w, colX, topY, baseY, span);

    // 7. Glowing Paper Stack Column + 180-deg Fold Animation + Shockwaves
    this.drawPaperColumn(ctx, w, colX, baseY, stackY);

    // 8. Bottom Narrative Callout
    this.drawBottomCallout(ctx, w, h * 0.835);
  }

  private drawHookTitle(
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
    const lineHeight = fontSize * 1.18;
    const startY = centerY - ((trimmed.length - 1) * lineHeight) * 0.5;
    trimmed.forEach((line, idx) => {
      ctx.fillText(line, w * 0.5, startY + idx * lineHeight);
    });
    ctx.restore();
  }

  private drawLiveCounter(ctx: CanvasRenderingContext2D, w: number, y: number): void {
    const stepsText = `${this.sim.currentStepInt} folds `;
    const valText = `= ${formatDistanceMm(this.sim.thicknessMm)}`;
    const fontSize = Math.round(w * 0.042);

    ctx.save();
    ctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif`;
    ctx.textBaseline = "middle";
    const w1 = ctx.measureText(stepsText).width;
    const w2 = ctx.measureText(valText).width;
    const startX = (w - (w1 + w2)) * 0.5;

    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(stepsText, startX, y);
    ctx.fillStyle = this.sim.config.readoutHex;
    ctx.fillText(valText, startX + w1, y);
    ctx.restore();
  }

  private drawProgressBar(ctx: CanvasRenderingContext2D, w: number, y: number): void {
    const barW = w * 0.44;
    const barH = Math.max(6, w * 0.011);
    const barX = w * 0.24;
    const target = this.sim.activeTargetMilestone;

    ctx.save();
    // Track
    ctx.fillStyle = "rgba(148, 163, 184, 0.25)";
    ctx.beginPath();
    ctx.roundRect(barX, y - barH * 0.5, barW, barH, barH * 0.5);
    ctx.fill();

    // Fill
    const fillW = Math.max(barH, barW * this.sim.progressToTarget);
    ctx.fillStyle = this.sim.config.accentHex;
    ctx.beginPath();
    ctx.roundRect(barX, y - barH * 0.5, fillW, barH, barH * 0.5);
    ctx.fill();

    // Vertical white marker thumb
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(barX + fillW - 2, y - barH * 1.15, 4, barH * 2.3);

    // Right milestone badge
    const iconX = barX + barW + w * 0.042;
    this.drawMiniBadge(ctx, iconX, y, w * 0.016, target.colorHex);
    ctx.font = `700 ${Math.round(w * 0.025)}px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif`;
    ctx.fillStyle = "#e2e8f0";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(target.label, iconX + w * 0.026, y);
    ctx.restore();
  }

  private drawMiniBadge(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    color: string
  ): void {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.6)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  private drawRuler(
    ctx: CanvasRenderingContext2D,
    w: number,
    topY: number,
    baseY: number,
    stackY: number
  ): void {
    const rx = w * 0.105;
    const span = baseY - topY;
    ctx.save();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.48)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(rx, topY);
    ctx.lineTo(rx, baseY);
    ctx.stroke();

    const maxLog = Math.floor(Math.log10(this.sim.viewHeightMm));
    const tickFont = Math.round(w * 0.021);
    ctx.font = `600 ${tickFont}px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif`;
    ctx.fillStyle = "#94a3b8";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    for (let exp = maxLog - 2; exp <= maxLog; exp++) {
      const val = Math.pow(10, exp);
      const frac = val / this.sim.viewHeightMm;
      if (frac < 0.06 || frac > 1.0) continue;
      const ty = baseY - frac * span;
      ctx.beginPath();
      ctx.moveTo(rx - 6, ty);
      ctx.lineTo(rx + 4, ty);
      ctx.stroke();
      ctx.fillText(formatDistanceMm(val), rx - 10, ty);
    }

    // Active pointer triangle tracking stack height
    const clampedStackY = Math.max(topY, Math.min(baseY, stackY));
    ctx.fillStyle = this.sim.config.readoutHex;
    ctx.beginPath();
    ctx.moveTo(rx + 10, clampedStackY);
    ctx.lineTo(rx + 2, clampedStackY - 5);
    ctx.lineTo(rx + 2, clampedStackY + 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawBaselineOrEarth(
    ctx: CanvasRenderingContext2D,
    colX: number,
    baseY: number,
    w: number
  ): void {
    const earthBlend = Math.max(
      0,
      Math.min(1, (Math.log10(this.sim.viewHeightMm) - 7.0) / 3.5)
    );
    ctx.save();

    if (earthBlend < 0.95) {
      ctx.globalAlpha = 1 - earthBlend;
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(w * 0.12, baseY);
      ctx.lineTo(w * 0.88, baseY);
      ctx.stroke();
    }

    if (earthBlend > 0.05) {
      ctx.globalAlpha = earthBlend;
      const r = Math.max(w * 0.028, w * 0.14 * (1 - earthBlend * 0.65));
      const grad = ctx.createRadialGradient(colX - r * 0.3, baseY, r * 0.1, colX, baseY + r * 0.25, r);
      grad.addColorStop(0, "#60a5fa");
      grad.addColorStop(0.6, "#2563eb");
      grad.addColorStop(1, "#1e3a8a");
      ctx.beginPath();
      ctx.arc(colX, baseY + r * 0.35, r, Math.PI, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = "rgba(147, 197, 253, 0.7)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawVisibleLandmarks(
    ctx: CanvasRenderingContext2D,
    w: number,
    colX: number,
    topY: number,
    baseY: number,
    span: number
  ): void {
    const viewH = this.sim.viewHeightMm;
    const minVisible = viewH * 0.04;
    const maxVisible = viewH * 1.06;

    const labelFont = Math.round(w * 0.027);
    const subFont = Math.round(w * 0.02);

    for (const lm of SCALE_LANDMARKS) {
      if (lm.heightMm < minVisible || lm.heightMm > maxVisible) continue;
      const ly = baseY - (lm.heightMm / viewH) * span;
      if (ly < topY - 12 || ly > baseY - 8) continue;

      const reached = this.sim.thicknessMm >= lm.heightMm;
      const anchorX = w * 0.66;

      ctx.save();
      if (lm.icon === "space-line") {
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = "rgba(148, 163, 184, 0.55)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(w * 0.14, ly);
        ctx.lineTo(w * 0.88, ly);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = `700 ${subFont}px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif`;
        ctx.fillStyle = "#94a3b8";
        ctx.textAlign = "right";
        ctx.fillText(lm.label, w * 0.87, ly - 10);
        ctx.restore();
        continue;
      }

      // Horizontal dotted leader line from column to landmark
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = reached ? lm.colorHex : "rgba(148, 163, 184, 0.42)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(colX + w * 0.04, ly);
      ctx.lineTo(anchorX, ly);
      ctx.stroke();
      ctx.setLineDash([]);

      // Glow dot
      ctx.beginPath();
      ctx.arc(anchorX, ly, w * 0.008, 0, Math.PI * 2);
      ctx.fillStyle = lm.colorHex;
      ctx.fill();

      // Icon + text
      const iconCenterX = anchorX + w * 0.055;
      this.drawLandmarkIcon(ctx, lm, iconCenterX, ly, w * 0.032);

      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.font = `800 ${labelFont}px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif`;
      ctx.fillStyle = reached ? lm.colorHex : "#e2e8f0";
      ctx.fillText(lm.label, iconCenterX + w * 0.046, ly - subFont * 0.55);

      ctx.font = `600 ${subFont}px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif`;
      ctx.fillStyle = "#94a3b8";
      ctx.fillText(formatDistanceMm(lm.heightMm), iconCenterX + w * 0.046, ly + subFont * 0.72);
      ctx.restore();
    }
  }

  private drawLandmarkIcon(
    ctx: CanvasRenderingContext2D,
    lm: ScaleLandmark,
    x: number,
    y: number,
    r: number
  ): void {
    ctx.save();
    ctx.strokeStyle = lm.colorHex;
    ctx.fillStyle = this.hexToRgba(lm.colorHex, 0.28);
    ctx.lineWidth = 2;

    if (lm.icon === "saturn") {
      ctx.beginPath();
      ctx.arc(x, y, r * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.25, r * 0.34, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    } else if (lm.icon === "sun") {
      ctx.beginPath();
      ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
      ctx.fillStyle = lm.colorHex;
      ctx.fill();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9);
        ctx.lineTo(x + Math.cos(a) * r * 1.18, y + Math.sin(a) * r * 1.18);
        ctx.stroke();
      }
    } else if (lm.icon === "milky-way") {
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.2, r * 0.45, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, r * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    } else if (lm.icon === "universe") {
      ctx.beginPath();
      ctx.arc(x, y, r * 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95);
        ctx.stroke();
      }
    } else if (lm.icon === "house" || lm.icon === "dice") {
      ctx.beginPath();
      ctx.roundRect(x - r * 0.75, y - r * 0.75, r * 1.5, r * 1.5, 4);
      ctx.fill();
      ctx.stroke();
    } else if (lm.icon === "eiffel" || lm.icon === "burj" || lm.icon === "everest") {
      ctx.beginPath();
      ctx.moveTo(x, y - r * 1.05);
      ctx.lineTo(x + r * 0.75, y + r * 0.85);
      ctx.lineTo(x - r * 0.75, y + r * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, r * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPaperColumn(
    ctx: CanvasRenderingContext2D,
    w: number,
    colX: number,
    baseY: number,
    stackY: number
  ): void {
    const cfg = this.sim.config;
    const colW = Math.max(12, w * 0.055);
    const heightPx = Math.max(4, baseY - stackY);

    ctx.save();
    // Outer column glow
    ctx.shadowColor = cfg.columnGlowHex;
    ctx.shadowBlur = 22;

    const colGrad = ctx.createLinearGradient(colX - colW * 0.5, 0, colX + colW * 0.5, 0);
    colGrad.addColorStop(0, cfg.columnGlowHex);
    colGrad.addColorStop(0.5, cfg.columnCoreHex);
    colGrad.addColorStop(1, cfg.columnGlowHex);
    ctx.fillStyle = colGrad;
    ctx.beginPath();
    ctx.roundRect(colX - colW * 0.5, stackY, colW, heightPx, 4);
    ctx.fill();
    ctx.restore();

    // 180-deg flipping sheet animation at the top crease during growth
    if (this.sim.phase === "growing" && this.sim.foldAnimProgress < 0.95) {
      const ang = this.sim.foldAnimProgress * Math.PI;
      const flapLen = colW * 1.15;
      const tipX = colX + Math.cos(ang) * flapLen;
      const tipY = stackY - Math.sin(ang) * flapLen * 0.58;
      ctx.save();
      ctx.strokeStyle = cfg.columnCoreHex;
      ctx.shadowColor = cfg.columnGlowHex;
      ctx.shadowBlur = 12;
      ctx.lineWidth = Math.max(3, w * 0.008);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(colX, stackY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.restore();
    }

    // Elliptical horizontal shockwaves at stack top
    for (const sw of this.sim.shockwaves) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 255, ${Math.max(0, sw.alpha).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(colX, stackY, sw.radius * w * 0.34, sw.radius * w * 0.09, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawBottomCallout(ctx: CanvasRenderingContext2D, w: number, y: number): void {
    const callout = this.sim.activeCallout;
    const fontSize = Math.round(w * 0.036);

    ctx.save();
    ctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif`;
    ctx.textBaseline = "middle";

    if (callout.highlight && callout.text.includes(callout.highlight)) {
      const idx = callout.text.indexOf(callout.highlight);
      const before = callout.text.slice(0, idx);
      const mid = callout.highlight;
      const after = callout.text.slice(idx + mid.length);

      const wb = ctx.measureText(before).width;
      const wm = ctx.measureText(mid).width;
      const wa = ctx.measureText(after).width;
      let cursor = (w - (wb + wm + wa)) * 0.5;

      ctx.textAlign = "left";
      ctx.fillStyle = "#e2e8f0";
      ctx.fillText(before, cursor, y);
      cursor += wb;
      ctx.fillStyle = callout.color;
      ctx.fillText(mid, cursor, y);
      cursor += wm;
      ctx.fillStyle = "#e2e8f0";
      ctx.fillText(after, cursor, y);
    } else {
      ctx.textAlign = "center";
      ctx.fillStyle = callout.color;
      ctx.fillText(callout.text, w * 0.5, y);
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
