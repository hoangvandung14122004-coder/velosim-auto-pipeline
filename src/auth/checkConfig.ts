import "dotenv/config";

interface CheckItem {
  name: string;
  requiredVars: string[];
  notes: string;
  verify?: () => Promise<string>;
}

function getMissingVars(keys: string[]): string[] {
  return keys.filter((k) => !process.env[k] || process.env[k]?.trim() === "");
}

async function verifyYouTube(): Promise<string> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.YOUTUBE_CLIENT_ID!.trim(),
      client_secret: process.env.YOUTUBE_CLIENT_SECRET!.trim(),
      refresh_token: process.env.YOUTUBE_REFRESH_TOKEN!.trim(),
      grant_type: "refresh_token",
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return `ERROR (${res.status})`;
  return "VERIFIED (OAuth refresh OK)";
}

async function verifyMeta(): Promise<string> {
  const token = process.env.META_ACCESS_TOKEN!.trim();
  const res = await fetch(
    `https://graph.facebook.com/v21.0/me?fields=id,name&access_token=${encodeURIComponent(token)}`,
    { signal: AbortSignal.timeout(8000) }
  );
  if (!res.ok) return `ERROR (${res.status})`;
  const data = (await res.json()) as { name?: string };
  return `VERIFIED (${data.name ?? "Meta OK"})`;
}

async function verifyPinterest(): Promise<string> {
  const token = process.env.PINTEREST_ACCESS_TOKEN!.trim();
  const res = await fetch("https://api.pinterest.com/v5/user_account", {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return `ERROR (${res.status})`;
  const data = (await res.json()) as { username?: string };
  return `VERIFIED (@${data.username ?? "Pinterest OK"})`;
}

async function verifyTikTok(): Promise<string> {
  const clientKey = process.env.TIKTOK_CLIENT_KEY?.trim();
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET?.trim();
  const refreshToken = process.env.TIKTOK_REFRESH_TOKEN?.trim();
  if (!clientKey || !clientSecret || !refreshToken) {
    return "READY (direct access token)";
  }
  const res = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_key: clientKey,
      client_secret: clientSecret,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return `ERROR (${res.status})`;
  const data = (await res.json()) as { access_token?: string; error?: string };
  if (!data.access_token) return `ERROR (${data.error ?? "no access_token"})`;
  return "VERIFIED (OAuth refresh OK)";
}

async function main(): Promise<void> {
  const doVerify = process.argv.includes("--verify");

  const hasR2 = getMissingVars([
    "R2_ACCOUNT_ID",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
    "R2_BUCKET_NAME",
    "R2_PUBLIC_BASE_URL",
  ]).length === 0;
  const hasGhMedia = getMissingVars(["GH_MEDIA_TOKEN"]).length === 0;
  const hasPublicHost = hasR2 || hasGhMedia;
  const hostMissing = hasPublicHost ? [] : ["GH_MEDIA_TOKEN (or Cloudflare R2_*)"];

  const checks: CheckItem[] = [
    {
      name: "Public Video Host (IG/FB)",
      requiredVars: hasPublicHost ? [] : ["GH_MEDIA_TOKEN"],
      notes: hasR2
        ? "Cloudflare R2 configured"
        : "Zero-card GitHub Releases (velosim-site)",
    },
    {
      name: "YouTube Shorts",
      requiredVars: [
        "YOUTUBE_CLIENT_ID",
        "YOUTUBE_CLIENT_SECRET",
        "YOUTUBE_REFRESH_TOKEN",
      ],
      notes: "Direct resumable upload (public)",
      verify: verifyYouTube,
    },
    {
      name: "Instagram Reels",
      requiredVars: ["META_ACCESS_TOKEN", "IG_USER_ID", ...hostMissing],
      notes: "Requires IG Professional + Public video host",
      verify: verifyMeta,
    },
    {
      name: "Facebook Reels",
      requiredVars: ["META_ACCESS_TOKEN", "FB_PAGE_ID", ...hostMissing],
      notes: "Requires FB Page + Public video host",
      verify: verifyMeta,
    },
    {
      name: "Pinterest Video Pin",
      requiredVars: ["PINTEREST_ACCESS_TOKEN", "PINTEREST_BOARD_ID"],
      notes: "Direct upload to Pinterest API v5",
      verify: verifyPinterest,
    },
    {
      name: "TikTok",
      requiredVars:
        getMissingVars(["TIKTOK_ACCESS_TOKEN"]).length === 0
          ? []
          : ["TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET", "TIKTOK_REFRESH_TOKEN"],
      notes: `Privacy: ${process.env.TIKTOK_PRIVACY_LEVEL?.trim() || "SELF_ONLY"}`,
      verify: verifyTikTok,
    },
  ];

  console.log(`\n=== VeloSim Auto-Publish Preflight ${doVerify ? "(Live Verify)" : ""} ===`);
  let readyCount = 0;

  for (const item of checks) {
    const missing = getMissingVars(item.requiredVars);
    if (missing.length > 0) {
      console.log(`- ${item.name.padEnd(26)} : MISSING (${missing.join(", ")})`);
      continue;
    }

    readyCount += 1;
    let statusText = `READY (${item.notes})`;
    if (doVerify && item.verify) {
      try {
        statusText = await item.verify();
      } catch (err) {
        statusText = `VERIFY FAILED (${err instanceof Error ? err.message : String(err)})`;
      }
    }
    console.log(`- ${item.name.padEnd(26)} : ${statusText}`);
  }

  console.log(`\nConfigured integrations: ${readyCount}/${checks.length}`);
  if (readyCount === 0) {
    console.log("Tip: See docs/CONNECT_VELOSIM_AUTO_PUBLISH.md to connect YouTube Shorts first in ~5 minutes.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
