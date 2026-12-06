import fs from "node:fs";
import type { MathRaceJob } from "../../planner/schemas.js";
import type { PlatformPublishResult } from "./youtube.js";

export async function publishToTikTok(
  job: MathRaceJob,
  videoPath: string,
  dryRun: boolean
): Promise<PlatformPublishResult> {
  const token = process.env.TIKTOK_ACCESS_TOKEN?.trim();
  const privacyLevel = process.env.TIKTOK_PRIVACY_LEVEL?.trim() || "SELF_ONLY";

  if (!token) {
    return {
      platform: "tiktok",
      status: dryRun ? "dry-run" : "skipped",
      reason: "Missing TIKTOK_ACCESS_TOKEN",
    };
  }

  if (dryRun) {
    return {
      platform: "tiktok",
      status: "dry-run",
      reason: `Would upload to TikTok (${privacyLevel}): "${job.captions.tiktok.title}"`,
    };
  }

  const bytes = fs.readFileSync(videoPath);
  const videoSize = bytes.length;

  const initRes = await fetch(
    "https://open.tiktokapis.com/v2/post/publish/video/init/",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: JSON.stringify({
        post_info: {
          title: job.captions.tiktok.description.slice(0, 2200),
          privacy_level: privacyLevel,
          disable_duet: false,
          disable_comment: false,
          disable_stitch: false,
        },
        source_info: {
          source: "FILE_UPLOAD",
          video_size: videoSize,
          chunk_size: videoSize,
          total_chunk_count: 1,
        },
      }),
    }
  );

  if (!initRes.ok) {
    throw new Error(`TikTok init failed (${initRes.status}): ${await initRes.text()}`);
  }

  const initData = (await initRes.json()) as {
    data?: { publish_id?: string; upload_url?: string };
    error?: { code?: string; message?: string };
  };

  if (initData.error?.code && initData.error.code !== "ok") {
    throw new Error(`TikTok API error: ${JSON.stringify(initData.error)}`);
  }

  const uploadUrl = initData.data?.upload_url;
  const publishId = initData.data?.publish_id;
  if (!uploadUrl) {
    throw new Error("TikTok did not return upload_url");
  }

  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": "video/mp4",
      "Content-Range": `bytes 0-${videoSize - 1}/${videoSize}`,
      "Content-Length": String(videoSize),
    },
    body: bytes,
  });

  if (!putRes.ok) {
    throw new Error(`TikTok upload failed (${putRes.status}): ${await putRes.text()}`);
  }

  return {
    platform: "tiktok",
    status: "published",
    id: publishId,
  };
}
