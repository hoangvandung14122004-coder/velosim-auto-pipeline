import { evaluateExpr, type MatchupTemplate } from "./mathMatchups.js";
import type { PhysicsPopScenarioTemplate } from "./physicsPopScenarios.js";
import type { MathRaceJob, PlatformCaption } from "./schemas.js";
import type { WreckingRevealScenarioTemplate } from "./wreckingRevealScenarios.js";
import type { MazeFillScenarioTemplate } from "./mazeFillScenarios.js";
import type { ScaleZoomScenarioTemplate } from "./scaleZoomScenarios.js";
import type { KineticHelixScenarioTemplate } from "./kineticHelixScenarios.js";
import type { PendulumWaveScenarioTemplate } from "./pendulumWaveScenarios.js";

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

export function buildPhysicsPopSeoCaptions(
  scenario: PhysicsPopScenarioTemplate,
  handle: string,
  brandOpts: BrandSeoOptions = {}
): MathRaceJob["captions"] {
  const channelName = brandOpts.channelName ?? "VeloSim";
  const youtubeUrl = brandOpts.youtubeUrl ?? "https://www.youtube.com/@velosim";
  const scheduleStr = "01:00 UTC (08:00 VN) & 14:00 UTC (21:00 VN)";
  const threshold = scenario.config.breakThreshold;
  const variantLabel = scenario.config.variantLabel.toLowerCase();

  const ytTitle = clampText(
    `What Happens When Balls Keep Multiplying? (${scenario.title}) #shorts #physics`,
    70
  );
  const ytDesc = [
    scenario.hook,
    "",
    `Watch 1 ball multiply past ${threshold} colliding spheres inside a ${variantLabel} until the chamber explodes!`,
    "Every bounce triggers crisp ASMR pops as pressure climbs toward 100%.",
    "",
    "At what ball count did you think the ring would snap? Comment your guess below!",
    "",
    `▶ Subscribe to ${channelName} (${handle}) on YouTube for daily 3D & physics simulations: ${youtubeUrl}`,
    "",
    "#shorts #physics #oddlysatisfying #simulation #asmr",
  ].join("\n");

  const ttDesc = [
    `What happens when the balls keep multiplying? (${scenario.title})`,
    `Wait until pressure hits 100%… At what count did you think it would break?`,
    `▶ Watch full HD series & suggest tomorrow's simulation on YouTube: search "${channelName}" (${handle}) — link in bio!`,
    "#physics #satisfying #oddlysatisfying #simulation #asmr #velosim",
  ].join(" ");

  const igDesc = [
    scenario.hook,
    "",
    "Save this Reel and send it to a friend to see if they predict the breaking point!",
    `▶ Full HD simulations & vote for tomorrow's experiment on YouTube: ${channelName} (${handle}) — tap the YouTube link in bio!`,
    ".",
    ".",
    "#physics #satisfying #oddlysatisfying #simulation #asmr #reels #velosim",
  ].join("\n");

  const fbDesc = [
    `Most people underestimate how fast multiplying balls overload a ${variantLabel}! ${scenario.hook}`,
    "",
    "Drop the ball count where you thought it would shatter!",
    `▶ Watch full HD & subscribe on YouTube: ${channelName} (${youtubeUrl}) | ${handle}`,
    "",
    "#physics #simulation #oddlysatisfying #reels #velosim",
  ].join("\n");

  const pinTitle = clampText(
    `${scenario.title}: Multiplying Balls Physics Simulation (ASMR)`,
    95
  );
  const pinDesc = [
    `Satisfying physics simulation showing exponential ball multiplication inside a spinning ${variantLabel} until the chamber shatters.`,
    `Watch the full HD simulation series and subscribe to ${channelName} (${handle}) on YouTube for daily physics and math experiments.`,
    `Ideal for fans of kinetic art, satisfying animations, and visual STEM demonstrations.`,
  ].join(" ");
  const pinAlt = clampText(
    `Vertical satisfying physics simulation by ${channelName} showing hundreds of colorful balls multiplying inside a metallic ${variantLabel} chamber before bursting at full pressure.`,
    450
  );

  return {
    youtube: {
      title: ytTitle,
      description: ytDesc,
      hashtags: ["#shorts", "#physics", "#oddlysatisfying", "#simulation", "#asmr"],
      tags: [
        "velosim",
        "physics simulation",
        "multiplying balls",
        "oddly satisfying",
        "asmr physics",
        "planetary gear simulation",
        "satisfying balls",
        "exponential growth",
        "physics pop",
        "kinetic art",
        "youtube shorts physics",
      ],
      pinnedComment: `At what ball count did you think it would shatter? Subscribe & comment your next physics experiment idea!`,
      recommendedPostUtc: scheduleStr,
    },
    tiktok: {
      title: clampText(`What happens when balls keep multiplying? ${scenario.title}`, 100),
      description: ttDesc,
      hashtags: ["#physics", "#satisfying", "#oddlysatisfying", "#simulation", "#asmr", "#velosim"],
      pinnedComment: `Did you expect it to break that fast? Full HD library on YouTube (${handle}) — link in bio!`,
      recommendedPostUtc: scheduleStr,
    },
    instagram: {
      title: clampText(`${scenario.title} | Multiplying Balls ASMR`, 90),
      description: igDesc,
      hashtags: ["#physics", "#satisfying", "#oddlysatisfying", "#simulation", "#asmr", "#reels", "#velosim"],
      pinnedComment: `At what % pressure did you know it was over? Full HD archive on YouTube (${handle}) — link in bio!`,
      recommendedPostUtc: scheduleStr,
    },
    facebook: {
      title: clampText(`${scenario.title} — Wait for 100% Pressure!`, 90),
      description: fbDesc,
      hashtags: ["#physics", "#simulation", "#oddlysatisfying", "#reels", "#velosim"],
      pinnedComment: `How many balls did it take before breaking? Watch full HD on YouTube: ${youtubeUrl}`,
      recommendedPostUtc: scheduleStr,
    },
    pinterest: {
      title: pinTitle,
      description: pinDesc,
      hashtags: [],
      altText: pinAlt,
      recommendedPostUtc: scheduleStr,
    },
  };
}

