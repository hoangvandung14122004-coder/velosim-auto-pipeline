import fs from "node:fs";
import path from "node:path";
import {
  CustomRemixSpecSchema,
  type CustomRemixSpec,
  type MusicalScale,
  type TemplateId,
} from "./schemas.js";

export interface V2LibraryEntry {
  id: string;
  addedAt: string;
  sourceUrl?: string;
  template: TemplateId;
  spec: CustomRemixSpec;
}

export interface V2LibraryFile {
  entries: V2LibraryEntry[];
}

const V2_LIBRARY_REL = path.join("data", "v2_library.json");

const AUTO_PALETTE_IDS = [
  "ice-vs-ember",
  "cyber-mint-vs-magenta",
  "azure-vs-gold",
  "violet-vs-lime",
];

const AUTO_SCALES: MusicalScale[] = ["pentatonic", "major", "lydian"];

const AUTO_BALL_PALETTES = [
  ["#38bdf8", "#fb7185", "#fbbf24", "#f8fafc", "#fb923c", "#60a5fa"],
  ["#22d3ee", "#a3e635", "#f43f5e", "#e879f9", "#facc15", "#38bdf8"],
  ["#fb923c", "#fbbf24", "#f87171", "#fde047", "#f472b6", "#c084fc"],
  ["#2dd4bf", "#38bdf8", "#818cf8", "#a3e635", "#67e8f9", "#c4b5fd"],
];

const AUTO_CHAMBER_THEMES = [
  {
    bgTop: "#071022",
    bgBottom: "#102446",
    claw: "#38bdf8",
    bumper: "#ef4444",
    accent: "#38bdf8",
  },
  {
    bgTop: "#0a0f1d",
    bgBottom: "#1c1638",
    claw: "#2dd4bf",
    bumper: "#f59e0b",
    accent: "#2dd4bf",
  },
  {
    bgTop: "#130b1c",
    bgBottom: "#251236",
    claw: "#f472b6",
    bumper: "#22d3ee",
    accent: "#f472b6",
  },
  {
    bgTop: "#061518",
    bgBottom: "#0c2b30",
    claw: "#a3e635",
    bumper: "#fb7185",
    accent: "#a3e635",
  },
];

export function loadV2Library(rootDir: string): V2LibraryFile {
  const libPath = path.join(rootDir, V2_LIBRARY_REL);
  if (!fs.existsSync(libPath)) {
    return { entries: [] };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(libPath, "utf8")) as Partial<V2LibraryFile>;
    return {
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
    };
  } catch {
    return { entries: [] };
  }
}

export function saveV2Library(rootDir: string, library: V2LibraryFile): void {
  const libPath = path.join(rootDir, V2_LIBRARY_REL);
  fs.mkdirSync(path.dirname(libPath), { recursive: true });
  fs.writeFileSync(libPath, JSON.stringify(library, null, 2) + "\n", "utf8");
}

export function registerV2Blueprint(
  rootDir: string,
  remix: CustomRemixSpec
): V2LibraryEntry {
  const parsed = CustomRemixSpecSchema.parse(remix);
  const lib = loadV2Library(rootDir);
  const now = new Date().toISOString();
  const entry: V2LibraryEntry = {
    id: parsed.id,
    addedAt: now,
    ...(parsed.sourceUrl ? { sourceUrl: parsed.sourceUrl } : {}),
    template: parsed.template,
    spec: parsed,
  };

  const existingIdx = lib.entries.findIndex((e) => e.id === parsed.id);
  if (existingIdx >= 0) {
    entry.addedAt = lib.entries[existingIdx].addedAt;
    lib.entries[existingIdx] = entry;
  } else {
    lib.entries.push(entry);
  }

  saveV2Library(rootDir, lib);
  return entry;
}

export function buildV2AutoScenarioId(blueprintId: string, variantIndex: number): string {
  return `v2auto-${blueprintId}-${variantIndex}`;
}

export function parseV2AutoScenarioId(
  matchupId: string
): { blueprintId: string; variantIndex: number } | null {
  const match = /^v2auto-(.+)-(\d+)$/.exec(matchupId);
  if (!match) return null;
  const variantIndex = Number(match[2]);
  if (!Number.isInteger(variantIndex) || variantIndex < 1) return null;
  return { blueprintId: match[1], variantIndex };
}

