import type { MathRaceJob, ScaleZoomConfig } from "../../planner/schemas.js";
import type { AudioEvent } from "../math-race-3d/simulation.js";

export interface ScaleLandmark {
  id: string;
  label: string;
  heightMm: number;
  colorHex: string;
  icon:
    | "dice"
    | "cat"
    | "human"
    | "house"
    | "eiffel"
    | "burj"
    | "everest"
    | "plane"
    | "space-line"
    | "iss"
    | "earth"
    | "moon"
    | "mars"
    | "sun"
    | "saturn"
    | "pluto"
    | "alpha-centauri"
    | "milky-way"
    | "universe";
  callout: string;
  highlightWord?: string;
  majorBreak?: boolean;
}

const MM_PER_LY = 9.46073047e18;

export const SCALE_LANDMARKS: ScaleLandmark[] = [
  {
    id: "dice",
    label: "Dice",
    heightMm: 16,
    colorHex: "#a5b4fc",
    icon: "dice",
    callout: "...every fold doubles it",
    highlightWord: "doubles",
  },
  {
    id: "cat",
    label: "Cat",
    heightMm: 300,
    colorHex: "#7dd3fc",
    icon: "cat",
    callout: "Already taller than a cat",
    highlightWord: "cat",
  },
  {
    id: "human",
    label: "You",
    heightMm: 1750,
    colorHex: "#67e8f9",
    icon: "human",
    callout: "Taller than a person",
    highlightWord: "person",
  },
  {
    id: "house",
    label: "House",
    heightMm: 9000,
    colorHex: "#fb923c",
    icon: "house",
    callout: "Taller than a house",
    highlightWord: "house",
  },
  {
    id: "eiffel",
    label: "Eiffel Tower",
    heightMm: 330_000,
    colorHex: "#fcd34d",
    icon: "eiffel",
    callout: "Past the Eiffel Tower",
    highlightWord: "Eiffel Tower",
  },
  {
    id: "burj",
    label: "Burj Khalifa",
    heightMm: 828_000,
    colorHex: "#7dd3fc",
    icon: "burj",
    callout: "Taller than the Burj Khalifa",
    highlightWord: "Burj Khalifa",
  },
  {
    id: "everest",
    label: "Everest",
    heightMm: 8_849_000,
    colorHex: "#cbd5e1",
    icon: "everest",
    callout: "Higher than Mount Everest",
    highlightWord: "Everest",
  },
  {
    id: "plane",
    label: "Cruising Jet",
    heightMm: 10_000_000,
    colorHex: "#38bdf8",
    icon: "plane",
    callout: "Above commercial airliners",
    highlightWord: "airliners",
  },
  {
    id: "space-line",
    label: "SPACE (100 km)",
    heightMm: 100_000_000,
    colorHex: "#94a3b8",
    icon: "space-line",
    callout: "Entering outer space",
    highlightWord: "space",
  },
  {
    id: "iss",
    label: "Space Station",
    heightMm: 408_000_000,
    colorHex: "#e2e8f0",
    icon: "iss",
    callout: "Past the Space Station...",
    highlightWord: "Space Station",
  },
  {
    id: "earth",
    label: "Earth Diameter",
    heightMm: 12_742_000_000,
    colorHex: "#60a5fa",
    icon: "earth",
    callout: "Wider than Earth itself",
    highlightWord: "Earth",
    majorBreak: true,
  },
  {
    id: "moon",
    label: "Moon",
    heightMm: 384_400_000_000,
    colorHex: "#5eead4",
    icon: "moon",
    callout: "THE MOON reached!",
    highlightWord: "MOON",
    majorBreak: true,
  },
  {
    id: "mars",
    label: "Mars",
    heightMm: 55_800_000_000_000,
    colorHex: "#fb923c",
    icon: "mars",
    callout: "MARS! Keep doubling...",
    highlightWord: "MARS!",
    majorBreak: true,
  },
  {
    id: "sun",
    label: "Sun",
    heightMm: 149_600_000_000_000,
    colorHex: "#fcd34d",
    icon: "sun",
    callout: "Past the Sun",
    highlightWord: "Sun",
    majorBreak: true,
  },
  {
    id: "saturn",
    label: "Saturn",
    heightMm: 1_200_000_000_000_000,
    colorHex: "#fbbf24",
    icon: "saturn",
    callout: "SATURN reached!",
    highlightWord: "SATURN",
    majorBreak: true,
  },
  {
    id: "pluto",
    label: "Pluto",
    heightMm: 5_910_000_000_000_000,
    colorHex: "#f9a8d4",
    icon: "pluto",
    callout: "Beyond Pluto's orbit",
    highlightWord: "Pluto",
    majorBreak: true,
  },
  {
    id: "alpha-centauri",
    label: "Alpha Centauri",
    heightMm: 4.37 * MM_PER_LY,
    colorHex: "#a78bfa",
    icon: "alpha-centauri",
    callout: "Interstellar: Alpha Centauri",
    highlightWord: "Alpha Centauri",
    majorBreak: true,
  },
  {
    id: "milky-way",
    label: "Milky Way",
    heightMm: 100_000 * MM_PER_LY,
    colorHex: "#7dd3fc",
    icon: "milky-way",
    callout: "Across the Milky Way",
    highlightWord: "Milky Way",
    majorBreak: true,
  },
  {
    id: "universe",
    label: "Observable Universe",
    heightMm: 93_000_000_000 * MM_PER_LY,
    colorHex: "#5eead4",
    icon: "universe",
    callout: "Bigger than the universe",
    highlightWord: "universe",
    majorBreak: true,
  },
];

