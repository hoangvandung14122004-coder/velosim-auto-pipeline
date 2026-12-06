import { spawn } from "node:child_process";
import path from "node:path";

export async function synthesizeAndMuxAudio(
  rootDir: string,
  audioEventsPath: string,
  silentVideoPath: string,
  finalVideoPath: string
): Promise<void> {
  const scriptPath = path.join(rootDir, "src", "audio", "synth_audio.py");
  const pythonBin = process.env.PYTHON_BIN || "python3";

  await new Promise<void>((resolve, reject) => {
    const proc = spawn(
      pythonBin,
      [scriptPath, audioEventsPath, silentVideoPath, finalVideoPath],
      { stdio: ["ignore", "pipe", "pipe"] }
    );

    let stderr = "";
    proc.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });

    proc.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`synth_audio.py exited with ${code}:\n${stderr}`));
    });
    proc.on("error", reject);
  });
}
