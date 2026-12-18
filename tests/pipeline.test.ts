import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  assertCloudOrForceLocal,
  buildCloudTriggerPayload,
} from "../src/cloud/cloudTrigger.js";
import {
  getNextGoldenSlotUtc,
  popNextGoldenQueueItem,
  saveGoldenQueue,
} from "../src/cloud/goldenSchedule.js";
import {
  generateMathRaceJob,
  loadHistory,
  pickNextMatchup,
  pickNextTemplate,
  recordPlannedJobInHistory,
} from "../src/planner/ideaGenerator.js";
import {
  MATH_MATCHUPS,
  calibratePlateHPs,
  evaluateExpr,
} from "../src/planner/mathMatchups.js";
import { PHYSICS_POP_SCENARIOS } from "../src/planner/physicsPopScenarios.js";
import { MAZE_FILL_SCENARIOS } from "../src/planner/mazeFillScenarios.js";
import { SCALE_ZOOM_SCENARIOS } from "../src/planner/scaleZoomScenarios.js";
import { MathRaceJobSchema, type CustomRemixSpec, type HistoryRecord } from "../src/planner/schemas.js";
import { formatSeoPackMarkdown } from "../src/planner/seoEngine.js";
import { WRECKING_REVEAL_SCENARIOS } from "../src/planner/wreckingRevealScenarios.js";
import { validateSimulationDryRun } from "../src/renderer/dryRunValidator.js";
import {
  pickUnusedV2AutoScenario,
  registerV2Blueprint,
} from "../src/planner/v2Library.js";
import { PhysicsPopSimulation } from "../src/templates/physics-pop/simulation.js";
import { WreckingRevealSimulation } from "../src/templates/wrecking-reveal-3d/simulation.js";

describe("Math Matchups & Evaluators", () => {
  it("evaluates 3^n, n!, constants, and n^n accurately", () => {
    expect(evaluateExpr("pow_3_n", 1)).toBe(3);
    expect(evaluateExpr("pow_3_n", 9)).toBe(19683);
    expect(evaluateExpr("factorial_n", 1)).toBe(1);
    expect(evaluateExpr("factorial_n", 6)).toBe(720);
    expect(evaluateExpr("factorial_n", 9)).toBe(362880);
    expect(evaluateExpr("const_999", 5)).toBe(999);
    expect(evaluateExpr("const_10000", 9)).toBe(10000);
    expect(evaluateExpr("const_50000", 5)).toBe(50000);
    expect(evaluateExpr("factorial_n_plus_3", 1)).toBe(24);
    expect(evaluateExpr("factorial_n_plus_3", 4)).toBe(5040);
    expect(evaluateExpr("pow_n_n", 4)).toBe(256);
  });

  it("has at least 20 curated matchups with monotonic plate HPs", () => {
    expect(MATH_MATCHUPS.length).toBeGreaterThanOrEqual(20);
    for (const m of MATH_MATCHUPS) {
      const hps = calibratePlateHPs(m);
      expect(hps).toHaveLength(9);
      for (let i = 1; i < hps.length; i++) {
        expect(hps[i]).toBeGreaterThanOrEqual(hps[i - 1]);
      }
    }
  });
});

