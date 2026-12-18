import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { syncRemoteHistory } from "../planner/historySync.js";
import {
  generateMathRaceJob,
  inferTemplateFromMatchupId,
  loadHistory,
  pickNextMatchup,
  pickNextMazeFillScenario,
  pickNextPhysicsPopScenario,
  pickNextScaleZoomScenario,
  pickNextKineticHelixScenario,
  pickNextPendulumWaveScenario,
  pickNextTemplate,
  pickNextWreckingRevealScenario,
} from "../planner/ideaGenerator.js";
import {
  CustomRemixSpecSchema,
  type CustomRemixSpec,
  type TemplateId,
} from "../planner/schemas.js";
import { validateSimulationDryRun } from "../renderer/dryRunValidator.js";
import {
  pickUnusedV2AutoScenario,
  registerV2Blueprint,
} from "../planner/v2Library.js";
import {
  getNextGoldenSlotUtc,
  loadGoldenHours,
  loadGoldenQueue,
  saveGoldenQueue,
  type GoldenQueueItem,
} from "./goldenSchedule.js";

export interface CloudTriggerPayload {
  requestId: string;
  template?: TemplateId;
  matchupId: string;
  customRemix?: CustomRemixSpec;
  dryRunPublish: boolean;
  allowRepeat?: boolean;
  requestedAt: string;
}

export interface CloudPublishReport {
  requestId: string;
  status: "completed" | "failed";
  completedAt: string;
  runUrl?: string;
  reason?: string;
  jobId?: string;
  template?: TemplateId;
  matchupId?: string;
  title?: string;
  formulaVs?: string;
  winner?: string;
  durationSec?: number;
  dryRun?: boolean;
  youtubeFunnelUrl?: string;
  publicVideoUrl?: string | null;
  publicThumbUrl?: string | null;
  results?: Array<{
    platform: string;
    status: string;
    id?: string;
    url?: string;
    reason?: string;
  }>;
  pinnedComments?: Record<string, string | undefined>;
  tiktokDraft?: {
    title: string;
    description: string;
    pinnedComment?: string;
  };
}

export function assertCloudOrForceLocal(args: string[], actionName: string): void {
  if (process.env.GITHUB_ACTIONS === "true" || args.includes("--force-local")) {
    return;
  }
  throw new Error(
    `[LocalRenderGuard] Blocked "${actionName}" on local machine to protect your CPU/GPU. Use "npm run v" (or /v) to render & publish 100% on GitHub Cloud.`
  );
}

function pickScenarioForCloud(
  rootDir: string,
  options: {
    template?: TemplateId;
    matchupId?: string;
    allowRepeat?: boolean;
    extraUsedIds?: string[];
    extraReservedTemplates?: TemplateId[];
  }
): { template: TemplateId; matchupId: string } {
  const history = loadHistory(rootDir);
  const forbidRepeat = !options.allowRepeat;
  const inferred = options.matchupId
    ? inferTemplateFromMatchupId(options.matchupId, rootDir)
    : undefined;
  const targetTemplate: TemplateId =
    options.template ??
    inferred ??
    pickNextTemplate(history, options.extraReservedTemplates);

  if (!options.matchupId) {
    const usedSet = new Set<string>([
      ...history.usedMatchupIds,
      ...history.jobs.map((j) => j.matchupId),
      ...(options.extraUsedIds ?? []),
    ]);
    const v2Auto = pickUnusedV2AutoScenario(
      rootDir,
      targetTemplate,
      usedSet,
      history.jobs.length
    );
    const sameTemplateCount = history.jobs.filter(
      (j) => (j.template ?? "math-race-3d") === targetTemplate
    ).length;
    if (v2Auto && (v2Auto.variantIndex === 1 || sameTemplateCount % 2 === 1)) {
      return { template: targetTemplate, matchupId: v2Auto.scenarioId };
    }
  }

  if (targetTemplate === "physics-pop") {
    const { scenario } = pickNextPhysicsPopScenario(history, options.matchupId, {
      forbidRepeat,
      extraUsedIds: options.extraUsedIds,
    });
    return { template: "physics-pop", matchupId: scenario.id };
  }
  if (targetTemplate === "wrecking-reveal-3d") {
    const { scenario } = pickNextWreckingRevealScenario(history, options.matchupId, {
      forbidRepeat,
      extraUsedIds: options.extraUsedIds,
    });
    return { template: "wrecking-reveal-3d", matchupId: scenario.id };
  }
  if (targetTemplate === "maze-fill") {
    const { scenario } = pickNextMazeFillScenario(history, options.matchupId, {
      forbidRepeat,
      extraUsedIds: options.extraUsedIds,
    });
    return { template: "maze-fill", matchupId: scenario.id };
  }
  if (targetTemplate === "scale-zoom") {
    const { scenario } = pickNextScaleZoomScenario(history, options.matchupId, {
      forbidRepeat,
      extraUsedIds: options.extraUsedIds,
    });
    return { template: "scale-zoom", matchupId: scenario.id };
  }
  if (targetTemplate === "kinetic-helix-3d") {
    const { scenario } = pickNextKineticHelixScenario(history, options.matchupId, {
      forbidRepeat,
      extraUsedIds: options.extraUsedIds,
    });
    return { template: "kinetic-helix-3d", matchupId: scenario.id };
  }
  if (targetTemplate === "pendulum-wave-3d") {
    const { scenario } = pickNextPendulumWaveScenario(history, options.matchupId, {
      forbidRepeat,
      extraUsedIds: options.extraUsedIds,
    });
    return { template: "pendulum-wave-3d", matchupId: scenario.id };
  }
  const { matchup } = pickNextMatchup(history, options.matchupId, {
    forbidRepeat,
    extraUsedIds: options.extraUsedIds,
  });
  return { template: "math-race-3d", matchupId: matchup.id };
}

