---
name: v2
description: >-
  Reference-video creative remix pipeline for VeloSim (100% GitHub Actions Cloud, 0% local render):
  takes a user-provided reference video URL, inspects its mechanics/colors/pacing/hooks, applies
  mandatory 5-point anti-plagiarism creative transformations so the output is genuinely original
  for VeloSim, validates via dry-run QA, and dispatches immediately or queues for the next Golden
  Hour (08:00 or 21:00 VN) on GitHub Cloud. Use whenever the user invokes `/v2` or provides a
  reference video link to remix into a non-plagiarized VeloSim video.
---

# `/v2` Reference-Video Creative Remix Pipeline (Anti-Plagiarism & 100% Cloud)

> [!CAUTION]
> **0% Local Render Rule:** NEVER run local rendering (`npm run render`, `npm run run-one`, `npm run cloud:worker`) or pass `--force-local` on the user's Mac. All rendering, audio synthesis, and publishing MUST run on GitHub Actions Cloud (`ubuntu-latest`).

> [!IMPORTANT]
> **Mechanic Fidelity Rule (Build Missing Mechanics First):**
> Always match the **core visual & physical mechanic** of the user's reference video (e.g., mechanical claw grabber `claw-grabber`, twin gears, hydraulic press, wrecking wall, water maze).
> If the reference video uses a mechanic that does not yet exist in VeloSim's templates/variants, **build and test a dedicated new variant in `src/` first** (schema + simulation + renderer + dry-run QA tests + `npm run typecheck` + `npm test` + `npx vite build`, and commit/push to `origin main`) before dispatching to GitHub Cloud — never force-fit a totally unrelated mechanic.

> [!IMPORTANT]
> **Auto-Promotion to `/v` (`data/v2_library.json`):**
> Every `/v2` remix dispatched or queued for Golden Hour is automatically registered in `data/v2_library.json`. Once registered, `/v` and automated Golden Hour cron runs automatically generate fresh non-repeating variations (flipped palettes, scales, grab/swing counts, seeds, and hooks) of that reference blueprint!

> [!IMPORTANT]
> **Anti-Plagiarism Rule (Mandatory 5-Point Transformation):**
> Never clone a reference video 1:1. Every `/v2` remix MUST preserve the core mechanic while transforming **all 5 dimensions** below so the resulting video is clearly original to **VeloSim (`@velosim`)**:
> 1. **Parameter & Geometry Twist:** Change math functions (`math-race-3d`), multiply factor / gear teeth / `totalGrabs` (`physics-pop`), hidden voxel artwork & swing count (`wrecking-reveal-3d`), or maze shape/grid dimensions/seed (`maze-fill`).
> 2. **Palette & Visual Identity Flip:** Use a distinctly different color palette, background, claw/bumper/water/ball colors, or wall material from the reference video.
> 3. **Pacing & Climax Recalibration:** Adjust `customPlateHPs`, `breakThreshold` / `maxVisualBalls` / `totalGrabs`, `totalSwings`, or `mazeSeed` so the turning point and climax are uniquely paced.
> 4. **100% Procedural Original ASMR Audio:** Synthesize fresh audio on VeloSim (`pentatonic`, `major`, or `lydian`) — never reuse or rip audio from the reference video.
> 5. **Original Hook, Title & VeloSim Branding:** Write a brand-new hook, title, spoiler-free description, and comment trigger. Every video automatically carries the VeloSim logo, anti-theft floating watermark, and YouTube `@velosim` funnel. Never copy the reference caption verbatim.

---

## Steps

1. **Parse user input after `/v2`**:
   - Extract the reference `<video-url>` (e.g., Instagram Reel, YouTube Short, TikTok video URL).
   - If the user invoked `/v2` without a URL, ask the user to paste the reference video link before proceeding.
   - Check for optional modifiers:
     - `golden` / `lên lịch` / `schedule` → queue into the next Golden Hour (`08:00` or `21:00` VN) via `npm run v2:golden -- --remix-file <path>`.
     - `dry-run` / `test` → pass `--dry-run-publish` (renders on GitHub Cloud, skips external social posting).
     - Any custom creative direction from the user (e.g., "đổi sang màu neon", "cho hàm n! đấu 5ⁿ").

2. **Inspect the reference video**:
   - Use the `browser` subagent (`Model: "flash"`) to open `<video-url>` (dismissing non-blocking modals if needed, never bypassing logins/CAPTCHAs) and extract:
     - Visual mechanic / format (math race, multiplying balls in gears/piston/polygon, wrecking ball reveal, water maze, etc.)
     - Colors, HUD style, on-screen text, pacing/climax, and original caption/hook.
   - If the target URL is blocked or cannot be opened in the browser, report clearly or ask the user to describe the video/paste a screenshot instead of guessing unvisited content.

