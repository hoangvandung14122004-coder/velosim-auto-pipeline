import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { synthesizeAndMuxAudio } from "./audio/muxAudio.js";
import {
  assertCloudOrForceLocal,
  checkCloudRunStatus,
  dispatchCloudPipeline,
  enqueueGoldenHourPipeline,
  type CloudPublishReport,
  type CloudTriggerPayload,
} from "./cloud/cloudTrigger.js";
import {
  getNextGoldenSlotUtc,
  loadGoldenHours,
  loadGoldenQueue,
  popNextGoldenQueueItem,
} from "./cloud/goldenSchedule.js";
import { syncRemoteHistory } from "./planner/historySync.js";
import {
  generateMathRaceJob,
  recordPlannedJobInHistory,
  resolveTemplateAlias,
} from "./planner/ideaGenerator.js";
import {
  CustomRemixSpecSchema,
  type CustomRemixSpec,
  type MathRaceJob,
  type TemplateId,
} from "./planner/schemas.js";
import { formatSeoPackMarkdown } from "./planner/seoEngine.js";
import { publishJobOutputs } from "./publisher/index.js";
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

function describeJobSubject(job: MathRaceJob): string {
  if (job.left && job.right) {
    return `${job.left.formulaText} vs ${job.right.formulaText}`;
  }
  return `[${job.template}] ${job.title}`;
}