export function formatDistanceMm(mm: number): string {
  if (!Number.isFinite(mm) || mm <= 0) return "0 mm";
  if (mm < 10) return `${mm.toFixed(mm < 1 ? 2 : 1)} mm`;
  if (mm < 1000) return `${(mm / 10).toFixed(mm < 100 ? 2 : 1)} cm`;
  const m = mm / 1000;
  if (m < 1000) return `${m.toFixed(m < 20 ? 1 : 0)} m`;
  const km = m / 1000;
  if (km < 1_000_000) return `${Math.round(km).toLocaleString("en-US")} km`;
  if (km < 1_000_000_000) return `${(km / 1_000_000).toFixed(1)} million km`;
  if (km < 100_000_000_000) return `${(km / 1_000_000_000).toFixed(2)} billion km`;

  const ly = mm / MM_PER_LY;
  if (ly < 1000) return `${ly.toFixed(ly < 20 ? 1 : 0)} light-years`;
  if (ly < 1_000_000) return `${Math.round(ly / 1000).toLocaleString("en-US")}k light-years`;
  if (ly < 1_000_000_000) return `${(ly / 1_000_000).toFixed(1)} million light-years`;
  return `${Math.round(ly / 1_000_000_000).toLocaleString("en-US")} billion light-years`;
}

export interface ShockwaveRing {
  alpha: number;
  radius: number;
}

export class ScaleZoomSimulation {
  public readonly config: ScaleZoomConfig;
  public readonly fps: number;
  public time = 0;
  public frame = 0;
  public done = false;
  public winner: string | null = null;

  public phase: "growing" | "climax" | "rewind" = "growing";
  public currentStepFloat = 0;
  public currentStepInt = 0;
  public thicknessMm: number;
  public viewHeightMm: number;
  public foldAnimProgress = 1;
  public shockwaves: ShockwaveRing[] = [];
  public activeCallout: { text: string; highlight?: string; color: string };
  public activeTargetMilestone: ScaleLandmark;
  public progressToTarget = 0;
  public audioEvents: AudioEvent[] = [];

