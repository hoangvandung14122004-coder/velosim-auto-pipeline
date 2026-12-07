import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { synthesizeAndMuxAudio } from "./audio/muxAudio.js";
import { syncRemoteHistory } from "./planner/historySync.js";
import {
  generateMathRaceJob,
  recordPlannedJobInHistory,
} from "./planner/ideaGenerator.js";
import type { MathRaceJob } from "./planner/schemas.js";
import { formatSeoPackMarkdown } from "./planner/seoEngine.js";
import { publishJobOutputs, type PublishReport } from "./publisher/index.js";
import { renderMathRaceVideo } from "./renderer/videoRenderer.js";

function getFlag(args: string[], name: string): string | undefined {
  const idx = args.indexOf(`--${name}`);
  if (idx !== -1 && idx + 1 < args.length) {
    return args[idx + 1];
  }
  return undefined;
}

function hasFlag(args: string[], name: string): boolean {
  return args.includes(`--${name}`);
}

async function cmdPlan(args: string[], rootDir: string): Promise<MathRaceJob> {
  const matchupId = getFlag(args, "matchup");
  const widthStr = getFlag(args, "width");
  const heightStr = getFlag(args, "height");
  const fpsStr = getFlag(args, "fps");

  const job = await generateMathRaceJob({
    rootDir,
    matchupId,
    width: widthStr ? Number(widthStr) : undefined,
    height: heightStr ? Number(heightStr) : undefined,
    fps: fpsStr ? Number(fpsStr) : undefined,
    forbidRepeat: !hasFlag(args, "allow-repeat"),
  });

  const jobDir = path.join(rootDir, "output", job.jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  const jobPath = path.join(jobDir, "job.json");
  const seoPackPath = path.join(jobDir, "seo_pack.md");
  fs.writeFileSync(jobPath, JSON.stringify(job, null, 2) + "\n", "utf8");
  fs.writeFileSync(seoPackPath, formatSeoPackMarkdown(job), "utf8");

  console.log(`[Planner] Created job ${job.jobId}`);
  console.log(`  Matchup:  ${job.left.formulaText} vs ${job.right.formulaText}`);
  console.log(`  Output:   ${jobPath}`);
  console.log(`  SEO Pack: ${seoPackPath}`);
  return job;
}

async function cmdRender(jobPath: string, rootDir: string) {
  const absJobPath = path.resolve(rootDir, jobPath);
  const job = JSON.parse(fs.readFileSync(absJobPath, "utf8")) as MathRaceJob;

  console.log(`[Renderer] Rendering ${job.jobId} (${job.width}x${job.height} @ ${job.targetFps}fps)...`);
  const renderRes = await renderMathRaceVideo(job, rootDir);
  console.log(
    `[Renderer] Silent video done in ${renderRes.totalFrames} frames (${renderRes.durationSec}s), winner=${renderRes.winner}`
  );

  const finalVideoPath = path.join(renderRes.jobDir, "final.mp4");
  console.log("[Audio] Synthesizing ASMR audio & muxing final.mp4...");
  await synthesizeAndMuxAudio(
    rootDir,
    renderRes.audioEventsPath,
    renderRes.silentVideoPath,
    finalVideoPath
  );
  console.log(`[Done] Final video ready: ${finalVideoPath}`);

  return { renderRes, finalVideoPath };
}

async function main() {
  const [, , command, ...args] = process.argv;
  const rootDir = process.cwd();

  if (!command || command === "--help") {
    console.log(
      [
        "Usage:",
        "  tsx src/cli.ts v [--matchup <id>] [--width <w>] [--height <h>] [--fps <fps>] [--dry-run-publish] [--no-publish] [--no-sync]",
        "  tsx src/cli.ts plan [--matchup <id>] [--width <w>] [--height <h>] [--fps <fps>]",
        "  tsx src/cli.ts render <path/to/job.json>",
        "  tsx src/cli.ts publish <path/to/jobDir> [--dry-run]",
        "  tsx src/cli.ts run-one [--matchup <id>] [--width <w>] [--height <h>] [--fps <fps>] [--publish] [--dry-run-publish]",
      ].join("\n")
    );
    return;
  }

  if (command === "plan") {
    const job = await cmdPlan(args, rootDir);
    recordPlannedJobInHistory(rootDir, job);
    return;
  }

  if (command === "render") {
    const target = args[0];
    if (!target) throw new Error("Missing path to job.json");
    await cmdRender(target, rootDir);
    return;
  }

  if (command === "publish") {
    const targetDir = args[0];
    if (!targetDir) throw new Error("Missing path to job output directory");
    const dryRun = hasFlag(args, "dry-run");
    const report = await publishJobOutputs(path.resolve(rootDir, targetDir), dryRun);
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  if (command === "v") {
    if (!hasFlag(args, "no-sync")) {
      const syncInfo = await syncRemoteHistory(rootDir);
      console.log(
        `[HistorySync] Verified ${syncInfo.totalUsed} previously used matchups (newly synced: ${syncInfo.addedIds.length}).`
      );
    }

    const job = await cmdPlan(args, rootDir);
    const jobDir = path.join(rootDir, "output", job.jobId);
    const jobPath = path.join(jobDir, "job.json");
    const { renderRes, finalVideoPath } = await cmdRender(jobPath, rootDir);

    let publishedPlatforms: string[] = [];
    let report: PublishReport | null = null;
    const skipPublish = hasFlag(args, "no-publish");
    const dryRunPublish = hasFlag(args, "dry-run-publish") || hasFlag(args, "dry-run");

    if (!skipPublish) {
      report = await publishJobOutputs(renderRes.jobDir, dryRunPublish);
      console.log("[Publisher] Results:");
      for (const r of report.results) {
        console.log(
          `  - ${r.platform}: ${r.status}${r.url ? ` (${r.url})` : ""}${r.reason ? ` — ${r.reason}` : ""}`
        );
      }
      publishedPlatforms = report.results
        .filter((r) => r.status === "published")
        .map((r) => r.platform);
    }

    recordPlannedJobInHistory(rootDir, job, {
      winner: renderRes.winner,
      durationSec: renderRes.durationSec,
      publishedPlatforms,
      youtubeUrl: report?.youtubeFunnelUrl,
    });

    console.log("\n=== /v Pipeline Complete ===");
    console.log(`  Job ID:       ${job.jobId}`);
    console.log(`  Matchup:      ${job.left.formulaText} vs ${job.right.formulaText} (${job.title})`);
    console.log(`  Video:        ${finalVideoPath}`);
    console.log(`  Thumbnail:    ${renderRes.thumbnailPath}`);
    console.log(`  SEO Pack:     ${path.join(jobDir, "seo_pack.md")}`);
    if (report) {
      console.log(`  Publish JSON: ${path.join(jobDir, "publish_report.json")}`);
      console.log(`  YouTube URL:  ${report.youtubeFunnelUrl}`);
    }
    return;
  }

  if (command === "run-one") {
    const job = await cmdPlan(args, rootDir);
    const jobPath = path.join(rootDir, "output", job.jobId, "job.json");
    const { renderRes } = await cmdRender(jobPath, rootDir);

    let publishedPlatforms: string[] = [];
    const doPublish = hasFlag(args, "publish");
    const dryRunPublish = hasFlag(args, "dry-run-publish");

    if (doPublish || dryRunPublish) {
      const report = await publishJobOutputs(renderRes.jobDir, dryRunPublish);
      console.log("[Publisher] Results:");
      for (const r of report.results) {
        console.log(
          `  - ${r.platform}: ${r.status}${r.url ? ` (${r.url})` : ""}${r.reason ? ` — ${r.reason}` : ""}`
        );
      }
      publishedPlatforms = report.results
        .filter((r) => r.status === "published")
        .map((r) => r.platform);
    }

    recordPlannedJobInHistory(rootDir, job, {
      winner: renderRes.winner,
      durationSec: renderRes.durationSec,
      publishedPlatforms,
    });
    return;
  }

  throw new Error(`Unknown command: ${command}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
