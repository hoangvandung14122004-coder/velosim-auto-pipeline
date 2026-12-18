import { z } from "zod";

export const TemplateIdSchema = z.enum([
  "math-race-3d",
  "physics-pop",
  "wrecking-reveal-3d",
  "maze-fill",
  "scale-zoom",
  "kinetic-helix-3d",
  "pendulum-wave-3d",
]);
export type TemplateId = z.infer<typeof TemplateIdSchema>;

export const ExprTypeSchema = z.enum([
  "const_1",
  "const_999",
  "const_1000",
  "const_6666",
  "const_10000",
  "const_50000",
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
  "pow_n_n",
  "factorial_n",
  "factorial_n_plus_3",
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

export const PhysicsPopConfigSchema = z.object({
  variant: z.enum([
    "planetary-gear",
    "escape-rings",
    "shrinking-polygon",
    "pendulum-mixer",
    "twin-gear-crusher",
    "hydraulic-press",
    "claw-grabber",
    "double-pendulum",
  ]),
  variantLabel: z.string().min(1),
  multiplyFactor: z.number().min(2).max(4),
  maxVisualBalls: z.number().int().min(350).max(1400),
  breakThreshold: z.number().int().min(300).max(1300),
  outerTeeth: z.number().int().min(24).max(80),
  innerTeeth: z.number().int().min(10).max(32),
  ringCount: z.number().int().min(3).max(6),
  polygonSides: z.number().int().min(5).max(8),
  ballPalette: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).min(4),
  metalColorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  accentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  minimalHud: z.boolean().optional(),
  totalGrabs: z.number().int().min(8).max(16).optional(),
  totalBlocks: z.number().int().min(48).max(160).optional(),
  chamberBgTopHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  chamberBgBottomHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  bumperColorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  clawColorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  pendulumColorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  pileColorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  pileShadowHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  blockShape: z.enum(["hex", "diamond", "square"]).optional(),
  hookSubtitle: z.string().min(1).optional(),
});

export type PhysicsPopConfig = z.infer<typeof PhysicsPopConfigSchema>;

export const WreckingRevealConfigSchema = z.object({
  artworkId: z.string().min(1),
  revealName: z.string().min(1),
  categoryHint: z.string().min(1),
  gridCols: z.number().int().min(24).max(44),
  gridRows: z.number().int().min(30).max(54),
  totalSwings: z.number().int().min(6).max(9),
  wallColorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  wallAccentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  ballColorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export type WreckingRevealConfig = z.infer<typeof WreckingRevealConfigSchema>;

export const MazeFillConfigSchema = z.object({
  mode: z.enum(["hourglass-fill", "oval-fill", "abc-cups"]),
  headline: z.string().min(1),
  cols: z.number().int().min(13).max(29),
  rows: z.number().int().min(19).max(39),
  mazeSeed: z.number().int(),
  waterColorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  waterGlowHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  wallColorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  bgColorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export type MazeFillConfig = z.infer<typeof MazeFillConfigSchema>;

export const ScaleZoomConfigSchema = z.object({
  mode: z.enum(["paper-fold", "foil-fold", "card-stack"]),
  baseUnitLabel: z.string().min(1),
  baseThicknessMm: z.number().positive(),
  multiplier: z.number().min(1.5).max(4),
  targetSteps: z.number().int().min(45).max(115),
  hookMilestoneId: z.string().min(1),
  bgTopHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  bgBottomHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  columnCoreHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  columnGlowHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  readoutHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  accentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export type ScaleZoomConfig = z.infer<typeof ScaleZoomConfigSchema>;

export const KineticHelixConfigSchema = z.object({
  prismSides: z.number().int().min(5).max(8),
  sliceCount: z.number().int().min(8).max(18),
  fluteCount: z.number().int().min(3).max(7),
  helixTwistTurns: z.number().min(0.4).max(1.5),
  engravedLines: z.array(z.string().min(1)).min(2).max(4),
  bandPrimaryHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  bandSecondaryHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  augerColorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  bgTopHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  bgBottomHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  accentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export type KineticHelixConfig = z.infer<typeof KineticHelixConfigSchema>;

export const PendulumWaveConfigSchema = z.object({
  pendulumCount: z.number().int().min(7).max(12),
  baseCycles: z.number().int().min(10).max(20),
  cycleDurationSec: z.number().min(42).max(56),
  bobShape: z.enum(["sphere", "octahedron", "icosahedron"]),
  switchStyle: z.enum(["rocker-wedge", "glow-bar"]),
  bobColorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  housingColorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  lightOnHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  lightAltHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  bgTopHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  bgBottomHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  accentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export type PendulumWaveConfig = z.infer<typeof PendulumWaveConfigSchema>;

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

export const MathRaceJobSchema = z
  .object({
    jobId: z.string().min(1),
    createdAt: z.string().min(1),
    template: TemplateIdSchema,
    matchupId: z.string().min(1),
    channelName: z.string().min(1).optional(),
    seriesTag: z.string().min(1),
    handle: z.string().min(1),
    youtubeUrl: z.string().url().optional(),
    watermarkText: z.string().min(1).optional(),
    title: z.string().min(1),
    hook: z.string().min(1),
    left: MatchupSideSchema.optional(),
    right: MatchupSideSchema.optional(),
    plateHPs: z.array(z.number().positive()).length(9).optional(),
    physicsPopConfig: PhysicsPopConfigSchema.optional(),
    wreckingRevealConfig: WreckingRevealConfigSchema.optional(),
    mazeFillConfig: MazeFillConfigSchema.optional(),
    scaleZoomConfig: ScaleZoomConfigSchema.optional(),
    kineticHelixConfig: KineticHelixConfigSchema.optional(),
    pendulumWaveConfig: PendulumWaveConfigSchema.optional(),
    palette: PalettePresetSchema,
    musicalScale: MusicalScaleSchema,
    targetFps: z.number().int().min(24).max(60),
    width: z.number().int().min(360).max(2160),
    height: z.number().int().min(640).max(3840),
    outputWidth: z.number().int().min(360).max(2160).optional(),
    outputHeight: z.number().int().min(640).max(3840).optional(),
    videoCrf: z.number().int().min(10).max(28).optional(),
    videoPreset: z
      .enum([
        "ultrafast",
        "superfast",
        "veryfast",
        "faster",
        "fast",
        "medium",
        "slow",
        "slower",
      ])
      .optional(),
    captions: z.object({
      youtube: PlatformCaptionSchema,
      tiktok: PlatformCaptionSchema,
      instagram: PlatformCaptionSchema,
      facebook: PlatformCaptionSchema,
      pinterest: PlatformCaptionSchema,
    }),
  })
  .superRefine((val, ctx) => {
    if (val.template === "math-race-3d") {
      if (!val.left || !val.right || !val.plateHPs) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "math-race-3d jobs require left, right, and plateHPs",
        });
      }
    } else if (val.template === "physics-pop") {
      if (!val.physicsPopConfig) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "physics-pop jobs require physicsPopConfig",
        });
      }
    } else if (val.template === "wrecking-reveal-3d") {
      if (!val.wreckingRevealConfig) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "wrecking-reveal-3d jobs require wreckingRevealConfig",
        });
      }
    } else if (val.template === "maze-fill") {
      if (!val.mazeFillConfig) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "maze-fill jobs require mazeFillConfig",
        });
      }
    } else if (val.template === "scale-zoom") {
      if (!val.scaleZoomConfig) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "scale-zoom jobs require scaleZoomConfig",
        });
      }
    } else if (val.template === "kinetic-helix-3d") {
      if (!val.kineticHelixConfig) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "kinetic-helix-3d jobs require kineticHelixConfig",
        });
      }
    } else if (val.template === "pendulum-wave-3d") {
      if (!val.pendulumWaveConfig) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "pendulum-wave-3d jobs require pendulumWaveConfig",
        });
      }
    }
  });

