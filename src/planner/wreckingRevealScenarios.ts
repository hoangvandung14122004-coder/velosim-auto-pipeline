import type { WreckingRevealConfig } from "./schemas.js";

export interface WreckingRevealScenarioTemplate {
  id: string;
  title: string;
  hook: string;
  config: WreckingRevealConfig;
}

const BASE_ARTWORKS: Array<{
  artworkId: string;
  revealName: string;
  categoryHint: string;
  wallColorHex: string;
  wallAccentHex: string;
  ballColorHex: string;
  swings: number;
}> = [
  { artworkId: "lighthouse-coast", revealName: "A Lighthouse", categoryHint: "coastal landmark", wallColorHex: "#9e9078", wallAccentHex: "#7c705b", ballColorHex: "#1e293b", swings: 7 },
  { artworkId: "space-rocket", revealName: "A Rocket Ship", categoryHint: "space craft", wallColorHex: "#8d867a", wallAccentHex: "#6e685e", ballColorHex: "#18181b", swings: 7 },
  { artworkId: "saturn-rings", revealName: "Saturn", categoryHint: "planet", wallColorHex: "#8a8172", wallAccentHex: "#696154", ballColorHex: "#27272a", swings: 7 },
  { artworkId: "mount-fuji", revealName: "Mount Fuji", categoryHint: "famous mountain", wallColorHex: "#9b8c79", wallAccentHex: "#776b5b", ballColorHex: "#1f2937", swings: 7 },
  { artworkId: "golden-crown", revealName: "A Golden Crown", categoryHint: "royal item", wallColorHex: "#938571", wallAccentHex: "#706556", ballColorHex: "#18181b", swings: 7 },
  { artworkId: "hot-air-balloon", revealName: "A Hot Air Balloon", categoryHint: "flying object", wallColorHex: "#a19178", wallAccentHex: "#7c6f5b", ballColorHex: "#1e293b", swings: 7 },
  { artworkId: "sailboat-sunset", revealName: "A Sailboat", categoryHint: "ocean scene", wallColorHex: "#978a76", wallAccentHex: "#756a5a", ballColorHex: "#18181b", swings: 8 },
  { artworkId: "erupting-volcano", revealName: "An Erupting Volcano", categoryHint: "natural wonder", wallColorHex: "#877c6e", wallAccentHex: "#685f54", ballColorHex: "#27272a", swings: 7 },
  { artworkId: "sakura-bonsai", revealName: "A Cherry Blossom Tree", categoryHint: "spring tree", wallColorHex: "#a39481", wallAccentHex: "#7d7161", ballColorHex: "#1f2937", swings: 7 },
  { artworkId: "retro-robot", revealName: "A Retro Robot", categoryHint: "sci-fi character", wallColorHex: "#8e887d", wallAccentHex: "#6c675e", ballColorHex: "#18181b", swings: 7 },
  { artworkId: "blue-diamond", revealName: "A Blue Diamond", categoryHint: "gemstone", wallColorHex: "#948977", wallAccentHex: "#73695a", ballColorHex: "#1e293b", swings: 7 },
  { artworkId: "crescent-moon", revealName: "The Crescent Moon", categoryHint: "night sky", wallColorHex: "#8f8575", wallAccentHex: "#6e6659", ballColorHex: "#18181b", swings: 7 },
  { artworkId: "sword-in-stone", revealName: "Excalibur Sword", categoryHint: "medieval legend", wallColorHex: "#968a78", wallAccentHex: "#726859", ballColorHex: "#27272a", swings: 8 },
  { artworkId: "tropical-island", revealName: "A Tropical Island", categoryHint: "vacation spot", wallColorHex: "#9e9078", wallAccentHex: "#7c705b", ballColorHex: "#18181b", swings: 7 },
  { artworkId: "forest-mushroom", revealName: "A Red Mushroom", categoryHint: "forest find", wallColorHex: "#968975", wallAccentHex: "#736858", ballColorHex: "#1f2937", swings: 7 },
  { artworkId: "cozy-campfire", revealName: "A Campfire", categoryHint: "outdoor night", wallColorHex: "#8b7f6e", wallAccentHex: "#6a6053", ballColorHex: "#18181b", swings: 7 },
  { artworkId: "treasure-chest", revealName: "A Treasure Chest", categoryHint: "pirate loot", wallColorHex: "#9a8b74", wallAccentHex: "#766a58", ballColorHex: "#1e293b", swings: 7 },
  { artworkId: "golden-hourglass", revealName: "An Hourglass", categoryHint: "timepiece", wallColorHex: "#978a76", wallAccentHex: "#746a5a", ballColorHex: "#18181b", swings: 7 },
  { artworkId: "torii-gate", revealName: "A Torii Gate", categoryHint: "Japanese gate", wallColorHex: "#9d8e7a", wallAccentHex: "#7a6d5e", ballColorHex: "#1f2937", swings: 7 },
  { artworkId: "ufo-beam", revealName: "A Flying Saucer", categoryHint: "mystery craft", wallColorHex: "#8c8478", wallAccentHex: "#6b655c", ballColorHex: "#18181b", swings: 7 },
  { artworkId: "desert-cactus", revealName: "A Desert Cactus", categoryHint: "desert plant", wallColorHex: "#9f9076", wallAccentHex: "#7d715c", ballColorHex: "#27272a", swings: 7 },
  { artworkId: "arctic-penguin", revealName: "An Emperor Penguin", categoryHint: "arctic animal", wallColorHex: "#988d7c", wallAccentHex: "#766c5f", ballColorHex: "#18181b", swings: 7 },
  { artworkId: "watermelon-slice", revealName: "A Watermelon", categoryHint: "summer fruit", wallColorHex: "#9b8c78", wallAccentHex: "#786b5c", ballColorHex: "#1e293b", swings: 7 },
  { artworkId: "great-pyramids", revealName: "The Pyramids", categoryHint: "ancient wonder", wallColorHex: "#9c8d74", wallAccentHex: "#796c58", ballColorHex: "#18181b", swings: 8 },
];

