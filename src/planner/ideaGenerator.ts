import fs from "node:fs";
import path from "node:path";
import {
  MATH_MATCHUPS,
  MUSICAL_SCALES,
  PALETTE_PRESETS,
  calibratePlateHPs,
  generateProceduralMatchup,
  getMatchupSignature,
  type MatchupTemplate,
} from "./mathMatchups.js";
import {
  PHYSICS_POP_SCENARIOS,
  generateProceduralPhysicsPopScenario,
  type PhysicsPopScenarioTemplate,
} from "./physicsPopScenarios.js";
import {
  WRECKING_REVEAL_SCENARIOS,
  generateProceduralWreckingRevealScenario,
  type WreckingRevealScenarioTemplate,
} from "./wreckingRevealScenarios.js";
import {
  MAZE_FILL_SCENARIOS,
  generateProceduralMazeFillScenario,
  type MazeFillScenarioTemplate,
} from "./mazeFillScenarios.js";
import {
  SCALE_ZOOM_SCENARIOS,
  generateProceduralScaleZoomScenario,
  type ScaleZoomScenarioTemplate,
} from "./scaleZoomScenarios.js";
import {
  KINETIC_HELIX_SCENARIOS,
  generateProceduralKineticHelixScenario,
  type KineticHelixScenarioTemplate,
} from "./kineticHelixScenarios.js";
import {
  PENDULUM_WAVE_SCENARIOS,
  generateProceduralPendulumWaveScenario,
  type PendulumWaveScenarioTemplate,
} from "./pendulumWaveScenarios.js";
import {
  loadReservedGoldenQueueIds,
  scanLocalOutputUsedIds,
} from "./historySync.js";
import {
  CustomRemixSpecSchema,
  MathRaceJobSchema,
  type CustomRemixSpec,
  type HistoryRecord,
  type MathRaceJob,
  type TemplateId,
} from "./schemas.js";
import {
  buildKineticHelixSeoCaptions,
  buildMazeFillSeoCaptions,
  buildPendulumWaveSeoCaptions,
  buildPhysicsPopSeoCaptions,
  buildPlatformSeoCaptions,
  buildScaleZoomSeoCaptions,
  buildWreckingRevealSeoCaptions,
} from "./seoEngine.js";
import { validateSimulationDryRun } from "../renderer/dryRunValidator.js";
import {
  loadV2Library,
  parseV2AutoScenarioId,
  pickUnusedV2AutoScenario,
  resolveV2AutoRemix,
} from "./v2Library.js";

export interface BrandConfig {
  channelName: string;
  handle: string;
  seriesTag: string;
  language: string;
  youtubeUrl?: string;
  watermarkText?: string;
  defaultWidth: number;
  defaultHeight: number;
  defaultFps: number;
  outputWidth?: number;
  outputHeight?: number;
  videoCrf?: number;
  videoPreset?:
    | "ultrafast"
    | "superfast"
    | "veryfast"
    | "faster"
    | "fast"
    | "medium"
    | "slow"
    | "slower";
}

export interface PlanOptions {
  template?: TemplateId;
  autoRotateTemplates?: boolean;
  matchupId?: string;
  customRemix?: CustomRemixSpec;
  width?: number;
  height?: number;
  fps?: number;
  rootDir?: string;
  forbidRepeat?: boolean;
  allowRepeat?: boolean;
}

export const TEMPLATE_ROTATION: TemplateId[] = [
  "math-race-3d",
  "physics-pop",
  "wrecking-reveal-3d",
  "maze-fill",
  "scale-zoom",
  "kinetic-helix-3d",
  "pendulum-wave-3d",
];

export function resolveTemplateAlias(input?: string): TemplateId | undefined {
  const clean = input?.trim().toLowerCase();
  if (!clean) return undefined;
  if (clean === "math" || clean === "math-race" || clean === "math-race-3d") {
    return "math-race-3d";
  }
  if (clean === "pop" || clean === "physics" || clean === "physics-pop") {
    return "physics-pop";
  }
  if (
    clean === "reveal" ||
    clean === "wall" ||
    clean === "hushed" ||
    clean === "wrecking-reveal" ||
    clean === "wrecking-reveal-3d"
  ) {
    return "wrecking-reveal-3d";
  }
  if (
    clean === "maze" ||
    clean === "maze-fill" ||
    clean === "water" ||
    clean === "cups"
  ) {
    return "maze-fill";
  }
  if (
    clean === "scale" ||
    clean === "fold" ||
    clean === "zoom" ||
    clean === "scale-zoom"
  ) {
    return "scale-zoom";
  }
  if (
    clean === "helix" ||
    clean === "kinetic" ||
    clean === "screw" ||
    clean === "kinetic-helix" ||
    clean === "kinetic-helix-3d"
  ) {
    return "kinetic-helix-3d";
  }
  if (
    clean === "pendulum" ||
    clean === "pendulum-wave" ||
    clean === "pendulum-wave-3d" ||
    clean === "switch-wave"
  ) {
    return "pendulum-wave-3d";
  }
  return undefined;
}