export async function validateCustomRemixDryRun(
  rootDir: string,
  customRemix: CustomRemixSpec
): Promise<{ winner: string; durationSec: number }> {
  const probeJob = await generateMathRaceJob({
    rootDir,
    customRemix,
    width: 720,
    height: 1280,
    fps: 30,
    allowRepeat: true,
  });
  const qa = validateSimulationDryRun(probeJob);
  if (!qa.valid || qa.winner === null) {
    throw new Error(
      `Custom remix "${customRemix.id}" failed dry-run QA: ${qa.reason ?? "unknown error"}`
    );
  }
  return { winner: qa.winner, durationSec: qa.durationSec };
}

export function buildCloudTriggerPayload(
  rootDir: string,
  options: {
    template?: TemplateId;
    matchupId?: string;
    customRemix?: CustomRemixSpec;
    dryRunPublish?: boolean;
    allowRepeat?: boolean;
  } = {}
): CloudTriggerPayload {
  const queue = loadGoldenQueue(rootDir);
  if (options.customRemix) {
    const remix = CustomRemixSpecSchema.parse(options.customRemix);
    const history = loadHistory(rootDir);
    const usedIds = new Set<string>([
      ...history.usedMatchupIds,
      ...history.jobs.map((j) => j.matchupId),
      ...queue.map((q) => q.matchupId),
    ]);
    if (!options.allowRepeat && usedIds.has(remix.id)) {
      throw new Error(`Remix "${remix.id}" was already used or is already queued.`);
    }
    const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
    return {
      requestId: `${stamp}-${remix.id}`,
      template: remix.template,
      matchupId: remix.id,
      customRemix: remix,
      dryRunPublish: Boolean(options.dryRunPublish),
      ...(options.allowRepeat ? { allowRepeat: true } : {}),
      requestedAt: new Date().toISOString(),
    };
  }

  const reservedTemplates = queue
    .map((q) => q.template)
    .filter((t): t is TemplateId => Boolean(t));
  const { template, matchupId } = pickScenarioForCloud(rootDir, {
    template: options.template,
    matchupId: options.matchupId,
    allowRepeat: options.allowRepeat,
    extraUsedIds: queue.map((q) => q.matchupId),
    extraReservedTemplates: reservedTemplates,
  });

  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const requestId = `${stamp}-${matchupId}`;

  return {
    requestId,
    template,
    matchupId,
    dryRunPublish: Boolean(options.dryRunPublish),
    ...(options.allowRepeat ? { allowRepeat: true } : {}),
    requestedAt: new Date().toISOString(),
  };
}

