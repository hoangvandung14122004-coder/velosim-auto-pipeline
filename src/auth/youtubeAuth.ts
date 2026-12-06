import "dotenv/config";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const PORT = 3456;
const REDIRECT_URI = `http://127.0.0.1:${PORT}/callback`;
const SCOPE = "https://www.googleapis.com/auth/youtube.upload";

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

async function main(): Promise<void> {
  const clientId = process.env.YOUTUBE_CLIENT_ID?.trim();
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET?.trim();

  if (!clientId || !clientSecret) {
    console.log("Missing YOUTUBE_CLIENT_ID or YOUTUBE_CLIENT_SECRET in .env.");
    console.log("Quick setup (free, ~5 minutes):");
    console.log("  1. Go to Google Cloud Console -> APIs & Services -> Enable 'YouTube Data API v3'.");
    console.log("  2. Credentials -> Create OAuth 2.0 Client ID (Web application) with Redirect URI:");
    console.log(`     ${REDIRECT_URI}`);
    console.log("  3. Put YOUTUBE_CLIENT_ID=... and YOUTUBE_CLIENT_SECRET=... into .env");
    console.log("  4. Re-run: npm run auth:youtube");
    return;
  }

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", SCOPE);
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("prompt", "consent");

  console.log("\n[VeloSim YouTube OAuth]");
  console.log("1. Open this URL in your browser and approve access for your VeloSim channel:");
  console.log(`\n${authUrl.toString()}\n`);
  console.log(`2. Waiting for callback on ${REDIRECT_URI} ...`);

  const code = await new Promise<string>((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
      if (reqUrl.pathname !== "/callback") {
        res.writeHead(404);
        res.end("Not found");
        return;
      }

      const errParam = reqUrl.searchParams.get("error");
      if (errParam) {
        res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
        res.end(`<h3>Authorization failed: ${errParam}</h3>`);
        server.close();
        reject(new Error(`Google OAuth error: ${errParam}`));
        return;
      }

      const authCode = reqUrl.searchParams.get("code");
      if (!authCode) {
        res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
        res.end("<h3>Missing authorization code.</h3>");
        return;
      }

      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(
        "<h2>VeloSim YouTube OAuth complete!</h2><p>You can close this tab and return to your terminal.</p>"
      );
      server.close();
      resolve(authCode);
    });

    server.on("error", reject);
    server.listen(PORT, "127.0.0.1");
  });

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: REDIRECT_URI,
      grant_type: "authorization_code",
    }),
  });

  if (!tokenRes.ok) {
    throw new Error(`Token exchange failed (${tokenRes.status}): ${await tokenRes.text()}`);
  }

  const data = (await tokenRes.json()) as {
    refresh_token?: string;
    access_token?: string;
  };

  if (!data.refresh_token) {
    throw new Error(
      "Google did not return a refresh_token. Revoke app access in your Google Account permissions and re-run."
    );
  }

  const envPath = path.join(process.cwd(), ".env");
  upsertEnvVar(envPath, "YOUTUBE_REFRESH_TOKEN", data.refresh_token);
  console.log("\n[Success] Saved YOUTUBE_REFRESH_TOKEN to .env!");
  console.log("Next: Copy YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, and YOUTUBE_REFRESH_TOKEN into GitHub Repo -> Settings -> Secrets -> Actions.");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
