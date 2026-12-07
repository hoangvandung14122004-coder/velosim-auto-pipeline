import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { loadHistory, saveHistory } from "./ideaGenerator.js";
import type { HistoryRecord, MathRaceJob } from "./schemas.js";

export function scanLocalOutputUsedIds(rootDir: string): string[] {
  const outputDir = path.join(rootDir, "output");
  if (!fs.existsSync(outputDir)) {
    return [];
  }

  const ids = new Set<string>();
  const entries = fs.readdirSync(outputDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const jobPath = path.join(outputDir, entry.name, "job.json");
    if (!fs.existsSync(jobPath)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(jobPath, "utf8")) as Partial<MathRaceJob>;
      if (typeof parsed.matchupId === "string" && parsed.matchupId.trim() !== "") {
        ids.add(parsed.matchupId.trim());
      }
    } catch {
      // Ignore malformed local job.json
    }
  }
  return Array.from(ids);
}

export function loadReservedGoldenQueueIds(rootDir: string): string[] {
  const queuePath = path.join(rootDir, "data", "golden_queue.json");
  if (!fs.existsSync(queuePath)) {
    return [];
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(queuePath, "utf8")) as Array<{
      matchupId?: string;
    }>;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => item.matchupId?.trim())
      .filter((id): id is string => Boolean(id));
  } catch {
    return [];
  }
}

export async function syncRemoteHistory(
  rootDir: string
): Promise<{ addedIds: string[]; totalUsed: number }> {
  const history = loadHistory(rootDir);
  const existingUsed = new Set(history.usedMatchupIds);
  const addedIds: string[] = [];

  const trackId = (id: string | undefined) => {
    const clean = id?.trim();
    if (!clean) return;
    if (!existingUsed.has(clean)) {
      existingUsed.add(clean);
      history.usedMatchupIds.push(clean);
      addedIds.push(clean);
    }
  };

  // 1. Sync from git origin/main:data/history.json (best-effort)
  try {
    execFileSync("git", ["fetch", "origin", "main", "--quiet"], {
      cwd: rootDir,
      timeout: 8000,
      stdio: "ignore",
    });
    const remoteRaw = execFileSync("git", ["show", "origin/main:data/history.json"], {
      cwd: rootDir,
      encoding: "utf8",
      timeout: 5000,
      stdio: ["ignore", "pipe", "ignore"],
    });
    const remoteHistory = JSON.parse(remoteRaw) as Partial<HistoryRecord>;
    if (Array.isArray(remoteHistory.usedMatchupIds)) {
      for (const id of remoteHistory.usedMatchupIds) {
        trackId(id);
      }
    }
    if (Array.isArray(remoteHistory.jobs)) {
      const localJobIds = new Set(history.jobs.map((j) => j.jobId));
      for (const remoteJob of remoteHistory.jobs) {
        trackId(remoteJob.matchupId);
        if (!localJobIds.has(remoteJob.jobId)) {
          localJobIds.add(remoteJob.jobId);
          history.jobs.push(remoteJob);
        }
      }
    }
  } catch {
    // Offline or non-git workspace: skip gracefully
  }

  // 2. Sync from GitHub Releases media-cache asset filenames (best-effort)
  try {
    const ghRepo =
      process.env.GH_MEDIA_REPO?.trim() || "hoangvandung14122004-coder/velosim-site";
    const ghToken = process.env.GH_MEDIA_TOKEN?.trim();
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(ghToken ? { Authorization: `Bearer ${ghToken}` } : {}),
    };
    const res = await fetch(
      `https://api.github.com/repos/${ghRepo}/releases/tags/media-cache`,
      { headers, signal: AbortSignal.timeout(5000) }
    );
    if (res.ok) {
      const release = (await res.json()) as {
        assets?: Array<{ name?: string }>;
      };
      for (const asset of release.assets ?? []) {
        if (!asset.name) continue;
        const match = asset.name.match(/^(\d{8}-\d{3}-(.+))-final\.mp4$/);
        if (match?.[2]) {
          trackId(match[2]);
        }
      }
    }
  } catch {
    // Network unavailable or release missing: skip gracefully
  }

  // 3. Ensure all local history.jobs and output/*/job.json matchupIds are recorded
  for (const job of history.jobs) {
    trackId(job.matchupId);
  }
  for (const localId of scanLocalOutputUsedIds(rootDir)) {
    trackId(localId);
  }

  if (addedIds.length > 0) {
    saveHistory(rootDir, history);
  }

  return {
    addedIds,
    totalUsed: history.usedMatchupIds.length,
  };
}