async function cmdPlan(args: string[], rootDir: string): Promise<MathRaceJob> {
  const matchupId = getFlag(args, "matchup");
  const template = resolveTemplateAlias(getFlag(args, "template"));
  const widthStr = getFlag(args, "width");
  const heightStr = getFlag(args, "height");
  const fpsStr = getFlag(args, "fps");

  const job = await generateMathRaceJob({
    rootDir,
    template,
    autoRotateTemplates: hasFlag(args, "auto-rotate"),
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
  console.log(`  Template: ${job.template}`);
  console.log(`  Subject:  ${describeJobSubject(job)}`);
  console.log(`  Output:   ${jobPath}`);
  console.log(`  SEO Pack: ${seoPackPath}`);
  return job;
}

async function cmdRender(jobPath: string, rootDir: string) {
  const absJobPath = path.resolve(rootDir, jobPath);
  const job = JSON.parse(fs.readFileSync(absJobPath, "utf8")) as MathRaceJob;

  const outW = job.outputWidth ?? job.width;
  const outH = job.outputHeight ?? job.height;
  const resDesc =
    outW !== job.width || outH !== job.height
      ? `${job.width}x${job.height} -> ${outW}x${outH}`
      : `${job.width}x${job.height}`;
  console.log(`[Renderer] Rendering ${job.jobId} (${resDesc} @ ${job.targetFps}fps)...`);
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
        "  tsx src/cli.ts v [--template <math|pop|reveal|maze|scale|helix>] [--matchup <id>] [--dry-run-publish] [--golden] [--allow-repeat]",
        "  tsx src/cli.ts v2 --remix-file <path/to/remix.json> [--dry-run-publish] [--golden] [--allow-repeat]",
        "  tsx src/cli.ts schedule-info",
        "  tsx src/cli.ts cloud-status [--request-id <id>]",
        "  tsx src/cli.ts cloud-worker [--template <math|pop|reveal|maze>] [--matchup <id>] [--dry-run-publish] [--force-local]",
        "  tsx src/cli.ts plan [--template <math|pop|reveal|maze>] [--auto-rotate] [--matchup <id>] [--width <w>] [--height <h>] [--fps <fps>]",
        "  tsx src/cli.ts render <path/to/job.json> [--force-local]",
        "  tsx src/cli.ts publish <path/to/jobDir> [--dry-run]",
        "  tsx src/cli.ts run-one [--matchup <id>] [--width <w>] [--height <h>] [--fps <fps>] [--publish] [--dry-run-publish] [--force-local]",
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
    assertCloudOrForceLocal(args, "render");
    const target = args[0];
    if (!target || target.startsWith("--")) throw new Error("Missing path to job.json");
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
    const templateArg = getFlag(args, "template");
    const template = resolveTemplateAlias(templateArg);
    if (templateArg && !template) {
      throw new Error(`Unknown template "${templateArg}". Use: math | pop | reveal | maze | scale | helix`);
    }
    const matchupId = getFlag(args, "matchup");
    const dryRunPublish = hasFlag(args, "dry-run-publish") || hasFlag(args, "dry-run");
    const allowRepeat = hasFlag(args, "allow-repeat");
    const isGolden = hasFlag(args, "golden") || hasFlag(args, "schedule");

    if (isGolden) {
      const queued = await enqueueGoldenHourPipeline(rootDir, {
        template,
        matchupId,
        dryRunPublish,
        allowRepeat,
      });

      console.log("\n=== /v Golden Hour Queued (0% Local CPU/GPU) ===");
      console.log(`  Queue ID:      ${queued.item.queueId}`);
      console.log(`  Template:      ${queued.item.template ?? "auto"}`);
      console.log(`  Scenario:      ${queued.item.matchupId}`);
      console.log(`  Golden Slot:   ${queued.item.slotLabel}`);
      console.log(`  Target VN:     ${queued.item.targetPublishVn}`);
      console.log(`  Target UTC:    ${queued.item.targetPublishUtc}`);
      console.log(`  Queue Size:    ${queued.queueLength}`);
      console.log("  Info:          GitHub Cloud will auto-render ~12 min before & publish right on schedule.");
      return;
    }

    const dispatched = await dispatchCloudPipeline(rootDir, {
      template,
      matchupId,
      dryRunPublish,
      allowRepeat,
    });

    console.log("\n=== /v Cloud Dispatch Complete (0% Local CPU/GPU) ===");
    console.log(`  Request ID:   ${dispatched.requestId}`);
    console.log(`  Template:     ${dispatched.template ?? "auto"}`);
    console.log(`  Scenario:     ${dispatched.matchupId}`);
    console.log(
      `  Mode:         ${dispatched.dryRunPublish ? "Cloud Dry-Run (No Social Post)" : "Cloud Render & Publish (0% local CPU/GPU)"}`
    );
    console.log(`  Actions URL:  ${dispatched.actionsUrl}`);
    console.log(`  Check status: npm run v:status -- --request-id ${dispatched.requestId}`);
    return;
  }

  if (command === "v2") {
    const remixFile = getFlag(args, "remix-file");
    if (!remixFile) {
      throw new Error("Missing --remix-file <path/to/remix.json> for /v2 remix dispatch.");
    }
    const absRemixPath = path.resolve(rootDir, remixFile);
    const rawJson = JSON.parse(fs.readFileSync(absRemixPath, "utf8")) as unknown;
    const customRemix = CustomRemixSpecSchema.parse(rawJson);

    const dryRunPublish = hasFlag(args, "dry-run-publish") || hasFlag(args, "dry-run");
    const allowRepeat = hasFlag(args, "allow-repeat");
    const isGolden = hasFlag(args, "golden") || hasFlag(args, "schedule");

    if (isGolden) {
      const queued = await enqueueGoldenHourPipeline(rootDir, {
        customRemix,
        dryRunPublish,
        allowRepeat,
      });

      console.log("\n=== /v2 Remix Golden Hour Queued (0% Local CPU/GPU) ===");
      console.log(`  Queue ID:      ${queued.item.queueId}`);
      console.log(`  Template:      ${queued.item.template ?? customRemix.template}`);
      console.log(`  Remix ID:      ${customRemix.id}`);
      if (customRemix.sourceUrl) {
        console.log(`  Reference URL: ${customRemix.sourceUrl}`);
      }
      if (customRemix.transformationNotes?.length) {
        console.log(`  Transforms:    ${customRemix.transformationNotes.join(" | ")}`);
      }
      console.log(`  Golden Slot:   ${queued.item.slotLabel}`);
      console.log(`  Target VN:     ${queued.item.targetPublishVn}`);
      console.log(`  Target UTC:    ${queued.item.targetPublishUtc}`);
      console.log(`  Queue Size:    ${queued.queueLength}`);
      console.log("  Auto-promote:  Registered in data/v2_library.json for /v auto-rotation");
      return;
    }

    const dispatched = await dispatchCloudPipeline(rootDir, {
      customRemix,
      dryRunPublish,
      allowRepeat,
    });

    console.log("\n=== /v2 Remix Cloud Dispatch Complete (0% Local CPU/GPU) ===");
    console.log(`  Request ID:    ${dispatched.requestId}`);
    console.log(`  Template:      ${dispatched.template ?? customRemix.template}`);
    console.log(`  Remix ID:      ${customRemix.id}`);
    if (customRemix.sourceUrl) {
      console.log(`  Reference URL: ${customRemix.sourceUrl}`);
    }
    if (customRemix.transformationNotes?.length) {
      console.log(`  Transforms:    ${customRemix.transformationNotes.join(" | ")}`);
    }
    console.log(
      `  Mode:          ${dispatched.dryRunPublish ? "Cloud Dry-Run (No Social Post)" : "Cloud Render & Publish (0% local CPU/GPU)"}`
    );
    console.log("  Auto-promote:  Registered in data/v2_library.json for /v auto-rotation");
    console.log(`  Actions URL:   ${dispatched.actionsUrl}`);
    console.log(`  Check status:  npm run v:status -- --request-id ${dispatched.requestId}`);
    return;
  }

  if (command === "schedule-info") {
    const goldenHours = loadGoldenHours(rootDir);
    const nextSlot = getNextGoldenSlotUtc(new Date(), goldenHours);
    const queue = loadGoldenQueue(rootDir);
    const diffMin = Math.max(
      0,
      Math.round((nextSlot.publishAt.getTime() - Date.now()) / 60000)
    );

    console.log("\n=== VeloSim Automated Golden Hour Schedule (Cloud) ===");
    for (const slot of goldenHours) {
      console.log(`  - ${slot.label} [cron: ${slot.cronUtc}]`);
    }
    console.log(`\n  Next Golden Hour: ${nextSlot.vnFormatted} (còn ~${diffMin} phút)`);
    console.log(`  Slot Details:     ${nextSlot.slot.label}`);
    if (queue.length === 0) {
      console.log("  Golden Queue:     (Trống — Cloud sẽ tự chọn kèo toán mới tiếp theo)");
    } else {
      console.log(`  Golden Queue (${queue.length}):`);
      for (const item of queue) {
        console.log(
          `    • ${item.targetPublishVn} | ${item.matchupId}${item.dryRunPublish ? " [dry-run]" : ""} (${item.queueId})`
        );
      }
    }
    return;
  }

  if (command === "cloud-status") {
    const reqId = getFlag(args, "request-id");
    const status = checkCloudRunStatus(rootDir, reqId);
    console.log(JSON.stringify(status, null, 2));
    return;
  }

  if (command === "cloud-worker") {
    assertCloudOrForceLocal(args, "cloud-worker");

    const eventName = process.env.GITHUB_EVENT_NAME?.trim();
    const runId = process.env.GITHUB_RUN_ID?.trim() || String(Date.now());
    const repo = process.env.GITHUB_REPOSITORY?.trim();
    const runUrl = repo ? `https://github.com/${repo}/actions/runs/${runId}` : undefined;

    let requestId = `worker-${runId}`;
    let template: TemplateId | undefined = resolveTemplateAlias(getFlag(args, "template"));
    let matchupId = getFlag(args, "matchup");
    let customRemix: CustomRemixSpec | undefined;
    let dryRunPublish = hasFlag(args, "dry-run-publish") || hasFlag(args, "dry-run");
    let allowRepeat = hasFlag(args, "allow-repeat");

    if (eventName === "workflow_dispatch") {
      template = resolveTemplateAlias(process.env.INPUT_TEMPLATE) || template;
      matchupId = process.env.INPUT_MATCHUP?.trim() || matchupId;
      dryRunPublish = process.env.INPUT_DRY_RUN === "true" || dryRunPublish;
      requestId = `manual-${runId}`;
    } else if (eventName === "schedule") {
      const queued = popNextGoldenQueueItem(rootDir);
      if (queued) {
        template = queued.template || template;
        matchupId = queued.matchupId;
        customRemix = queued.customRemix;
        dryRunPublish = queued.dryRunPublish;
        requestId = queued.queueId;
        console.log(
          `[CloudWorker] Popped queued Golden Hour job ${queued.queueId} (${queued.matchupId})`
        );
      } else {
        matchupId = undefined;
        dryRunPublish = false;
        requestId = `cron-${runId}`;
      }
    } else {
      const triggerPath = path.join(rootDir, "data", "cloud_trigger.json");
      if (fs.existsSync(triggerPath)) {
        const trigger = JSON.parse(fs.readFileSync(triggerPath, "utf8")) as CloudTriggerPayload;
        requestId = trigger.requestId || requestId;
        template = template || trigger.template;
        matchupId = matchupId || trigger.matchupId;
        customRemix = trigger.customRemix;
        dryRunPublish = dryRunPublish || Boolean(trigger.dryRunPublish);
        allowRepeat = allowRepeat || Boolean(trigger.allowRepeat);
      }
    }

    const syncInfo = await syncRemoteHistory(rootDir);
    console.log(
      `[HistorySync] Verified ${syncInfo.totalUsed} previously used scenarios (newly synced: ${syncInfo.addedIds.length}).`
    );

    const job = await generateMathRaceJob({
      rootDir,
      template,
      autoRotateTemplates: true,
      matchupId,
      customRemix,
      forbidRepeat: !allowRepeat,
    });

    const jobDir = path.join(rootDir, "output", job.jobId);
    fs.mkdirSync(jobDir, { recursive: true });
    const jobPath = path.join(jobDir, "job.json");
    const seoPackPath = path.join(jobDir, "seo_pack.md");
    fs.writeFileSync(jobPath, JSON.stringify(job, null, 2) + "\n", "utf8");
    fs.writeFileSync(seoPackPath, formatSeoPackMarkdown(job), "utf8");

    console.log(`[CloudWorker] Planned ${job.jobId}: ${describeJobSubject(job)}`);
    const { renderRes } = await cmdRender(jobPath, rootDir);
    const report = await publishJobOutputs(renderRes.jobDir, dryRunPublish);

    console.log("[Publisher] Results:");
    for (const r of report.results) {
      console.log(
        `  - ${r.platform}: ${r.status}${r.url ? ` (${r.url})` : ""}${r.reason ? ` — ${r.reason}` : ""}`
      );
    }

    const publishedPlatforms = report.results
      .filter((r) => r.status === "published")
      .map((r) => r.platform);

    recordPlannedJobInHistory(rootDir, job, {
      winner: renderRes.winner,
      durationSec: renderRes.durationSec,
      publishedPlatforms,
      youtubeUrl: report.youtubeFunnelUrl,
    });

    const cloudReport: CloudPublishReport = {
      requestId,
      status: "completed",
      completedAt: new Date().toISOString(),
      ...(runUrl ? { runUrl } : {}),
      jobId: job.jobId,
      template: job.template,
      matchupId: job.matchupId,
      title: job.title,
      formulaVs: describeJobSubject(job),
      winner: renderRes.winner,
      durationSec: renderRes.durationSec,
      dryRun: dryRunPublish,
      youtubeFunnelUrl: report.youtubeFunnelUrl,
      publicVideoUrl: report.publicVideoUrl,
      publicThumbUrl: report.publicThumbUrl,
      results: report.results,
      pinnedComments: {
        youtube: job.captions.youtube.pinnedComment,
        tiktok: job.captions.tiktok.pinnedComment,
        instagram: job.captions.instagram.pinnedComment,
        facebook: job.captions.facebook.pinnedComment,
      },
      tiktokDraft: {
        title: job.captions.tiktok.title,
        description: job.captions.tiktok.description,
        pinnedComment: job.captions.tiktok.pinnedComment,
      },
    };

    const lastReportPath = path.join(rootDir, "data", "last_publish_report.json");
    fs.writeFileSync(lastReportPath, JSON.stringify(cloudReport, null, 2) + "\n", "utf8");
    console.log(`[CloudWorker] Saved report to ${lastReportPath}`);
    return;
  }

  if (command === "run-one") {
    assertCloudOrForceLocal(args, "run-one");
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