export function pickNextTemplate(
  history: HistoryRecord,
  extraReservedTemplates?: TemplateId[]
): TemplateId {
  const sequence: TemplateId[] = [
    ...history.jobs.map((j) => j.template ?? "math-race-3d"),
    ...(extraReservedTemplates ?? []),
  ];
  if (sequence.length === 0) {
    return TEMPLATE_ROTATION[0];
  }

  let bestTemplate = TEMPLATE_ROTATION[0];
  let oldestLastIdx = Infinity;
  for (const tpl of TEMPLATE_ROTATION) {
    const lastIdx = sequence.lastIndexOf(tpl);
    if (lastIdx < oldestLastIdx) {
      oldestLastIdx = lastIdx;
      bestTemplate = tpl;
    }
  }
  return bestTemplate;
}

export function inferTemplateFromMatchupId(
  matchupId: string,
  rootDir = process.cwd()
): TemplateId | undefined {
  const v2Auto = parseV2AutoScenarioId(matchupId);
  if (v2Auto) {
    const lib = loadV2Library(rootDir);
    const entry = lib.entries.find((e) => e.id === v2Auto.blueprintId);
    if (entry) return entry.template;
  }
  if (
    matchupId.startsWith("pop-") ||
    matchupId.startsWith("proc-pop-") ||
    PHYSICS_POP_SCENARIOS.some((s) => s.id === matchupId)
  ) {
    return "physics-pop";
  }
  if (
    matchupId.startsWith("reveal-") ||
    matchupId.startsWith("proc-reveal-") ||
    WRECKING_REVEAL_SCENARIOS.some((s) => s.id === matchupId)
  ) {
    return "wrecking-reveal-3d";
  }
  if (
    matchupId.startsWith("maze-") ||
    matchupId.startsWith("proc-maze-") ||
    MAZE_FILL_SCENARIOS.some((s) => s.id === matchupId)
  ) {
    return "maze-fill";
  }
  if (
    matchupId.startsWith("scale-") ||
    matchupId.startsWith("proc-scale-") ||
    SCALE_ZOOM_SCENARIOS.some((s) => s.id === matchupId)
  ) {
    return "scale-zoom";
  }
  if (
    matchupId.startsWith("helix-") ||
    matchupId.startsWith("proc-helix-") ||
    KINETIC_HELIX_SCENARIOS.some((s) => s.id === matchupId)
  ) {
    return "kinetic-helix-3d";
  }
  if (
    matchupId.startsWith("pendulum-") ||
    matchupId.startsWith("proc-pendulum-") ||
    PENDULUM_WAVE_SCENARIOS.some((s) => s.id === matchupId)
  ) {
    return "pendulum-wave-3d";
  }
  if (
    matchupId.startsWith("proc-") ||
    MATH_MATCHUPS.some((m) => m.id === matchupId)
  ) {
    return "math-race-3d";
  }
  return undefined;
}

export function loadBrandConfig(rootDir: string): BrandConfig {
  const brandPath = path.join(rootDir, "config", "brand.json");
  return JSON.parse(fs.readFileSync(brandPath, "utf8")) as BrandConfig;
}

export function loadHistory(rootDir: string): HistoryRecord {
  const historyPath = path.join(rootDir, "data", "history.json");
  if (!fs.existsSync(historyPath)) {
    return { usedMatchupIds: [], jobs: [] };
  }
  return JSON.parse(fs.readFileSync(historyPath, "utf8")) as HistoryRecord;
}

export function saveHistory(rootDir: string, history: HistoryRecord): void {
  const historyPath = path.join(rootDir, "data", "history.json");
  fs.mkdirSync(path.dirname(historyPath), { recursive: true });
  fs.writeFileSync(historyPath, JSON.stringify(history, null, 2) + "\n", "utf8");
}

function buildUsedIdSet(
  history: HistoryRecord,
  extraUsedIds?: Iterable<string>
): Set<string> {
  const usedSet = new Set<string>(history.usedMatchupIds);
  for (const job of history.jobs) {
    if (job.matchupId) usedSet.add(job.matchupId);
  }
  if (extraUsedIds) {
    for (const id of extraUsedIds) {
      if (id) usedSet.add(id);
    }
  }
  return usedSet;
}

export function pickNextMatchup(
  history: HistoryRecord,
  requestedId?: string,
  options?: { forbidRepeat?: boolean; extraUsedIds?: Iterable<string> }
): { matchup: MatchupTemplate; cycleIndex: number } {
  const usedSet = buildUsedIdSet(history, options?.extraUsedIds);

  const usedSignatures = new Set<string>();
  for (const m of MATH_MATCHUPS) {
    if (usedSet.has(m.id)) {
      usedSignatures.add(getMatchupSignature(m));
    }
  }
  for (const job of history.jobs) {
    if (job.signature) {
      usedSignatures.add(job.signature);
    }
  }

  if (requestedId) {
    if ((options?.forbidRepeat ?? false) && usedSet.has(requestedId)) {
      throw new Error(`Matchup "${requestedId}" was already used in a previous video.`);
    }
    const found = MATH_MATCHUPS.find((m) => m.id === requestedId);
    if (!found) {
      throw new Error(
        `Unknown matchupId "${requestedId}". Available: ${MATH_MATCHUPS.map((m) => m.id).join(", ")}`
      );
    }
    return { matchup: found, cycleIndex: history.jobs.length };
  }

  const unused = MATH_MATCHUPS.filter(
    (m) => !usedSet.has(m.id) && !usedSignatures.has(getMatchupSignature(m))
  );
  if (unused.length > 0) {
    return { matchup: unused[0], cycleIndex: history.jobs.length };
  }

  // All curated matchups used — procedurally generate a unique, dry-run validated matchup
  const candidateSkipIds = new Set<string>(usedSet);
  const palette = PALETTE_PRESETS[history.jobs.length % PALETTE_PRESETS.length];
  const musicalScale = MUSICAL_SCALES[history.jobs.length % MUSICAL_SCALES.length];

  for (let attempt = 0; attempt < 30; attempt++) {
    const candidate = generateProceduralMatchup(candidateSkipIds, usedSignatures);
    const probeJob: MathRaceJob = {
      jobId: `probe-${candidate.id}`,
      createdAt: new Date().toISOString(),
      template: "math-race-3d",
      matchupId: candidate.id,
      seriesTag: "PROBE",
      handle: "@velosim",
      title: candidate.title,
      hook: candidate.hook,
      left: {
        ...candidate.left,
        colorHex: palette.leftColor,
        glowHex: palette.leftGlow,
        accentHex: palette.leftAccent,
      },
      right: {
        ...candidate.right,
        colorHex: palette.rightColor,
        glowHex: palette.rightGlow,
        accentHex: palette.rightAccent,
      },
      plateHPs: candidate.customPlateHPs ?? calibratePlateHPs(candidate),
      palette,
      musicalScale,
      targetFps: 30,
      width: 720,
      height: 1280,
      captions: buildPlatformSeoCaptions(candidate, "@velosim"),
    };
    const qa = validateSimulationDryRun(probeJob);
    if (qa.valid) {
      return { matchup: candidate, cycleIndex: history.jobs.length };
    }
    candidateSkipIds.add(candidate.id);
  }

  throw new Error("Could not find a valid procedural matchup within 30 dry-run attempts.");
}