describe("Planner & History Deduplication", () => {
  it("generates valid schema jobs and rotates unused matchups", async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "vnd-plan-"));
    fs.mkdirSync(path.join(tmpRoot, "config"), { recursive: true });
    fs.mkdirSync(path.join(tmpRoot, "data"), { recursive: true });
    fs.copyFileSync(
      path.join(process.cwd(), "config", "brand.json"),
      path.join(tmpRoot, "config", "brand.json")
    );
    fs.writeFileSync(
      path.join(tmpRoot, "data", "history.json"),
      JSON.stringify({ usedMatchupIds: [], jobs: [] }),
      "utf8"
    );

    const job1 = await generateMathRaceJob({ rootDir: tmpRoot });
    expect(() => MathRaceJobSchema.parse(job1)).not.toThrow();
    expect(job1.matchupId).toBe(MATH_MATCHUPS[0].id);

    recordPlannedJobInHistory(tmpRoot, job1, {
      winner: "right",
      durationSec: 22.5,
    });

    const job2 = await generateMathRaceJob({ rootDir: tmpRoot });
    expect(job2.matchupId).toBe(MATH_MATCHUPS[1].id);
    expect(job2.palette.id).not.toBe(job1.palette.id);

    recordPlannedJobInHistory(tmpRoot, job2, {
      winner: "left",
      durationSec: 21.0,
    });

    const hist = loadHistory(tmpRoot);
    expect(hist.usedMatchupIds).toEqual([
      MATH_MATCHUPS[0].id,
      MATH_MATCHUPS[1].id,
    ]);

    const allUsedIds = MATH_MATCHUPS.map((m) => m.id);
    const proceduralPick = pickNextMatchup({
      usedMatchupIds: allUsedIds,
      jobs: Array.from({ length: MATH_MATCHUPS.length }, (_, i) => ({
        jobId: `job-${i}`,
        matchupId: MATH_MATCHUPS[i].id,
        createdAt: new Date().toISOString(),
      })),
    });
    expect(allUsedIds).not.toContain(proceduralPick.matchup.id);
    expect(proceduralPick.matchup.id).toMatch(/^proc-/);

    expect(() =>
      pickNextMatchup(
        {
          usedMatchupIds: [MATH_MATCHUPS[0].id],
          jobs: [],
        },
        MATH_MATCHUPS[0].id,
        { forbidRepeat: true }
      )
    ).toThrow(/already used/);

    // Verify recordPlannedJobInHistory never resets usedMatchupIds
    const fullHistoryDir = fs.mkdtempSync(path.join(os.tmpdir(), "vnd-full-"));
    fs.mkdirSync(path.join(fullHistoryDir, "data"), { recursive: true });
    fs.writeFileSync(
      path.join(fullHistoryDir, "data", "history.json"),
      JSON.stringify({ usedMatchupIds: allUsedIds, jobs: [] }),
      "utf8"
    );
    const procJob = await generateMathRaceJob({ rootDir: tmpRoot, matchupId: MATH_MATCHUPS[2].id });
    procJob.matchupId = proceduralPick.matchup.id;
    recordPlannedJobInHistory(fullHistoryDir, procJob);
    const updatedFull = loadHistory(fullHistoryDir);
    expect(updatedFull.usedMatchupIds.length).toBe(allUsedIds.length + 1);
    expect(updatedFull.usedMatchupIds).toContain(proceduralPick.matchup.id);
  });
});

describe("Deterministic Simulation Dry-Run QA", () => {
  it("passes dry-run QA for 3n-vs-n-factorial with right winning", async () => {
    const job = await generateMathRaceJob({
      rootDir: process.cwd(),
      matchupId: "3n-vs-n-factorial",
      width: 720,
      height: 1280,
      fps: 30,
      allowRepeat: true,
    });
    const qa = validateSimulationDryRun(job);
    expect(qa.valid).toBe(true);
    expect(qa.winner).toBe("right");
    expect(qa.durationSec).toBeGreaterThanOrEqual(40);
    expect(qa.durationSec).toBeLessThanOrEqual(75);
    expect(qa.audioEvents.length).toBeGreaterThan(20);
  });

  it("passes dry-run QA across all curated matchups", async () => {
    for (const m of MATH_MATCHUPS) {
      const job = await generateMathRaceJob({
        rootDir: process.cwd(),
        matchupId: m.id,
        width: 720,
        height: 1280,
        fps: 30,
        allowRepeat: true,
      });
      const qa = validateSimulationDryRun(job);
      expect(qa.valid, `Matchup ${m.id} failed QA: ${qa.reason}`).toBe(true);
    }
  });
});

describe("Platform SEO Engine", () => {
  it("produces compliant SEO titles, tags, hashtags, and altText across all matchups", async () => {
    for (const m of MATH_MATCHUPS) {
      const job = await generateMathRaceJob({
        rootDir: process.cwd(),
        matchupId: m.id,
        allowRepeat: true,
      });
      const { youtube, tiktok, instagram, facebook, pinterest } = job.captions;

      expect(youtube.title.length).toBeLessThanOrEqual(70);
      expect((youtube.tags ?? []).length).toBeGreaterThanOrEqual(10);
      expect(youtube.pinnedComment?.length).toBeGreaterThan(10);

      expect(tiktok.title.length).toBeLessThanOrEqual(100);
      expect(tiktok.hashtags.length).toBeLessThanOrEqual(6);
      expect(tiktok.description).toContain("YouTube");

      expect(instagram.hashtags.length).toBeLessThanOrEqual(8);
      expect(instagram.description).toContain("YouTube");

      expect(facebook.hashtags.length).toBeLessThanOrEqual(5);
      expect(facebook.description).toContain("YouTube");
      expect(facebook.description).toContain("https://www.youtube.com/@velosim");

      expect(pinterest.title.length).toBeLessThanOrEqual(95);
      expect(pinterest.hashtags).toHaveLength(0);
      expect(pinterest.description).not.toContain("#");
      expect(pinterest.description).toContain("YouTube");
      expect((pinterest.altText ?? "").length).toBeGreaterThanOrEqual(40);
    }
  });

  it("formats a complete 5-platform seo_pack.md markdown", async () => {
    const job = await generateMathRaceJob({
      rootDir: process.cwd(),
      matchupId: "3n-vs-n-factorial",
      allowRepeat: true,
    });
    const md = formatSeoPackMarkdown(job);
    expect(md).toContain("## 1. YouTube Shorts");
    expect(md).toContain("## 2. TikTok");
    expect(md).toContain("## 3. Instagram Reels");
    expect(md).toContain("## 4. Facebook Reels");
    expect(md).toContain("## 5. Pinterest Video Pin");
    expect(md).toContain("Level 7");
  });
});