export function buildWreckingRevealSeoCaptions(
  scenario: WreckingRevealScenarioTemplate,
  handle: string,
  brandOpts: BrandSeoOptions = {}
): MathRaceJob["captions"] {
  const channelName = brandOpts.channelName ?? "VeloSim";
  const youtubeUrl = brandOpts.youtubeUrl ?? "https://www.youtube.com/@velosim";
  const scheduleStr = "01:00 UTC (08:00 VN) & 14:00 UTC (21:00 VN)";

  // 100% SPOILER-FREE: never include scenario.config.revealName in titles/descriptions!
  const ytTitle = clampText(
    "How Many Swings Did It Take You to Guess It? #shorts #satisfying",
    70
  );
  const totalBricks = scenario.config.gridCols * scenario.config.gridRows;
  const ytDesc = [
    scenario.hook,
    "",
    `Take a quiet break with the rhythm of each swing. Out of ${totalBricks.toLocaleString("en-US")} bricks, watch the hidden picture slowly appear as the wall collapses.`,
    "Comment the EXACT swing number when you first recognized it — NO SPOILERS for others!",
    "",
    `▶ Subscribe to ${channelName} (${handle}) on YouTube for daily relaxing 3D physics & reveal videos: ${youtubeUrl}`,
    "",
    "#shorts #satisfying #physics #destruction #guessthepicture",
  ].join("\n");

  const ttDesc = [
    "There's a hidden picture behind this brick wall. How many swings did it take you to guess it?",
    "Drop your swing number in the comments!",
    `▶ Watch full HD relaxing reveals on YouTube: search "${channelName}" (${handle}) — link in bio!`,
    "#satisfying #physics #destruction #blocks #guessthepicture #velosim",
  ].join(" ");

  const igDesc = [
    scenario.hook,
    "",
    "Save this Reel & send it to a friend to see who guesses it in fewer swings!",
    `▶ Full HD relaxing 3D reveals & daily challenges on YouTube: ${channelName} (${handle}) — tap the YouTube link in bio!`,
    ".",
    ".",
    "#satisfying #physics #destruction #oddlysatisfying #asmr #reels #velosim",
  ].join("\n");

  const fbDesc = [
    `Most people don't spot the hidden picture until Swing 5! ${scenario.hook}`,
    "",
    "How many swings did it take you? Comment below!",
    `▶ Watch full HD & subscribe on YouTube: ${channelName} (${youtubeUrl}) | ${handle}`,
    "",
    "#satisfying #physics #destruction #reels #velosim",
  ].join("\n");

  const pinTitle = clampText(
    "Guess the Hidden Picture: 3D Wrecking Ball Wall Destruction (ASMR)",
    95
  );
  const pinDesc = [
    "Relaxing 3D physics animation where a pendulum wrecking ball slowly smashes through a stone brick wall to reveal a hidden voxel picture underneath.",
    `Watch the full HD series and subscribe to ${channelName} (${handle}) on YouTube for daily calming physics and reveal puzzles.`,
    "Perfect for fans of oddly satisfying destruction, 3D visual puzzles, and ambient piano ASMR.",
  ].join(" ");
  const pinAlt = clampText(
    `Vertical 3D physics animation by ${channelName} showing a glossy metallic wrecking ball swinging into a brick wall to gradually reveal a hidden pixel mosaic artwork behind it.`,
    450
  );

  return {
    youtube: {
      title: ytTitle,
      description: ytDesc,
      hashtags: ["#shorts", "#satisfying", "#physics", "#destruction", "#guessthepicture"],
      tags: [
        "velosim",
        "guess the picture",
        "wrecking ball",
        "satisfying destruction",
        "physics simulation",
        "oddly satisfying",
        "3d brick wall",
        "hushed motion style",
        "asmr piano",
        "relaxing 3d animation",
        "youtube shorts satisfying",
      ],
      pinnedComment: `Be honest: which Swing number did you recognize the picture? Subscribe to ${channelName} & drop your score!`,
      recommendedPostUtc: scheduleStr,
    },
    tiktok: {
      title: clampText("Watch the picture appear as a wrecking ball swings the wall away", 100),
      description: ttDesc,
      hashtags: ["#satisfying", "#physics", "#destruction", "#blocks", "#guessthepicture", "#velosim"],
      pinnedComment: `Did you guess it before Swing 5? Watch the full HD reveal collection on YouTube (${handle}) — link in bio!`,
      recommendedPostUtc: scheduleStr,
    },
    instagram: {
      title: clampText("Guess The Picture | 3D Wrecking Ball ASMR", 90),
      description: igDesc,
      hashtags: ["#satisfying", "#physics", "#destruction", "#oddlysatisfying", "#asmr", "#reels", "#velosim"],
      pinnedComment: `Comment your swing score (1–7) without spoiling! Full HD on YouTube (${handle}) — link in bio!`,
      recommendedPostUtc: scheduleStr,
    },
    facebook: {
      title: clampText("How Many Swings Till You Guess The Picture?", 90),
      description: fbDesc,
      hashtags: ["#satisfying", "#physics", "#destruction", "#reels", "#velosim"],
      pinnedComment: `Which swing gave it away for you? Watch full HD on YouTube: ${youtubeUrl}`,
      recommendedPostUtc: scheduleStr,
    },
    pinterest: {
      title: pinTitle,
      description: pinDesc,
      hashtags: [],
      altText: pinAlt,
      recommendedPostUtc: scheduleStr,
    },
  };
}