3. **Design (or Build) the Matching Mechanic & Transformed `CustomRemixSpec` JSON**:
   - Check if VeloSim already has the exact visual mechanic in `math-race-3d`, `physics-pop` (`planetary-gear | escape-rings | shrinking-polygon | pendulum-mixer | twin-gear-crusher | hydraulic-press | claw-grabber | double-pendulum`), `wrecking-reveal-3d`, `maze-fill`, `scale-zoom`, `kinetic-helix-3d`, or `pendulum-wave-3d`.
   - If the reference introduces a genuinely new visual/physics mechanic not yet supported, implement the new variant/template in `src/`, add tests, verify (`npm run typecheck && npm test && npx vite build`), and push to `origin main` so GitHub Cloud has the code.
   - Apply all 5 anti-plagiarism transformations and document them in `transformationNotes` (array of concise strings).
   - Pick a unique kebab-case `id` (e.g. `remix-claw-arctic-surge-20261214`) matching `/^[a-z0-9-]+$/`.
   - Ensure the JSON strictly satisfies `CustomRemixSpecSchema` in [schemas.ts](file:///Applications/Dung/VND/src/planner/schemas.ts):
     - `math-race-3d`: `left`, `right`, optional `customPlateHPs` (9 monotonic positive numbers)
     - `physics-pop`: `physicsPopConfig` (`variant` in `planetary-gear | escape-rings | shrinking-polygon | pendulum-mixer | twin-gear-crusher | hydraulic-press | claw-grabber | double-pendulum`, `minimalHud: true` when matching clean visual style; `claw-grabber` also supports `totalGrabs`, `chamberBgTopHex`, `chamberBgBottomHex`, `bumperColorHex`, `clawColorHex`; `double-pendulum` also supports `totalBlocks`, `blockShape`, `pendulumColorHex`, `pileColorHex`, `pileShadowHex`, `hookSubtitle`)
     - `wrecking-reveal-3d`: `wreckingRevealConfig` (choose an `artworkId` from [artworks.ts](file:///Applications/Dung/VND/src/templates/wrecking-reveal-3d/artworks.ts), `totalSwings` 6–9)
     - `maze-fill`: `mazeFillConfig` (`mode` in `hourglass-fill | oval-fill | abc-cups`, `cols` 13–29, `rows` 19–39, `mazeSeed`)
     - `scale-zoom`: `scaleZoomConfig` (`mode` in `paper-fold | foil-fold | card-stack`, `baseUnitLabel`, `baseThicknessMm`, `multiplier`, `targetSteps`, `hookMilestoneId`, colors)
     - `kinetic-helix-3d`: `kineticHelixConfig` (`prismSides`, `sliceCount`, `fluteCount`, `helixTwistTurns`, `engravedLines`, `bandPrimaryHex`, `bandSecondaryHex`, `augerColorHex`, `bgTopHex`, `bgBottomHex`, `accentHex`)
     - `pendulum-wave-3d`: `pendulumWaveConfig` (`pendulumCount`, `baseCycles`, `cycleDurationSec`, `bobShape` in `sphere | octahedron | icosahedron`, `switchStyle` in `rocker-wedge | glow-bar`, `bobColorHex`, `housingColorHex`, `lightOnHex`, `lightAltHex`, `bgTopHex`, `bgBottomHex`, `accentHex`)
   - Present a short **Bảng biến tấu chống đạo nhái (Video mẫu vs Bản VeloSim)** to the user so they can see every deliberate change made.

4. **Write Remix Spec & Dispatch to GitHub Cloud**:
   - Save the JSON spec to `<Artifact Directory Path>/scratch/v2-remix-<id>.json` (never clutter the repo root).
   - Run in `/Applications/Dung/VND`:
     - Immediate: `npm run v2 -- --remix-file "<Artifact Directory Path>/scratch/v2-remix-<id>.json"` (plus `--dry-run-publish` if requested).
     - Golden Hour: `npm run v2:golden -- --remix-file "<Artifact Directory Path>/scratch/v2-remix-<id>.json"` (plus `--dry-run-publish` if requested).
   - Note: `v2` automatically runs a fast local dry-run simulation QA check (`validateCustomRemixDryRun`) before pushing to GitHub Cloud so invalid physics/durations are caught in <0.2s.
   - Read the printed `Request ID` (or `Queue ID`), `Template`, `Remix ID`, `Reference URL`, `Transforms`, and `Actions URL`.

5. **Monitor Cloud Completion Passively (Immediate `/v2` only)**:
   - Call `schedule` (`DurationSeconds: 180`, `Prompt: "Check VeloSim cloud run status for <requestId>"`) and **end your turn**.
   - On wakeup, run `npm run v:status -- --request-id <requestId>` (up to 3 checks / ~7 min, `DurationSeconds: 120` between checks if still `"pending"`).
   - Once `"completed"` or `"failed"`, report the live **YouTube Short URL**, `publicVideoUrl`, GitHub Actions `runUrl`, platform `results`, and ready-to-paste `pinnedComments`.