  private readonly growDuration = 32.5;
  private readonly climaxDuration = 2.6;
  private readonly rewindDuration = 4.2;
  private readonly progressChain: ScaleLandmark[];
  private lastTriggeredStep = 0;
  private passedLandmarks = new Set<string>();
  private climaxAudioTriggered = false;

  constructor(private readonly job: MathRaceJob) {
    if (!job.scaleZoomConfig) {
      throw new Error(`Job ${job.jobId} missing scaleZoomConfig`);
    }
    this.config = job.scaleZoomConfig;
    this.fps = job.targetFps;
    this.thicknessMm = this.config.baseThicknessMm;
    this.viewHeightMm = this.config.baseThicknessMm * 14;
    this.activeCallout = {
      text: `Fold a ${this.config.baseUnitLabel} in half...`,
      highlight: this.config.baseUnitLabel,
      color: this.config.accentHex,
    };

    const hookTarget =
      SCALE_LANDMARKS.find((l) => l.id === this.config.hookMilestoneId) ??
      SCALE_LANDMARKS.find((l) => l.id === "mars")!;

    const cosmicChain = ["sun", "saturn", "pluto", "milky-way", "universe"]
      .map((id) => SCALE_LANDMARKS.find((l) => l.id === id)!)
      .filter((l) => l.heightMm > hookTarget.heightMm);

    this.progressChain = [hookTarget, ...cosmicChain];
    this.activeTargetMilestone = this.progressChain[0];
  }

  public step(): AudioEvent[] {
    if (this.done) return [];

    const dt = 1 / this.fps;
    this.frame += 1;
    this.time = this.frame * dt;
    const frameEvents: AudioEvent[] = [];

    if (this.phase === "growing") {
      const tNorm = Math.min(1, this.time / this.growDuration);
      // Smooth non-linear pace: readable start, punchy mid, hyper cosmic sprint
      const eased =
        tNorm < 0.2
          ? tNorm * 0.65
          : tNorm < 0.65
            ? 0.13 + (tNorm - 0.2) * 0.92
            : 0.544 + Math.pow((tNorm - 0.65) / 0.35, 1.08) * 0.456;
      this.currentStepFloat = eased * this.config.targetSteps;

      const stepInt = Math.floor(this.currentStepFloat);
      this.foldAnimProgress = this.currentStepFloat - stepInt;

      if (stepInt > this.lastTriggeredStep) {
        for (let s = this.lastTriggeredStep + 1; s <= stepInt; s++) {
          this.onStepAdvanced(s, frameEvents);
        }
        this.lastTriggeredStep = stepInt;
      }
      this.currentStepInt = stepInt;

      if (this.time >= this.growDuration) {
        this.currentStepFloat = this.config.targetSteps;
        this.currentStepInt = this.config.targetSteps;
        this.foldAnimProgress = 1;
        this.phase = "climax";
      }
    } else if (this.phase === "climax") {
      if (!this.climaxAudioTriggered) {
        this.climaxAudioTriggered = true;
        frameEvents.push({
          time: this.time,
          type: "shatter",
          side: "center",
          level: 9,
          intensity: 1,
          pan: 0,
        });
        this.shockwaves.push({ alpha: 1, radius: 0.18 });
      }
      if (this.time >= this.growDuration + this.climaxDuration) {
        this.phase = "rewind";
      }
    } else {
      const rewElapsed = this.time - (this.growDuration + this.climaxDuration);
      const rk = Math.min(1, rewElapsed / this.rewindDuration);
      const easeOut = 1 - Math.pow(1 - rk, 2.4);
      this.currentStepFloat =
        this.config.targetSteps - easeOut * Math.max(1, this.config.targetSteps - 6);
      this.currentStepInt = Math.max(0, Math.round(this.currentStepFloat));
      this.activeCallout = {
        text: `...all from one ${this.config.baseUnitLabel}`,
        highlight: this.config.baseUnitLabel,
        color: this.config.readoutHex,
      };
      if (rk >= 1) {
        this.winner = "universe";
        this.done = true;
      }
    }

    this.thicknessMm =
      this.config.baseThicknessMm * Math.pow(this.config.multiplier, this.currentStepFloat);
    const targetView = Math.max(
      this.thicknessMm * 1.52,
      this.config.baseThicknessMm * 14
    );
    // Smooth logarithmic camera zoom
    const logView = Math.log10(this.viewHeightMm);
    const logTarget = Math.log10(targetView);
    const nextLog = logView + (logTarget - logView) * Math.min(1, dt * 11);
    this.viewHeightMm = Math.pow(10, nextLog);

    this.updateMilestoneAndCallout();
    this.stepShockwaves(dt);

    if (frameEvents.length > 0) {
      this.audioEvents.push(...frameEvents);
    }
    return frameEvents;
  }

