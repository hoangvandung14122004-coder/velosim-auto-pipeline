import type { MazeFillConfig } from "./schemas.js";

export interface MazeFillScenarioTemplate {
  id: string;
  title: string;
  hook: string;
  config: MazeFillConfig;
}

export const MAZE_FILL_SCENARIOS: MazeFillScenarioTemplate[] = [
  // 1-5: Hourglass Maze Fill (@hushed_motion 157K-like format)
  {
    id: "maze-hourglass-cyan",
    title: "Maze fill",
    hook: "Take a minute to slow down and breathe. Which dead end fills last?",
    config: {
      mode: "hourglass-fill",
      headline: "Maze fill",
      cols: 19,
      rows: 29,
      mazeSeed: 101,
      waterColorHex: "#06b6d4",
      waterGlowHex: "#67e8f9",
      wallColorHex: "#27272a",
      bgColorHex: "#030406",
    },
  },
  {
    id: "maze-hourglass-aqua",
    title: "Maze fill",
    hook: "Breathe out and watch every dip and dead end fill from top to bottom.",
    config: {
      mode: "hourglass-fill",
      headline: "Maze fill",
      cols: 21,
      rows: 31,
      mazeSeed: 204,
      waterColorHex: "#0ea5e9",
      waterGlowHex: "#7dd3fc",
      wallColorHex: "#1e293b",
      bgColorHex: "#020408",
    },
  },
  {
    id: "maze-hourglass-glacier",
    title: "Maze fill",
    hook: "Slow, quiet water winding through an hourglass maze. Which pocket fills last?",
    config: {
      mode: "hourglass-fill",
      headline: "Maze fill",
      cols: 17,
      rows: 27,
      mazeSeed: 309,
      waterColorHex: "#22d3ee",
      waterGlowHex: "#a5f3fc",
      wallColorHex: "#262626",
      bgColorHex: "#030305",
    },
  },
  {
    id: "maze-hourglass-cobalt",
    title: "Maze fill",
    hook: "Let your mind unwind as glowing water finds every hidden turn.",
    config: {
      mode: "hourglass-fill",
      headline: "Maze fill",
      cols: 23,
      rows: 33,
      mazeSeed: 417,
      waterColorHex: "#3b82f6",
      waterGlowHex: "#93c5fd",
      wallColorHex: "#1f2937",
      bgColorHex: "#03050a",
    },
  },
  {
    id: "maze-hourglass-aurora",
    title: "Maze fill",
    hook: "No rush — watch the tank drain into every dip before reaching the exit.",
    config: {
      mode: "hourglass-fill",
      headline: "Maze fill",
      cols: 19,
      rows: 29,
      mazeSeed: 523,
      waterColorHex: "#14b8a6",
      waterGlowHex: "#5eead4",
      wallColorHex: "#27272a",
      bgColorHex: "#030506",
    },
  },

  // 6-10: Oval / Egg Maze Fill
  {
    id: "maze-oval-midnight",
    title: "Maze fill",
    hook: "Watch an oval maze fill slowly from the top — which dead end survives longest?",
    config: {
      mode: "oval-fill",
      headline: "Maze fill",
      cols: 19,
      rows: 27,
      mazeSeed: 612,
      waterColorHex: "#06b6d4",
      waterGlowHex: "#67e8f9",
      wallColorHex: "#27272a",
      bgColorHex: "#030406",
    },
  },
  {
    id: "maze-oval-emerald",
    title: "Maze fill",
    hook: "Calm emerald water settling into every corner of a dark oval maze.",
    config: {
      mode: "oval-fill",
      headline: "Maze fill",
      cols: 21,
      rows: 29,
      mazeSeed: 731,
      waterColorHex: "#10b981",
      waterGlowHex: "#6ee7b7",
      wallColorHex: "#1e293b",
      bgColorHex: "#020504",
    },
  },
  {
    id: "maze-oval-sapphire",
    title: "Maze fill",
    hook: "Take a quiet minute to breathe while the water explores every path.",
    config: {
      mode: "oval-fill",
      headline: "Maze fill",
      cols: 17,
      rows: 25,
      mazeSeed: 845,
      waterColorHex: "#0284c7",
      waterGlowHex: "#7dd3fc",
      wallColorHex: "#27272a",
      bgColorHex: "#020407",
    },
  },
  {
    id: "maze-oval-violet",
    title: "Maze fill",
    hook: "Slow, hypnotic water flow inside a deep indigo maze.",
    config: {
      mode: "oval-fill",
      headline: "Maze fill",
      cols: 21,
      rows: 29,
      mazeSeed: 918,
      waterColorHex: "#6366f1",
      waterGlowHex: "#a5b4fc",
      wallColorHex: "#27272a",
      bgColorHex: "#040308",
    },
  },
  {
    id: "maze-oval-ice",
    title: "Maze fill",
    hook: "Which dip did you expect to fill last?",
    config: {
      mode: "oval-fill",
      headline: "Maze fill",
      cols: 23,
      rows: 31,
      mazeSeed: 1029,
      waterColorHex: "#38bdf8",
      waterGlowHex: "#bae6fd",
      wallColorHex: "#1e293b",
      bgColorHex: "#030407",
    },
  },

  // 11-15: A / B / C Cup Water Maze (Guess Which Cup Wins)
  {
    id: "maze-cups-amber-1",
    title: "Which cup does it reach first?",
    hook: "A, B or C — which cup does the water reach first?",
    config: {
      mode: "abc-cups",
      headline: "Which cup does it reach first?",
      cols: 19,
      rows: 27,
      mazeSeed: 1107,
      waterColorHex: "#06b6d4",
      waterGlowHex: "#67e8f9",
      wallColorHex: "#5c4d3c",
      bgColorHex: "#050403",
    },
  },
  {
    id: "maze-cups-stone-2",
    title: "Which cup does it reach first?",
    hook: "Three exits at the bottom: A, B or C. Pick before the water splits!",
    config: {
      mode: "abc-cups",
      headline: "Which cup does it reach first?",
      cols: 21,
      rows: 29,
      mazeSeed: 1215,
      waterColorHex: "#38bdf8",
      waterGlowHex: "#bae6fd",
      wallColorHex: "#475569",
      bgColorHex: "#030406",
    },
  },
  {
    id: "maze-cups-cedar-3",
    title: "Which cup does it reach first?",
    hook: "Looks easy at first glance — which cup actually fills first: A, B or C?",
    config: {
      mode: "abc-cups",
      headline: "Which cup does it reach first?",
      cols: 19,
      rows: 29,
      mazeSeed: 1322,
      waterColorHex: "#0ea5e9",
      waterGlowHex: "#7dd3fc",
      wallColorHex: "#6b5344",
      bgColorHex: "#050403",
    },
  },
  {
    id: "maze-cups-slate-4",
    title: "Which cup does it reach first?",
    hook: "A, B or C: trust your eyes and lock in your guess before the first turn!",
    config: {
      mode: "abc-cups",
      headline: "Which cup does it reach first?",
      cols: 21,
      rows: 27,
      mazeSeed: 1438,
      waterColorHex: "#22d3ee",
      waterGlowHex: "#a5f3fc",
      wallColorHex: "#3f3f46",
      bgColorHex: "#030405",
    },
  },
  {
    id: "maze-cups-bronze-5",
    title: "Which cup does it reach first?",
    hook: "Three paths, one winner. Which cup did you pick: A, B or C?",
    config: {
      mode: "abc-cups",
      headline: "Which cup does it reach first?",
      cols: 23,
      rows: 31,
      mazeSeed: 1544,
      waterColorHex: "#2dd4bf",
      waterGlowHex: "#99f6e4",
      wallColorHex: "#57493d",
      bgColorHex: "#040302",
    },
  },
];

