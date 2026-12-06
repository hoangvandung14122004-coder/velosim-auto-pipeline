import fs from "node:fs";
import type { MathRaceJob } from "../../planner/schemas.js";

export interface PlatformPublishResult {
  platform: string;
  status: "published" | "skipped" | "dry-run" | "failed";
  id?: string;
  url?: string;
  reason?: string;
}

export async function publishToYouTube(
  job: MathRaceJob,
  videoPath: string,
  dryRun: boolean
): Promise<PlatformPublishResult> {
  const clientId = process.env.YOUTUBE_CLIENT_ID?.trim();
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET?.trim();
  const refreshToken = process.env.YOUTUBE_REFRESH_TOKEN?.trim();

  if (!clientId || !clientSecret || !refreshToken) {
    return {
      platform: "youtube",
      status: dryRun ? "dry-run" : "skipped",
      reason: "Missing YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET / YOUTUBE_REFRESH_TOKEN",
    };
  }

  if (dryRun) {
    return {
      platform: "youtube",
      status: "dry-run",
      reason: `Would upload "${job.captions.youtube.title}"`,
    };
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!tokenRes.ok) {
    throw new Error(`YouTube OAuth failed (${tokenRes.status}): ${await tokenRes.text()}`);
  }

  const { access_token } = (await tokenRes.json()) as { access_token: string };
  const videoBytes = fs.readFileSync(videoPath);

  const ytTags =
    job.captions.youtube.tags && job.captions.youtube.tags.length > 0
      ? job.captions.youtube.tags
      : job.captions.youtube.hashtags.map((t) => t.replace(/^#/, ""));

  const metadata = {
    snippet: {
      title: job.captions.youtube.title.slice(0, 100),
      description: job.captions.youtube.description,
      tags: ytTags,
      categoryId: "28", // Science & Technology
      defaultLanguage: "en",
      defaultAudioLanguage: "en",
    },
    status: {
      privacyStatus: "public",
      selfDeclaredMadeForKids: false,
    },
  };

  const initRes = await fetch(
    "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${access_token}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Length": String(videoBytes.length),
        "X-Upload-Content-Type": "video/mp4",
      },
      body: JSON.stringify(metadata),
    }
  );

  if (!initRes.ok) {
    throw new Error(`YouTube init failed (${initRes.status}): ${await initRes.text()}`);
  }

  const uploadUrl = initRes.headers.get("location");
  if (!uploadUrl) {
    throw new Error("YouTube resumable upload did not return Location header");
  }

  const uploadRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": "video/mp4",
      "Content-Length": String(videoBytes.length),
    },
    body: videoBytes,
  });

  if (!uploadRes.ok) {
    throw new Error(`YouTube upload failed (${uploadRes.status}): ${await uploadRes.text()}`);
  }

  const uploaded = (await uploadRes.json()) as { id: string };
  return {
    platform: "youtube",
    status: "published",
    id: uploaded.id,
    url: `https://youtube.com/shorts/${uploaded.id}`,
  };
}
