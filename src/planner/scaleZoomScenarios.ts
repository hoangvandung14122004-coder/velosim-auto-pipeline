import type { ScaleZoomConfig } from "./schemas.js";

export interface ScaleZoomScenarioTemplate {
  id: string;
  title: string;
  hook: string;
  config: ScaleZoomConfig;
}

export const SCALE_ZOOM_SCENARIOS: ScaleZoomScenarioTemplate[] = [
  {
    id: "scale-fold-saturn-obsidian",
    title: "How Many Folds to Saturn?",
    hook: "How many folds to reach Saturn?",
    config: {
      mode: "foil-fold",
      baseUnitLabel: "0.08 mm foil sheet",
      baseThicknessMm: 0.08,
      multiplier: 2,
      targetSteps: 104,
      hookMilestoneId: "saturn",
      bgTopHex: "#050d14",
      bgBottomHex: "#0c2233",
      columnCoreHex: "#e0f7ff",
      columnGlowHex: "#38bdf8",
      readoutHex: "#fbbf24",
      accentHex: "#38bdf8",
    },
  },
  {
    id: "scale-fold-sun-emerald",
    title: "Folds to the Sun",
    hook: "How many folds to reach the Sun?",
    config: {
      mode: "paper-fold",
      baseUnitLabel: "0.1 mm sheet",
      baseThicknessMm: 0.1,
      multiplier: 2,
      targetSteps: 103,
      hookMilestoneId: "sun",
      bgTopHex: "#061214",
      bgBottomHex: "#0f2c2f",
      columnCoreHex: "#fef9c3",
      columnGlowHex: "#2dd4bf",
      readoutHex: "#5eead4",
      accentHex: "#2dd4bf",
    },
  },
  {
    id: "scale-fold-milkyway-crimson",
    title: "Folds Across the Milky Way",
    hook: "How many folds to cross the Milky Way?",
    config: {
      mode: "card-stack",
      baseUnitLabel: "0.12 mm card",
      baseThicknessMm: 0.12,
      multiplier: 2,
      targetSteps: 105,
      hookMilestoneId: "milky-way",
      bgTopHex: "#120816",
      bgBottomHex: "#261030",
      columnCoreHex: "#fce7f3",
      columnGlowHex: "#f472b6",
      readoutHex: "#fb7185",
      accentHex: "#f472b6",
    },
  },
  {
    id: "scale-fold-pluto-gold",
    title: "How Many Folds to Pluto?",
    hook: "How many folds to reach Pluto?",
    config: {
      mode: "paper-fold",
      baseUnitLabel: "0.1 mm sheet",
      baseThicknessMm: 0.1,
      multiplier: 2,
      targetSteps: 103,
      hookMilestoneId: "pluto",
      bgTopHex: "#090d1c",
      bgBottomHex: "#172042",
      columnCoreHex: "#fef3c7",
      columnGlowHex: "#f59e0b",
      readoutHex: "#fcd34d",
      accentHex: "#f59e0b",
    },
  },
  {
    id: "scale-fold-moon-cobalt",
    title: "42 Folds to the Moon",
    hook: "How many folds to reach the Moon?",
    config: {
      mode: "foil-fold",
      baseUnitLabel: "0.09 mm foil sheet",
      baseThicknessMm: 0.09,
      multiplier: 2,
      targetSteps: 104,
      hookMilestoneId: "moon",
      bgTopHex: "#060b19",
      bgBottomHex: "#122044",
      columnCoreHex: "#e0f2fe",
      columnGlowHex: "#60a5fa",
      readoutHex: "#67e8f9",
      accentHex: "#60a5fa",
    },
  },
  {
    id: "scale-fold-universe-prism",
    title: "103 Folds: Universe Scale",
    hook: "Can 103 paper folds beat the universe?",
    config: {
      mode: "paper-fold",
      baseUnitLabel: "0.1 mm sheet",
      baseThicknessMm: 0.1,
      multiplier: 2,
      targetSteps: 103,
      hookMilestoneId: "universe",
      bgTopHex: "#0a071a",
      bgBottomHex: "#19133d",
      columnCoreHex: "#f3e8ff",
      columnGlowHex: "#a78bfa",
      readoutHex: "#5eead4",
      accentHex: "#a78bfa",
    },
  },
];

export function generateProceduralScaleZoomScenario(
  usedIds: Set<string>,
  seedIndex: number
): ScaleZoomScenarioTemplate {
  const milestones = [
    { id: "moon", label: "Moon" },
    { id: "sun", label: "Sun" },
    { id: "saturn", label: "Saturn" },
    { id: "pluto", label: "Pluto" },
    { id: "milky-way", label: "the Milky Way" },
  ];
  const themes = [
    { bgTop: "#050d14", bgBottom: "#0c2233", core: "#e0f7ff", glow: "#38bdf8", readout: "#fbbf24" },
    { bgTop: "#061214", bgBottom: "#0f2c2f", core: "#fef9c3", glow: "#2dd4bf", readout: "#5eead4" },
    { bgTop: "#120816", bgBottom: "#261030", core: "#fce7f3", glow: "#f472b6", readout: "#fb7185" },
    { bgTop: "#090d1c", bgBottom: "#172042", core: "#fef3c7", glow: "#f59e0b", readout: "#fcd34d" },
  ];

  for (let offset = 0; offset < 200; offset++) {
    const idx = seedIndex + offset;
    const ms = milestones[idx % milestones.length];
    const theme = themes[idx % themes.length];
    const id = `proc-scale-${ms.id}-${idx}`;
    if (usedIds.has(id)) continue;

    const baseThickness = [0.08, 0.09, 0.1, 0.12][idx % 4];
    return {
      id,
      title: `Exponential Scale #${idx + 1}`,
      hook: `How many folds to reach ${ms.label}?`,
      config: {
        mode: idx % 2 === 0 ? "foil-fold" : "paper-fold",
        baseUnitLabel: `${baseThickness} mm sheet`,
        baseThicknessMm: baseThickness,
        multiplier: 2,
        targetSteps: 103 + (idx % 3),
        hookMilestoneId: ms.id,
        bgTopHex: theme.bgTop,
        bgBottomHex: theme.bgBottom,
        columnCoreHex: theme.core,
        columnGlowHex: theme.glow,
        readoutHex: theme.readout,
        accentHex: theme.glow,
      },
    };
  }

  throw new Error("Unable to generate an unused procedural scale-zoom scenario.");
}
