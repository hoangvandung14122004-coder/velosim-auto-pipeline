import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MathRaceJob } from "../src/planner/schemas.js";
import { publishToTikTok } from "../src/publisher/platforms/tiktok.js";

function makeMockJob(): MathRaceJob {
  return {
    captions: {
      tiktok: {
        title: "n^3 vs n! Math Simulation — Who wins?",
        description: "n^3 vs n! 3D Math Race #math #velosim",
      },
    },
  } as unknown as MathRaceJob;
}

const ENV_KEYS = [
  "TIKTOK_CLIENT_KEY",
  "TIKTOK_CLIENT_SECRET",
  "TIKTOK_REFRESH_TOKEN",
  "TIKTOK_ACCESS_TOKEN",
  "TIKTOK_PRIVACY_LEVEL",
  "TIKTOK_PUBLISH_MODE",
] as const;

describe("publishToTikTok", () => {
  const originalEnv: Record<string, string | undefined> = {};
  let tempDir = "";
  let videoPath = "";

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      originalEnv[key] = process.env[key];
      delete process.env[key];
    }
    process.env.TIKTOK_ACCESS_TOKEN = "test-access-token";
    process.env.TIKTOK_PRIVACY_LEVEL = "SELF_ONLY";

    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "velosim-tiktok-test-"));
    videoPath = path.join(tempDir, "sample.mp4");
    fs.writeFileSync(videoPath, Buffer.from("fake-mp4-bytes"));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    for (const key of ENV_KEYS) {
      if (originalEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalEnv[key];
      }
    }
    if (tempDir && fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("falls back to TikTok Inbox draft upload when direct post returns unaudited_client_can_only_post_to_private_accounts", async () => {
    const job = makeMockJob();
    const calls: Array<{ url: string; method?: string; body?: unknown }> = [];

    const fetchMock = vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, method: init?.method, body: init?.body });

      if (url === "https://open.tiktokapis.com/v2/post/publish/video/init/") {
        return new Response(
          JSON.stringify({
            error: {
              code: "unaudited_client_can_only_post_to_private_accounts",
              message: "Please review our integration guidelines",
            },
          }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url === "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/") {
        return new Response(
          JSON.stringify({
            data: {
              publish_id: "inbox-pub-123",
              upload_url: "https://upload.tiktokapis.com/chunk/inbox-pub-123",
            },
            error: { code: "ok", message: "" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url === "https://upload.tiktokapis.com/chunk/inbox-pub-123") {
        return new Response("", { status: 201 });
      }

      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    const result = await publishToTikTok(job, videoPath, false);

    expect(result).toEqual({
      platform: "tiktok",
      status: "published",
      id: "inbox-pub-123",
      reason: "Uploaded to TikTok Inbox as draft (open TikTok app Inbox to publish publicly)",
    });

    expect(calls).toHaveLength(3);
    expect(calls[0].url).toBe("https://open.tiktokapis.com/v2/post/publish/video/init/");
    expect(calls[1].url).toBe("https://open.tiktokapis.com/v2/post/publish/inbox/video/init/");

    const inboxBody = JSON.parse(String(calls[1].body)) as Record<string, unknown>;
    expect(inboxBody.post_info).toBeUndefined();
    expect(inboxBody.source_info).toEqual({
      source: "FILE_UPLOAD",
      video_size: Buffer.byteLength("fake-mp4-bytes"),
      chunk_size: Buffer.byteLength("fake-mp4-bytes"),
      total_chunk_count: 1,
    });

    expect(calls[2].url).toBe("https://upload.tiktokapis.com/chunk/inbox-pub-123");
    expect(calls[2].method).toBe("PUT");
  });

  it("uses direct post without calling inbox endpoint when direct post succeeds", async () => {
    const job = makeMockJob();
    const calls: string[] = [];

    const fetchMock = vi.fn(async (input: string | URL) => {
      const url = String(input);
      calls.push(url);

      if (url === "https://open.tiktokapis.com/v2/post/publish/video/init/") {
        return new Response(
          JSON.stringify({
            data: {
              publish_id: "direct-pub-456",
              upload_url: "https://upload.tiktokapis.com/chunk/direct-pub-456",
            },
            error: { code: "ok", message: "" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url === "https://upload.tiktokapis.com/chunk/direct-pub-456") {
        return new Response("", { status: 201 });
      }

      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    const result = await publishToTikTok(job, videoPath, false);

    expect(result).toEqual({
      platform: "tiktok",
      status: "published",
      id: "direct-pub-456",
    });
    expect(calls).toEqual([
      "https://open.tiktokapis.com/v2/post/publish/video/init/",
      "https://upload.tiktokapis.com/chunk/direct-pub-456",
    ]);
  });
});