describe("Cloud Dispatch & Local Render Guard", () => {
  it("blocks local rendering unless GITHUB_ACTIONS=true or --force-local", () => {
    const prevEnv = process.env.GITHUB_ACTIONS;
    delete process.env.GITHUB_ACTIONS;
    try {
      expect(() => assertCloudOrForceLocal([], "render")).toThrow(/LocalRenderGuard/);
      expect(() => assertCloudOrForceLocal(["--force-local"], "render")).not.toThrow();
      process.env.GITHUB_ACTIONS = "true";
      expect(() => assertCloudOrForceLocal([], "cloud-worker")).not.toThrow();
    } finally {
      if (prevEnv === undefined) delete process.env.GITHUB_ACTIONS;
      else process.env.GITHUB_ACTIONS = prevEnv;
    }
  });

  it("builds non-repeating cloud trigger payloads and rejects used matchups", () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "vnd-cloud-"));
    fs.mkdirSync(path.join(tmpRoot, "data"), { recursive: true });
    fs.writeFileSync(
      path.join(tmpRoot, "data", "history.json"),
      JSON.stringify({
        usedMatchupIds: [MATH_MATCHUPS[0].id],
        jobs: [],
      }),
      "utf8"
    );

    const payload = buildCloudTriggerPayload(tmpRoot, { dryRunPublish: true });
    expect(payload.matchupId).toBe(MATH_MATCHUPS[1].id);
    expect(payload.dryRunPublish).toBe(true);
    expect(payload.requestId).toContain(MATH_MATCHUPS[1].id);

    expect(() =>
      buildCloudTriggerPayload(tmpRoot, { matchupId: MATH_MATCHUPS[0].id })
    ).toThrow(/already used/);
  });

  it("computes the next Golden Hour slot (08:00 & 21:00 VN) with 12-min pre-render lead", () => {
    const slotMorning = getNextGoldenSlotUtc(new Date("2026-12-07T00:10:00.000Z"));
    expect(slotMorning.publishAt.toISOString()).toBe("2026-12-07T01:00:00.000Z");

    // 00:50 UTC is past the 00:48 pre-render cron, so it skips to 14:00 UTC (21:00 VN)
    const slotNight = getNextGoldenSlotUtc(new Date("2026-12-07T00:50:00.000Z"));
    expect(slotNight.publishAt.toISOString()).toBe("2026-12-07T14:00:00.000Z");

    const slotNextMorning = getNextGoldenSlotUtc(new Date("2026-12-07T15:00:00.000Z"));
    expect(slotNextMorning.publishAt.toISOString()).toBe("2026-12-08T01:00:00.000Z");
  });

  it("reserves queued Golden Hour matchups from immediate /v and pops FIFO", () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "vnd-golden-"));
    fs.mkdirSync(path.join(tmpRoot, "data"), { recursive: true });
    fs.writeFileSync(
      path.join(tmpRoot, "data", "history.json"),
      JSON.stringify({
        usedMatchupIds: [MATH_MATCHUPS[0].id],
        jobs: [],
      }),
      "utf8"
    );

    saveGoldenQueue(tmpRoot, [
      {
        queueId: "golden-test-1",
        matchupId: MATH_MATCHUPS[1].id,
        dryRunPublish: false,
        targetPublishUtc: "2026-12-07T14:00:00.000Z",
        targetPublishVn: "2026-12-07 21:00 (Giờ VN)",
        slotLabel: "21:00 VN",
        queuedAt: new Date().toISOString(),
      },
    ]);

    // Immediate /v should skip MATH_MATCHUPS[1] because it is reserved in golden_queue.json
    const immediate = buildCloudTriggerPayload(tmpRoot);
    expect(immediate.matchupId).toBe(MATH_MATCHUPS[2].id);

    const popped = popNextGoldenQueueItem(tmpRoot);
    expect(popped?.matchupId).toBe(MATH_MATCHUPS[1].id);
    expect(popNextGoldenQueueItem(tmpRoot)).toBeNull();
  });
});

