---
name: v
description: >-
  Trigger the 100% Cloud VeloSim /v video pipeline on GitHub Actions (0% local CPU/GPU render):
  sync anti-duplicate history, dispatch a never-repeated math battle to GitHub Cloud for 3D
  rendering (with VeloSim logo & anti-theft watermarks + ASMR audio) and multi-platform
  YouTube-funnel SEO publishing, then report the live links. Use whenever the user invokes `/v`
  or asks to create and publish a new VeloSim video end-to-end.
---

# Unified `/v` 100% Cloud VeloSim Video Pipeline

> [!CAUTION]
> **0% Local Render Rule:** NEVER run local rendering (`npm run render`, `npm run run-one`, `npm run cloud:worker`) or pass `--force-local` on the user's Mac. All 3D rendering, audio synthesis, and social publishing MUST run on GitHub Actions Cloud (`ubuntu-latest`).

## Steps

1. **Parse user intent after `/v`**:
   - Default (`/v`): Full Cloud live pipeline (`npm run v`).
   - Cloud dry run (`/v dry-run` or `/v test`): `npm run v -- --dry-run-publish` (renders on GitHub Cloud, skips external social posting).
   - Specific unused matchup (`/v <matchupId>`): `npm run v -- --matchup <matchupId>`.

2. **Dispatch to GitHub Cloud (~2–3 seconds, 0% local render)**:
   - Run `npm run v` (plus any flags from Step 1) in `/Applications/Dung/VND`.
   - This syncs `data/history.json` with `origin/main` and `media-cache`, picks an unused matchup, writes `data/cloud_trigger.json`, and pushes to `origin/main` to start GitHub Actions immediately.
   - Read the printed `Request ID`, `Matchup`, and `Actions URL`.
   - Tell the user right away which unique matchup was dispatched to GitHub Cloud and that you are scheduling a background check.

3. **Monitor Cloud completion passively using `schedule`**:
   - Call the `schedule` tool (`DurationSeconds: 180`, `Prompt: "Check VeloSim cloud run status for <requestId>"`) and **end your turn** (zero polling loops, zero CPU usage).
   - When woken up by the timer, run `npm run v:status -- --request-id <requestId>`.
   - If `state` is still `"pending"`, schedule another check (`DurationSeconds: 120`, up to 3 checks total / ~7 minutes max).
   - Once `state` is `"completed"` or `"failed"`, proceed to Step 4.

4. **Report Cloud results to the user**:
   - Present the matchup, `jobId`, `winner`, `durationSec`, live **YouTube Short URL** (`youtubeFunnelUrl`), `publicVideoUrl` (if hosted), GitHub Actions run link (`runUrl`), status of all 5 platforms (`results`), and the ready-to-paste `pinnedComments` for YouTube, TikTok, Instagram, and Facebook.
   - If `state` is `"failed"`, report the `reason` and clickable `runUrl` so the user can inspect the GitHub Actions log.