export function generateProceduralMazeFillScenario(
  usedIds: Set<string>,
  seedIndex: number
): MazeFillScenarioTemplate {
  const modes: MazeFillConfig["mode"][] = ["hourglass-fill", "oval-fill", "abc-cups"];
  const waterThemes = [
    { waterColorHex: "#06b6d4", waterGlowHex: "#67e8f9", wallColorHex: "#27272a", bgColorHex: "#030406" },
    { waterColorHex: "#38bdf8", waterGlowHex: "#bae6fd", wallColorHex: "#1e293b", bgColorHex: "#020408" },
    { waterColorHex: "#14b8a6", waterGlowHex: "#5eead4", wallColorHex: "#3f3f46", bgColorHex: "#030506" },
    { waterColorHex: "#0ea5e9", waterGlowHex: "#7dd3fc", wallColorHex: "#5c4d3c", bgColorHex: "#050403" },
  ];

  for (let offset = 0; offset < 200; offset++) {
    const idx = seedIndex + offset;
    const mode = modes[idx % modes.length];
    const theme = waterThemes[idx % waterThemes.length];
    const id = `proc-maze-${mode}-${idx}`;
    if (usedIds.has(id)) continue;

    const isCups = mode === "abc-cups";
    return {
      id,
      title: isCups ? "Which cup does it reach first?" : "Maze fill",
      hook: isCups
        ? "A, B or C — which cup does the water reach first?"
        : "Take a minute to slow down and breathe. Which dead end fills last?",
      config: {
        mode,
        headline: isCups ? "Which cup does it reach first?" : "Maze fill",
        cols: 19 + (idx % 3) * 2,
        rows: 27 + (idx % 3) * 2,
        mazeSeed: 2000 + idx * 37,
        ...theme,
      },
    };
  }

  throw new Error("Unable to generate an unused procedural maze-fill scenario.");
}