export function buildMazeFillSeoCaptions(
  scenario: MazeFillScenarioTemplate,
  handle: string,
  brandOpts: BrandSeoOptions = {}
): MathRaceJob["captions"] {
  const channelName = brandOpts.channelName ?? "VeloSim";
  const youtubeUrl = brandOpts.youtubeUrl ?? "https://www.youtube.com/@velosim";
  const scheduleStr = "01:00 UTC (08:00 VN) & 14:00 UTC (21:00 VN)";
  const isCups = scenario.config.mode === "abc-cups";

  const questionLine = isCups
    ? "A, B or C: which cup did you think the water would reach first?"
    : "Which dead end did you think would fill last?";

  // 100% spoiler-free: never reveal which cup wins or which dead end fills last
  const ytTitle = clampText(
    isCups
      ? "Which Cup Does It Reach First? (Water Maze Puzzle) #shorts #satisfying"
      : "Maze Fill: Breathe Out & Watch Water Find Every Path #shorts #relaxing",
    70
  );

  const ytDesc = [
    scenario.hook,
    "",
    isCups
      ? "A full tank of water opens into a maze with three exits labeled A, B, and C."
      : "Take a minute to slow down and breathe. A tank of water settles into every dip and dead end before slipping out the bottom.",
    questionLine,
    "",
    `▶ Subscribe to ${channelName} (${handle}) on YouTube for daily calming physics & maze fills: ${youtubeUrl}`,
    "",
    isCups
      ? "#shorts #maze #satisfying #puzzle #water"
      : "#shorts #maze #satisfying #relaxing #water",
  ].join("\n");

  const ttDesc = [
    isCups
      ? "A full tank opens into a maze with 3 cups (A, B, C)."
      : "Take a minute to slow down and breathe.",
    questionLine,
    `▶ Watch full HD calming simulations on YouTube: search "${channelName}" (${handle}) — link in bio!`,
    "#maze #satisfying #relaxing #water #puzzle #velosim",
  ].join(" ");

  const igDesc = [
    scenario.hook,
    "",
    questionLine,
    "Save this Reel for a quiet moment and send it to someone who needs to unwind!",
    `▶ Full HD relaxing simulations on YouTube: ${channelName} (${handle}) — tap the YouTube link in bio!`,
    ".",
    ".",
    "#maze #satisfying #relaxing #water #oddlysatisfying #asmr #reels #velosim",
  ].join("\n");

  const fbDesc = [
    `${scenario.hook}`,
    "",
    questionLine,
    `▶ Watch full HD & subscribe on YouTube: ${channelName} (${youtubeUrl}) | ${handle}`,
    "",
    "#maze #satisfying #relaxing #water #velosim",
  ].join("\n");

  const pinTitle = clampText(
    isCups
      ? "Which Cup Fills First? Relaxing Water Maze Puzzle (ASMR)"
      : "Calming Water Maze Fill Animation — Slow Physics ASMR",
    95
  );
  const pinDesc = [
    isCups
      ? "Calming 2D water physics simulation draining through a branching maze toward three cups marked A, B, and C."
      : "Slow, meditative water simulation settling into every dip and dead end of a dark minimalist maze.",
    `Watch the full HD relaxing series and subscribe to ${channelName} (${handle}) on YouTube for daily calming physics animations.`,
    "Ideal for focus, unwinding, and oddly satisfying visual puzzles.",
  ].join(" ");
  const pinAlt = clampText(
    `Vertical calming water maze animation by ${channelName} showing glowing cyan water flowing from a top tank through dark branching corridors${isCups ? " toward three bottom cups labeled A, B, and C" : " until every dead end is filled"}.`,
    450
  );

  return {
    youtube: {
      title: ytTitle,
      description: ytDesc,
      hashtags: isCups
        ? ["#shorts", "#maze", "#satisfying", "#puzzle", "#water"]
        : ["#shorts", "#maze", "#satisfying", "#relaxing", "#water"],
      tags: [
        "velosim",
        "maze fill",
        "water maze",
        "satisfying water",
        "relaxing animation",
        "hushed motion style",
        "oddly satisfying",
        "calming physics",
        "asmr water",
        "visual puzzle",
        "youtube shorts satisfying",
      ],
      pinnedComment: isCups
        ? `Be honest: A, B or C — which cup did you pick before the first split? Subscribe to ${channelName}!`
        : `Which dead end did you think would fill last? Subscribe to ${channelName} for daily calm physics!`,
      recommendedPostUtc: scheduleStr,
    },
    tiktok: {
      title: clampText(
        isCups
          ? "Which cup does the water reach first? A, B or C"
          : "Maze fill — slow down and watch every dip fill",
        100
      ),
      description: ttDesc,
      hashtags: ["#maze", "#satisfying", "#relaxing", "#water", "#puzzle", "#velosim"],
      pinnedComment: `${questionLine} Full HD calming archive on YouTube (${handle}) — link in bio!`,
      recommendedPostUtc: scheduleStr,
    },
    instagram: {
      title: clampText(
        isCups ? "Which Cup Wins? | Water Maze Puzzle" : "Maze Fill | Slow Physics ASMR",
        90
      ),
      description: igDesc,
      hashtags: ["#maze", "#satisfying", "#relaxing", "#water", "#oddlysatisfying", "#asmr", "#reels", "#velosim"],
      pinnedComment: `${questionLine} Full HD on YouTube (${handle}) — link in bio!`,
      recommendedPostUtc: scheduleStr,
    },
    facebook: {
      title: clampText(
        isCups ? "A, B or C — Which Cup Fills First?" : "Take a Minute to Watch This Maze Fill",
        90
      ),
      description: fbDesc,
      hashtags: ["#maze", "#satisfying", "#relaxing", "#water", "#velosim"],
      pinnedComment: `${questionLine} Watch full HD on YouTube: ${youtubeUrl}`,
      recommendedPostUtc: scheduleStr,
    },
    pinterest: {
      title: pinTitle,
      description: pinDesc,
      hashtags: [],
      altText: pinAlt,
      recommendedPostUtc: scheduleStr,
    },
  };
}

