import fs from "node:fs";
import path from "node:path";
import type { MathRaceJob } from "../planner/schemas.js";
import { getGitHubMediaConfig, uploadToGitHubMedia } from "./githubMediaStorage.js";
import { buildR2Key, getR2Config, uploadToR2 } from "./r2Storage.js";
import { publishToFacebook, publishToInstagram } from "./platforms/meta.js";
import { publishToPinterest } from "./platforms/pinterest.js";
import { publishToTikTok } from "./platforms/tiktok.js";
import { publishToYouTube, type PlatformPublishResult } from "./platforms/youtube.js";

export interface PublishReport {
  jobId: string;
  dryRun: boolean;
  publicVideoUrl: string | null;
  publicThumbUrl: string | null;
  youtubeFunnelUrl: string;
  results: PlatformPublishResult[];
}

async function runSafely(
  platform: string,
  fn: () => Promise<PlatformPublishResult>
): Promise<PlatformPublishResult> {
  try {
    return await fn();
  } catch (err) {
    return {
      platform,
      status: "failed",
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function publishJobOutputs(
  jobDir: string,
  dryRun = false
): Promise<PublishReport> {
  const jobPath = path.join(jobDir, "job.json");
  const finalVideoPath = path.join(jobDir, "final.mp4");
  const thumbnailPath = path.join(jobDir, "thumbnail.jpg");

  if (!fs.existsSync(jobPath) || !fs.existsSync(finalVideoPath)) {
    throw new Error(`Missing job.json or final.mp4 in ${jobDir}`);
  }

  const job = JSON.parse(fs.readFileSync(jobPath, "utf8")) as MathRaceJob;

  let publicVideoUrl: string | null = null;
  let publicThumbUrl: string | null = null;

  if (!dryRun && getR2Config()) {
    try {
      publicVideoUrl = await uploadToR2(
        finalVideoPath,
        buildR2Key(job.jobId, finalVideoPath),
        "video/mp4"
      );
      if (fs.existsSync(thumbnailPath)) {
        publicThumbUrl = await uploadToR2(
          thumbnailPath,
          buildR2Key(job.jobId, thumbnailPath),
          "image/jpeg"
        );
      }
    } catch (err) {
      console.error(
        `[R2] Upload warning: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  } else if (!dryRun && getGitHubMediaConfig()) {
    try {
      publicVideoUrl = await uploadToGitHubMedia(
        finalVideoPath,
        `${job.jobId}-final.mp4`,
        "video/mp4"
      );
      if (fs.existsSync(thumbnailPath)) {
        publicThumbUrl = await uploadToGitHubMedia(
          thumbnailPath,
          `${job.jobId}-thumbnail.jpg`,
          "image/jpeg"
        );
      }
    } catch (err) {
      console.error(
        `[GitHubMedia] Upload warning: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  const ytResult = await runSafely("youtube", () =>
    publishToYouTube(job, finalVideoPath, dryRun)
  );
  const targetYoutubeUrl =
    ytResult.url || job.youtubeUrl || "https://www.youtube.com/@velosim";

  const results: PlatformPublishResult[] = [
    ytResult,
    await runSafely("instagram", () =>
      publishToInstagram(job, publicVideoUrl, dryRun)
    ),
    await runSafely("facebook", () =>
      publishToFacebook(job, publicVideoUrl, dryRun, targetYoutubeUrl)
    ),
    await runSafely("tiktok", () => publishToTikTok(job, finalVideoPath, dryRun)),
    await runSafely("pinterest", () =>
      publishToPinterest(job, finalVideoPath, publicThumbUrl, dryRun, targetYoutubeUrl)
    ),
  ];

  const report: PublishReport = {
    jobId: job.jobId,
    dryRun,
    publicVideoUrl,
    publicThumbUrl,
    youtubeFunnelUrl: targetYoutubeUrl,
    results,
  };

  fs.writeFileSync(
    path.join(jobDir, "publish_report.json"),
    JSON.stringify(report, null, 2) + "\n",
    "utf8"
  );

  return report;
}
