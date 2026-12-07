import { z } from "zod";

export const ExprTypeSchema = z.enum([
  "const_1",
  "linear_n",
  "square_n",
  "cube_n",
  "fourth_n",
  "pow_1_5_n",
  "pow_1_8_n",
  "pow_2_n",
  "pow_3_n",
  "pow_4_n",
  "pow_5_n",
  "factorial_n",
  "fibonacci_n",
  "double_factorial_n",
  "triangular_n",
  "n_log2_n",
  "pow_n_2",
]);

export type ExprType = z.infer<typeof ExprTypeSchema>;

export const MatchupSideSchema = z.object({
  label: z.string().min(1),
  subtitle: z.string().min(1),
  formulaHtml: z.string().min(1),
  formulaText: z.string().min(1),
  ballsExpr: ExprTypeSchema,
  powerExpr: ExprTypeSchema,
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  glowHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  accentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export type MatchupSide = z.infer<typeof MatchupSideSchema>;

export const PlatformCaptionSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  hashtags: z.array(z.string().min(1)),
  tags: z.array(z.string().min(1)).optional(),
  altText: z.string().min(1).optional(),
  pinnedComment: z.string().min(1).optional(),
  recommendedPostUtc: z.string().min(1).optional(),
});

export type PlatformCaption = z.infer<typeof PlatformCaptionSchema>;

export const MusicalScaleSchema = z.enum(["pentatonic", "major", "lydian"]);
export type MusicalScale = z.infer<typeof MusicalScaleSchema>;

export const PalettePresetSchema = z.object({
  id: z.string().min(1),
  bgTop: z.string(),
  bgBottom: z.string(),
  leftColor: z.string(),
  leftGlow: z.string(),
  leftAccent: z.string(),
  rightColor: z.string(),
  rightGlow: z.string(),
  rightAccent: z.string(),
});

export type PalettePreset = z.infer<typeof PalettePresetSchema>;

export const MathRaceJobSchema = z.object({
  jobId: z.string().min(1),
  createdAt: z.string().min(1),
  template: z.literal("math-race-3d"),
  matchupId: z.string().min(1),
  channelName: z.string().min(1).optional(),
  seriesTag: z.string().min(1),
  handle: z.string().min(1),
  youtubeUrl: z.string().url().optional(),
  watermarkText: z.string().min(1).optional(),
  title: z.string().min(1),
  hook: z.string().min(1),
  left: MatchupSideSchema,
  right: MatchupSideSchema,
  plateHPs: z.array(z.number().positive()).length(9),
  palette: PalettePresetSchema,
  musicalScale: MusicalScaleSchema,
  targetFps: z.number().int().min(24).max(60),
  width: z.number().int().min(360).max(2160),
  height: z.number().int().min(640).max(3840),
  captions: z.object({
    youtube: PlatformCaptionSchema,
    tiktok: PlatformCaptionSchema,
    instagram: PlatformCaptionSchema,
    facebook: PlatformCaptionSchema,
    pinterest: PlatformCaptionSchema,
  }),
});

export type MathRaceJob = z.infer<typeof MathRaceJobSchema>;

export interface HistoryRecord {
  usedMatchupIds: string[];
  jobs: Array<{
    jobId: string;
    matchupId: string;
    signature?: string;
    createdAt: string;
    winner?: "left" | "right";
    durationSec?: number;
    publishedPlatforms?: string[];
    youtubeUrl?: string;
  }>;
}