export function buildScaleZoomSeoCaptions(
  scenario: ScaleZoomScenarioTemplate,
  handle: string,
  brand?: BrandSeoOptions
): MathRaceJob["captions"] {
  const channelName = brand?.channelName ?? "VeloSim";
  const youtubeUrl = brand?.youtubeUrl ?? "https://www.youtube.com/@velosim";
  const scheduleStr = "14:00 UTC";
  const questionLine = `Guess before the zoom speeds up: ${scenario.hook}`;

  const ytTitle = clampText(
    `${scenario.hook} (Exponential Scale) #shorts #space #math`,
    70
  );

  const ytDesc = [
    scenario.hook,
    "",
    `Start with one ${scenario.config.baseUnitLabel} and keep doubling it (${scenario.config.multiplier}x each step).`,
    "Watch how fast exponential growth climbs past everyday objects, Earth, our solar system, and the Milky Way.",
    questionLine,
    "",
    `▶ Subscribe to ${channelName} (${handle}) on YouTube for daily STEM & scale simulations: ${youtubeUrl}`,
    "",
    "#shorts #math #space #exponentialgrowth #science #velosim",
  ].join("\n");

  const ttDesc = [
    scenario.hook,
    `Every fold doubles a ${scenario.config.baseUnitLabel}.`,
    `▶ Watch full HD math & space simulations on YouTube: search "${channelName}" (${handle}) — link in bio!`,
    "#math #space #exponentialgrowth #science #satisfying #velosim",
  ].join(" ");

  const igDesc = [
    scenario.hook,
    "",
    `Every fold multiplies thickness by ${scenario.config.multiplier}x — watch how fast it leaves Earth behind.`,
    "Save this Reel and comment your guess before it hits the cosmic scale!",
    `▶ Full HD simulations on YouTube: ${channelName} (${handle}) — tap the YouTube link in bio!`,
    ".",
    ".",
    "#math #space #exponentialgrowth #science #physics #reels #velosim",
  ].join("\n");

  const fbDesc = [
    scenario.hook,
    "",
    questionLine,
    `▶ Watch full HD & subscribe on YouTube: ${channelName} (${youtubeUrl}) | ${handle}`,
    "",
    "#math #space #exponentialgrowth #science #velosim",
  ].join("\n");

  const pinTitle = clampText(
    `${scenario.title} — Exponential Growth Cosmic Scale Visualizer`,
    95
  );
  const pinDesc = [
    `Visualizing exponential doubling from a single ${scenario.config.baseUnitLabel} across Earth, planets, galaxies, and the observable universe.`,
    `Watch the full HD math and space series on ${channelName} (${handle}) on YouTube.`,
    "Great for STEM learners and fans of cosmic scale comparisons.",
  ].join(" ");
  const pinAlt = clampText(
    `Vertical exponential scale visualizer by ${channelName} comparing doubling thickness from ${scenario.config.baseUnitLabel} against human, planetary, and cosmic landmarks.`,
    450
  );

  return {
    youtube: {
      title: ytTitle,
      description: ytDesc,
      hashtags: ["#shorts", "#math", "#space", "#exponentialgrowth", "#science"],
      tags: [
        "velosim",
        "exponential growth",
        "paper folding",
        "cosmic scale",
        "math visualization",
        "space comparison",
        "powers of 2",
        "youtube shorts science",
        "satisfying math",
      ],
      pinnedComment: `Be honest: did you guess how many folds it takes before the zoom took off? Subscribe to ${channelName}!`,
      recommendedPostUtc: scheduleStr,
    },
    tiktok: {
      title: clampText(scenario.hook, 100),
      description: ttDesc,
      hashtags: ["#math", "#space", "#exponentialgrowth", "#science", "#velosim"],
      pinnedComment: `${questionLine} Full HD STEM archive on YouTube (${handle}) — link in bio!`,
      recommendedPostUtc: scheduleStr,
    },
    instagram: {
      title: clampText(`${scenario.title} | Exponential Scale`, 90),
      description: igDesc,
      hashtags: ["#math", "#space", "#exponentialgrowth", "#science", "#physics", "#reels", "#velosim"],
      pinnedComment: `${questionLine} Full HD on YouTube (${handle}) — link in bio!`,
      recommendedPostUtc: scheduleStr,
    },
    facebook: {
      title: clampText(scenario.hook, 90),
      description: fbDesc,
      hashtags: ["#math", "#space", "#exponentialgrowth", "#science", "#velosim"],
      pinnedComment: `${questionLine} Watch full HD on YouTube: ${youtubeUrl}`,
      recommendedPostUtc: scheduleStr,
    },
    pinterest: {
      title: pinTitle,
      description: pinDesc,
      hashtags: [],
      altText: pinAlt,
      recommendedPostUtc: scheduleStr,
    },
  };
}

