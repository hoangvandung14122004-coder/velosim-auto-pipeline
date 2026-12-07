import fs from "node:fs";

export interface GitHubMediaConfig {
  token: string;
  repo: string;
  tag: string;
}

const DEFAULT_MEDIA_REPO = "hoangvandung14122004-coder/velosim-site";

export function getGitHubMediaConfig(): GitHubMediaConfig | null {
  const token = process.env.GH_MEDIA_TOKEN?.trim();
  if (!token) return null;
  const repo = process.env.GH_MEDIA_REPO?.trim() || DEFAULT_MEDIA_REPO;
  return {
    token,
    repo,
    tag: "media-cache",
  };
}

interface GitHubReleaseAsset {
  id: number;
  name: string;
  browser_download_url: string;
}

interface GitHubRelease {
  id: number;
  tag_name: string;
  assets: GitHubReleaseAsset[];
}

function ghHeaders(token: string, contentType?: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    ...(contentType ? { "Content-Type": contentType } : {}),
  };
}

async function ensureRelease(cfg: GitHubMediaConfig): Promise<GitHubRelease> {
  const getUrl = `https://api.github.com/repos/${cfg.repo}/releases/tags/${encodeURIComponent(cfg.tag)}`;
  const getRes = await fetch(getUrl, { headers: ghHeaders(cfg.token) });
  if (getRes.ok) {
    return (await getRes.json()) as GitHubRelease;
  }
  if (getRes.status !== 404) {
    throw new Error(`GitHub Release lookup failed (${getRes.status}): ${await getRes.text()}`);
  }

  const createRes = await fetch(
    `https://api.github.com/repos/${cfg.repo}/releases`,
    {
      method: "POST",
      headers: ghHeaders(cfg.token, "application/json"),
      body: JSON.stringify({
        tag_name: cfg.tag,
        name: "VeloSim Media Cache",
        body: "Public temporary media host for VeloSim automated Reels publishing.",
        draft: false,
        prerelease: false,
      }),
    }
  );
  if (!createRes.ok) {
    throw new Error(
      `GitHub Release create failed (${createRes.status}): ${await createRes.text()}`
    );
  }
  return (await createRes.json()) as GitHubRelease;
}

export async function uploadToGitHubMedia(
  filePath: string,
  assetName: string,
  contentType = "video/mp4"
): Promise<string> {
  const cfg = getGitHubMediaConfig();
  if (!cfg) {
    throw new Error("GH_MEDIA_TOKEN is not configured.");
  }

  const release = await ensureRelease(cfg);
  const existing = release.assets.find((a) => a.name === assetName);
  if (existing) {
    await fetch(
      `https://api.github.com/repos/${cfg.repo}/releases/assets/${existing.id}`,
      {
        method: "DELETE",
        headers: ghHeaders(cfg.token),
      }
    );
  }

  const bytes = fs.readFileSync(filePath);
  const uploadUrl = `https://uploads.github.com/repos/${cfg.repo}/releases/${release.id}/assets?name=${encodeURIComponent(assetName)}`;
  const upRes = await fetch(uploadUrl, {
    method: "POST",
    headers: ghHeaders(cfg.token, contentType),
    body: bytes,
  });

  if (!upRes.ok) {
    throw new Error(`GitHub Media upload failed (${upRes.status}): ${await upRes.text()}`);
  }

  const asset = (await upRes.json()) as GitHubReleaseAsset;
  return asset.browser_download_url;
}
