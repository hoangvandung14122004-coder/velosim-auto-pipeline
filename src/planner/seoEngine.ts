import { evaluateExpr, type MatchupTemplate } from "./mathMatchups.js";
import type { MathRaceJob, PlatformCaption } from "./schemas.js";

export interface BrandSeoOptions {
  channelName?: string;
  youtubeUrl?: string;
}

export interface MatchupInsight {
  crossoverLevel: number | null;
  earlyLeader: "left" | "right" | "tie";
  lateLeader: "left" | "right" | "tie";
  leftLevel9Total: number;
  rightLevel9Total: number;
}

export function analyzeMatchupGrowth(matchup: MatchupTemplate): MatchupInsight {
  const diffs: number[] = [];
  for (let n = 1; n <= 9; n++) {
    const leftDps =
      evaluateExpr(matchup.left.ballsExpr, n) *
      evaluateExpr(matchup.left.powerExpr, n);
    const rightDps =
      evaluateExpr(matchup.right.ballsExpr, n) *
      evaluateExpr(matchup.right.powerExpr, n);
    diffs.push(leftDps - rightDps);
  }

  const earlyLeader: "left" | "right" | "tie" =
    diffs[1] > 0 ? "left" : diffs[1] < 0 ? "right" : "tie";
  const lateLeader: "left" | "right" | "tie" =
    diffs[8] > 0 ? "left" : diffs[8] < 0 ? "right" : "tie";

  let crossoverLevel: number | null = null;
  for (let i = 1; i < diffs.length; i++) {
    const prevSign = Math.sign(diffs[i - 1]);
    const currSign = Math.sign(diffs[i]);
    if (prevSign !== 0 && currSign !== 0 && prevSign !== currSign) {
      crossoverLevel = i + 1;
      break;
    }
  }

  return {
    crossoverLevel,
    earlyLeader,
    lateLeader,
    leftLevel9Total:
      evaluateExpr(matchup.left.ballsExpr, 9) *
      evaluateExpr(matchup.left.powerExpr, 9),
    rightLevel9Total:
      evaluateExpr(matchup.right.ballsExpr, 9) *
      evaluateExpr(matchup.right.powerExpr, 9),
  };
}

function buildPrettyVs(matchup: MatchupTemplate): string {
  return `${matchup.left.label} vs ${matchup.right.label}`;
}

function clampText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen - 1).trimEnd() + "…";
}

function formatHumanNumber(n: number): string {
  return n.toLocaleString("en-US");
}

function buildYouTubeSeo(
  matchup: MatchupTemplate,
  handle: string,
  insight: MatchupInsight,
  channelName: string,
  youtubeUrl: string
): PlatformCaption {
  const rawFormulaVs = `${matchup.left.formulaText} vs ${matchup.right.formulaText}`;
  const fullTitle = `${rawFormulaVs} — Who Wins? (${matchup.title}) #shorts #math`;
  const title =
    fullTitle.length <= 70
      ? fullTitle
      : clampText(`${rawFormulaVs}: ${matchup.title} #shorts #math`, 70);

  const crossoverLine = insight.crossoverLevel
    ? `Watch closely around Level ${insight.crossoverLevel} — the growth curve flips completely.`
    : `Watch how ${matchup.left.label} and ${matchup.right.label} scale all the way to Level 9.`;

  const hashtags = ["#shorts", "#math", "#simulation", "#physics", "#oddlysatisfying"];

  const description = [
    `${matchup.hook}`,
    "",
    `${buildPrettyVs(matchup)} — 3D Physics Function Race across 9 glass levels.`,
    crossoverLine,
    "",
    `At Level 9: ${matchup.left.label} reaches ${formatHumanNumber(insight.leftLevel9Total)} total power/bounce vs ${matchup.right.label} at ${formatHumanNumber(insight.rightLevel9Total)}.`,
    "",
    `Which side did you pick BEFORE Level 5? Comment "${matchup.left.formulaText}" or "${matchup.right.formulaText}" below!`,
    "",
    `▶ Subscribe to ${channelName} (${handle}) on YouTube for daily 3D math & ASMR physics battles: ${youtubeUrl}`,
    "",
    hashtags.join(" "),
  ].join("\n");

  const tags = [
    "velosim",
    "math simulation",
    "3d math race",
    "function race",
    `${matchup.left.formulaText} vs ${matchup.right.formulaText}`,
    matchup.title.toLowerCase(),
    "oddly satisfying",
    "physics simulation",
    "exponential growth",
    "math quiz",
    "asmr simulation",
    "satisfying physics",
    "stem shorts",
    "youtube shorts math",
    "3d physics battle",
  ];

  return {
    title,
    description,
    hashtags,
    tags,
    pinnedComment: `Be honest: which side did you pick before Level 5 — ${matchup.left.formulaText} or ${matchup.right.formulaText}? Subscribe & comment tomorrow's matchup!`,
    recommendedPostUtc: "01:00 UTC (08:00 VN) & 14:00 UTC (21:00 VN)",
  };
}