export function buildKineticHelixSeoCaptions(
  scenario: KineticHelixScenarioTemplate,
  handle: string,
  brand?: BrandSeoOptions
): MathRaceJob["captions"] {
  const channelName = brand?.channelName ?? "VeloSim";
  const youtubeUrl = brand?.youtubeUrl ?? "https://www.youtube.com/@velosim";
  const scheduleStr = "14:00 UTC";
  const questionLine = `How satisfying was that ${scenario.config.fluteCount}-flute core lock from 1 to 10?`;

  const ytTitle = clampText(
    `${scenario.title} — Precision 3D Fit #shorts #3danimation #asmr`,
    70
  );

  const ytDesc = [
    scenario.hook,
    "",
    `${scenario.config.sliceCount} ${scenario.config.prismSides}-sided helical slices spiral back into alignment before a ${scenario.config.fluteCount}-flute helical core threads straight into the center.`,
    questionLine,
    "",
    `▶ Subscribe to ${channelName} (${handle}) on YouTube for daily 3D kinetic & ASMR physics simulations: ${youtubeUrl}`,
    "",
    "#shorts #3danimation #asmr #oddlysatisfying #satisfying #velosim",
  ].join("\n");

  const ttDesc = [
    scenario.hook,
    `${scenario.config.sliceCount} helical slices + ${scenario.config.fluteCount}-flute precision screw lock.`,
    `▶ Watch full HD 3D ASMR simulations on YouTube: search "${channelName}" (${handle}) — link in bio!`,
    "#3danimation #asmr #oddlysatisfying #satisfying #physics #velosim",
  ].join(" ");

  const igDesc = [
    scenario.hook,
    "",
    `Wait for the ${scenario.config.fluteCount}-flute helical core to thread cleanly down the center.`,
    questionLine,
    `▶ Full HD 3D simulations on YouTube: ${channelName} (${handle}) — tap the YouTube link in bio!`,
    ".",
    ".",
    "#3danimation #asmr #oddlysatisfying #satisfying #3d #reels #velosim",
  ].join("\n");

  const fbDesc = [
    scenario.hook,
    "",
    questionLine,
    `▶ Watch full HD & subscribe on YouTube: ${channelName} (${youtubeUrl}) | ${handle}`,
    "",
    "#3danimation #asmr #oddlysatisfying #velosim",
  ].join("\n");

  const pinTitle = clampText(
    `${scenario.title} — Precision 3D Kinetic Helix Fit`,
    95
  );
  const pinDesc = [
    `Precision 3D kinetic simulation showing ${scenario.config.sliceCount} helical slices locking flush around a ${scenario.config.fluteCount}-flute threaded core.`,
    `Watch the full HD 3D ASMR series on ${channelName} (${handle}) on YouTube.`,
    "Crafted for fans of precision mechanical design and satisfying 3D motion.",
  ].join(" ");
  const pinAlt = clampText(
    `3D render by ${channelName} of a ${scenario.config.prismSides}-sided helical prism reassembling into place before a ${scenario.config.fluteCount}-flute screw locks inside.`,
    450
  );

  return {
    youtube: {
      title: ytTitle,
      description: ytDesc,
      hashtags: ["#shorts", "#3danimation", "#asmr", "#oddlysatisfying", "#satisfying"],
      tags: [
        "velosim",
        "3d animation",
        "oddly satisfying",
        "asmr 3d",
        "precision fit",
        "helical screw",
        "kinetic puzzle",
        "3d kinetic art",
        "youtube shorts asmr",
      ],
      pinnedComment: `Rate the final screw lock from 1 to 10! Subscribe to ${channelName} for daily 3D simulations!`,
      recommendedPostUtc: scheduleStr,
    },
    tiktok: {
      title: clampText(scenario.hook, 100),
      description: ttDesc,
      hashtags: ["#3danimation", "#asmr", "#oddlysatisfying", "#satisfying", "#velosim"],
      pinnedComment: `${questionLine} Full HD 3D archive on YouTube (${handle}) — link in bio!`,
      recommendedPostUtc: scheduleStr,
    },
    instagram: {
      title: clampText(`${scenario.title} | 3D Kinetic Fit`, 90),
      description: igDesc,
      hashtags: ["#3danimation", "#asmr", "#oddlysatisfying", "#satisfying", "#reels", "#velosim"],
      pinnedComment: `${questionLine} Full HD on YouTube (${handle}) — link in bio!`,
      recommendedPostUtc: scheduleStr,
    },
    facebook: {
      title: clampText(scenario.hook, 90),
      description: fbDesc,
      hashtags: ["#3danimation", "#asmr", "#oddlysatisfying", "#velosim"],
      pinnedComment: `${questionLine} Watch full HD on YouTube: ${youtubeUrl}`,
      recommendedPostUtc: scheduleStr,
    },
    pinterest: {
      title: pinTitle,
      description: pinDesc,
      hashtags: [],
      altText: pinAlt,
      recommendedPostUtc: scheduleStr,
    },
  };
}

