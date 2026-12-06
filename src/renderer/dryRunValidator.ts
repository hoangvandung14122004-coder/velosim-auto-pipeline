import type { MathRaceJob } from "../planner/schemas.js";
import {
  MathRaceSimulation,
  type AudioEvent,
  type SideId,
} from "../templates/math-race-3d/simulation.js";

export interface DryRunResult {
  valid: boolean;
  durationSec: number;
  totalFrames: number;
  winner: SideId | null;
  peakActionFrame: number;
  audioEvents: AudioEvent[];
  reason?: string;
}

export function validateSimulationDryRun(
  job: MathRaceJob,
  maxSeconds = 55
): DryRunResult {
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