export const WRECKING_REVEAL_SCENARIOS: WreckingRevealScenarioTemplate[] =
  BASE_ARTWORKS.map((art) => ({
    id: `reveal-${art.artworkId}`,
    title: "Guess The Picture",
    hook: "There's a picture behind this wall — how many swings till you guess it?",
    config: {
      artworkId: art.artworkId,
      revealName: art.revealName,
      categoryHint: art.categoryHint,
      gridCols: 32,
      gridRows: 40,
      totalSwings: art.swings,
      wallColorHex: art.wallColorHex,
      wallAccentHex: art.wallAccentHex,
      ballColorHex: art.ballColorHex,
    },
  }));

export function generateProceduralWreckingRevealScenario(
  usedIds: Set<string>,
  seedIndex: number
): WreckingRevealScenarioTemplate {
  const wallThemes = [
    { wallColorHex: "#a88f79", wallAccentHex: "#826c59", ballColorHex: "#27272a" },
    { wallColorHex: "#8f96a3", wallAccentHex: "#68707d", ballColorHex: "#18181b" },
    { wallColorHex: "#a18a82", wallAccentHex: "#7c6760", ballColorHex: "#1e293b" },
  ];

  for (let offset = 0; offset < 200; offset++) {
    const idx = seedIndex + offset;
    const base = BASE_ARTWORKS[idx % BASE_ARTWORKS.length];
    const theme = wallThemes[idx % wallThemes.length];
    const swings = 6 + (idx % 3);
    const id = `proc-reveal-${base.artworkId}-${idx}`;
    if (usedIds.has(id)) continue;

    return {
      id,
      title: "Guess The Picture",
      hook: "There's a picture behind this wall — how many swings till you guess it?",
      config: {
        artworkId: base.artworkId,
        revealName: base.revealName,
        categoryHint: base.categoryHint,
        gridCols: 32,
        gridRows: 40,
        totalSwings: swings,
        wallColorHex: theme.wallColorHex,
        wallAccentHex: theme.wallAccentHex,
        ballColorHex: theme.ballColorHex,
      },
    };
  }

  throw new Error("Unable to generate an unused procedural wrecking-reveal scenario.");
}