export function buildPendulumWaveSeoCaptions(
  scenario: PendulumWaveScenarioTemplate,
  handle: string,
  brand?: BrandSeoOptions
): MathRaceJob["captions"] {
  const channelName = brand?.channelName ?? "VeloSim";
  const youtubeUrl = brand?.youtubeUrl ?? "https://www.youtube.com/@velosim";
  const scheduleStr = "14:00 UTC";
  const count = scenario.config.pendulumCount;
  const questionLine = `Did that final ${count}-pendulum switch resync satisfy your brain from 1 to 10?`;

  const ytTitle = clampText(
    `${scenario.title} #shorts #3danimation #asmr`,
    70
  );

  const ytDesc = [
    scenario.hook,
    "",
    `${count} staggered ${scenario.config.bobShape} pendulums swing over mechanical light switches, splitting into opposing waves before snapping back into perfect alignment.`,
    questionLine,
    "",
    `▶ Subscribe to ${channelName} (${handle}) on YouTube for daily 3D physics & ASMR simulations: ${youtubeUrl}`,
    "",
    "#shorts #3danimation #asmr #oddlysatisfying #satisfying #physics #velosim",
  ].join("\n");

  const ttDesc = [
    scenario.hook,
    `${count} pendulums toggling glowing switches in harmonic phase.`,
    `▶ Watch full HD 3D ASMR simulations on YouTube: search "${channelName}" (${handle}) — link in bio!`,
    "#3danimation #asmr #oddlysatisfying #satisfying #physics #velosim",
  ].join(" ");

  const igDesc = [
    scenario.hook,
    "",
    `Watch all ${count} switches drift through phase chaos and snap back into sync.`,
    questionLine,
    `▶ Full HD 3D simulations on YouTube: ${channelName} (${handle}) — tap the YouTube link in bio!`,
    ".",
    ".",
    "#3danimation #asmr #oddlysatisfying #satisfying #3d #reels #velosim",
  ].join("\n");

  const fbDesc = [
    scenario.hook,
    "",
    questionLine,
    `▶ Watch full HD & subscribe on YouTube: ${channelName} (${youtubeUrl}) | ${handle}`,
    "",
    "#3danimation #asmr #oddlysatisfying #velosim",
  ].join("\n");

  const pinTitle = clampText(
    `${scenario.title} — Harmonic Switch Wave 3D`,
    95
  );
  const pinDesc = [
    `3D harmonic pendulum wave simulation with ${count} ${scenario.config.bobShape} pendulums flipping mechanical light switches in sequence.`,
    `Watch the full HD 3D ASMR series on ${channelName} (${handle}) on YouTube.`,
    "Crafted for fans of pendulum physics, studio lighting, and satisfying 3D motion.",
  ].join(" ");
  const pinAlt = clampText(
    `3D render by ${channelName} showing ${count} ${scenario.config.bobShape} pendulums swinging over glowing rocker light switches on a mirror-reflective studio floor.`,
    450
  );

  return {
    youtube: {
      title: ytTitle,
      description: ytDesc,
      hashtags: ["#shorts", "#3danimation", "#asmr", "#oddlysatisfying", "#satisfying"],
      tags: [
        "velosim",
        "pendulum wave",
        "3d animation",
        "oddly satisfying",
        "asmr 3d",
        "physics simulation",
        "light switch wave",
        "harmonic motion",
        "youtube shorts asmr",
      ],
      pinnedComment: `Wait for all ${count} switches to resync at the end! Subscribe to ${channelName} for daily 3D simulations!`,
      recommendedPostUtc: scheduleStr,
    },
    tiktok: {
      title: clampText(scenario.hook, 100),
      description: ttDesc,
      hashtags: ["#3danimation", "#asmr", "#oddlysatisfying", "#satisfying", "#velosim"],
      pinnedComment: `${questionLine} Full HD 3D archive on YouTube (${handle}) — link in bio!`,
      recommendedPostUtc: scheduleStr,
    },
    instagram: {
      title: clampText(`${scenario.title} | 3D Pendulum Wave`, 90),
      description: igDesc,
      hashtags: ["#3danimation", "#asmr", "#oddlysatisfying", "#satisfying", "#reels", "#velosim"],
      pinnedComment: `${questionLine} Full HD on YouTube (${handle}) — link in bio!`,
      recommendedPostUtc: scheduleStr,
    },
    facebook: {
      title: clampText(scenario.hook, 90),
      description: fbDesc,
      hashtags: ["#3danimation", "#asmr", "#oddlysatisfying", "#velosim"],
      pinnedComment: `${questionLine} Watch full HD on YouTube: ${youtubeUrl}`,
      recommendedPostUtc: scheduleStr,
    },
    pinterest: {
      title: pinTitle,
      description: pinDesc,
      hashtags: [],
      altText: pinAlt,
      recommendedPostUtc: scheduleStr,
    },
  };
}

export function formatSeoPackMarkdown(job: MathRaceJob): string {
  const { youtube, tiktok, instagram, facebook, pinterest } = job.captions;
  const subject =
    job.left && job.right
      ? `${job.left.label} vs ${job.right.label} (${job.title})`
      : `${job.template} — ${job.title}`;
  return [
    `# SEO & Upload Pack — ${job.jobId}`,
    ``,
    `- **Subject:** ${subject}`,
    `- **Hook:** ${job.hook}`,
    `- **Video File:** \`final.mp4\` (${job.outputWidth ?? job.width}x${job.outputHeight ?? job.height} @ ${job.targetFps}fps)`,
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