function buildTikTokSeo(
  matchup: MatchupTemplate,
  handle: string,
  insight: MatchupInsight,
  channelName: string
): PlatformCaption {
  const rawFormulaVs = `${matchup.left.formulaText} vs ${matchup.right.formulaText}`;
  const title = clampText(`${rawFormulaVs} Math Simulation — Who wins?`, 100);
  const hashtags = [
    "#math",
    "#simulation",
    "#oddlysatisfying",
    "#physics",
    "#mathquiz",
    "#velosim",
  ];

  const turnHint = insight.crossoverLevel
    ? `Wait for Level ${insight.crossoverLevel}…`
    : `Wait for the Level 9 finish…`;

  const description = [
    `${rawFormulaVs} 3D Math Race (${matchup.title}).`,
    `${turnHint} Who did you bet on before Level 5?`,
    `▶ Watch full HD series & request tomorrow's battle on YouTube: search "${channelName}" (${handle}) — link in bio!`,
    hashtags.join(" "),
  ].join(" ");

  return {
    title,
    description,
    hashtags,
    pinnedComment: `Team ${matchup.left.formulaText} or Team ${matchup.right.formulaText}? Full HD library & tomorrow's vote on YouTube (${handle}) — link in bio!`,
    recommendedPostUtc: "01:00 UTC (08:00 VN) & 14:00 UTC (21:00 VN)",
  };
}

function buildInstagramSeo(
  matchup: MatchupTemplate,
  handle: string,
  insight: MatchupInsight,
  channelName: string
): PlatformCaption {
  const rawFormulaVs = `${matchup.left.formulaText} vs ${matchup.right.formulaText}`;
  const title = clampText(`${rawFormulaVs} | ${matchup.title}`, 90);
  const hashtags = [
    "#math",
    "#simulation",
    "#oddlysatisfying",
    "#physics",
    "#asmr",
    "#reels",
    "#velosim",
  ];

  const twist = insight.crossoverLevel
    ? `Everything changes at Level ${insight.crossoverLevel}.`
    : `Watch the numbers explode through all 9 levels.`;

  const description = [
    `${matchup.hook}`,
    "",
    `${twist} Save this Reel and send it to a friend to see if they guess right!`,
    `▶ Full HD 3D math battles & vote for tomorrow's matchup on YouTube: ${channelName} (${handle}) — tap the YouTube link in bio!`,
    ".",
    ".",
    hashtags.join(" "),
  ].join("\n");

  return {
    title,
    description,
    hashtags,
    pinnedComment: `Did you expect that ending? Comment your guess & watch the full HD archive on YouTube (${handle}) — link in bio!`,
    recommendedPostUtc: "01:00 UTC (08:00 VN) & 14:00 UTC (21:00 VN)",
  };
}

function buildFacebookSeo(
  matchup: MatchupTemplate,
  handle: string,
  insight: MatchupInsight,
  channelName: string,
  youtubeUrl: string
): PlatformCaption {
  const rawFormulaVs = `${matchup.left.formulaText} vs ${matchup.right.formulaText}`;
  const title = clampText(`${rawFormulaVs} — ${matchup.title}`, 90);
  const hashtags = ["#math", "#simulation", "#physics", "#reels", "#velosim"];

  const suspense = insight.crossoverLevel
    ? `Most people pick wrong before Level ${insight.crossoverLevel}!`
    : `Can raw quantity beat pure power across 9 levels?`;

  const description = [
    `${suspense} ${matchup.hook}`,
    "",
    `Team ${matchup.left.label} vs Team ${matchup.right.label} — comment your pick before the final plate!`,
    `▶ Watch full HD & subscribe on YouTube: ${channelName} (${youtubeUrl}) | ${handle}`,
    "",
    hashtags.join(" "),
  ].join("\n");

  return {
    title,
    description,
    hashtags,
    pinnedComment: `Which side are you on: ${matchup.left.label} or ${matchup.right.label}? Watch full HD on YouTube: ${youtubeUrl}`,
    recommendedPostUtc: "01:00 UTC (08:00 VN) & 14:00 UTC (21:00 VN)",
  };
}

