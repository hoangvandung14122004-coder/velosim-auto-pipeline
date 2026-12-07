import type { MathRaceJob } from "../planner/schemas.js";
import {
  MathRaceSimulation,
  type AudioEvent,
} from "../templates/math-race-3d/simulation.js";
import { PhysicsPopSimulation } from "../templates/physics-pop/simulation.js";
import { WreckingRevealSimulation } from "../templates/wrecking-reveal-3d/simulation.js";
import { MazeFillSimulation } from "../templates/maze-fill/simulation.js";

export interface DryRunResult {
  valid: boolean;
  durationSec: number;
  totalFrames: number;
  winner: string | null;
  peakActionFrame: number;
  audioEvents: AudioEvent[];
  reason?: string;
}

function validateMathRaceDryRun(job: MathRaceJob, maxSeconds: number): DryRunResult {
  const sim = new MathRaceSimulation(job);
  const maxFrames = Math.ceil(maxSeconds * job.targetFps);

  let peakActionFrame = Math.floor(job.targetFps * 8);
  let bestActionScore = -1;

  for (let f = 0; f < maxFrames; f++) {
    const events = sim.step();

    for (const ball of sim.left.balls) {
      if (Number.isNaN(ball.x) || Number.isNaN(ball.y)) {
        return {
          valid: false,
          durationSec: sim.time,
          totalFrames: sim.frame,
          winner: sim.winner,
          peakActionFrame,
          audioEvents: sim.audioEvents,
          reason: "NaN ball coordinate detected",
        };
      }
    }

    const actionScore =
      events.length * 10 +
      sim.shards.length +
      (sim.left.level >= 6 || sim.right.level >= 6 ? 15 : 0);
    if (actionScore > bestActionScore && sim.winner === null) {
      bestActionScore = actionScore;
      peakActionFrame = f;
    }

    if (sim.done) {
      break;
    }
  }

  if (sim.winner === null) {
    return {
      valid: false,
      durationSec: sim.time,
      totalFrames: sim.frame,
      winner: null,
      peakActionFrame,
      audioEvents: sim.audioEvents,
      reason: `No winner reached within ${maxSeconds}s (left L${sim.left.level}, right L${sim.right.level})`,
    };
  }

  if (sim.time < 12) {
    return {
      valid: false,
      durationSec: sim.time,
      totalFrames: sim.frame,
      winner: sim.winner,
      peakActionFrame,
      audioEvents: sim.audioEvents,
      reason: `Duration too short (${sim.time.toFixed(1)}s < 12s)`,
    };
  }

  if (sim.time > 52) {
    return {
      valid: false,
      durationSec: sim.time,
      totalFrames: sim.frame,
      winner: sim.winner,
      peakActionFrame,
      audioEvents: sim.audioEvents,
      reason: `Duration too long (${sim.time.toFixed(1)}s > 52s)`,
    };
  }

  return {
    valid: true,
    durationSec: Number(sim.time.toFixed(3)),
    totalFrames: sim.frame,
    winner: sim.winner,
    peakActionFrame,
    audioEvents: sim.audioEvents,
  };
}

function validatePhysicsPopDryRun(job: MathRaceJob, maxSeconds: number): DryRunResult {
  const sim = new PhysicsPopSimulation(job);
  const maxFrames = Math.ceil(maxSeconds * job.targetFps);
  let peakActionFrame = Math.floor(job.targetFps * 12);

  for (let f = 0; f < maxFrames; f++) {
    sim.step();

    for (const ball of sim.balls) {
      if (Number.isNaN(ball.x) || Number.isNaN(ball.y)) {
        return {
          valid: false,
          durationSec: sim.time,
          totalFrames: sim.frame,
          winner: null,
          peakActionFrame,
          audioEvents: sim.audioEvents,
          reason: "NaN ball coordinate detected in physics-pop",
        };
      }
    }

    if (!sim.shattered && sim.stress >= 0.88) {
      peakActionFrame = f;
    }

    if (sim.done) {
      break;
    }
  }

  if (!sim.shattered) {
    return {
      valid: false,
      durationSec: sim.time,
      totalFrames: sim.frame,
      winner: null,
      peakActionFrame,
      audioEvents: sim.audioEvents,
      reason: `Chamber did not shatter within ${maxSeconds}s`,
    };
  }

  if (sim.time < 14 || sim.time > 48) {
    return {
      valid: false,
      durationSec: sim.time,
      totalFrames: sim.frame,
      winner: "shatter",
      peakActionFrame,
      audioEvents: sim.audioEvents,
      reason: `Physics-pop duration out of range (${sim.time.toFixed(1)}s)`,
    };
  }

  return {
    valid: true,
    durationSec: Number(sim.time.toFixed(3)),
    totalFrames: sim.frame,
    winner: "shatter",
    peakActionFrame,
    audioEvents: sim.audioEvents,
  };
}