export function pickNextPhysicsPopScenario(
  history: HistoryRecord,
  requestedId?: string,
  options?: { forbidRepeat?: boolean; extraUsedIds?: Iterable<string> }
): { scenario: PhysicsPopScenarioTemplate; cycleIndex: number } {
  const usedSet = buildUsedIdSet(history, options?.extraUsedIds);
  if (requestedId) {
    if ((options?.forbidRepeat ?? false) && usedSet.has(requestedId)) {
      throw new Error(`Scenario "${requestedId}" was already used in a previous video.`);
    }
    const found = PHYSICS_POP_SCENARIOS.find((s) => s.id === requestedId);
    if (!found) {
      throw new Error(
        `Unknown physics-pop scenario "${requestedId}". Available: ${PHYSICS_POP_SCENARIOS.map((s) => s.id).join(", ")}`
      );
    }
    return { scenario: found, cycleIndex: history.jobs.length };
  }

  const unused = PHYSICS_POP_SCENARIOS.filter((s) => !usedSet.has(s.id));
  if (unused.length > 0) {
    return { scenario: unused[0], cycleIndex: history.jobs.length };
  }

  return {
    scenario: generateProceduralPhysicsPopScenario(usedSet, history.jobs.length),
    cycleIndex: history.jobs.length,
  };
}

export function pickNextWreckingRevealScenario(
  history: HistoryRecord,
  requestedId?: string,
  options?: { forbidRepeat?: boolean; extraUsedIds?: Iterable<string> }
): { scenario: WreckingRevealScenarioTemplate; cycleIndex: number } {
  const usedSet = buildUsedIdSet(history, options?.extraUsedIds);
  if (requestedId) {
    if ((options?.forbidRepeat ?? false) && usedSet.has(requestedId)) {
      throw new Error(`Scenario "${requestedId}" was already used in a previous video.`);
    }
    const found = WRECKING_REVEAL_SCENARIOS.find((s) => s.id === requestedId);
    if (!found) {
      throw new Error(
        `Unknown wrecking-reveal scenario "${requestedId}". Available: ${WRECKING_REVEAL_SCENARIOS.map((s) => s.id).join(", ")}`
      );
    }
    return { scenario: found, cycleIndex: history.jobs.length };
  }

  const unused = WRECKING_REVEAL_SCENARIOS.filter((s) => !usedSet.has(s.id));
  if (unused.length > 0) {
    return { scenario: unused[0], cycleIndex: history.jobs.length };
  }

  return {
    scenario: generateProceduralWreckingRevealScenario(usedSet, history.jobs.length),
    cycleIndex: history.jobs.length,
  };
}

export function pickNextMazeFillScenario(
  history: HistoryRecord,
  requestedId?: string,
  options?: { forbidRepeat?: boolean; extraUsedIds?: Iterable<string> }
): { scenario: MazeFillScenarioTemplate; cycleIndex: number } {
  const usedSet = buildUsedIdSet(history, options?.extraUsedIds);
  if (requestedId) {
    if ((options?.forbidRepeat ?? false) && usedSet.has(requestedId)) {
      throw new Error(`Scenario "${requestedId}" was already used in a previous video.`);
    }
    const found = MAZE_FILL_SCENARIOS.find((s) => s.id === requestedId);
    if (!found) {
      throw new Error(
        `Unknown maze-fill scenario "${requestedId}". Available: ${MAZE_FILL_SCENARIOS.map((s) => s.id).join(", ")}`
      );
    }
    return { scenario: found, cycleIndex: history.jobs.length };
  }

  const unused = MAZE_FILL_SCENARIOS.filter((s) => !usedSet.has(s.id));
  if (unused.length > 0) {
    return { scenario: unused[0], cycleIndex: history.jobs.length };
  }

  return {
    scenario: generateProceduralMazeFillScenario(usedSet, history.jobs.length),
    cycleIndex: history.jobs.length,
  };
}

