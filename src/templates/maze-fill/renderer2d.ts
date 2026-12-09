import type { MathRaceJob } from "../../planner/schemas.js";
import type { AudioEvent } from "../math-race-3d/simulation.js";
import {
  DIR_E,
  DIR_N,
  DIR_S,
  DIR_W,
  MazeFillSimulation,
  type CupId,
} from "./simulation.js";

export class MazeFillSceneController {
  private ctx!: CanvasRenderingContext2D;
  private canvas!: HTMLCanvasElement;
  private sim!: MazeFillSimulation;
  private job!: MathRaceJob;
  private readonly dpr = 1.5;

  public init(job: MathRaceJob): void {
    this.job = job;
    this.sim = new MazeFillSimulation(job);

    this.canvas = document.getElementById("canvas-2d") as HTMLCanvasElement;
    this.canvas.width = Math.round(job.width * this.dpr);
    this.canvas.height = Math.round(job.height * this.dpr);
    this.ctx = this.canvas.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = "high";

    const headlineEl = document.getElementById("maze-headline");
    if (headlineEl) {
      headlineEl.textContent = this.sim.config.headline;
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
      winner: this.sim.winningCup ? `cup-${this.sim.winningCup}` : "filled",
      audioEvents: frameEvents,
    };
  }

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const w = this.job.width;
    const h = this.job.height;
    const cfg = this.sim.config;

    // 1. Minimalist pitch-dark background (@hushed_motion aesthetic)
    ctx.fillStyle = cfg.bgColorHex;
    ctx.fillRect(0, 0, w, h);

    const isCups = cfg.mode === "abc-cups";
    const tankH = h * 0.065;
    const tankW = w * 0.34;
    const tankX = (w - tankW) * 0.5;
    const tankY = h * 0.165;

    const mazeTop = tankY + tankH + h * 0.028;
    const mazeBottom = isCups ? h * 0.77 : h * 0.84;
    const maxMazeH = mazeBottom - mazeTop;
    const maxMazeW = w * 0.78;
    const cellSize = Math.min(maxMazeW / this.sim.cols, maxMazeH / this.sim.rows);
    const mazeW = cellSize * this.sim.cols;
    const mazeH = cellSize * this.sim.rows;
    const originX = (w - mazeW) * 0.5;
    const originY = mazeTop + (maxMazeH - mazeH) * 0.5;

    // 2. Top draining water tank + inlet stream
    this.drawTopTank(ctx, tankX, tankY, tankW, tankH, originX, originY, cellSize);

    // 3. Active maze background cells (dark chamber interior)
    ctx.fillStyle = "rgba(18, 22, 30, 0.9)";
    for (let r = 0; r < this.sim.rows; r++) {
      for (let c = 0; c < this.sim.cols; c++) {
        const id = r * this.sim.cols + c;
        if (!this.sim.activeMask[id]) continue;
        ctx.fillRect(
          originX + c * cellSize,
          originY + r * cellSize,
          cellSize + 0.5,
          cellSize + 0.5
        );
      }
    }

    // 4. Glowing cyan/aqua water filling inside corridors
    ctx.save();
    for (let r = 0; r < this.sim.rows; r++) {
      for (let c = 0; c < this.sim.cols; c++) {
        const id = r * this.sim.cols + c;
        if (!this.sim.activeMask[id]) continue;
        const fill = this.sim.fillLevels[id];
        if (fill <= 0.01) continue;

        const cx = originX + c * cellSize;
        const cy = originY + r * cellSize;
        const pad = cellSize * 0.06;
        const innerW = cellSize - pad * 2;
        const fillH = Math.max(2, (cellSize - pad * 2) * fill);
        const fillY = cy + cellSize - pad - fillH;

        ctx.fillStyle = cfg.waterColorHex;
        ctx.fillRect(cx + pad, fillY, innerW, fillH + 0.8);

        // Bright meniscus highlight on active water front
        if (fill < 0.96) {
          ctx.fillStyle = cfg.waterGlowHex;
          ctx.fillRect(cx + pad, fillY, innerW, Math.max(1.5, cellSize * 0.1));
        }
      }
    }
    ctx.restore();

    // 5. Crisp maze walls along uncarved borders
    ctx.strokeStyle = cfg.wallColorHex;
    ctx.lineWidth = Math.max(2, cellSize * 0.14);
    ctx.lineCap = "round";

    const isActive = (r: number, c: number) => {
      if (r < 0 || r >= this.sim.rows || c < 0 || c >= this.sim.cols) return false;
      return this.sim.activeMask[r * this.sim.cols + c];
    };

