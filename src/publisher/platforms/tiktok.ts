import fs from "node:fs";
import type { MathRaceJob } from "../../planner/schemas.js";
import type { PlatformPublishResult } from "./youtube.js";

async function resolveTikTokAccessToken(): Promise<string | null> {
  const clientKey = process.env.TIKTOK_CLIENT_KEY?.trim();
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET?.trim();
  const refreshToken = process.env.TIKTOK_REFRESH_TOKEN?.trim();

  if (clientKey && clientSecret && refreshToken) {
    const res = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_key: clientKey,
        client_secret: clientSecret,
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      }),
    });

    if (!res.ok) {
      throw new Error(`TikTok token refresh failed (${res.status}): ${await res.text()}`);
    }

    const data = (await res.json()) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };
    if (!data.access_token) {
      throw new Error(
        `TikTok token refresh error: ${data.error_description || data.error || "missing access_token"}`
      );
    }
    return data.access_token;
  }

  return process.env.TIKTOK_ACCESS_TOKEN?.trim() || null;
}

export async function publishToTikTok(
  job: MathRaceJob,
  videoPath: string,
  dryRun: boolean
): Promise<PlatformPublishResult> {
  const privacyLevel = process.env.TIKTOK_PRIVACY_LEVEL?.trim() || "SELF_ONLY";
  const hasRefreshCreds =
    Boolean(process.env.TIKTOK_CLIENT_KEY?.trim()) &&
    Boolean(process.env.TIKTOK_CLIENT_SECRET?.trim()) &&
    Boolean(process.env.TIKTOK_REFRESH_TOKEN?.trim());
  const hasDirectToken = Boolean(process.env.TIKTOK_ACCESS_TOKEN?.trim());

  if (!hasRefreshCreds && !hasDirectToken) {
    return {
      platform: "tiktok",
      status: dryRun ? "dry-run" : "skipped",
      reason: "Missing TIKTOK_REFRESH_TOKEN (or TIKTOK_ACCESS_TOKEN)",
    };
  }

  if (dryRun) {
    return {
      platform: "tiktok",
      status: "dry-run",
      reason: `Would upload to TikTok (${privacyLevel}): "${job.captions.tiktok.title}"`,
    };
  }

  const token = await resolveTikTokAccessToken();
  if (!token) {
    return {
      platform: "tiktok",
      status: "skipped",
      reason: "Missing TikTok access token",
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