export function pickNextScaleZoomScenario(
  history: HistoryRecord,
  requestedId?: string,
  options?: { forbidRepeat?: boolean; extraUsedIds?: Iterable<string> }
): { scenario: ScaleZoomScenarioTemplate; cycleIndex: number } {
  const usedSet = buildUsedIdSet(history, options?.extraUsedIds);
  if (requestedId) {
    if ((options?.forbidRepeat ?? false) && usedSet.has(requestedId)) {
      throw new Error(`Scenario "${requestedId}" was already used in a previous video.`);
    }
    const found = SCALE_ZOOM_SCENARIOS.find((s) => s.id === requestedId);
    if (!found) {
      throw new Error(
        `Unknown scale-zoom scenario "${requestedId}". Available: ${SCALE_ZOOM_SCENARIOS.map((s) => s.id).join(", ")}`
      );
    }
    return { scenario: found, cycleIndex: history.jobs.length };
  }

  const unused = SCALE_ZOOM_SCENARIOS.filter((s) => !usedSet.has(s.id));
  if (unused.length > 0) {
    return { scenario: unused[0], cycleIndex: history.jobs.length };
  }

  return {
    scenario: generateProceduralScaleZoomScenario(usedSet, history.jobs.length),
    cycleIndex: history.jobs.length,
  };
}

export function pickNextKineticHelixScenario(
  history: HistoryRecord,
  requestedId?: string,
  options?: { forbidRepeat?: boolean; extraUsedIds?: Iterable<string> }
): { scenario: KineticHelixScenarioTemplate; cycleIndex: number } {
  const usedSet = buildUsedIdSet(history, options?.extraUsedIds);
  if (requestedId) {
    if ((options?.forbidRepeat ?? false) && usedSet.has(requestedId)) {
      throw new Error(`Scenario "${requestedId}" was already used in a previous video.`);
    }
    const found = KINETIC_HELIX_SCENARIOS.find((s) => s.id === requestedId);
    if (!found) {
      throw new Error(
        `Unknown kinetic-helix-3d scenario "${requestedId}". Available: ${KINETIC_HELIX_SCENARIOS.map((s) => s.id).join(", ")}`
      );
    }
    return { scenario: found, cycleIndex: history.jobs.length };
  }

  const unused = KINETIC_HELIX_SCENARIOS.filter((s) => !usedSet.has(s.id));
  if (unused.length > 0) {
    return { scenario: unused[0], cycleIndex: history.jobs.length };
  }

  return {
    scenario: generateProceduralKineticHelixScenario(usedSet, history.jobs.length),
    cycleIndex: history.jobs.length,
  };
}

export function pickNextPendulumWaveScenario(
  history: HistoryRecord,
  requestedId?: string,
  options?: { forbidRepeat?: boolean; extraUsedIds?: Iterable<string> }
): { scenario: PendulumWaveScenarioTemplate; cycleIndex: number } {
  const usedSet = buildUsedIdSet(history, options?.extraUsedIds);
  if (requestedId) {
    if ((options?.forbidRepeat ?? false) && usedSet.has(requestedId)) {
      throw new Error(`Scenario "${requestedId}" was already used in a previous video.`);
    }
    const found = PENDULUM_WAVE_SCENARIOS.find((s) => s.id === requestedId);
    if (!found) {
      throw new Error(
        `Unknown pendulum-wave-3d scenario "${requestedId}". Available: ${PENDULUM_WAVE_SCENARIOS.map((s) => s.id).join(", ")}`
      );
    }
    return { scenario: found, cycleIndex: history.jobs.length };
  }

  const unused = PENDULUM_WAVE_SCENARIOS.filter((s) => !usedSet.has(s.id));
  if (unused.length > 0) {
    return { scenario: unused[0], cycleIndex: history.jobs.length };
  }

  return {
    scenario: generateProceduralPendulumWaveScenario(usedSet, history.jobs.length),
    cycleIndex: history.jobs.length,
  };
}

async function maybePolishWithGemini(
  job: MathRaceJob,
  apiKey: string | undefined
): Promise<MathRaceJob> {
  if (!apiKey || apiKey.trim() === "") {
    return job;
  }

  try {
    const channelName = job.channelName ?? "VeloSim";
    const subjectDesc =
      job.left && job.right
        ? `3D math race "${job.left.formulaText} vs ${job.right.formulaText}" (${job.title})`
        : job.template === "physics-pop"
          ? `multiplying balls physics simulation "${job.title}"`
          : job.template === "maze-fill"
            ? `calming water maze fill simulation "${job.title}" (DO NOT spoil which cup wins or which dead end fills last)`
            : job.template === "scale-zoom"
              ? `exponential doubling cosmic scale visualizer "${job.title}" (DO NOT spoil the exact final fold count in the title)`
              : job.template === "kinetic-helix-3d"
                ? `3D precision-fit helical prism and screw lock ASMR simulation "${job.title}"`
                : job.template === "pendulum-wave-3d"
                  ? `3D harmonic pendulum wave flipping mechanical light switches ASMR simulation "${job.title}"`
                  : `mystery 3D wrecking-ball brick-wall picture reveal (DO NOT reveal or spoil what the hidden picture is)`;

    const prompt = [
      "You are a viral short-form STEM social media copywriter.",
      `Improve the hook (max 11 words) and YouTube/TikTok/Instagram titles/descriptions for this ${subjectDesc}.`,
      `Keep youtubeTitle <= 70 characters, keep hashtags concise, and preserve the YouTube funnel CTA (search "${channelName}" on YouTube / link in bio) in tiktokDesc and instagramDesc without putting raw URLs in TikTok or Instagram captions.`,
      "Return ONLY valid JSON with keys: hook, youtubeTitle, tiktokDesc, instagramDesc.",
    ].join(" ");

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.7 },
        }),
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!res.ok) return job;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return job;

    const parsed = JSON.parse(rawText) as Partial<{
      hook: string;
      youtubeTitle: string;
      tiktokDesc: string;
      instagramDesc: string;
    }>;

    if (parsed.hook) job.hook = parsed.hook;
    if (parsed.youtubeTitle) {
      job.captions.youtube.title =
        parsed.youtubeTitle.length <= 70
          ? parsed.youtubeTitle
          : parsed.youtubeTitle.slice(0, 69).trimEnd() + "…";
    }
    if (parsed.tiktokDesc) job.captions.tiktok.description = parsed.tiktokDesc;
    if (parsed.instagramDesc) job.captions.instagram.description = parsed.instagramDesc;
    return job;
  } catch {
    // Graceful $0 fallback
    return job;
  }
}