    ctx.beginPath();
    for (let r = 0; r < this.sim.rows; r++) {
      for (let c = 0; c < this.sim.cols; c++) {
        const id = r * this.sim.cols + c;
        if (!this.sim.activeMask[id]) continue;
        const p = this.sim.passages[id];
        const x0 = originX + c * cellSize;
        const y0 = originY + r * cellSize;
        const x1 = x0 + cellSize;
        const y1 = y0 + cellSize;

        // Top wall (leave top entrance open at centerCol)
        const isTopEntrance = r === 0 && c === this.sim.centerCol;
        if (!isTopEntrance && ((p & DIR_N) === 0 || !isActive(r - 1, c))) {
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y0);
        }
        // Bottom wall (leave exits open in abc-cups or bottom center in fill modes)
        const isBottomExit =
          r === this.sim.rows - 1 &&
          (this.sim.exitCols
            ? c === this.sim.exitCols.A ||
              c === this.sim.exitCols.B ||
              c === this.sim.exitCols.C
            : c === this.sim.centerCol);
        if (!isBottomExit && ((p & DIR_S) === 0 || !isActive(r + 1, c))) {
          ctx.moveTo(x0, y1);
          ctx.lineTo(x1, y1);
        }
        // Left wall
        if ((p & DIR_W) === 0 || !isActive(r, c - 1)) {
          ctx.moveTo(x0, y0);
          ctx.lineTo(x0, y1);
        }
        // Right wall
        if ((p & DIR_E) === 0 || !isActive(r, c + 1)) {
          ctx.moveTo(x1, y0);
          ctx.lineTo(x1, y1);
        }
      }
    }
    ctx.stroke();

    // 6. Optional A / B / C cups at bottom
    if (this.sim.exitCols) {
      this.drawCups(ctx, originX, originY, mazeH, cellSize, w);
    }
  }

  private drawTopTank(
    ctx: CanvasRenderingContext2D,
    tankX: number,
    tankY: number,
    tankW: number,
    tankH: number,
    originX: number,
    originY: number,
    cellSize: number
  ): void {
    const cfg = this.sim.config;
    const inletX = originX + (this.sim.centerCol + 0.5) * cellSize;

    // Tank glass border
    ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
    ctx.fillRect(tankX, tankY, tankW, tankH);

    // Water inside tank
    if (this.sim.tankLevel > 0.005) {
      const wh = (tankH - 4) * this.sim.tankLevel;
      const wy = tankY + tankH - 2 - wh;
      ctx.fillStyle = cfg.waterColorHex;
      ctx.fillRect(tankX + 2, wy, tankW - 4, wh);
      ctx.fillStyle = cfg.waterGlowHex;
      ctx.fillRect(tankX + 2, wy, tankW - 4, 2.5);

      // Pouring stream from tank down into maze entrance
      if (this.sim.time >= this.sim.introSec - 0.05) {
        ctx.fillStyle = cfg.waterGlowHex;
        ctx.fillRect(
          inletX - cellSize * 0.18,
          tankY + tankH,
          cellSize * 0.36,
          Math.max(4, originY - (tankY + tankH) + cellSize * 0.25)
        );
      }
    }

    ctx.strokeStyle = "rgba(226, 232, 240, 0.45)";
    ctx.lineWidth = 2;
    ctx.strokeRect(tankX, tankY, tankW, tankH);
  }

  private drawCups(
    ctx: CanvasRenderingContext2D,
    originX: number,
    originY: number,
    mazeH: number,
    cellSize: number,
    canvasW: number
  ): void {
    if (!this.sim.exitCols) return;
    const cfg = this.sim.config;
    const cups: CupId[] = ["A", "B", "C"];
    const cupW = Math.max(48, canvasW * 0.13);
    const cupH = cupW * 1.1;
    const cupY = originY + mazeH + Math.max(18, cellSize * 0.9);

    for (const cup of cups) {
      const col = this.sim.exitCols[cup];
      const cx = originX + (col + 0.5) * cellSize;
      const x = cx - cupW * 0.5;
      const fill = this.sim.cupFill[cup];
      const isWinner = this.sim.winningCup === cup;

      // Pouring stream from bottom exit into cup
      const exitId = (this.sim.rows - 1) * this.sim.cols + col;
      if (this.sim.fillLevels[exitId] >= 0.4 && fill < 0.99) {
        ctx.fillStyle = cfg.waterGlowHex;
        ctx.fillRect(
          cx - cellSize * 0.14,
          originY + mazeH,
          cellSize * 0.28,
          cupY - (originY + mazeH) + cupH * 0.4
        );
      }

      // Cup interior
      ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
      ctx.fillRect(x, cupY, cupW, cupH);

      if (fill > 0.01) {
        const fh = (cupH - 4) * fill;
        ctx.fillStyle = cfg.waterColorHex;
        ctx.fillRect(x + 2, cupY + cupH - 2 - fh, cupW - 4, fh);
        ctx.fillStyle = cfg.waterGlowHex;
        ctx.fillRect(x + 2, cupY + cupH - 2 - fh, cupW - 4, 2.5);
      }

      // Cup U-shaped glass rim
      ctx.strokeStyle = isWinner ? "#fde047" : "rgba(226, 232, 240, 0.65)";
      ctx.lineWidth = isWinner ? 3.2 : 2;
      ctx.beginPath();
      ctx.moveTo(x, cupY);
      ctx.lineTo(x, cupY + cupH);
      ctx.lineTo(x + cupW, cupY + cupH);
      ctx.lineTo(x + cupW, cupY);
      ctx.stroke();

      // Label A / B / C inside/below cup
      ctx.fillStyle = isWinner ? "#fde047" : "#f8fafc";
      ctx.font = `700 ${Math.round(cupW * 0.42)}px Georgia, "Times New Roman", serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(cup, cx, cupY + cupH * 0.52);
    }
  }
}
