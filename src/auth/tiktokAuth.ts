import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";

const REDIRECT_URI = "https://hoangvandung14122004-coder.github.io/velosim-site/";
const SCOPES = "user.info.basic,video.publish,video.upload";

function upsertEnvVar(envPath: string, key: string, value: string): void {
  const line = `${key}=${value}`;
  if (!fs.existsSync(envPath)) {
    fs.writeFileSync(envPath, `${line}\n`, "utf8");
    return;
  }

  const content = fs.readFileSync(envPath, "utf8");
  const lines = content.split(/\r?\n/);
  let replaced = false;
  const updated = lines.map((l) => {
    if (l.startsWith(`${key}=`)) {
      replaced = true;
      return line;
    }
    return l;
  });

  if (!replaced) {
    if (updated.length > 0 && updated[updated.length - 1] === "") {
      updated[updated.length - 1] = line;
    } else {
      updated.push(line);
    }
  }

  fs.writeFileSync(envPath, updated.join("\n").replace(/\n+$/, "\n"), "utf8");
}

function extractAuthCode(input: string): string {
  const trimmed = input.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    const parsed = new URL(trimmed);
    const code = parsed.searchParams.get("code");
    if (!code) {
      throw new Error("No ?code= parameter found in the pasted redirect URL.");
    }
    return code;
  }
  return decodeURIComponent(trimmed);
}

async function main(): Promise<void> {
  const clientKey = process.env.TIKTOK_CLIENT_KEY?.trim();
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET?.trim();

  if (!clientKey || !clientSecret) {
    console.log("Missing TIKTOK_CLIENT_KEY or TIKTOK_CLIENT_SECRET in .env.");
    return;
  }

  const codeFlagIdx = process.argv.indexOf("--code");
  let rawCodeOrUrl =
    codeFlagIdx !== -1 && process.argv[codeFlagIdx + 1]
      ? process.argv[codeFlagIdx + 1]
      : "";

  if (!rawCodeOrUrl) {
    const state = crypto.randomBytes(16).toString("hex");
    const authUrl = new URL("https://www.tiktok.com/v2/auth/authorize/");
    authUrl.searchParams.set("client_key", clientKey);
    authUrl.searchParams.set("scope", SCOPES);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
    authUrl.searchParams.set("state", state);

    console.log("\n[VeloSim TikTok OAuth]");
    console.log("1. Open this URL in your browser and authorize your VeloSim TikTok account:");
    console.log(`\n${authUrl.toString()}\n`);
    console.log("2. After approving, your browser redirects to velosim-site/?code=...");
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rawCodeOrUrl = await rl.question("   Paste the full redirected URL (or code) here: ");
    rl.close();
  }

  const code = extractAuthCode(rawCodeOrUrl);

  const tokenRes = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_key: clientKey,
      client_secret: clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: REDIRECT_URI,
    }),
  });

  if (!tokenRes.ok) {
    throw new Error(`TikTok token exchange failed (${tokenRes.status}): ${await tokenRes.text()}`);
  }

  const data = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    error?: string;
    error_description?: string;
  };

  if (!data.refresh_token && !data.access_token) {
    throw new Error(
      `TikTok token exchange error: ${data.error_description || data.error || "no token returned"}`
    );
  }

  const envPath = path.join(process.cwd(), ".env");
  if (data.refresh_token) {
    upsertEnvVar(envPath, "TIKTOK_REFRESH_TOKEN", data.refresh_token);
  }
  if (data.access_token) {
    upsertEnvVar(envPath, "TIKTOK_ACCESS_TOKEN", data.access_token);
  }

  console.log("\n[Success] Saved TikTok OAuth tokens to .env!");
  console.log("Next: Sync TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET, and TIKTOK_REFRESH_TOKEN to GitHub Secrets.");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
