import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";
import { build } from "vite";
import type { MathRaceJob } from "../planner/schemas.js";
import { validateSimulationDryRun } from "./dryRunValidator.js";
import type { AudioEvent } from "../templates/math-race-3d/simulation.js";

export interface RenderResult {
  jobDir: string;
  silentVideoPath: string;
  audioEventsPath: string;
  thumbnailPath: string;
  durationSec: number;
  totalFrames: number;
  winner: string;
}

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".html") return "text/html; charset=utf-8";
  if (ext === ".js" || ext === ".mjs") return "application/javascript; charset=utf-8";
  if (ext === ".css") return "text/css; charset=utf-8";
  if (ext === ".json") return "application/json; charset=utf-8";
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".svg") return "image/svg+xml";
  return "application/octet-stream";
}

function startStaticServer(distDir: string): Promise<{
  url: string;
  close: () => Promise<void>;
}> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = (req.url ?? "/").split("?")[0];
      const rel = reqUrl === "/" ? "/scene.html" : reqUrl;
      const filePath = path.join(distDir, rel);
      if (!filePath.startsWith(distDir) || !fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      res.writeHead(200, { "Content-Type": getMimeType(filePath) });
      fs.createReadStream(filePath).pipe(res);
    });

    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        reject(new Error("Failed to bind static server port"));
        return;
      }
      resolve({
        url: `http://127.0.0.1:${addr.port}/scene.html`,
        close: () => new Promise<void>((r) => server.close(() => r())),
      });
    });
  });
}

export async function renderMathRaceVideo(
  job: MathRaceJob,
  rootDir: string
): Promise<RenderResult> {
  const qa = validateSimulationDryRun(job);
  if (!qa.valid || qa.winner === null) {
    throw new Error(`Dry-run QA failed for ${job.jobId}: ${qa.reason ?? "unknown"}`);
  }

  const jobDir = path.join(rootDir, "output", job.jobId);
  fs.mkdirSync(jobDir, { recursive: true });
  fs.writeFileSync(
    path.join(jobDir, "job.json"),
    JSON.stringify(job, null, 2) + "\n",
    "utf8"
  );

  // Build scene bundle once into dist-scene
  const distSceneDir = path.join(rootDir, "dist-scene");
  await build({
    configFile: path.join(rootDir, "vite.config.ts"),
    logLevel: "silent",
  });

  const server = await startStaticServer(distSceneDir);
  const silentVideoPath = path.join(jobDir, "video_silent.mp4");
  const audioEventsPath = path.join(jobDir, "audio_events.json");
  const thumbnailPath = path.join(jobDir, "thumbnail.jpg");

  const isLinux = process.platform === "linux";
  const browser = await chromium.launch({
    headless: true,
    args: [
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      "--use-gl=angle",
      ...(isLinux ? ["--use-angle=swiftshader"] : ["--use-angle=metal"]),
      "--no-sandbox",
      "--disable-dev-shm-usage",
    ],
  });

  try {
    const context = await browser.newContext({
      viewport: { width: job.width, height: job.height },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    page.on("pageerror", (err) => {
      console.error("[Scene PageError]", err.message);
    });

    await page.goto(server.url, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => typeof window.__initScene === "function");
    await page.evaluate((jobArg) => window.__initScene(jobArg), job);
    await page.evaluate(async () => {
      await Promise.all(
        Array.from(document.images).map((img) =>
          img.complete
            ? Promise.resolve()
            : img.decode().catch(() => undefined)
        )
      );
    });

    const outWidth = job.outputWidth ?? job.width;
    const outHeight = job.outputHeight ?? job.height;
    const crf = String(job.videoCrf ?? 15);
    const preset = job.videoPreset ?? "medium";
    const needsUpscale = outWidth !== job.width || outHeight !== job.height;
    const vf = needsUpscale
      ? `scale=${outWidth}:${outHeight}:flags=lanczos+accurate_rnd+full_chroma_int,format=yuv420p`
      : "format=yuv420p";
    const h264Level = outWidth * outHeight > 1920 * 1080 ? "5.1" : "4.2";

    const ffmpegArgs = [
      "-y",
      "-f",
      "image2pipe",
      "-vcodec",
      "png",
      "-framerate",
      String(job.targetFps),
      "-i",
      "pipe:0",
      "-vf",
      vf,
      "-c:v",
      "libx264",
      "-profile:v",
      "high",
      "-level:v",
      h264Level,
      "-pix_fmt",
      "yuv420p",
      "-crf",
      crf,
      "-preset",
      preset,
      "-color_range",
      "tv",
      "-colorspace",
      "bt709",
      "-color_primaries",
      "bt709",
      "-color_trc",
      "bt709",
      "-movflags",
      "+faststart",
      silentVideoPath,
    ];

    const ffmpeg = spawn("ffmpeg", ffmpegArgs, {
      stdio: ["pipe", "ignore", "pipe"],
    });

    let ffmpegStderr = "";
    ffmpeg.stderr.on("data", (chunk: Buffer) => {
      ffmpegStderr += chunk.toString();
    });

    const ffmpegDone = new Promise<void>((resolve, reject) => {
      ffmpeg.on("close", (code) => {
        if (code === 0) resolve();
        else reject(new Error(`ffmpeg exited with ${code}:\n${ffmpegStderr}`));
      });
      ffmpeg.on("error", reject);
    });

    const collectedAudioEvents: AudioEvent[] = [];

    for (let f = 0; f < qa.totalFrames; f++) {
      const stepRes = await page.evaluate((idx) => window.__renderFrame(idx), f);
      if (stepRes.audioEvents && stepRes.audioEvents.length > 0) {
        collectedAudioEvents.push(...stepRes.audioEvents);
      }

      const pngBuf = await page.screenshot({
        type: "png",
      });

      if (f === qa.peakActionFrame) {
        const thumbBuf = await page.screenshot({
          type: "jpeg",
          quality: 96,
        });
        fs.writeFileSync(thumbnailPath, thumbBuf);
      }

      const canContinue = ffmpeg.stdin.write(pngBuf);
      if (!canContinue) {
        await new Promise<void>((resolve) => ffmpeg.stdin.once("drain", resolve));
      }

      if (stepRes.done) {
        break;
      }
    }

    ffmpeg.stdin.end();
    await ffmpegDone;

    if (!fs.existsSync(thumbnailPath)) {
      const fallbackBuf = await page.screenshot({ type: "jpeg", quality: 96 });
      fs.writeFileSync(thumbnailPath, fallbackBuf);
    }

    fs.writeFileSync(
      audioEventsPath,
      JSON.stringify(
        {
          durationSec: qa.durationSec,
          musicalScale: job.musicalScale,
          events: collectedAudioEvents,
        },
        null,
        2
      ) + "\n",
      "utf8"
    );

    return {
      jobDir,
      silentVideoPath,
      audioEventsPath,
      thumbnailPath,
      durationSec: qa.durationSec,
      totalFrames: qa.totalFrames,
      winner: qa.winner,
    };
  } finally {
    await browser.close();
    await server.close();
  }
}