function buildPinterestSeo(
  matchup: MatchupTemplate,
  handle: string,
  insight: MatchupInsight,
  channelName: string
): PlatformCaption {
  const prettyVs = buildPrettyVs(matchup);
  const title = clampText(
    `${prettyVs}: ${matchup.title} (3D Math Physics Simulation)`,
    95
  );

  const scaleSummary = insight.crossoverLevel
    ? `See the exact crossover point at level ${insight.crossoverLevel} as exponential and polynomial growth rates compete.`
    : `Watch how ${matchup.left.label} scales against ${matchup.right.label} across nine progressive difficulty tiers.`;

  // Pinterest SEO performs best with rich natural keywords and zero hashtag spam
  const description = [
    `Visualizing ${prettyVs} in an interactive 3D physics function race.`,
    scaleSummary,
    `Watch the full HD 3D simulation series and subscribe to ${channelName} (${handle}) on YouTube for daily math and physics races.`,
    `Great for visual learners exploring math growth rates, exponential functions, and satisfying STEM animations.`,
  ].join(" ");

  const altText = clampText(
    `Vertical 3D simulation video by ${channelName} comparing ${matchup.left.label} in the left glass shaft against ${matchup.right.label} in the right glass shaft breaking through 9 numbered durability plates down to the finish line.`,
    450
  );

  return {
    title,
    description,
    hashtags: [],
    altText,
    recommendedPostUtc: "01:00 UTC (08:00 VN) & 14:00 UTC (21:00 VN)",
  };
}

export function buildPlatformSeoCaptions(
  matchup: MatchupTemplate,
  handle: string,
  brandOpts: BrandSeoOptions = {}
): MathRaceJob["captions"] {
  const channelName = brandOpts.channelName ?? "VeloSim";
  const youtubeUrl = brandOpts.youtubeUrl ?? "https://www.youtube.com/@velosim";
  const insight = analyzeMatchupGrowth(matchup);
  return {
    youtube: buildYouTubeSeo(matchup, handle, insight, channelName, youtubeUrl),
    tiktok: buildTikTokSeo(matchup, handle, insight, channelName),
    instagram: buildInstagramSeo(matchup, handle, insight, channelName),
    facebook: buildFacebookSeo(matchup, handle, insight, channelName, youtubeUrl),
    pinterest: buildPinterestSeo(matchup, handle, insight, channelName),
  };
}

export function formatSeoPackMarkdown(job: MathRaceJob): string {
  const { youtube, tiktok, instagram, facebook, pinterest } = job.captions;
  return [
    `# SEO & Upload Pack — ${job.jobId}`,
    ``,
    `- **Matchup:** ${job.left.label} vs ${job.right.label} (${job.title})`,
    `- **Hook:** ${job.hook}`,
    `- **Video File:** \`final.mp4\` (${job.width}x${job.height} @ ${job.targetFps}fps)`,
    `- **Thumbnail:** \`thumbnail.jpg\``,
    ``,
    `---`,
    ``,
    `## 1. YouTube Shorts (Recommended: ${youtube.recommendedPostUtc ?? "14:00 UTC"})`,
    `- **Title (${youtube.title.length} chars):** \`${youtube.title}\``,
    `- **Tags:** \`${(youtube.tags ?? []).join(", ")}\``,
    `- **Pinned Comment:** ${youtube.pinnedComment ?? ""}`,
    ``,
    "```text",
    youtube.description,
    "```",
    ``,
    `## 2. TikTok (Recommended: ${tiktok.recommendedPostUtc ?? "15:00 UTC"})`,
    `- **Title / Search Line:** \`${tiktok.title}\``,
    `- **Pinned Comment:** ${tiktok.pinnedComment ?? ""}`,
    ``,
    "```text",
    tiktok.description,
    "```",
    ``,
    `## 3. Instagram Reels (Recommended: ${instagram.recommendedPostUtc ?? "14:30 UTC"})`,
    `- **Title:** \`${instagram.title}\``,
    `- **Pinned Comment:** ${instagram.pinnedComment ?? ""}`,
    ``,
    "```text",
    instagram.description,
    "```",
    ``,
    `## 4. Facebook Reels (Recommended: ${facebook.recommendedPostUtc ?? "14:00 UTC"})`,
    `- **Title:** \`${facebook.title}\``,
    `- **Pinned Comment:** ${facebook.pinnedComment ?? ""}`,
    ``,
    "```text",
    facebook.description,
    "```",
    ``,
    `## 5. Pinterest Video Pin (Recommended: ${pinterest.recommendedPostUtc ?? "17:00 UTC"})`,
    `- **Pin Title:** \`${pinterest.title}\``,
    `- **Alt Text:** ${pinterest.altText ?? ""}`,
    ``,
    "```text",
    pinterest.description,
    "```",
    ``,
  ].join("\n");
}