export type MathRaceJob = z.infer<typeof MathRaceJobSchema>;
export const VideoJobSchema = MathRaceJobSchema;
export type VideoJob = MathRaceJob;

export const CustomRemixSpecSchema = z
  .object({
    id: z.string().min(1).regex(/^[a-z0-9-]+$/),
    sourceUrl: z.string().url().optional(),
    transformationNotes: z.array(z.string().min(1)).min(1).optional(),
    template: TemplateIdSchema,
    title: z.string().min(1),
    hook: z.string().min(1),
    themeTag: z.string().min(1).optional(),
    paletteId: z.string().min(1).optional(),
    musicalScale: MusicalScaleSchema.optional(),
    left: MatchupSideSchema.omit({ colorHex: true, glowHex: true, accentHex: true }).optional(),
    right: MatchupSideSchema.omit({ colorHex: true, glowHex: true, accentHex: true }).optional(),
    customPlateHPs: z.array(z.number().positive()).length(9).optional(),
    physicsPopConfig: PhysicsPopConfigSchema.optional(),
    wreckingRevealConfig: WreckingRevealConfigSchema.optional(),
    mazeFillConfig: MazeFillConfigSchema.optional(),
    scaleZoomConfig: ScaleZoomConfigSchema.optional(),
    kineticHelixConfig: KineticHelixConfigSchema.optional(),
    pendulumWaveConfig: PendulumWaveConfigSchema.optional(),
  })
  .superRefine((val, ctx) => {
    if (val.template === "math-race-3d" && (!val.left || !val.right)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "math-race-3d remix requires left and right",
      });
    }
    if (val.template === "physics-pop" && !val.physicsPopConfig) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "physics-pop remix requires physicsPopConfig",
      });
    }
    if (val.template === "wrecking-reveal-3d" && !val.wreckingRevealConfig) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "wrecking-reveal-3d remix requires wreckingRevealConfig",
      });
    }
    if (val.template === "maze-fill" && !val.mazeFillConfig) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "maze-fill remix requires mazeFillConfig",
      });
    }
    if (val.template === "scale-zoom" && !val.scaleZoomConfig) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "scale-zoom remix requires scaleZoomConfig",
      });
    }
    if (val.template === "kinetic-helix-3d" && !val.kineticHelixConfig) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "kinetic-helix-3d remix requires kineticHelixConfig",
      });
    }
    if (val.template === "pendulum-wave-3d" && !val.pendulumWaveConfig) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "pendulum-wave-3d remix requires pendulumWaveConfig",
      });
    }
  });

export type CustomRemixSpec = z.infer<typeof CustomRemixSpecSchema>;

export interface HistoryRecord {
  usedMatchupIds: string[];
  jobs: Array<{
    jobId: string;
    matchupId: string;
    template?: TemplateId;
    signature?: string;
    createdAt: string;
    winner?: string;
    durationSec?: number;
    publishedPlatforms?: string[];
    youtubeUrl?: string;
  }>;
}
