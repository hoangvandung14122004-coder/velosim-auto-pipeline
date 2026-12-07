import type { MathRaceJob } from "../../planner/schemas.js";
import type { PlatformPublishResult } from "./youtube.js";

const GRAPH_BASE = "https://graph.facebook.com/v21.0";

async function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function publishToInstagram(
  job: MathRaceJob,
  publicVideoUrl: string | null,
  dryRun: boolean
): Promise<PlatformPublishResult> {
  const token = process.env.META_ACCESS_TOKEN?.trim();
  const igUserId = process.env.IG_USER_ID?.trim();

  if (!token || !igUserId) {
    return {
      platform: "instagram",
      status: dryRun ? "dry-run" : "skipped",
      reason: "Missing META_ACCESS_TOKEN or IG_USER_ID",
    };
  }

  if (dryRun) {
    return {
      platform: "instagram",
      status: "dry-run",
      reason: `Would publish Reel (${job.captions.instagram.title})`,
    };
  }

  if (!publicVideoUrl) {
    return {
      platform: "instagram",
      status: "failed",
      reason: "Instagram Reels requires a public HTTPS video URL (configure Cloudflare R2)",
    };
  }

  const createRes = await fetch(`${GRAPH_BASE}/${igUserId}/media`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      media_type: "REELS",
      video_url: publicVideoUrl,
      caption: job.captions.instagram.description,
      share_to_feed: true,
      access_token: token,
    }),
  });

  if (!createRes.ok) {
    throw new Error(`IG container failed (${createRes.status}): ${await createRes.text()}`);
  }

  const { id: containerId } = (await createRes.json()) as { id: string };

  for (let attempt = 0; attempt < 24; attempt++) {
    await sleep(5000);
    const statusRes = await fetch(
      `${GRAPH_BASE}/${containerId}?fields=status_code,status&access_token=${encodeURIComponent(token)}`
    );
    const statusData = (await statusRes.json()) as { status_code?: string; status?: string };
    if (statusData.status_code === "FINISHED") break;
    if (statusData.status_code === "ERROR") {
      throw new Error(`IG container processing error: ${JSON.stringify(statusData)}`);
    }
  }

  const pubRes = await fetch(`${GRAPH_BASE}/${igUserId}/media_publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      creation_id: containerId,
      access_token: token,
    }),
  });

  if (!pubRes.ok) {
    throw new Error(`IG publish failed (${pubRes.status}): ${await pubRes.text()}`);
  }

  const { id: mediaId } = (await pubRes.json()) as { id: string };
  return {
    platform: "instagram",
    status: "published",
    id: mediaId,
  };
}

export async function publishToFacebook(
  job: MathRaceJob,
  publicVideoUrl: string | null,
  dryRun: boolean,
  youtubeFunnelUrl?: string
): Promise<PlatformPublishResult> {
  const token = process.env.META_ACCESS_TOKEN?.trim();
  const pageId = process.env.FB_PAGE_ID?.trim();

  if (!token || !pageId) {
    return {
      platform: "facebook",
      status: dryRun ? "dry-run" : "skipped",
      reason: "Missing META_ACCESS_TOKEN or FB_PAGE_ID",
    };
  }

  if (dryRun) {
    return {
      platform: "facebook",
      status: "dry-run",
      reason: `Would publish Facebook Reel (${job.captions.facebook.title})`,
    };
  }

  if (!publicVideoUrl) {
    return {
      platform: "facebook",
      status: "failed",
      reason: "Facebook Reels file_url upload requires a public video URL (GH_MEDIA_TOKEN or Cloudflare R2)",
    };
  }

  let pageToken = token;
  const pageTokenRes = await fetch(
    `${GRAPH_BASE}/${pageId}?fields=access_token&access_token=${encodeURIComponent(token)}`
  );
  if (pageTokenRes.ok) {
    const pageTokenData = (await pageTokenRes.json()) as { access_token?: string };
    if (pageTokenData.access_token) {
      pageToken = pageTokenData.access_token;
    }
  }

  const initRes = await fetch(`${GRAPH_BASE}/${pageId}/video_reels`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      upload_phase: "start",
      access_token: pageToken,
    }),
  });

  if (!initRes.ok) {
    throw new Error(`FB Reels start failed (${initRes.status}): ${await initRes.text()}`);
  }

  const { video_id, upload_url } = (await initRes.json()) as {
    video_id: string;
    upload_url: string;
  };

  const uploadRes = await fetch(upload_url, {
    method: "POST",
    headers: {
      Authorization: `OAuth ${pageToken}`,
      file_url: publicVideoUrl,
    },
  });

  if (!uploadRes.ok) {
    throw new Error(`FB Reels upload failed (${uploadRes.status}): ${await uploadRes.text()}`);
  }

  const finishRes = await fetch(`${GRAPH_BASE}/${pageId}/video_reels`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      upload_phase: "finish",
      video_id,
      video_state: "PUBLISHED",
      description: job.captions.facebook.description,
      access_token: pageToken,
    }),
  });

  if (!finishRes.ok) {
    throw new Error(`FB Reels finish failed (${finishRes.status}): ${await finishRes.text()}`);
  }

  // Best-effort funnel comment directing viewers to the live YouTube Short / Channel
  const funnelUrl =
    youtubeFunnelUrl || job.youtubeUrl || "https://www.youtube.com/@velosim";
  const commentText =
    job.captions.facebook.pinnedComment ||
    (job.left && job.right
      ? `Which side are you on: ${job.left.label} or ${job.right.label}? ▶ Watch full HD & subscribe on YouTube: ${funnelUrl}`
      : `${job.hook} ▶ Watch full HD & subscribe on YouTube: ${funnelUrl}`);
  try {
    await fetch(`${GRAPH_BASE}/${video_id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: commentText,
        access_token: pageToken,
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Non-fatal if Page comment permission is not granted
  }

  return {
    platform: "facebook",
    status: "published",
    id: video_id,
  };
}