function validateWreckingRevealDryRun(job: MathRaceJob, maxSeconds: number): DryRunResult {
  const sim = new WreckingRevealSimulation(job);
  const maxFrames = Math.ceil(maxSeconds * job.targetFps);
  let peakActionFrame = Math.floor(job.targetFps * 10);
  let pickedThumb = false;

  for (let f = 0; f < maxFrames; f++) {
    sim.step();

    // Capture thumbnail at 55-75% showing mid-swing so it hooks curiosity without spoiling the full picture!
    if (!pickedThumb && sim.percentShowing >= 55 && sim.percentShowing <= 78) {
      peakActionFrame = f;
      pickedThumb = true;
    }

    if (sim.done) {
      break;
    }
  }

  if (sim.percentShowing < 100) {
    return {
      valid: false,
      durationSec: sim.time,
      totalFrames: sim.frame,
      winner: null,
      peakActionFrame,
      audioEvents: sim.audioEvents,
      reason: `Wall only ${sim.percentShowing}% cleared within ${maxSeconds}s`,
    };
  }

  if (sim.time < 16 || sim.time > 52) {
    return {
      valid: false,
      durationSec: sim.time,
      totalFrames: sim.frame,
      winner: "revealed",
      peakActionFrame,
      audioEvents: sim.audioEvents,
      reason: `Wrecking-reveal duration out of range (${sim.time.toFixed(1)}s)`,
    };
  }

  return {
    valid: true,
    durationSec: Number(sim.time.toFixed(3)),
    totalFrames: sim.frame,
    winner: "revealed",
    peakActionFrame,
    audioEvents: sim.audioEvents,
  };
}

function validateMazeFillDryRun(job: MathRaceJob, maxSeconds: number): DryRunResult {
  const sim = new MazeFillSimulation(job);
  const maxFrames = Math.ceil(maxSeconds * job.targetFps);
  let peakActionFrame = Math.floor(job.targetFps * 14);
  let pickedThumb = false;

  for (let f = 0; f < maxFrames; f++) {
    sim.step();

    for (const val of sim.fillLevels) {
      if (Number.isNaN(val)) {
        return {
          valid: false,
          durationSec: sim.time,
          totalFrames: sim.frame,
          winner: null,
          peakActionFrame,
          audioEvents: sim.audioEvents,
          reason: "NaN fill level detected in maze-fill",
        };
      }
    }

    if (!pickedThumb && sim.percentFilled >= 65 && sim.percentFilled <= 78) {
      peakActionFrame = f;
      pickedThumb = true;
    }

    if (sim.done) {
      break;
    }
  }

  if (!sim.done || sim.percentFilled < 95) {
    return {
      valid: false,
      durationSec: sim.time,
      totalFrames: sim.frame,
      winner: null,
      peakActionFrame,
      audioEvents: sim.audioEvents,
      reason: `Maze only ${sim.percentFilled}% filled within ${maxSeconds}s`,
    };
  }

  if (sim.config.mode === "abc-cups" && sim.winningCup === null) {
    return {
      valid: false,
      durationSec: sim.time,
      totalFrames: sim.frame,
      winner: null,
      peakActionFrame,
      audioEvents: sim.audioEvents,
      reason: "abc-cups maze did not determine a winning cup",
    };
  }

  if (sim.time < 16 || sim.time > 48) {
    return {
      valid: false,
      durationSec: sim.time,
      totalFrames: sim.frame,
      winner: sim.winningCup ? `cup-${sim.winningCup}` : "filled",
      peakActionFrame,
      audioEvents: sim.audioEvents,
      reason: `Maze-fill duration out of range (${sim.time.toFixed(1)}s)`,
    };
  }

  return {
    valid: true,
    durationSec: Number(sim.time.toFixed(3)),
    totalFrames: sim.frame,
    winner: sim.winningCup ? `cup-${sim.winningCup}` : "filled",
    peakActionFrame,
    audioEvents: sim.audioEvents,
  };
}

export function validateSimulationDryRun(
  job: MathRaceJob,
  maxSeconds = 55
): DryRunResult {
  if (job.template === "physics-pop") {
    return validatePhysicsPopDryRun(job, maxSeconds);
  }
  if (job.template === "wrecking-reveal-3d") {
    return validateWreckingRevealDryRun(job, maxSeconds);
  }
  if (job.template === "maze-fill") {
    return validateMazeFillDryRun(job, maxSeconds);
  }
  return validateMathRaceDryRun(job, maxSeconds);
}