export async function generateMathRaceJob(
  options: PlanOptions = {}
): Promise<MathRaceJob> {
  const rootDir = options.rootDir ?? process.cwd();
  const brand = loadBrandConfig(rootDir);
  const history = loadHistory(rootDir);
  const extraUsedIds = [
    ...scanLocalOutputUsedIds(rootDir),
    ...(options.matchupId ? [] : loadReservedGoldenQueueIds(rootDir)),
  ];
  const forbidRepeat = options.allowRepeat ? false : (options.forbidRepeat ?? true);

  const resolvedAutoRemix =
    !options.customRemix && options.matchupId?.startsWith("v2auto-")
      ? resolveV2AutoRemix(rootDir, options.matchupId) ?? undefined
      : undefined;
  const effectiveCustomRemix = options.customRemix ?? resolvedAutoRemix;

  const inferredTemplate = effectiveCustomRemix
    ? effectiveCustomRemix.template
    : options.matchupId
      ? inferTemplateFromMatchupId(options.matchupId, rootDir)
      : undefined;
  const targetTemplate: TemplateId =
    options.template ??
    inferredTemplate ??
    (options.autoRotateTemplates ? pickNextTemplate(history) : "math-race-3d");

  let finalCustomRemix = effectiveCustomRemix;
  if (!finalCustomRemix && !options.matchupId) {
    const usedSet = buildUsedIdSet(history, extraUsedIds);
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
      finalCustomRemix = resolveV2AutoRemix(rootDir, v2Auto.scenarioId) ?? undefined;
    }
  }

  const now = new Date();
  const dateStamp = now.toISOString().slice(0, 10).replace(/-/g, "");
  const seq = String(history.jobs.length + 1).padStart(3, "0");
  const youtubeUrl =
    process.env.YOUTUBE_CHANNEL_URL?.trim() ||
    brand.youtubeUrl ||
    "https://www.youtube.com/@velosim";
  const watermarkText =
    brand.watermarkText || `YouTube: ${brand.channelName} • ${brand.handle}`;
  const renderWidth = options.width ?? brand.defaultWidth;
  const renderHeight = options.height ?? brand.defaultHeight;
  const outputWidth = options.width
    ? renderWidth
    : (brand.outputWidth ?? renderWidth);
  const outputHeight = options.height
    ? renderHeight
    : (brand.outputHeight ?? renderHeight);
  const sharedVideoFields = {
    targetFps: options.fps ?? brand.defaultFps,
    width: renderWidth,
    height: renderHeight,
    outputWidth,
    outputHeight,
    videoCrf: brand.videoCrf,
    videoPreset: brand.videoPreset,
  };

  let rawJob: MathRaceJob;

  if (finalCustomRemix) {
    const remix = CustomRemixSpecSchema.parse(finalCustomRemix);
    const usedSet = buildUsedIdSet(history, extraUsedIds);
    if (forbidRepeat && usedSet.has(remix.id)) {
      throw new Error(`Remix "${remix.id}" was already used in a previous video.`);
    }

    const cycleIndex = history.jobs.length;
    const palette =
      (remix.paletteId
        ? PALETTE_PRESETS.find((p) => p.id === remix.paletteId)
        : undefined) ?? PALETTE_PRESETS[cycleIndex % PALETTE_PRESETS.length];
    const musicalScale =
      remix.musicalScale ?? MUSICAL_SCALES[cycleIndex % MUSICAL_SCALES.length];

    if (remix.template === "physics-pop" && remix.physicsPopConfig) {
      const scenario: PhysicsPopScenarioTemplate = {
        id: remix.id,
        title: remix.title,
        hook: remix.hook,
        config: remix.physicsPopConfig,
      };
      rawJob = {
        jobId: `${dateStamp}-${seq}-${remix.id}`,
        createdAt: now.toISOString(),
        template: "physics-pop",
        matchupId: remix.id,
        channelName: brand.channelName,
        seriesTag: `${brand.channelName.toUpperCase()} | PHYSICS POP`,
        handle: brand.handle,
        youtubeUrl,
        watermarkText,
        title: remix.title,
        hook: remix.hook,
        physicsPopConfig: remix.physicsPopConfig,
        palette,
        musicalScale,
        ...sharedVideoFields,
        captions: buildPhysicsPopSeoCaptions(scenario, brand.handle, {
          channelName: brand.channelName,
          youtubeUrl,
        }),
      };
    } else if (remix.template === "wrecking-reveal-3d" && remix.wreckingRevealConfig) {
      const scenario: WreckingRevealScenarioTemplate = {
        id: remix.id,
        title: remix.title,
        hook: remix.hook,
        config: remix.wreckingRevealConfig,
      };
      rawJob = {
        jobId: `${dateStamp}-${seq}-${remix.id}`,
        createdAt: now.toISOString(),
        template: "wrecking-reveal-3d",
        matchupId: remix.id,
        channelName: brand.channelName,
        seriesTag: `${brand.channelName.toUpperCase()} | GUESS THE PICTURE`,
        handle: brand.handle,
        youtubeUrl,
        watermarkText,
        title: remix.title,
        hook: remix.hook,
        wreckingRevealConfig: remix.wreckingRevealConfig,
        palette,
        musicalScale,
        ...sharedVideoFields,
        captions: buildWreckingRevealSeoCaptions(scenario, brand.handle, {
          channelName: brand.channelName,
          youtubeUrl,
        }),
      };
    } else if (remix.template === "maze-fill" && remix.mazeFillConfig) {
      const scenario: MazeFillScenarioTemplate = {
        id: remix.id,
        title: remix.title,
        hook: remix.hook,
        config: remix.mazeFillConfig,
      };
      rawJob = {
        jobId: `${dateStamp}-${seq}-${remix.id}`,
        createdAt: now.toISOString(),
        template: "maze-fill",
        matchupId: remix.id,
        channelName: brand.channelName,
        seriesTag: `${brand.channelName.toUpperCase()} | MAZE FILL`,
        handle: brand.handle,
        youtubeUrl,
        watermarkText,
        title: remix.title,
        hook: remix.hook,
        mazeFillConfig: remix.mazeFillConfig,
        palette,
        musicalScale,
        ...sharedVideoFields,
        captions: buildMazeFillSeoCaptions(scenario, brand.handle, {
          channelName: brand.channelName,
          youtubeUrl,
        }),
      };
    } else if (remix.template === "scale-zoom" && remix.scaleZoomConfig) {
      const scenario: ScaleZoomScenarioTemplate = {
        id: remix.id,
        title: remix.title,
        hook: remix.hook,
        config: remix.scaleZoomConfig,
      };
      rawJob = {
        jobId: `${dateStamp}-${seq}-${remix.id}`,
        createdAt: now.toISOString(),
        template: "scale-zoom",
        matchupId: remix.id,
        channelName: brand.channelName,
        seriesTag: `${brand.channelName.toUpperCase()} | SCALE ZOOM`,
        handle: brand.handle,
        youtubeUrl,
        watermarkText,
        title: remix.title,
        hook: remix.hook,
        scaleZoomConfig: remix.scaleZoomConfig,
        palette,
        musicalScale,
        ...sharedVideoFields,
        captions: buildScaleZoomSeoCaptions(scenario, brand.handle, {
          channelName: brand.channelName,
          youtubeUrl,
        }),
      };
    } else if (remix.template === "kinetic-helix-3d" && remix.kineticHelixConfig) {
      const scenario: KineticHelixScenarioTemplate = {
        id: remix.id,
        title: remix.title,
        hook: remix.hook,
        config: remix.kineticHelixConfig,
      };
      rawJob = {
        jobId: `${dateStamp}-${seq}-${remix.id}`,
        createdAt: now.toISOString(),
        template: "kinetic-helix-3d",
        matchupId: remix.id,
        channelName: brand.channelName,
        seriesTag: `${brand.channelName.toUpperCase()} | KINETIC HELIX 3D`,
        handle: brand.handle,
        youtubeUrl,
        watermarkText,
        title: remix.title,
        hook: remix.hook,
        kineticHelixConfig: remix.kineticHelixConfig,
        palette,
        musicalScale,
        ...sharedVideoFields,
        captions: buildKineticHelixSeoCaptions(scenario, brand.handle, {
          channelName: brand.channelName,
          youtubeUrl,
        }),
      };
    } else if (remix.template === "pendulum-wave-3d" && remix.pendulumWaveConfig) {
      const scenario: PendulumWaveScenarioTemplate = {
        id: remix.id,
        title: remix.title,
        hook: remix.hook,
        config: remix.pendulumWaveConfig,
      };
      rawJob = {
        jobId: `${dateStamp}-${seq}-${remix.id}`,
        createdAt: now.toISOString(),
        template: "pendulum-wave-3d",
        matchupId: remix.id,
        channelName: brand.channelName,
        seriesTag: `${brand.channelName.toUpperCase()} | PENDULUM WAVE 3D`,
        handle: brand.handle,
        youtubeUrl,
        watermarkText,
        title: remix.title,
        hook: remix.hook,
        pendulumWaveConfig: remix.pendulumWaveConfig,
        palette,
        musicalScale,
        ...sharedVideoFields,
        captions: buildPendulumWaveSeoCaptions(scenario, brand.handle, {
          channelName: brand.channelName,
          youtubeUrl,
        }),
      };
    } else if (remix.left && remix.right) {
      const matchup: MatchupTemplate = {
        id: remix.id,
        title: remix.title,
        hook: remix.hook,
        themeTag: remix.themeTag ?? "CREATIVE REMIX",
        left: remix.left,
        right: remix.right,
        customPlateHPs: remix.customPlateHPs,
      };
      const plateHPs = calibratePlateHPs(matchup);
      rawJob = {
        jobId: `${dateStamp}-${seq}-${remix.id}`,
        createdAt: now.toISOString(),
        template: "math-race-3d",
        matchupId: remix.id,
        channelName: brand.channelName,
        seriesTag: brand.seriesTag,
        handle: brand.handle,
        youtubeUrl,
        watermarkText,
        title: remix.title,
        hook: remix.hook,
        left: {
          ...remix.left,
          colorHex: palette.leftColor,
          glowHex: palette.leftGlow,
          accentHex: palette.leftAccent,
        },
        right: {
          ...remix.right,
          colorHex: palette.rightColor,
          glowHex: palette.rightGlow,
          accentHex: palette.rightAccent,
        },
        plateHPs,
        palette,
        musicalScale,
        ...sharedVideoFields,
        captions: buildPlatformSeoCaptions(matchup, brand.handle, {
          channelName: brand.channelName,
          youtubeUrl,
        }),
      };
    } else {
      throw new Error(`Invalid customRemix payload for template ${remix.template}`);
    }
  } else if (targetTemplate === "physics-pop") {
    const { scenario, cycleIndex } = pickNextPhysicsPopScenario(
      history,
      options.matchupId,
      { forbidRepeat, extraUsedIds }
    );
    const palette = PALETTE_PRESETS[cycleIndex % PALETTE_PRESETS.length];
    const musicalScale = MUSICAL_SCALES[cycleIndex % MUSICAL_SCALES.length];
    rawJob = {
      jobId: `${dateStamp}-${seq}-${scenario.id}`,
      createdAt: now.toISOString(),
      template: "physics-pop",
      matchupId: scenario.id,
      channelName: brand.channelName,
      seriesTag: `${brand.channelName.toUpperCase()} | PHYSICS POP`,
      handle: brand.handle,
      youtubeUrl,
      watermarkText,
      title: scenario.title,
      hook: scenario.hook,
      physicsPopConfig: scenario.config,
      palette,
      musicalScale,
      ...sharedVideoFields,
      captions: buildPhysicsPopSeoCaptions(scenario, brand.handle, {
        channelName: brand.channelName,
        youtubeUrl,
      }),
    };
  } else if (targetTemplate === "wrecking-reveal-3d") {
    const { scenario, cycleIndex } = pickNextWreckingRevealScenario(
      history,
      options.matchupId,
      { forbidRepeat, extraUsedIds }
    );
    const palette = PALETTE_PRESETS[cycleIndex % PALETTE_PRESETS.length];
    const musicalScale = MUSICAL_SCALES[cycleIndex % MUSICAL_SCALES.length];
    rawJob = {
      jobId: `${dateStamp}-${seq}-${scenario.id}`,
      createdAt: now.toISOString(),
      template: "wrecking-reveal-3d",
      matchupId: scenario.id,
      channelName: brand.channelName,
      seriesTag: `${brand.channelName.toUpperCase()} | GUESS THE PICTURE`,
      handle: brand.handle,
      youtubeUrl,
      watermarkText,
      title: scenario.title,
      hook: scenario.hook,
      wreckingRevealConfig: scenario.config,
      palette,
      musicalScale,
      ...sharedVideoFields,
      captions: buildWreckingRevealSeoCaptions(scenario, brand.handle, {
        channelName: brand.channelName,
        youtubeUrl,
      }),
    };
  } else if (targetTemplate === "maze-fill") {
    const { scenario, cycleIndex } = pickNextMazeFillScenario(
      history,
      options.matchupId,
      { forbidRepeat, extraUsedIds }
    );
    const palette = PALETTE_PRESETS[cycleIndex % PALETTE_PRESETS.length];
    const musicalScale = MUSICAL_SCALES[cycleIndex % MUSICAL_SCALES.length];
    rawJob = {
      jobId: `${dateStamp}-${seq}-${scenario.id}`,
      createdAt: now.toISOString(),
      template: "maze-fill",
      matchupId: scenario.id,
      channelName: brand.channelName,
      seriesTag: `${brand.channelName.toUpperCase()} | MAZE FILL`,
      handle: brand.handle,
      youtubeUrl,
      watermarkText,
      title: scenario.title,
      hook: scenario.hook,
      mazeFillConfig: scenario.config,
      palette,
      musicalScale,
      ...sharedVideoFields,
      captions: buildMazeFillSeoCaptions(scenario, brand.handle, {
        channelName: brand.channelName,
        youtubeUrl,
      }),
    };
  } else if (targetTemplate === "scale-zoom") {
    const { scenario, cycleIndex } = pickNextScaleZoomScenario(
      history,
      options.matchupId,
      { forbidRepeat, extraUsedIds }
    );
    const palette = PALETTE_PRESETS[cycleIndex % PALETTE_PRESETS.length];
    const musicalScale = MUSICAL_SCALES[cycleIndex % MUSICAL_SCALES.length];
    rawJob = {
      jobId: `${dateStamp}-${seq}-${scenario.id}`,
      createdAt: now.toISOString(),
      template: "scale-zoom",
      matchupId: scenario.id,
      channelName: brand.channelName,
      seriesTag: `${brand.channelName.toUpperCase()} | SCALE ZOOM`,
      handle: brand.handle,
      youtubeUrl,
      watermarkText,
      title: scenario.title,
      hook: scenario.hook,
      scaleZoomConfig: scenario.config,
      palette,
      musicalScale,
      ...sharedVideoFields,
      captions: buildScaleZoomSeoCaptions(scenario, brand.handle, {
        channelName: brand.channelName,
        youtubeUrl,
      }),
    };
  } else if (targetTemplate === "kinetic-helix-3d") {
    const { scenario, cycleIndex } = pickNextKineticHelixScenario(
      history,
      options.matchupId,
      { forbidRepeat, extraUsedIds }
    );
    const palette = PALETTE_PRESETS[cycleIndex % PALETTE_PRESETS.length];
    const musicalScale = MUSICAL_SCALES[cycleIndex % MUSICAL_SCALES.length];
    rawJob = {
      jobId: `${dateStamp}-${seq}-${scenario.id}`,
      createdAt: now.toISOString(),
      template: "kinetic-helix-3d",
      matchupId: scenario.id,
      channelName: brand.channelName,
      seriesTag: `${brand.channelName.toUpperCase()} | KINETIC HELIX 3D`,
      handle: brand.handle,
      youtubeUrl,
      watermarkText,
      title: scenario.title,
      hook: scenario.hook,
      kineticHelixConfig: scenario.config,
      palette,
      musicalScale,
      ...sharedVideoFields,
      captions: buildKineticHelixSeoCaptions(scenario, brand.handle, {
        channelName: brand.channelName,
        youtubeUrl,
      }),
    };
  } else if (targetTemplate === "pendulum-wave-3d") {
    const { scenario, cycleIndex } = pickNextPendulumWaveScenario(
      history,
      options.matchupId,
      { forbidRepeat, extraUsedIds }
    );
    const palette = PALETTE_PRESETS[cycleIndex % PALETTE_PRESETS.length];
    const musicalScale = MUSICAL_SCALES[cycleIndex % MUSICAL_SCALES.length];
    rawJob = {
      jobId: `${dateStamp}-${seq}-${scenario.id}`,
      createdAt: now.toISOString(),
      template: "pendulum-wave-3d",
      matchupId: scenario.id,
      channelName: brand.channelName,
      seriesTag: `${brand.channelName.toUpperCase()} | PENDULUM WAVE 3D`,
      handle: brand.handle,
      youtubeUrl,
      watermarkText,
      title: scenario.title,
      hook: scenario.hook,
      pendulumWaveConfig: scenario.config,
      palette,
      musicalScale,
      ...sharedVideoFields,
      captions: buildPendulumWaveSeoCaptions(scenario, brand.handle, {
        channelName: brand.channelName,
        youtubeUrl,
      }),
    };
  } else {
    const { matchup, cycleIndex } = pickNextMatchup(history, options.matchupId, {
      forbidRepeat,
      extraUsedIds,
    });
    const palette = PALETTE_PRESETS[cycleIndex % PALETTE_PRESETS.length];
    const musicalScale = MUSICAL_SCALES[cycleIndex % MUSICAL_SCALES.length];
    const plateHPs = calibratePlateHPs(matchup);

    rawJob = {
      jobId: `${dateStamp}-${seq}-${matchup.id}`,
      createdAt: now.toISOString(),
      template: "math-race-3d",
      matchupId: matchup.id,
      channelName: brand.channelName,
      seriesTag: brand.seriesTag,
      handle: brand.handle,
      youtubeUrl,
      watermarkText,
      title: matchup.title,
      hook: matchup.hook,
      left: {
        ...matchup.left,
        colorHex: palette.leftColor,
        glowHex: palette.leftGlow,
        accentHex: palette.leftAccent,
      },
      right: {
        ...matchup.right,
        colorHex: palette.rightColor,
        glowHex: palette.rightGlow,
        accentHex: palette.rightAccent,
      },
      plateHPs,
      palette,
      musicalScale,
      ...sharedVideoFields,
      captions: buildPlatformSeoCaptions(matchup, brand.handle, {
        channelName: brand.channelName,
        youtubeUrl,
      }),
    };
  }

  const polished = await maybePolishWithGemini(rawJob, process.env.GEMINI_API_KEY);
  return MathRaceJobSchema.parse(polished);
}