export async function dispatchCloudPipeline(
  rootDir: string,
  options: {
    template?: TemplateId;
    matchupId?: string;
    customRemix?: CustomRemixSpec;
    dryRunPublish?: boolean;
    allowRepeat?: boolean;
  } = {}
): Promise<CloudTriggerPayload & { actionsUrl: string }> {
  if (options.customRemix) {
    await validateCustomRemixDryRun(rootDir, options.customRemix);
  }

  try {
    execFileSync("git", ["pull", "--rebase", "--autostash", "origin", "main"], {
      cwd: rootDir,
      stdio: "inherit",
      timeout: 20000,
    });
  } catch (err) {
    console.warn(
      `[CloudDispatch] git pull warning: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  await syncRemoteHistory(rootDir);
  if (options.customRemix) {
    registerV2Blueprint(rootDir, options.customRemix);
  }
  const payload = buildCloudTriggerPayload(rootDir, options);

  const triggerPath = path.join(rootDir, "data", "cloud_trigger.json");
  fs.mkdirSync(path.dirname(triggerPath), { recursive: true });
  fs.writeFileSync(triggerPath, JSON.stringify(payload, null, 2) + "\n", "utf8");

  const filesToAdd = ["data/cloud_trigger.json", "data/history.json"];
  if (fs.existsSync(path.join(rootDir, "data", "v2_library.json"))) {
    filesToAdd.push("data/v2_library.json");
  }
  execFileSync("git", ["add", ...filesToAdd], {
    cwd: rootDir,
    stdio: "inherit",
  });
  execFileSync(
    "git",
    ["commit", "-m", `chore(cloud): trigger /v ${payload.matchupId} [${payload.requestId}]`],
    {
      cwd: rootDir,
      stdio: "inherit",
    }
  );
  execFileSync("git", ["push", "origin", "main"], {
    cwd: rootDir,
    stdio: "inherit",
    timeout: 20000,
  });

  return {
    ...payload,
    actionsUrl: "https://github.com/hoangvandung14122004-coder/velosim-auto-pipeline/actions",
  };
}

export async function enqueueGoldenHourPipeline(
  rootDir: string,
  options: {
    template?: TemplateId;
    matchupId?: string;
    customRemix?: CustomRemixSpec;
    dryRunPublish?: boolean;
    allowRepeat?: boolean;
  } = {}
): Promise<{ item: GoldenQueueItem; queueLength: number }> {
  if (options.customRemix) {
    await validateCustomRemixDryRun(rootDir, options.customRemix);
  }

  try {
    execFileSync("git", ["pull", "--rebase", "--autostash", "origin", "main"], {
      cwd: rootDir,
      stdio: "inherit",
      timeout: 20000,
    });
  } catch (err) {
    console.warn(
      `[GoldenQueue] git pull warning: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  await syncRemoteHistory(rootDir);
  if (options.customRemix) {
    registerV2Blueprint(rootDir, options.customRemix);
  }
  const queue = loadGoldenQueue(rootDir);

  let template: TemplateId;
  let matchupId: string;
  let parsedRemix: CustomRemixSpec | undefined;

  if (options.customRemix) {
    parsedRemix = CustomRemixSpecSchema.parse(options.customRemix);
    const history = loadHistory(rootDir);
    const usedIds = new Set<string>([
      ...history.usedMatchupIds,
      ...history.jobs.map((j) => j.matchupId),
      ...queue.map((q) => q.matchupId),
    ]);
    if (!options.allowRepeat && usedIds.has(parsedRemix.id)) {
      throw new Error(`Remix "${parsedRemix.id}" was already used or is already queued.`);
    }
    template = parsedRemix.template;
    matchupId = parsedRemix.id;
  } else {
    const reservedTemplates = queue
      .map((q) => q.template)
      .filter((t): t is TemplateId => Boolean(t));
    const picked = pickScenarioForCloud(rootDir, {
      template: options.template,
      matchupId: options.matchupId,
      allowRepeat: options.allowRepeat,
      extraUsedIds: queue.map((q) => q.matchupId),
      extraReservedTemplates: reservedTemplates,
    });
    template = picked.template;
    matchupId = picked.matchupId;
  }

  const afterDate =
    queue.length > 0
      ? new Date(queue[queue.length - 1].targetPublishUtc)
      : new Date();
  const slots = loadGoldenHours(rootDir);
  const nextSlot = getNextGoldenSlotUtc(afterDate, slots);

  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const item: GoldenQueueItem = {
    queueId: `golden-${stamp}-${matchupId}`,
    template,
    matchupId,
    ...(parsedRemix ? { customRemix: parsedRemix } : {}),
    dryRunPublish: Boolean(options.dryRunPublish),
    targetPublishUtc: nextSlot.publishAt.toISOString(),
    targetPublishVn: nextSlot.vnFormatted,
    slotLabel: nextSlot.slot.label,
    queuedAt: new Date().toISOString(),
  };

  queue.push(item);
  saveGoldenQueue(rootDir, queue);

  const filesToAdd = ["data/golden_queue.json", "data/history.json"];
  if (fs.existsSync(path.join(rootDir, "data", "v2_library.json"))) {
    filesToAdd.push("data/v2_library.json");
  }
  execFileSync("git", ["add", ...filesToAdd], {
    cwd: rootDir,
    stdio: "inherit",
  });
  execFileSync(
    "git",
    [
      "commit",
      "-m",
      `chore(schedule): queue ${matchupId} for golden hour ${nextSlot.vnFormatted}`,
    ],
    {
      cwd: rootDir,
      stdio: "inherit",
    }
  );
  execFileSync("git", ["push", "origin", "main"], {
    cwd: rootDir,
    stdio: "inherit",
    timeout: 20000,
  });

  return {
    item,
    queueLength: queue.length,
  };
}

export function checkCloudRunStatus(
  rootDir: string,
  requestId?: string
): { state: "pending" | "completed" | "failed"; report?: CloudPublishReport } {
  execFileSync("git", ["fetch", "origin", "main", "--quiet"], {
    cwd: rootDir,
    timeout: 15000,
    stdio: "ignore",
  });

  let raw: string;
  try {
    raw = execFileSync("git", ["show", "origin/main:data/last_publish_report.json"], {
      cwd: rootDir,
      encoding: "utf8",
      timeout: 5000,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return { state: "pending" };
  }

  let report: CloudPublishReport;
  try {
    report = JSON.parse(raw) as CloudPublishReport;
  } catch {
    return { state: "pending" };
  }

  if (requestId && report.requestId !== requestId) {
    return { state: "pending" };
  }

  try {
    execFileSync("git", ["pull", "--rebase", "--autostash", "origin", "main"], {
      cwd: rootDir,
      stdio: "ignore",
      timeout: 15000,
    });
  } catch {
    // Non-fatal if local working tree cannot rebase right now
  }

  return {
    state: report.status,
    report,
  };
}