export function resolveV2AutoRemix(
  rootDir: string,
  matchupId: string
): CustomRemixSpec | null {
  const parsed = parseV2AutoScenarioId(matchupId);
  if (!parsed) return null;

  const lib = loadV2Library(rootDir);
  const entry = lib.entries.find((e) => e.id === parsed.blueprintId);
  if (!entry) return null;

  const idx = parsed.variantIndex;
  const base = entry.spec;
  const paletteId = AUTO_PALETTE_IDS[idx % AUTO_PALETTE_IDS.length];
  const musicalScale = AUTO_SCALES[idx % AUTO_SCALES.length];

  const varied: CustomRemixSpec = {
    ...base,
    id: matchupId,
    title: `${base.title} #${idx + 1}`,
    paletteId,
    musicalScale,
    transformationNotes: [
      ...(base.transformationNotes ?? []),
      `Auto-promoted /v variation #${idx} from blueprint ${base.id}`,
    ],
  };

  if (base.template === "physics-pop" && base.physicsPopConfig) {
    const theme = AUTO_CHAMBER_THEMES[idx % AUTO_CHAMBER_THEMES.length];
    const ballPalette = AUTO_BALL_PALETTES[idx % AUTO_BALL_PALETTES.length];
    const grabChoices = [10, 12, 14] as const;
    const totalGrabs =
      base.physicsPopConfig.variant === "claw-grabber"
        ? grabChoices[idx % grabChoices.length]
        : base.physicsPopConfig.totalGrabs;
    const blockChoices = [72, 84, 96] as const;
    const shapeChoices = ["hex", "diamond", "square"] as const;
    const isDoublePendulum = base.physicsPopConfig.variant === "double-pendulum";
    const totalBlocks = isDoublePendulum
      ? blockChoices[idx % blockChoices.length]
      : base.physicsPopConfig.totalBlocks;
    const blockShape = isDoublePendulum
      ? shapeChoices[idx % shapeChoices.length]
      : base.physicsPopConfig.blockShape;

    varied.hook =
      base.physicsPopConfig.variant === "claw-grabber"
        ? `How far can ${totalGrabs} claw grabs go?`
        : isDoublePendulum
          ? `Can this double pendulum shatter all ${totalBlocks} ${blockShape} prisms?`
          : `${base.hook} (Var #${idx + 1})`;

    varied.physicsPopConfig = {
      ...base.physicsPopConfig,
      multiplyFactor: idx % 2 === 0 ? 2 : 3,
      ballPalette,
      accentHex: theme.accent,
      ...(totalGrabs !== undefined ? { totalGrabs } : {}),
      ...(totalBlocks !== undefined ? { totalBlocks } : {}),
      ...(blockShape !== undefined ? { blockShape } : {}),
      ...(base.physicsPopConfig.variant === "claw-grabber"
        ? {
            chamberBgTopHex: theme.bgTop,
            chamberBgBottomHex: theme.bgBottom,
            clawColorHex: theme.claw,
            bumperColorHex: theme.bumper,
          }
        : {}),
      ...(isDoublePendulum
        ? {
            chamberBgTopHex: theme.bgTop,
            chamberBgBottomHex: theme.bgBottom,
            pileColorHex: theme.claw,
            pileShadowHex: theme.bgBottom,
          }
        : {}),
    };
  } else if (base.template === "maze-fill" && base.mazeFillConfig) {
    const theme = AUTO_CHAMBER_THEMES[idx % AUTO_CHAMBER_THEMES.length];
    varied.mazeFillConfig = {
      ...base.mazeFillConfig,
      mazeSeed: base.mazeFillConfig.mazeSeed + idx * 137,
      waterColorHex: theme.claw,
      waterGlowHex: theme.accent,
      bgColorHex: theme.bgTop,
    };
  } else if (base.template === "wrecking-reveal-3d" && base.wreckingRevealConfig) {
    const theme = AUTO_CHAMBER_THEMES[idx % AUTO_CHAMBER_THEMES.length];
    varied.wreckingRevealConfig = {
      ...base.wreckingRevealConfig,
      totalSwings: 6 + (idx % 4),
      wallAccentHex: theme.accent,
      ballColorHex: theme.claw,
    };
  } else if (base.template === "scale-zoom" && base.scaleZoomConfig) {
    const theme = AUTO_CHAMBER_THEMES[idx % AUTO_CHAMBER_THEMES.length];
    const milestones = [
      { id: "sun", label: "Sun" },
      { id: "saturn", label: "Saturn" },
      { id: "pluto", label: "Pluto" },
      { id: "milky-way", label: "the Milky Way" },
    ];
    const ms = milestones[idx % milestones.length];
    const thickChoices = [0.08, 0.09, 0.1, 0.12];
    const thickness = thickChoices[idx % thickChoices.length];
    varied.hook = `How many folds to reach ${ms.label}?`;
    varied.scaleZoomConfig = {
      ...base.scaleZoomConfig,
      baseThicknessMm: thickness,
      baseUnitLabel: `${thickness} mm sheet`,
      targetSteps: 103 + (idx % 4),
      hookMilestoneId: ms.id,
      bgTopHex: theme.bgTop,
      bgBottomHex: theme.bgBottom,
      columnGlowHex: theme.claw,
      readoutHex: theme.bumper,
      accentHex: theme.accent,
    };
  } else if (base.template === "kinetic-helix-3d" && base.kineticHelixConfig) {
    const theme = AUTO_CHAMBER_THEMES[idx % AUTO_CHAMBER_THEMES.length];
    const sides = [5, 6, 7, 8][idx % 4];
    const flutes = [3, 5, 6, 7][(idx + 1) % 4];
    const slices = [10, 12, 14, 16][(idx + 2) % 4];
    varied.hook = `Watch ${slices} ${sides}-sided helix slices and a ${flutes}-flute core lock flush!`;
    varied.kineticHelixConfig = {
      ...base.kineticHelixConfig,
      prismSides: sides,
      fluteCount: flutes,
      sliceCount: slices,
      helixTwistTurns: 0.65 + (idx % 4) * 0.12,
      bandPrimaryHex: theme.bgBottom,
      bandSecondaryHex: theme.bumper,
      augerColorHex: theme.claw,
      bgTopHex: theme.bgTop,
      bgBottomHex: theme.bgBottom,
      accentHex: theme.accent,
    };
  } else if (base.template === "pendulum-wave-3d" && base.pendulumWaveConfig) {
    const theme = AUTO_CHAMBER_THEMES[idx % AUTO_CHAMBER_THEMES.length];
    const countChoices = [8, 9, 10, 11];
    const cycleChoices = [12, 13, 14, 15];
    const shapeChoices = ["octahedron", "icosahedron", "sphere"] as const;
    const styleChoices = ["rocker-wedge", "glow-bar"] as const;
    const pendulumCount = countChoices[idx % countChoices.length];
    const baseCycles = cycleChoices[(idx + 1) % cycleChoices.length];
    const bobShape = shapeChoices[idx % shapeChoices.length];
    const switchStyle = styleChoices[idx % styleChoices.length];
    varied.hook = `Wait for all ${pendulumCount} ${bobShape} switches to snap back in sync!`;
    varied.pendulumWaveConfig = {
      ...base.pendulumWaveConfig,
      pendulumCount,
      baseCycles,
      cycleDurationSec: 46 + (idx % 4) * 2,
      bobShape,
      switchStyle,
      bobColorHex: theme.claw,
      housingColorHex: theme.bgTop,
      lightOnHex: theme.accent,
      lightAltHex: theme.bumper,
      bgTopHex: theme.bgTop,
      bgBottomHex: theme.bgBottom,
      accentHex: theme.accent,
    };
  }

  return CustomRemixSpecSchema.parse(varied);
}

export function pickUnusedV2AutoScenario(
  rootDir: string,
  template: TemplateId,
  usedIds: Set<string>,
  cycleIndex: number
): { scenarioId: string; entry: V2LibraryEntry; variantIndex: number } | null {
  const lib = loadV2Library(rootDir);
  const matching = lib.entries.filter((e) => e.template === template);
  if (matching.length === 0) return null;

  // Balance variations across registered blueprints for this template
  const ranked = matching
    .map((entry, pos) => {
      let nextVar = 1;
      while (usedIds.has(buildV2AutoScenarioId(entry.id, nextVar))) {
        nextVar += 1;
      }
      return {
        entry,
        nextVar,
        tieBreak: (pos + cycleIndex) % matching.length,
      };
    })
    .sort((a, b) => a.nextVar - b.nextVar || a.tieBreak - b.tieBreak);

  const chosen = ranked[0];
  return {
    scenarioId: buildV2AutoScenarioId(chosen.entry.id, chosen.nextVar),
    entry: chosen.entry,
    variantIndex: chosen.nextVar,
  };
}