export const generateVideoJob = generateMathRaceJob;

export function recordPlannedJobInHistory(
  rootDir: string,
  job: MathRaceJob,
  extras?: {
    winner?: string;
    durationSec?: number;
    publishedPlatforms?: string[];
    youtubeUrl?: string;
  }
): void {
  const history = loadHistory(rootDir);
  if (!history.usedMatchupIds.includes(job.matchupId)) {
    history.usedMatchupIds.push(job.matchupId);
  }
  for (const item of history.jobs) {
    if (item.matchupId && !history.usedMatchupIds.includes(item.matchupId)) {
      history.usedMatchupIds.push(item.matchupId);
    }
  }

  const signature =
    job.template === "math-race-3d" && job.left && job.right
      ? getMatchupSignature({ left: job.left, right: job.right })
      : `${job.template}:${job.matchupId}`;

  const existing = history.jobs.find((j) => j.jobId === job.jobId);
  if (existing) {
    existing.template = existing.template ?? job.template;
    existing.signature = existing.signature ?? signature;
    Object.assign(existing, extras);
  } else {
    history.jobs.push({
      jobId: job.jobId,
      matchupId: job.matchupId,
      template: job.template,
      signature,
      createdAt: job.createdAt,
      ...extras,
    });
  }
  saveHistory(rootDir, history);
}
