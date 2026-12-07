---
name: v
description: >-
  Trigger the 100% Cloud VeloSim /v video pipeline on GitHub Actions (0% local CPU/GPU render):
  sync anti-duplicate history, dispatch immediately or queue for the next Golden Hour (08:00 or
  21:00 VN) on GitHub Cloud for 3D rendering (with VeloSim logo & anti-theft watermarks + ASMR
  audio) and multi-platform YouTube-funnel SEO publishing, then report the live links. Use whenever
  the user invokes `/v` or asks to create, schedule, or publish a new VeloSim video end-to-end.
---

# Unified `/v` 100% Cloud VeloSim Video Pipeline & Golden Hour Scheduler

> [!CAUTION]
> **0% Local Render Rule:** NEVER run local rendering (`npm run render`, `npm run run-one`, `npm run cloud:worker`) or pass `--force-local` on the user's Mac. All 3D rendering, audio synthesis, and social publishing MUST run on GitHub Actions Cloud (`ubuntu-latest`).

## Automated Daily Golden Hours (Hands-Free)
Even without typing `/v`, GitHub Actions Cloud automatically creates, renders, and publishes **2 non-duplicate videos every day** at Vietnam Golden Hours:
- **08:00 sáng VN (`01:00 UTC` / `20:00 EST` tối Mỹ)** — Cron bắt đầu render từ `07:48` VN (`48 0 * * *` UTC).
- **21:00 tối VN (`14:00 UTC` / chiều Âu & sáng Mỹ)** — Cron bắt đầu render từ `20:48` VN (`48 13 * * *` UTC).

## Steps

1. **Parse user intent after `/v`**:
   - Default (`/v`): Render & đăng **ngay lập tức** trên GitHub Cloud (`npm run v`).
   - Golden Hour queue (`/v golden`, `/v lên lịch`, or `/v schedule`): Xếp 1 kịch bản toán mới chưa trùng vào **khung giờ vàng tiếp theo** (`08:00` sáng hoặc `21:00` tối VN) qua `npm run v:golden` (không đăng ngay, Cloud tự dựng và đăng đúng khung giờ vàng kể cả khi tắt máy).
   - View schedule & queue (`/v status` / `/v lịch`): Chạy `npm run v:schedule`.
   - Cloud dry run (`/v dry-run` or `/v test`): `npm run v -- --dry-run-publish` (renders on GitHub Cloud, skips external social posting).
   - Specific unused matchup (`/v <matchupId>`): `npm run v -- --matchup <matchupId>`.

2. **If `/v golden` (or `/v lên lịch` / `/v schedule`) was requested**:
   - Run `npm run v:golden` (plus `--matchup <id>` or `--dry-run-publish` if specified).
   - Report the queued `Queue ID`, `Matchup`, exact `Target VN` & `Target UTC` Golden Hour slot, and exit cleanly (no `schedule` timer needed).

3. **If immediate `/v` was requested — Dispatch to GitHub Cloud (~2–3 seconds, 0% local render)**:
   - Run `npm run v` (plus any flags from Step 1) in `/Applications/Dung/VND`.
   - Read the printed `Request ID`, `Matchup`, and `Actions URL`.
   - Tell the user right away which unique matchup was dispatched to GitHub Cloud and that you are scheduling a background check.

4. **Monitor Cloud completion passively using `schedule` (immediate `/v` only)**:
   - Call the `schedule` tool (`DurationSeconds: 180`, `Prompt: "Check VeloSim cloud run status for <requestId>"`) and **end your turn** (zero polling loops, zero CPU usage).
   - When woken up by the timer, run `npm run v:status -- --request-id <requestId>`.
   - If `state` is still `"pending"`, schedule another check (`DurationSeconds: 120`, up to 3 checks total / ~7 minutes max).
   - Once `state` is `"completed"` or `"failed"`, proceed to Step 5.

5. **Report Cloud results to the user**:
   - Present the matchup, `jobId`, `winner`, `durationSec`, live **YouTube Short URL** (`youtubeFunnelUrl`), `publicVideoUrl` (if hosted), GitHub Actions run link (`runUrl`), status of all 5 platforms (`results`), and the ready-to-paste `pinnedComments` for YouTube, TikTok, Instagram, and Facebook.
   - If `state` is `"failed"`, report the `reason` and clickable `runUrl` so the user can inspect the GitHub Actions log.