describe("Multi-Genre Templates (@physics.pop & @hushed_motion)", () => {
  it("passes dry-run QA and SEO checks across all 8 physics-pop variants", async () => {
    const representativeIds = [
      "pop-planetary-candy-crunch",
      "pop-rings-5layer-neon",
      "pop-hex-overpressure",
      "pop-mixer-dual-turbine",
      "pop-crusher-twin-steel",
      "pop-press-hydraulic-candy",
      "pop-claw-arctic-surge",
      "pop-double-pendulum-ember-prisms",
    ];
    for (const id of representativeIds) {
      const job = await generateMathRaceJob({
        rootDir: process.cwd(),
        template: "physics-pop",
        matchupId: id,
        width: 720,
        height: 1280,
        fps: 30,
        allowRepeat: true,
      });
      const qa = validateSimulationDryRun(job);
      expect(qa.valid, `physics-pop ${id} failed QA: ${qa.reason}`).toBe(true);
      expect(qa.winner).toBe("shatter");
      expect(qa.durationSec).toBeGreaterThanOrEqual(45);
      expect(qa.durationSec).toBeLessThanOrEqual(75);
      expect(job.captions.youtube.title.length).toBeLessThanOrEqual(70);
      expect(job.captions.pinterest.description).not.toContain("#");
    }
    expect(PHYSICS_POP_SCENARIOS.length).toBeGreaterThanOrEqual(31);

    const pendJob = await generateMathRaceJob({
      rootDir: process.cwd(),
      template: "physics-pop",
      matchupId: "pop-double-pendulum-ember-prisms",
      width: 720,
      height: 1280,
      fps: 30,
      allowRepeat: true,
    });
    const pendQa = validateSimulationDryRun(pendJob);
    expect(pendQa.valid).toBe(true);
    expect(pendQa.winner).toBe("shatter");
    expect(pendQa.audioEvents.length).toBeGreaterThanOrEqual(60);

    const clawJob = await generateMathRaceJob({
      rootDir: process.cwd(),
      template: "physics-pop",
      matchupId: "pop-claw-arctic-surge",
      width: 720,
      height: 1280,
      fps: 30,
      allowRepeat: true,
    });
    const clawSim = new PhysicsPopSimulation(clawJob);
    while (!clawSim.done && clawSim.frame < 30 * 70) {
      clawSim.step();
    }
    expect(clawSim.done).toBe(true);
    expect(clawSim.clawGrabsCompleted).toBe(12);
    expect(clawSim.clawLogicalBalls).toBeGreaterThan(1000);
  });

  it("passes dry-run QA and spoiler-free SEO checks for wrecking-reveal-3d", async () => {
    const sampleIds = ["reveal-lighthouse-coast", "reveal-space-rocket", "reveal-saturn-rings"];
    for (const id of sampleIds) {
      const job = await generateMathRaceJob({
        rootDir: process.cwd(),
        template: "wrecking-reveal-3d",
        matchupId: id,
        width: 720,
        height: 1280,
        fps: 30,
        allowRepeat: true,
      });
      const qa = validateSimulationDryRun(job);
      expect(qa.valid, `wrecking-reveal ${id} failed QA: ${qa.reason}`).toBe(true);
      expect(qa.winner).toBe("revealed");
      expect(qa.durationSec).toBeGreaterThanOrEqual(45);
      expect(qa.durationSec).toBeLessThanOrEqual(75);

      // Spoiler-free verification: revealName must never appear in titles/captions
      const revealName = job.wreckingRevealConfig!.revealName.toLowerCase();
      expect(job.captions.youtube.title.toLowerCase()).not.toContain(revealName);
      expect(job.captions.tiktok.description.toLowerCase()).not.toContain(revealName);
      expect(job.captions.instagram.description.toLowerCase()).not.toContain(revealName);
      expect(job.captions.facebook.description.toLowerCase()).not.toContain(revealName);
      expect(job.captions.pinterest.description.toLowerCase()).not.toContain(revealName);
      expect(job.captions.pinterest.description).not.toContain("#");
    }
    expect(WRECKING_REVEAL_SCENARIOS.length).toBeGreaterThanOrEqual(20);

    const revealJob = await generateMathRaceJob({
      rootDir: process.cwd(),
      template: "wrecking-reveal-3d",
      matchupId: "reveal-lighthouse-coast",
      width: 720,
      height: 1280,
      fps: 30,
      allowRepeat: true,
    });
    const sim = new WreckingRevealSimulation(revealJob);
    expect(sim.standingBricks).toBe(sim.totalBricks);
    for (let i = 0; i < 200; i++) sim.step();
    expect(sim.standingBricks).toBeLessThan(sim.totalBricks);
  });

  it("passes dry-run QA and spoiler-free SEO checks for maze-fill across all 3 modes", async () => {
    const sampleIds = [
      "maze-hourglass-cyan",
      "maze-oval-midnight",
      "maze-cups-amber-1",
    ];
    for (const id of sampleIds) {
      const job = await generateMathRaceJob({
        rootDir: process.cwd(),
        template: "maze-fill",
        matchupId: id,
        width: 720,
        height: 1280,
        fps: 30,
        allowRepeat: true,
      });
      const qa = validateSimulationDryRun(job);
      expect(qa.valid, `maze-fill ${id} failed QA: ${qa.reason}`).toBe(true);
      expect(qa.durationSec).toBeGreaterThanOrEqual(45);
      expect(qa.durationSec).toBeLessThanOrEqual(75);
      expect(job.captions.youtube.title.length).toBeLessThanOrEqual(70);
      expect(job.captions.pinterest.description).not.toContain("#");
      if (job.mazeFillConfig?.mode === "abc-cups") {
        expect(qa.winner).toMatch(/^cup-[ABC]$/);
        const winnerLetter = qa.winner!.replace("cup-", "");
        expect(job.captions.youtube.title).not.toContain(`Cup ${winnerLetter} wins`);
      } else {
        expect(qa.winner).toBe("filled");
      }
    }
    expect(MAZE_FILL_SCENARIOS.length).toBeGreaterThanOrEqual(15);
  });

  it("passes dry-run QA and SEO checks for scale-zoom", async () => {
    for (const id of ["scale-fold-saturn-obsidian", "scale-fold-sun-emerald"]) {
      const job = await generateMathRaceJob({
        rootDir: process.cwd(),
        template: "scale-zoom",
        matchupId: id,
        width: 720,
        height: 1280,
        fps: 30,
        allowRepeat: true,
      });
      const qa = validateSimulationDryRun(job);
      expect(qa.valid, `scale-zoom ${id} failed QA: ${qa.reason}`).toBe(true);
      expect(qa.winner).toBe("universe");
      expect(qa.durationSec).toBeGreaterThanOrEqual(35);
      expect(qa.durationSec).toBeLessThanOrEqual(60);
      expect(job.captions.youtube.title.length).toBeLessThanOrEqual(70);
      expect(job.captions.pinterest.description).not.toContain("#");
    }
    expect(SCALE_ZOOM_SCENARIOS.length).toBeGreaterThanOrEqual(6);
  });

  it("passes dry-run QA and SEO checks for kinetic-helix-3d", async () => {
    for (const id of ["helix-obsidian-gold-hex", "helix-cobalt-copper-oct"]) {
      const job = await generateMathRaceJob({
        rootDir: process.cwd(),
        template: "kinetic-helix-3d",
        matchupId: id,
        width: 720,
        height: 1280,
        fps: 30,
        allowRepeat: true,
      });
      const qa = validateSimulationDryRun(job);
      expect(qa.valid, `kinetic-helix-3d ${id} failed QA: ${qa.reason}`).toBe(true);
      expect(qa.winner).toBe("locked");
      expect(qa.durationSec).toBeGreaterThanOrEqual(45);
      expect(qa.durationSec).toBeLessThanOrEqual(75);
      expect(qa.audioEvents.length).toBeGreaterThanOrEqual(25);
      expect(job.captions.youtube.title.length).toBeLessThanOrEqual(70);
      expect(job.captions.pinterest.description).not.toContain("#");
    }
  });

  it("passes dry-run QA and SEO checks for pendulum-wave-3d", async () => {
    for (const id of ["pendulum-sapphire-octa-9", "pendulum-emerald-icosa-10"]) {
      const job = await generateMathRaceJob({
        rootDir: process.cwd(),
        template: "pendulum-wave-3d",
        matchupId: id,
        width: 720,
        height: 1280,
        fps: 30,
        allowRepeat: true,
      });
      const qa = validateSimulationDryRun(job);
      expect(qa.valid, `pendulum-wave-3d ${id} failed QA: ${qa.reason}`).toBe(true);
      expect(qa.winner).toBe("synced");
      expect(qa.durationSec).toBeGreaterThanOrEqual(45);
      expect(qa.durationSec).toBeLessThanOrEqual(60);
      expect(qa.audioEvents.length).toBeGreaterThanOrEqual(40);
      expect(job.captions.youtube.title.length).toBeLessThanOrEqual(70);
      expect(job.captions.pinterest.description).not.toContain("#");
    }
  });

  it("auto-rotates cleanly across all 7 genres without repeats", async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "vnd-rotate-"));
    fs.mkdirSync(path.join(tmpRoot, "config"), { recursive: true });
    fs.mkdirSync(path.join(tmpRoot, "data"), { recursive: true });
    fs.copyFileSync(
      path.join(process.cwd(), "config", "brand.json"),
      path.join(tmpRoot, "config", "brand.json")
    );
    fs.writeFileSync(
      path.join(tmpRoot, "data", "history.json"),
      JSON.stringify({ usedMatchupIds: [], jobs: [] }),
      "utf8"
    );

    const templates: string[] = [];
    const ids: string[] = [];
    for (let i = 0; i < 8; i++) {
      const job = await generateMathRaceJob({
        rootDir: tmpRoot,
        autoRotateTemplates: true,
      });
      templates.push(job.template);
      ids.push(job.matchupId);
      recordPlannedJobInHistory(tmpRoot, job);
    }

    expect(templates).toEqual([
      "math-race-3d",
      "physics-pop",
      "wrecking-reveal-3d",
      "maze-fill",
      "scale-zoom",
      "kinetic-helix-3d",
      "pendulum-wave-3d",
      "math-race-3d",
    ]);
    expect(new Set(ids).size).toBe(8);
  });

  it("defaults to 60fps 2K output and passes 60fps dry-run QA across all 7 templates", async () => {
    const defaultJob = await generateMathRaceJob({
      rootDir: process.cwd(),
      matchupId: "3n-vs-n-factorial",
      allowRepeat: true,
    });
    expect(defaultJob.targetFps).toBe(60);
    expect(defaultJob.width).toBe(1080);
    expect(defaultJob.height).toBe(1920);
    expect(defaultJob.outputWidth).toBe(1440);
    expect(defaultJob.outputHeight).toBe(2560);
    expect(defaultJob.videoCrf).toBe(15);
    expect(defaultJob.videoPreset).toBe("medium");

    const samples: Array<{
      template:
        | "math-race-3d"
        | "physics-pop"
        | "wrecking-reveal-3d"
        | "maze-fill"
        | "scale-zoom"
        | "kinetic-helix-3d"
        | "pendulum-wave-3d";
      matchupId: string;
    }> = [
      { template: "math-race-3d", matchupId: "3n-vs-n-factorial" },
      { template: "physics-pop", matchupId: "pop-planetary-candy-crunch" },
      { template: "wrecking-reveal-3d", matchupId: "reveal-lighthouse-coast" },
      { template: "maze-fill", matchupId: "maze-hourglass-cyan" },
      { template: "scale-zoom", matchupId: "scale-fold-saturn-obsidian" },
      { template: "kinetic-helix-3d", matchupId: "helix-obsidian-gold-hex" },
      { template: "pendulum-wave-3d", matchupId: "pendulum-sapphire-octa-9" },
    ];

    for (const s of samples) {
      const job = await generateMathRaceJob({
        rootDir: process.cwd(),
        template: s.template,
        matchupId: s.matchupId,
        fps: 60,
        allowRepeat: true,
      });
      const qa = validateSimulationDryRun(job);
      expect(qa.valid, `60fps QA failed for ${s.template}: ${qa.reason}`).toBe(true);
    }
  });
});