  private onStepAdvanced(stepNum: number, frameEvents: AudioEvent[]): void {
    const progress = stepNum / this.config.targetSteps;
    const hMm =
      this.config.baseThicknessMm * Math.pow(this.config.multiplier, stepNum);

    this.shockwaves.push({ alpha: 0.95, radius: 0.08 });
    if (this.shockwaves.length > 12) {
      this.shockwaves.shift();
    }

    let crossedMajor = false;
    for (const lm of SCALE_LANDMARKS) {
      if (!this.passedLandmarks.has(lm.id) && hMm >= lm.heightMm) {
        this.passedLandmarks.add(lm.id);
        if (lm.majorBreak) {
          crossedMajor = true;
        }
      }
    }

    if (crossedMajor) {
      frameEvents.push({
        time: this.time,
        type: "break",
        side: "center",
        level: Math.max(1, Math.min(9, Math.ceil(progress * 9))),
        intensity: 0.85,
        pan: 0,
      });
    } else {
      frameEvents.push({
        time: this.time,
        type: "pop",
        side: "center",
        level: Math.max(1, Math.min(9, 1 + (stepNum % 9))),
        intensity: 0.35 + progress * 0.4,
        pan: 0,
      });
    }
  }

  private updateMilestoneAndCallout(): void {
    if (this.phase === "growing") {
      let latestPassed: ScaleLandmark | undefined;
      for (const lm of SCALE_LANDMARKS) {
        if (this.thicknessMm >= lm.heightMm) {
          latestPassed = lm;
        }
      }
      if (latestPassed) {
        this.activeCallout = {
          text: latestPassed.callout,
          highlight: latestPassed.highlightWord,
          color: latestPassed.colorHex,
        };
      }
    } else if (this.phase === "climax") {
      const uni = SCALE_LANDMARKS[SCALE_LANDMARKS.length - 1];
      this.activeCallout = {
        text: `${this.config.targetSteps} folds: bigger than the universe`,
        highlight: "universe",
        color: uni.colorHex,
      };
    }

    const nextTarget =
      this.progressChain.find((m) => this.thicknessMm < m.heightMm) ??
      this.progressChain[this.progressChain.length - 1];
    this.activeTargetMilestone = nextTarget;

    const prevIdx = Math.max(0, this.progressChain.indexOf(nextTarget) - 1);
    const floorLog =
      this.progressChain.indexOf(nextTarget) === 0
        ? Math.log10(this.config.baseThicknessMm)
        : Math.log10(this.progressChain[prevIdx].heightMm);
    const ceilLog = Math.log10(nextTarget.heightMm);
    const curLog = Math.log10(Math.max(this.config.baseThicknessMm, this.thicknessMm));
    this.progressToTarget = Math.max(
      0,
      Math.min(1, (curLog - floorLog) / Math.max(0.01, ceilLog - floorLog))
    );
  }

  private stepShockwaves(dt: number): void {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += dt * 0.65;
      sw.alpha -= dt * 2.1;
      if (sw.alpha <= 0) {
        this.shockwaves.splice(i, 1);
      }
    }
  }
}
