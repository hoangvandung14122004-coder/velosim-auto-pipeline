import fs from "node:fs";
import type { MathRaceJob } from "../../planner/schemas.js";
import type { PlatformPublishResult } from "./youtube.js";

async function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function publishToPinterest(
  job: MathRaceJob,
  videoPath: string,
  coverImageUrl: string | null,
  dryRun: boolean,
  destinationUrl?: string
): Promise<PlatformPublishResult> {
  const token = process.env.PINTEREST_ACCESS_TOKEN?.trim();
  const boardId = process.env.PINTEREST_BOARD_ID?.trim();

  if (!token || !boardId) {
    return {
      platform: "pinterest",
      status: dryRun ? "dry-run" : "skipped",
      reason: "Missing PINTEREST_ACCESS_TOKEN or PINTEREST_BOARD_ID",
    };
  }

  if (dryRun) {
    return {
      platform: "pinterest",
      status: "dry-run",
      reason: `Would create Video Pin "${job.captions.pinterest.title}"`,
    };
  }

  const registerRes = await fetch("https://api.pinterest.com/v5/media", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ media_type: "video" }),
  });

  if (!registerRes.ok) {
    throw new Error(
      `Pinterest media register failed (${registerRes.status}): ${await registerRes.text()}`
    );
  }

  const { media_id, upload_url, upload_parameters } = (await registerRes.json()) as {
    media_id: string;
    upload_url: string;
    upload_parameters: Record<string, string>;
  };

  const form = new FormData();
  for (const [k, v] of Object.entries(upload_parameters)) {
    form.append(k, v);
  }
  const bytes = fs.readFileSync(videoPath);
  form.append("file", new Blob([bytes], { type: "video/mp4" }), "video.mp4");

  const uploadRes = await fetch(upload_url, {
    method: "POST",
    body: form,
  });

  if (!uploadRes.ok) {
    throw new Error(`Pinterest S3 upload failed (${uploadRes.status}): ${await uploadRes.text()}`);
  }

  for (let i = 0; i < 20; i++) {
    await sleep(3000);
    const poll = await fetch(`https://api.pinterest.com/v5/media/${media_id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const pollData = (await poll.json()) as { status?: string };
    if (pollData.status === "succeeded") break;
    if (pollData.status === "failed") {
      throw new Error(`Pinterest media processing failed: ${JSON.stringify(pollData)}`);
    }
  }

  const pinBody: Record<string, unknown> = {
    board_id: boardId,
    title: job.captions.pinterest.title.slice(0, 100),
    description: job.captions.pinterest.description.slice(0, 500),
    ...(destinationUrl ? { link: destinationUrl } : {}),
    ...(job.captions.pinterest.altText
      ? { alt_text: job.captions.pinterest.altText.slice(0, 500) }
      : {}),
    media_source: {
      source_type: "video_id",
      media_id,
      ...(coverImageUrl
        ? { cover_image_url: coverImageUrl }
        : { cover_image_key_frame_time: 5 }),
    },
  };

  const pinRes = await fetch("https://api.pinterest.com/v5/pins", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(pinBody),
  });

  if (!pinRes.ok) {
    throw new Error(`Pinterest create pin failed (${pinRes.status}): ${await pinRes.text()}`);
  }

  const pin = (await pinRes.json()) as { id: string };
  return {
    platform: "pinterest",
    status: "published",
    id: pin.id,
    url: `https://www.pinterest.com/pin/${pin.id}/`,
  };
}
