import fs from "node:fs";
import path from "node:path";
import {
  MATH_MATCHUPS,
  MUSICAL_SCALES,
  PALETTE_PRESETS,
  calibratePlateHPs,
  type MatchupTemplate,
} from "./mathMatchups.js";
import {
  MathRaceJobSchema,
  type HistoryRecord,
  type MathRaceJob,
} from "./schemas.js";
import { buildPlatformSeoCaptions } from "./seoEngine.js";

export interface BrandConfig {
  channelName: string;
  handle: string;
  seriesTag: string;
  language: string;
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
  requestedId?: string
): { matchup: MatchupTemplate; cycleIndex: number } {
  if (requestedId) {
    const found = MATH_MATCHUPS.find((m) => m.id === requestedId);
    if (!found) {
      throw new Error(
        `Unknown matchupId "${requestedId}". Available: ${MATH_MATCHUPS.map((m) => m.id).join(", ")}`
      );
    }
    return { matchup: found, cycleIndex: history.jobs.length };
  }

  const usedSet = new Set(history.usedMatchupIds);
  const unused = MATH_MATCHUPS.filter((m) => !usedSet.has(m.id));
  if (unused.length > 0) {
    return { matchup: unused[0], cycleIndex: history.jobs.length };
  }

  // All matchups used once — start next cycle gracefully
  const nextIndex = history.jobs.length % MATH_MATCHUPS.length;
  return { matchup: MATH_MATCHUPS[nextIndex], cycleIndex: history.jobs.length };
}

async function maybePolishWithGemini(
  job: MathRaceJob,
  apiKey: string | undefined
): Promise<MathRaceJob> {
  if (!apiKey || apiKey.trim() === "") {
    return job;
  }

  try {
    const prompt = [
      "You are a viral short-form STEM social media copywriter.",
      `Improve the hook (max 11 words) and YouTube/TikTok/Instagram titles/descriptions for this 3D math race video: "${job.left.formulaText} vs ${job.right.formulaText}" (${job.title}).`,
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
    if (parsed.youtubeTitle) job.captions.youtube.title = parsed.youtubeTitle;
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
  const { matchup, cycleIndex } = pickNextMatchup(history, options.matchupId);

  const palette = PALETTE_PRESETS[cycleIndex % PALETTE_PRESETS.length];
  const musicalScale = MUSICAL_SCALES[cycleIndex % MUSICAL_SCALES.length];
  const plateHPs = calibratePlateHPs(matchup);

  const now = new Date();
  const dateStamp = now.toISOString().slice(0, 10).replace(/-/g, "");
  const seq = String(history.jobs.length + 1).padStart(3, "0");
  const jobId = `${dateStamp}-${seq}-${matchup.id}`;

  const rawJob: MathRaceJob = {
    jobId,
    createdAt: now.toISOString(),
    template: "math-race-3d",
    matchupId: matchup.id,
    seriesTag: brand.seriesTag,
    handle: brand.handle,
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
    captions: buildPlatformSeoCaptions(matchup, brand.handle),
  };

  const polished = await maybePolishWithGemini(rawJob, process.env.GEMINI_API_KEY);
  return MathRaceJobSchema.parse(polished);
}

export function recordPlannedJobInHistory(
  rootDir: string,
  job: MathRaceJob,
  extras?: { winner?: "left" | "right"; durationSec?: number; publishedPlatforms?: string[] }
): void {
  const history = loadHistory(rootDir);
  if (!history.usedMatchupIds.includes(job.matchupId)) {
    history.usedMatchupIds.push(job.matchupId);
  } else if (history.usedMatchupIds.length >= MATH_MATCHUPS.length) {
    history.usedMatchupIds = [job.matchupId];
  }

  const existing = history.jobs.find((j) => j.jobId === job.jobId);
  if (existing) {
    Object.assign(existing, extras);
  } else {
    history.jobs.push({
      jobId: job.jobId,
      matchupId: job.matchupId,
      createdAt: job.createdAt,
      ...extras,
    });
  }
  saveHistory(rootDir, history);
}
