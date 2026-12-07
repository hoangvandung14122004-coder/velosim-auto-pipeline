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

interface TikTokInitResponse {
  data?: { publish_id?: string; upload_url?: string };
  error?: { code?: string; message?: string };
}

interface TikTokInitResult {
  ok: boolean;
  status: number;
  rawText: string;
  data: TikTokInitResponse | null;
}

const UNAUDITED_PRIVATE_ERROR = "unaudited_client_can_only_post_to_private_accounts";

async function parseInitResponse(res: Response): Promise<TikTokInitResult> {
  const rawText = await res.text();
  let data: TikTokInitResponse | null = null;
  try {
    data = JSON.parse(rawText) as TikTokInitResponse;
  } catch {
    data = null;
  }
  return { ok: res.ok, status: res.status, rawText, data };
}

async function initDirectPost(
  token: string,
  job: MathRaceJob,
  privacyLevel: string,
  videoSize: number
): Promise<TikTokInitResult> {
  const res = await fetch("https://open.tiktokapis.com/v2/post/publish/video/init/", {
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
  });
  return parseInitResponse(res);
}

async function initInboxUpload(token: string, videoSize: number): Promise<TikTokInitResult> {
  const res = await fetch("https://open.tiktokapis.com/v2/post/publish/inbox/video/init/", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: JSON.stringify({
      source_info: {
        source: "FILE_UPLOAD",
        video_size: videoSize,
        chunk_size: videoSize,
        total_chunk_count: 1,
      },
    }),
  });
  return parseInitResponse(res);
}

function isUnauditedPrivateAccountError(result: TikTokInitResult): boolean {
  return (
    result.data?.error?.code === UNAUDITED_PRIVATE_ERROR ||
    result.rawText.includes(UNAUDITED_PRIVATE_ERROR)
  );
}

export async function publishToTikTok(
  job: MathRaceJob,
  videoPath: string,
  dryRun: boolean
): Promise<PlatformPublishResult> {
  const privacyLevel = process.env.TIKTOK_PRIVACY_LEVEL?.trim() || "SELF_ONLY";
  const publishMode = (process.env.TIKTOK_PUBLISH_MODE?.trim() || "auto").toLowerCase();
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
      reason:
        publishMode === "inbox"
          ? `Would upload to TikTok Inbox as draft: "${job.captions.tiktok.title}"`
          : `Would upload to TikTok (${privacyLevel}): "${job.captions.tiktok.title}"`,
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

  let viaInbox = publishMode === "inbox";
  let initResult = viaInbox
    ? await initInboxUpload(token, videoSize)
    : await initDirectPost(token, job, privacyLevel, videoSize);

  if (!viaInbox && publishMode !== "direct" && isUnauditedPrivateAccountError(initResult)) {
    viaInbox = true;
    initResult = await initInboxUpload(token, videoSize);
  }

  if (!initResult.ok) {
    throw new Error(
      `TikTok ${viaInbox ? "inbox " : ""}init failed (${initResult.status}): ${initResult.rawText}`
    );
  }

  const initData = initResult.data ?? {};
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
    ...(viaInbox
      ? {
          reason:
            "Uploaded to TikTok Inbox as draft (open TikTok app Inbox to publish publicly)",
        }
      : {}),
  };
}