describe("/v2 Custom Remix Pipeline", () => {
  it("validates, plans, dry-runs, and packages custom remixes without repeats", async () => {
    const mathRemix: CustomRemixSpec = {
      id: "remix-test-5n-vs-factorial",
      sourceUrl: "https://www.instagram.com/reel/example-math/",
      transformationNotes: [
        "Changed constant swarm to 5^n vs n!",
        "Flipped palette to violet-vs-lime",
      ],
      template: "math-race-3d",
      title: "5ⁿ Swarm vs n! Remix",
      hook: "5ⁿ Balls vs n! Power — Completely flipped ending!",
      paletteId: "violet-vs-lime",
      musicalScale: "lydian",
      left: {
        label: "5ⁿ Balls",
        subtitle: "More Balls (Power = 1)",
        formulaHtml: "5<sup>n</sup>",
        formulaText: "5^n",
        ballsExpr: "pow_5_n",
        powerExpr: "const_1",
      },
      right: {
        label: "n! Power",
        subtitle: "1 Ball (More Power)",
        formulaHtml: "n!",
        formulaText: "n!",
        ballsExpr: "const_1",
        powerExpr: "factorial_n",
      },
    };

    const popRemix: CustomRemixSpec = {
      id: "remix-test-crusher-emerald",
      sourceUrl: "https://www.instagram.com/reel/example-pop/",
      transformationNotes: [
        "Switched to twin-gear-crusher with 3x multiply factor",
        "Changed palette to emerald/mint",
      ],
      template: "physics-pop",
      title: "Emerald Twin Crusher",
      hook: "Wait for the 780-ball overload!",
      paletteId: "cyber-mint-vs-magenta",
      musicalScale: "major",
      physicsPopConfig: {
        variant: "twin-gear-crusher",
        variantLabel: "TWIN GEAR CRUSHER",
        multiplyFactor: 3,
        maxVisualBalls: 840,
        breakThreshold: 780,
        outerTeeth: 56,
        innerTeeth: 16,
        ringCount: 4,
        polygonSides: 6,
        ballPalette: ["#2dd4bf", "#38bdf8", "#a3e635", "#c4b5fd"],
        metalColorHex: "#cbd5e1",
        accentHex: "#2dd4bf",
        minimalHud: true,
      },
    };

    const mazeRemix: CustomRemixSpec = {
      id: "remix-test-cups-indigo",
      sourceUrl: "https://www.instagram.com/reel/example-maze/",
      transformationNotes: [
        "Converted to abc-cups mode with new mazeSeed 7777",
        "Changed water color to cobalt blue",
      ],
      template: "maze-fill",
      title: "Which cup does it reach first?",
      hook: "Three indigo paths — A, B or C?",
      mazeFillConfig: {
        mode: "abc-cups",
        headline: "Which cup does it reach first?",
        cols: 19,
        rows: 27,
        mazeSeed: 7777,
        waterColorHex: "#3b82f6",
        waterGlowHex: "#93c5fd",
        wallColorHex: "#334155",
        bgColorHex: "#020408",
      },
    };

    for (const remix of [mathRemix, popRemix, mazeRemix]) {
      const job = await generateMathRaceJob({
        rootDir: process.cwd(),
        customRemix: remix,
        width: 720,
        height: 1280,
        fps: 30,
        allowRepeat: true,
      });
      expect(job.matchupId).toBe(remix.id);
      const qa = validateSimulationDryRun(job);
      expect(qa.valid, `Remix ${remix.id} failed QA: ${qa.reason}`).toBe(true);
    }

    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "vnd-remix-"));
    fs.mkdirSync(path.join(tmpRoot, "data"), { recursive: true });
    fs.writeFileSync(
      path.join(tmpRoot, "data", "history.json"),
      JSON.stringify({ usedMatchupIds: [], jobs: [] }),
      "utf8"
    );

    const payload = buildCloudTriggerPayload(tmpRoot, {
      customRemix: popRemix,
      dryRunPublish: true,
    });
    expect(payload.template).toBe("physics-pop");
    expect(payload.matchupId).toBe(popRemix.id);
    expect(payload.customRemix?.sourceUrl).toBe(popRemix.sourceUrl);

    fs.writeFileSync(
      path.join(tmpRoot, "data", "history.json"),
      JSON.stringify({ usedMatchupIds: [popRemix.id], jobs: [] }),
      "utf8"
    );
    expect(() =>
      buildCloudTriggerPayload(tmpRoot, { customRemix: popRemix })
    ).toThrow(/already used/);
  });

  it("auto-promotes registered /v2 blueprints into /v non-repeating variations", async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "vnd-v2-promote-"));
    fs.mkdirSync(path.join(tmpRoot, "config"), { recursive: true });
    fs.mkdirSync(path.join(tmpRoot, "data"), { recursive: true });
    fs.copyFileSync(
      path.join(process.cwd(), "config", "brand.json"),
      path.join(tmpRoot, "config", "brand.json")
    );
    fs.writeFileSync(
      path.join(tmpRoot, "data", "history.json"),
      JSON.stringify({ usedMatchupIds: [], jobs: [] }),
      "utf8"
    );

    const clawRemix: CustomRemixSpec = {
      id: "remix-test-claw-promote",
      sourceUrl: "https://www.instagram.com/reel/DgxHbx9hs-4/",
      transformationNotes: ["Added claw-grabber mechanic with arctic flip"],
      template: "physics-pop",
      title: "Claw Pincer Test",
      hook: "Can 12 grabs reach 20,000 balls?",
      paletteId: "ice-vs-ember",
      musicalScale: "lydian",
      physicsPopConfig: {
        variant: "claw-grabber",
        variantLabel: "ARCTIC CLAW",
        multiplyFactor: 2.3,
        maxVisualBalls: 900,
        breakThreshold: 840,
        outerTeeth: 48,
        innerTeeth: 16,
        ringCount: 4,
        polygonSides: 6,
        ballPalette: ["#38bdf8", "#fb7185", "#fbbf24", "#f8fafc"],
        metalColorHex: "#e2e8f0",
        accentHex: "#38bdf8",
        totalGrabs: 12,
        chamberBgTopHex: "#071022",
        chamberBgBottomHex: "#102446",
        bumperColorHex: "#ef4444",
        clawColorHex: "#38bdf8",
      },
    };

    registerV2Blueprint(tmpRoot, clawRemix);
    const pick1 = pickUnusedV2AutoScenario(tmpRoot, "physics-pop", new Set(), 0);
    expect(pick1?.scenarioId).toBe("v2auto-remix-test-claw-promote-1");

    const job1 = await generateMathRaceJob({
      rootDir: tmpRoot,
      matchupId: pick1!.scenarioId,
      width: 720,
      height: 1280,
      fps: 30,
    });
    expect(job1.template).toBe("physics-pop");
    expect(job1.physicsPopConfig?.variant).toBe("claw-grabber");
    const qa1 = validateSimulationDryRun(job1);
    expect(qa1.valid, `v2auto job failed QA: ${qa1.reason}`).toBe(true);

    recordPlannedJobInHistory(tmpRoot, job1);
    const used = new Set([job1.matchupId]);
    const pick2 = pickUnusedV2AutoScenario(tmpRoot, "physics-pop", used, 1);
    expect(pick2?.scenarioId).toBe("v2auto-remix-test-claw-promote-2");
  });

  it("uses least-recently-used template rotation even after consecutive manual /v2 physics-pop runs", () => {
    const history: HistoryRecord = {
      usedMatchupIds: [],
      jobs: [
        { jobId: "j1", matchupId: "m1", template: "math-race-3d", createdAt: "2026-12-10T00:00:00.000Z" },
        { jobId: "j2", matchupId: "m2", template: "physics-pop", createdAt: "2026-12-11T00:00:00.000Z" },
        { jobId: "j3", matchupId: "m3", template: "wrecking-reveal-3d", createdAt: "2026-12-13T00:00:00.000Z" },
        // Two manual /v2 runs of physics-pop in a row should NOT reset rotation back to wrecking-reveal-3d
        { jobId: "j4", matchupId: "m4", template: "physics-pop", createdAt: "2026-12-13T19:00:00.000Z" },
        { jobId: "j5", matchupId: "m5", template: "physics-pop", createdAt: "2026-12-14T01:00:00.000Z" },
      ],
    };

    // Never-used templates come first in TEMPLATE_ROTATION order
    expect(pickNextTemplate(history)).toBe("maze-fill");

    history.jobs.push({
      jobId: "j6",
      matchupId: "m6",
      template: "maze-fill",
      createdAt: "2026-12-14T14:00:00.000Z",
    });
    expect(pickNextTemplate(history)).toBe("scale-zoom");

    history.jobs.push({
      jobId: "j7",
      matchupId: "m7",
      template: "scale-zoom",
      createdAt: "2026-12-15T00:00:00.000Z",
    });
    expect(pickNextTemplate(history)).toBe("kinetic-helix-3d");

    history.jobs.push({
      jobId: "j8",
      matchupId: "m8",
      template: "kinetic-helix-3d",
      createdAt: "2026-12-15T12:00:00.000Z",
    });
    expect(pickNextTemplate(history)).toBe("pendulum-wave-3d");

    history.jobs.push({
      jobId: "j9",
      matchupId: "m9",
      template: "pendulum-wave-3d",
      createdAt: "2026-12-16T12:00:00.000Z",
    });
    // Now all 7 have been used; math-race-3d is the oldest (index 0)
    expect(pickNextTemplate(history)).toBe("math-race-3d");
  });
});
