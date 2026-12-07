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
  loadReservedGoldenQueueIds,
  scanLocalOutputUsedIds,
} from "./historySync.js";
import {
  MathRaceJobSchema,
  type HistoryRecord,
  type MathRaceJob,
} from "./schemas.js";
import { buildPlatformSeoCaptions } from "./seoEngine.js";
import { validateSimulationDryRun } from "../renderer/dryRunValidator.js";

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
}

export interface PlanOptions {
  matchupId?: string;
  width?: number;
  height?: number;
  fps?: number;
  rootDir?: string;
  forbidRepeat?: boolean;
  allowRepeat?: boolean;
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

export function pickNextMatchup(
  history: HistoryRecord,
  requestedId?: string,
  options?: { forbidRepeat?: boolean; extraUsedIds?: Iterable<string> }
): { matchup: MatchupTemplate; cycleIndex: number } {
  const usedSet = new Set<string>(history.usedMatchupIds);
  for (const job of history.jobs) {
    if (job.matchupId) usedSet.add(job.matchupId);
  }
  if (options?.extraUsedIds) {
    for (const id of options.extraUsedIds) {
      if (id) usedSet.add(id);
    }
  }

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

async function maybePolishWithGemini(
  job: MathRaceJob,
  apiKey: string | undefined
): Promise<MathRaceJob> {
  if (!apiKey || apiKey.trim() === "") {
    return job;
  }

  try {
    const channelName = job.channelName ?? "VeloSim";
    const prompt = [
      "You are a viral short-form STEM social media copywriter.",
      `Improve the hook (max 11 words) and YouTube/TikTok/Instagram titles/descriptions for this 3D math race video: "${job.left.formulaText} vs ${job.right.formulaText}" (${job.title}).`,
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
  const { matchup, cycleIndex } = pickNextMatchup(history, options.matchupId, {
    forbidRepeat,
    extraUsedIds,
  });

  const palette = PALETTE_PRESETS[cycleIndex % PALETTE_PRESETS.length];
  const musicalScale = MUSICAL_SCALES[cycleIndex % MUSICAL_SCALES.length];
  const plateHPs = calibratePlateHPs(matchup);

  const now = new Date();
  const dateStamp = now.toISOString().slice(0, 10).replace(/-/g, "");
  const seq = String(history.jobs.length + 1).padStart(3, "0");
  const jobId = `${dateStamp}-${seq}-${matchup.id}`;
  const youtubeUrl =
    process.env.YOUTUBE_CHANNEL_URL?.trim() ||
    brand.youtubeUrl ||
    "https://www.youtube.com/@velosim";
  const watermarkText =
    brand.watermarkText || `YouTube: ${brand.channelName} • ${brand.handle}`;

  const rawJob: MathRaceJob = {
    jobId,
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
    targetFps: options.fps ?? brand.defaultFps,
    width: options.width ?? brand.defaultWidth,
    height: options.height ?? brand.defaultHeight,
    captions: buildPlatformSeoCaptions(matchup, brand.handle, {
      channelName: brand.channelName,
      youtubeUrl,
    }),
  };

  const polished = await maybePolishWithGemini(rawJob, process.env.GEMINI_API_KEY);
  return MathRaceJobSchema.parse(polished);
}

export function recordPlannedJobInHistory(
  rootDir: string,
  job: MathRaceJob,
  extras?: {
    winner?: "left" | "right";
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

  const signature = getMatchupSignature(job);
  const existing = history.jobs.find((j) => j.jobId === job.jobId);
  if (existing) {
    existing.signature = existing.signature ?? signature;
    Object.assign(existing, extras);
  } else {
    history.jobs.push({
      jobId: job.jobId,
      matchupId: job.matchupId,
      signature,
      createdAt: job.createdAt,
      ...extras,
    });
  }
  saveHistory(rootDir, history);
}
