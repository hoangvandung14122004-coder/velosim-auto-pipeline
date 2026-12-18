import type { PendulumWaveConfig } from "./schemas.js";

export interface PendulumWaveScenarioTemplate {
  id: string;
  title: string;
  hook: string;
  config: PendulumWaveConfig;
}

export const PENDULUM_WAVE_SCENARIOS: PendulumWaveScenarioTemplate[] = [
  {
    id: "pendulum-sapphire-octa-9",
    title: "9 Crystal Pendulums Flipping Light Switches (3D ASMR)",
    hook: "Wait for the 24s phase split and final 9-switch resync!",
    config: {
      pendulumCount: 9,
      baseCycles: 13,
      cycleDurationSec: 48,
      bobShape: "octahedron",
      switchStyle: "rocker-wedge",
      bobColorHex: "#38bdf8",
      housingColorHex: "#0b1120",
      lightOnHex: "#22d3ee",
      lightAltHex: "#f472b6",
      bgTopHex: "#061024",
      bgBottomHex: "#101a38",
      accentHex: "#38bdf8",
    },
  },
  {
    id: "pendulum-emerald-icosa-10",
    title: "10 Prism Pendulums & Neon Switch Matrix (3D ASMR)",
    hook: "Can all 10 light switches snap back into perfect sync?",
    config: {
      pendulumCount: 10,
      baseCycles: 15,
      cycleDurationSec: 50,
      bobShape: "icosahedron",
      switchStyle: "glow-bar",
      bobColorHex: "#2dd4bf",
      housingColorHex: "#091716",
      lightOnHex: "#a3e635",
      lightAltHex: "#38bdf8",
      bgTopHex: "#061618",
      bgBottomHex: "#0f2930",
      accentHex: "#2dd4bf",
    },
  },
  {
    id: "pendulum-crimson-sphere-8",
    title: "8 Ruby Pendulums Toggling Studio Switches (3D ASMR)",
    hook: "Watch 8 switches ripple from chaos back to one line!",
    config: {
      pendulumCount: 8,
      baseCycles: 12,
      cycleDurationSec: 46,
      bobShape: "sphere",
      switchStyle: "rocker-wedge",
      bobColorHex: "#fb7185",
      housingColorHex: "#160b14",
      lightOnHex: "#f43f5e",
      lightAltHex: "#fbbf24",
      bgTopHex: "#170916",
      bgBottomHex: "#2a1226",
      accentHex: "#fb7185",
    },
  },
];

export function generateProceduralPendulumWaveScenario(
  usedIds: Set<string>,
  seedIndex: number
): PendulumWaveScenarioTemplate {
  const palettes = [
    {
      bob: "#38bdf8",
      housing: "#0b1120",
      lightOn: "#22d3ee",
      lightAlt: "#f472b6",
      bgTop: "#061024",
      bgBot: "#101a38",
      accent: "#38bdf8",
    },
    {
      bob: "#2dd4bf",
      housing: "#091716",
      lightOn: "#a3e635",
      lightAlt: "#38bdf8",
      bgTop: "#061618",
      bgBot: "#0f2930",
      accent: "#2dd4bf",
    },
    {
      bob: "#fb7185",
      housing: "#160b14",
      lightOn: "#f43f5e",
      lightAlt: "#fbbf24",
      bgTop: "#170916",
      bgBot: "#2a1226",
      accent: "#fb7185",
    },
    {
      bob: "#a78bfa",
      housing: "#110a1f",
      lightOn: "#c084fc",
      lightAlt: "#22d3ee",
      bgTop: "#0d081a",
      bgBot: "#1e1238",
      accent: "#a78bfa",
    },
  ];
  const countChoices = [8, 9, 10, 11];
  const cycleChoices = [12, 13, 14, 15];
  const durChoices = [46, 48, 50, 52];
  const shapeChoices = ["octahedron", "icosahedron", "sphere"] as const;
  const styleChoices = ["rocker-wedge", "glow-bar"] as const;

  for (let offset = 0; offset < 200; offset++) {
    const idx = seedIndex + offset;
    const id = `proc-pendulum-${idx}`;
    if (usedIds.has(id)) continue;

    const pal = palettes[idx % palettes.length];
    const pendulumCount = countChoices[idx % countChoices.length];
    const baseCycles = cycleChoices[(idx + 1) % cycleChoices.length];
    const cycleDurationSec = durChoices[(idx + 2) % durChoices.length];
    const bobShape = shapeChoices[idx % shapeChoices.length];
    const switchStyle = styleChoices[idx % styleChoices.length];

    return {
      id,
      title: `${pendulumCount} Pendulums Flipping Light Switches #${idx + 1}`,
      hook: `Wait for all ${pendulumCount} switches to resync in a single line!`,
      config: {
        pendulumCount,
        baseCycles,
        cycleDurationSec,
        bobShape,
        switchStyle,
        bobColorHex: pal.bob,
        housingColorHex: pal.housing,
        lightOnHex: pal.lightOn,
        lightAltHex: pal.lightAlt,
        bgTopHex: pal.bgTop,
        bgBottomHex: pal.bgBot,
        accentHex: pal.accent,
      },
    };
  }

  throw new Error("Unable to generate an unused procedural pendulum-wave-3d scenario.");
}
