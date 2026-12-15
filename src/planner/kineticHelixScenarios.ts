import type { KineticHelixConfig } from "./schemas.js";

export interface KineticHelixScenarioTemplate {
  id: string;
  title: string;
  hook: string;
  config: KineticHelixConfig;
}

export const KINETIC_HELIX_SCENARIOS: KineticHelixScenarioTemplate[] = [
  {
    id: "helix-obsidian-gold-hex",
    title: "Hexagonal Helix Precision Lock (3D ASMR)",
    hook: "Watch 12 obsidian-gold helix slices lock completely flush!",
    config: {
      prismSides: 6,
      sliceCount: 12,
      fluteCount: 5,
      helixTwistTurns: 0.75,
      engravedLines: ["locked in.", "every piece", "aligns", "in place."],
      bandPrimaryHex: "#1e293b",
      bandSecondaryHex: "#d4a359",
      augerColorHex: "#38bdf8",
      bgTopHex: "#0d1526",
      bgBottomHex: "#1f1529",
      accentHex: "#fbbf24",
    },
  },
  {
    id: "helix-cobalt-copper-oct",
    title: "Octagonal Copper Auger Lock (3D ASMR)",
    hook: "Wait until this 6-flute copper screw threads straight in!",
    config: {
      prismSides: 8,
      sliceCount: 14,
      fluteCount: 6,
      helixTwistTurns: 0.85,
      engravedLines: ["twist by", "twist,", "nothing", "left loose."],
      bandPrimaryHex: "#1e3a5f",
      bandSecondaryHex: "#e07a5f",
      augerColorHex: "#f4a261",
      bgTopHex: "#091322",
      bgBottomHex: "#1b1429",
      accentHex: "#38bdf8",
    },
  },
  {
    id: "helix-emerald-titanium-hept",
    title: "7-Sided Titanium Helix Fit (3D ASMR)",
    hook: "Can 10 twisted titanium slices seal before the final turn?",
    config: {
      prismSides: 7,
      sliceCount: 10,
      fluteCount: 3,
      helixTwistTurns: 0.65,
      engravedLines: ["precision", "built", "slice by", "slice."],
      bandPrimaryHex: "#0f2e2b",
      bandSecondaryHex: "#cbd5e1",
      augerColorHex: "#2dd4bf",
      bgTopHex: "#071618",
      bgBottomHex: "#13242f",
      accentHex: "#34d399",
    },
  },
];

export function generateProceduralKineticHelixScenario(
  usedIds: Set<string>,
  seedIndex: number
): KineticHelixScenarioTemplate {
  const palettes = [
    {
      p1: "#1e293b",
      p2: "#d4a359",
      auger: "#38bdf8",
      bgTop: "#0d1526",
      bgBot: "#1f1529",
      accent: "#fbbf24",
    },
    {
      p1: "#271738",
      p2: "#f472b6",
      auger: "#a78bfa",
      bgTop: "#110a1c",
      bgBot: "#24112b",
      accent: "#e879f9",
    },
    {
      p1: "#0f2e2b",
      p2: "#38bdf8",
      auger: "#2dd4bf",
      bgTop: "#061518",
      bgBot: "#0f2536",
      accent: "#2dd4bf",
    },
  ];
  const sideChoices = [5, 6, 7, 8];
  const fluteChoices = [3, 5, 6, 7];
  const sliceChoices = [10, 12, 14, 16];

  for (let offset = 0; offset < 200; offset++) {
    const idx = seedIndex + offset;
    const id = `proc-helix-${idx}`;
    if (usedIds.has(id)) continue;
    const pal = palettes[idx % palettes.length];
    const prismSides = sideChoices[idx % sideChoices.length];
    const fluteCount = fluteChoices[(idx + 1) % fluteChoices.length];
    const sliceCount = sliceChoices[(idx + 2) % sliceChoices.length];

    return {
      id,
      title: `${prismSides}-Sided Helix Lock #${idx + 1}`,
      hook: `Watch ${sliceCount} helical slices and a ${fluteCount}-flute core lock flush!`,
      config: {
        prismSides,
        sliceCount,
        fluteCount,
        helixTwistTurns: 0.65 + (idx % 4) * 0.12,
        engravedLines: ["locked in.", "every piece", "aligns", "in place."],
        bandPrimaryHex: pal.p1,
        bandSecondaryHex: pal.p2,
        augerColorHex: pal.auger,
        bgTopHex: pal.bgTop,
        bgBottomHex: pal.bgBot,
        accentHex: pal.accent,
      },
    };
  }

  throw new Error("Unable to generate an unused procedural kinetic-helix-3d scenario.");
}
