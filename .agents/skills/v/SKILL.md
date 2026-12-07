---
name: v
description: >-
  Trigger the 100% Cloud VeloSim /v video pipeline on GitHub Actions (0% local CPU/GPU render):
  automatically rotate across all 3 viral genres (@ray.math2026 3D Math Race, @physics.pop
  Multiplying Balls, and @hushed_motion 3D Wrecking Ball Picture Reveal), sync anti-duplicate
  history, dispatch immediately or queue for the next Golden Hour (08:00 or 21:00 VN) on GitHub
  Cloud for rendering (with VeloSim logo & anti-theft watermarks + ASMR audio) and multi-platform
  YouTube-funnel SEO publishing, then report the live links. Use whenever the user invokes `/v`
  or asks to create, schedule, or publish a new VeloSim video end-to-end.
---

# Unified `/v` 100% Cloud Multi-Genre VeloSim Video Pipeline

> [!CAUTION]
> **0% Local Render Rule:** NEVER run local rendering (`npm run render`, `npm run run-one`, `npm run cloud:worker`) or pass `--force-local` on the user's Mac. All 3D/2D rendering, audio synthesis, and social publishing MUST run on GitHub Actions Cloud (`ubuntu-latest`).

## 3 Rotating Content Genres (matching Reference Instagram Channels)
1. **`math-race-3d`** (`--template math` — `@ray.math2026` style): 3D dual-shaft function race (`3ⁿ vs n!`, `10,000 vs n!`, `1,000 vs nⁿ`, etc.) with ASMR marimba & glass plate shattering.
2. **`physics-pop`** (`--template pop` — `@physics.pop` style): Multiplying colorful balls inside rotating planetary gears, twin-gear crushers, hydraulic presses, escape rings, or shrinking polygons until pressure hits 100% and shatters with bubble pops.
3. **`wrecking-reveal-3d`** (`--template reveal` — `@hushed_motion` style): Glossy metallic wrecking ball smashing a 3D masonry brick wall (with live `X standing` counter) to reveal a hidden voxel picture with felt-piano & brick-crumble ASMR.
4. **`maze-fill`** (`--template maze` — `@hushed_motion` 157K-like format): Calm glowing cyan water draining from a top tank through hourglass, oval, or A/B/C-cup branching mazes with water-droplet & felt-piano ASMR.

When no `--template` is specified, `/v`, `/v golden`, and the `08:00` / `21:00` VN automated Golden Hour cron jobs **automatically rotate through all 4 genres in order** (`math-race-3d` → `physics-pop` → `wrecking-reveal-3d` → `maze-fill`) without ever repeating a scenario!

## Automated Daily Golden Hours (Hands-Free)
- **08:00 sáng VN (`01:00 UTC` / `20:00 EST` tối Mỹ)** — Cron bắt đầu render từ `07:48` VN (`48 0 * * *` UTC).
- **21:00 tối VN (`14:00 UTC` / chiều Âu & sáng Mỹ)** — Cron bắt đầu render từ `20:48` VN (`48 13 * * *` UTC).

## Steps

1. **Parse user intent after `/v`**:
   - Default (`/v`): Auto-rotate genre, render & publish **immediately** on GitHub Cloud (`npm run v`).
   - Specific genre (`/v pop`, `/v reveal`, `/v math`, `/v maze`): Pass `--template pop`, `--template reveal`, `--template math`, or `--template maze` (can combine with `golden` or `dry-run`).
   - Golden Hour queue (`/v golden`, `/v lên lịch`, or `/v schedule`): Queue next non-repeating scenario into the next Golden Hour (`08:00` or `21:00` VN) via `npm run v:golden` (plus `--template ...` if requested).
   - View schedule & queue (`/v status` / `/v lịch`): Run `npm run v:schedule`.
   - Cloud dry run (`/v dry-run` or `/v test`): `npm run v -- --dry-run-publish` (renders on GitHub Cloud, skips external social posting).
   - Specific unused scenario (`/v <scenarioId>`): `npm run v -- --matchup <scenarioId>`.

2. **If `/v golden` (or `/v lên lịch` / `/v schedule`) was requested**:
   - Run `npm run v:golden` (plus `--template <...>` / `--matchup <id>` / `--dry-run-publish` if specified).
   - Report the queued `Queue ID`, `Template`, `Scenario`, exact `Target VN` & `Target UTC` Golden Hour slot, and exit cleanly.

3. **If immediate `/v` was requested — Dispatch to GitHub Cloud (~2–3 seconds, 0% local render)**:
   - Run `npm run v` (plus any flags from Step 1) in `/Applications/Dung/VND`.
   - Read the printed `Request ID`, `Template`, `Scenario`, and `Actions URL`.
   - Tell the user right away which genre & scenario was dispatched to GitHub Cloud and that you are scheduling a background check.

4. **Monitor Cloud completion passively using `schedule` (immediate `/v` only)**:
   - Call the `schedule` tool (`DurationSeconds: 180`, `Prompt: "Check VeloSim cloud run status for <requestId>"`) and **end your turn** (zero polling loops, zero CPU usage).
   - When woken up by the timer, run `npm run v:status -- --request-id <requestId>`.
   - If `state` is still `"pending"`, schedule another check (`DurationSeconds: 120`, up to 3 checks total / ~7 minutes max).
   - Once `state` is `"completed"` or `"failed"`, proceed to Step 5.

5. **Report Cloud results to the user**:
   - Present the template, scenario, `jobId`, `winner`, `durationSec`, live **YouTube Short URL** (`youtubeFunnelUrl`), `publicVideoUrl`, GitHub Actions run link (`runUrl`), status of all 5 platforms (`results`), and the ready-to-paste `pinnedComments`.
   - If `state` is `"failed"`, report the `reason` and clickable `runUrl` so the user can inspect the GitHub Actions log.
