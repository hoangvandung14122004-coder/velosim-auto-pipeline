import type { ExprType, MatchupSide, PalettePreset, MusicalScale } from "./schemas.js";

export interface MatchupTemplate {
  id: string;
  title: string;
  hook: string;
  themeTag: string;
  left: Omit<MatchupSide, "colorHex" | "glowHex" | "accentHex">;
  right: Omit<MatchupSide, "colorHex" | "glowHex" | "accentHex">;
  customPlateHPs?: number[];
}

export const PALETTE_PRESETS: PalettePreset[] = [
  {
    id: "ice-vs-ember",
    bgTop: "#08101c",
    bgBottom: "#102136",
    leftColor: "#8ad7ef",
    leftGlow: "#38bdf8",
    leftAccent: "#e0f7ff",
    rightColor: "#e8a888",
    rightGlow: "#fb923c",
    rightAccent: "#ffedd5",
  },
  {
    id: "cyber-mint-vs-magenta",
    bgTop: "#090b1a",
    bgBottom: "#171433",
    leftColor: "#5eead4",
    leftGlow: "#14b8a6",
    leftAccent: "#ccfbf1",
    rightColor: "#f472b6",
    rightGlow: "#ec4899",
    rightAccent: "#fce7f3",
  },
  {
    id: "azure-vs-gold",
    bgTop: "#060d19",
    bgBottom: "#0e1d36",
    leftColor: "#60a5fa",
    leftGlow: "#3b82f6",
    leftAccent: "#dbeafe",
    rightColor: "#fbbf24",
    rightGlow: "#f59e0b",
    rightAccent: "#fef3c7",
  },
  {
    id: "violet-vs-lime",
    bgTop: "#0a0818",
    bgBottom: "#171230",
    leftColor: "#a78bfa",
    leftGlow: "#8b5cf6",
    leftAccent: "#ede9fe",
    rightColor: "#a3e635",
    rightGlow: "#84cc16",
    rightAccent: "#ecfccb",
  },
];

export const MUSICAL_SCALES: MusicalScale[] = ["pentatonic", "major", "lydian"];

function factorial(n: number): number {
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

function doubleFactorial(n: number): number {
  let res = 1;
  for (let i = n; i >= 2; i -= 2) res *= i;
  return res;
}

function fibonacci(n: number): number {
  if (n <= 1) return 1;
  let a = 1;
  let b = 1;
  for (let i = 2; i <= n; i++) {
    const next = a + b;
    a = b;
    b = next;
  }
  return b;
}

export function evaluateExpr(expr: ExprType, n: number): number {
  switch (expr) {
    case "const_1":
      return 1;
    case "const_999":
      return 999;
    case "const_1000":
      return 1000;
    case "const_6666":
      return 6666;
    case "const_10000":
      return 10000;
    case "const_50000":
      return 50000;
    case "linear_n":
      return n;
    case "square_n":
      return n * n;
    case "cube_n":
      return n * n * n;
    case "fourth_n":
      return n * n * n * n;
    case "pow_1_5_n":
      return Math.max(1, Math.round(Math.pow(1.5, n)));
    case "pow_1_8_n":
      return Math.max(1, Math.round(Math.pow(1.8, n)));
    case "pow_2_n":
      return Math.pow(2, n);
    case "pow_3_n":
      return Math.pow(3, n);
    case "pow_4_n":
      return Math.pow(4, n);
    case "pow_5_n":
      return Math.pow(5, n);
    case "pow_n_n":
      return Math.pow(n, n);
    case "factorial_n":
      return factorial(n);
    case "factorial_n_plus_3":
      return factorial(n + 3);
    case "fibonacci_n":
      return fibonacci(n + 1); // F_2=2, F_3=3, F_4=5, F_5=8, ...
    case "double_factorial_n":
      return doubleFactorial(n);
    case "triangular_n":
      return (n * (n + 1)) / 2;
    case "n_log2_n":
      return Math.max(1, Math.round(n * Math.log2(n + 1)));
    case "pow_n_2":
      return Math.pow(n, 2);
  }
}

export function roundToNiceNumber(value: number): number {
  if (value <= 1) return 1;
  if (value < 10) return Math.round(value);
  const magnitude = Math.pow(10, Math.floor(Math.log10(value)));
  const normalized = value / magnitude;
  let nice: number;
  if (normalized <= 1.2) nice = 1;
  else if (normalized <= 1.75) nice = 1.5;
  else if (normalized <= 2.25) nice = 2;
  else if (normalized <= 3.0) nice = 2.5;
  else if (normalized <= 4.5) nice = 4;
  else if (normalized <= 7.0) nice = 6;
  else nice = 10;
  return Math.max(2, Math.round(nice * magnitude));
}

export function calibratePlateHPs(matchup: MatchupTemplate): number[] {
  if (matchup.customPlateHPs && matchup.customPlateHPs.length === 9) {
    return [...matchup.customPlateHPs];
  }
  const hps: number[] = [];
  let prev = 0;
  for (let n = 1; n <= 9; n++) {
    const dpsLeft =
      evaluateExpr(matchup.left.ballsExpr, n) * evaluateExpr(matchup.left.powerExpr, n);
    const dpsRight =
      evaluateExpr(matchup.right.ballsExpr, n) * evaluateExpr(matchup.right.powerExpr, n);
    const maxDps = Math.max(dpsLeft, dpsRight);
    // Ensure the faster side needs ~8-16 bounces per plate for a ~60s dramatic race
    const multiplier = n <= 3 ? 8.2 : n <= 6 ? 10.6 : n < 9 ? 13.0 : 16.0;
    let hp = roundToNiceNumber(Math.max(2, maxDps * multiplier));
    if (hp <= prev) {
      hp = roundToNiceNumber(prev * 1.8 + 2);
    }
    hps.push(hp);
    prev = hp;
  }
  return hps;
}

export const MATH_MATCHUPS: MatchupTemplate[] = [
  {
    id: "3n-vs-n-factorial",
    title: "Quantity vs Power",
    hook: "3ⁿ Balls vs n! Power — Who breaks the finish line first?",
    themeTag: "EXPONENTIAL VS FACTORIAL",
    left: {
      label: "3ⁿ Balls",
      subtitle: "More Balls (Power = 1)",
      formulaHtml: "3<sup>n</sup>",
      formulaText: "3^n",
      ballsExpr: "pow_3_n",
      powerExpr: "const_1",
    },
    right: {
      label: "n! Power",
      subtitle: "1 Ball (More Power)",
      formulaHtml: "n!",
      formulaText: "n!",
      ballsExpr: "const_1",
      powerExpr: "factorial_n",
    },
    customPlateHPs: [8, 40, 130, 520, 2000, 8500, 34000, 140000, 1050000],
  },
  {
    id: "2n-vs-n3",
    title: "Exponential vs Cubic",
    hook: "2ⁿ Balls vs n³ Power — Does doubling beat cubing in 9 levels?",
    themeTag: "EXPONENTIAL VS CUBIC",
    left: {
      label: "2ⁿ Balls",
      subtitle: "More Balls (Power = 1)",
      formulaHtml: "2<sup>n</sup>",
      formulaText: "2^n",
      ballsExpr: "pow_2_n",
      powerExpr: "const_1",
    },
    right: {
      label: "n³ Power",
      subtitle: "1 Ball (More Power)",
      formulaHtml: "n<sup>3</sup>",
      formulaText: "n^3",
      ballsExpr: "const_1",
      powerExpr: "cube_n",
    },
  },
  {
    id: "4n-vs-n-factorial",
    title: "Quadruple vs Factorial",
    hook: "4ⁿ Balls vs n! Power — Can n! ever catch up to 4ⁿ?",
    themeTag: "4^N VS FACTORIAL",
    left: {
      label: "4ⁿ Balls",
      subtitle: "More Balls (Power = 1)",
      formulaHtml: "4<sup>n</sup>",
      formulaText: "4^n",
      ballsExpr: "pow_4_n",
      powerExpr: "const_1",
    },
    right: {
      label: "n! Power",
      subtitle: "1 Ball (More Power)",
      formulaHtml: "n!",
      formulaText: "n!",
      ballsExpr: "const_1",
      powerExpr: "factorial_n",
    },
  },
  {
    id: "2n-vs-n4",
    title: "Doubling vs Quartic",
    hook: "2ⁿ Balls vs n⁴ Power — Huge early lead vs exponential comeback!",
    themeTag: "EXPONENTIAL VS QUARTIC",
    left: {
      label: "2ⁿ Balls",
      subtitle: "More Balls (Power = 1)",
      formulaHtml: "2<sup>n</sup>",
      formulaText: "2^n",
      ballsExpr: "pow_2_n",
      powerExpr: "const_1",
    },
    right: {
      label: "n⁴ Power",
      subtitle: "1 Ball (More Power)",
      formulaHtml: "n<sup>4</sup>",
      formulaText: "n^4",
      ballsExpr: "const_1",
      powerExpr: "fourth_n",
    },
  },
  {
    id: "n3-vs-n-factorial",
    title: "Cubic Swarm vs Factorial",
    hook: "n³ Balls vs n! Power — Who dominates after level 5?",
    themeTag: "CUBIC VS FACTORIAL",
    left: {
      label: "n³ Balls",
      subtitle: "More Balls (Power = 1)",
      formulaHtml: "n<sup>3</sup>",
      formulaText: "n^3",
      ballsExpr: "cube_n",
      powerExpr: "const_1",
    },
    right: {
      label: "n! Power",
      subtitle: "1 Ball (More Power)",
      formulaHtml: "n!",
      formulaText: "n!",
      ballsExpr: "const_1",
      powerExpr: "factorial_n",
    },
  },
  {
    id: "fibonacci-vs-n3",
    title: "Golden Sequence vs Cubic",
    hook: "Fibonacci Balls vs n³ Power — Nature's sequence vs pure cube!",
    themeTag: "FIBONACCI VS CUBIC",
    left: {
      label: "F(n) Balls",
      subtitle: "Fibonacci Swarm",
      formulaHtml: "F<sub>n</sub>",
      formulaText: "Fib(n)",
      ballsExpr: "fibonacci_n",
      powerExpr: "const_1",
    },
    right: {
      label: "n³ Power",
      subtitle: "1 Ball (More Power)",
      formulaHtml: "n<sup>3</sup>",
      formulaText: "n^3",
      ballsExpr: "const_1",
      powerExpr: "cube_n",
    },
  },
  {
    id: "2n-vs-fibonacci",
    title: "Binary vs Fibonacci",
    hook: "2ⁿ Balls vs Fibonacci Power — Which grows faster to level 9?",
    themeTag: "EXPONENTIAL VS FIBONACCI",
    left: {
      label: "2ⁿ Balls",
      subtitle: "More Balls (Power = 1)",
      formulaHtml: "2<sup>n</sup>",
      formulaText: "2^n",
      ballsExpr: "pow_2_n",
      powerExpr: "const_1",
    },
    right: {
      label: "F(n) Power",
      subtitle: "1 Ball (Fibonacci)",
      formulaHtml: "F<sub>n</sub>",
      formulaText: "Fib(n)",
      ballsExpr: "const_1",
      powerExpr: "fibonacci_n",
    },
  },
  {
    id: "n-balls-2n-power-vs-3n",
    title: "Synergy vs Pure Swarm",
    hook: "3ⁿ Balls vs (n Balls × 2ⁿ Power) — Which combo breaks faster?",
    themeTag: "HYBRID VS PURE EXPONENTIAL",
    left: {
      label: "3ⁿ Balls",
      subtitle: "More Balls (Power = 1)",
      formulaHtml: "3<sup>n</sup>",
      formulaText: "3^n",
      ballsExpr: "pow_3_n",
      powerExpr: "const_1",
    },
    right: {
      label: "n × 2ⁿ",
      subtitle: "n Balls × 2ⁿ Power",
      formulaHtml: "n&middot;2<sup>n</sup>",
      formulaText: "n*2^n",
      ballsExpr: "linear_n",
      powerExpr: "pow_2_n",
    },
  },
  {
    id: "3n-vs-n4",
    title: "3ⁿ Swarm vs n⁴ Titan",
    hook: "3ⁿ Balls vs n⁴ Power — Early giant vs unstoppable swarm!",
    themeTag: "EXPONENTIAL VS QUARTIC",
    left: {
      label: "3ⁿ Balls",
      subtitle: "More Balls (Power = 1)",
      formulaHtml: "3<sup>n</sup>",
      formulaText: "3^n",
      ballsExpr: "pow_3_n",
      powerExpr: "const_1",
    },
    right: {
      label: "n⁴ Power",
      subtitle: "1 Ball (More Power)",
      formulaHtml: "n<sup>4</sup>",
      formulaText: "n^4",
      ballsExpr: "const_1",
      powerExpr: "fourth_n",
    },
  },
  {
    id: "5n-vs-n-factorial",
    title: "5ⁿ Explosion vs n!",
    hook: "5ⁿ Balls vs n! Power — Does 9 levels favor 5ⁿ or factorial?",
    themeTag: "5^N VS FACTORIAL",
    left: {
      label: "5ⁿ Balls",
      subtitle: "More Balls (Power = 1)",
      formulaHtml: "5<sup>n</sup>",
      formulaText: "5^n",
      ballsExpr: "pow_5_n",
      powerExpr: "const_1",
    },
    right: {
      label: "n! Power",
      subtitle: "1 Ball (More Power)",
      formulaHtml: "n!",
      formulaText: "n!",
      ballsExpr: "const_1",
      powerExpr: "factorial_n",
    },
  },
  {
    id: "n2-vs-1_8n",
    title: "Quadratic vs 1.8ⁿ",
    hook: "1.8ⁿ Balls vs n² Power — Classic tortoise vs hare math race!",
    themeTag: "EXPONENTIAL VS QUADRATIC",
    left: {
      label: "1.8ⁿ Balls",
      subtitle: "More Balls (Power = 1)",
      formulaHtml: "1.8<sup>n</sup>",
      formulaText: "1.8^n",
      ballsExpr: "pow_1_8_n",
      powerExpr: "const_1",
    },
    right: {
      label: "n² Power",
      subtitle: "1 Ball (More Power)",
      formulaHtml: "n<sup>2</sup>",
      formulaText: "n^2",
      ballsExpr: "const_1",
      powerExpr: "square_n",
    },
  },
  {
    id: "1_5n-vs-triangular",
    title: "1.5ⁿ vs Triangular",
    hook: "1.5ⁿ Balls vs n(n+1)/2 Power — Subtle growth battle!",
    themeTag: "GROWTH RACE",
    left: {
      label: "1.5ⁿ Balls",
      subtitle: "More Balls (Power = 1)",
      formulaHtml: "1.5<sup>n</sup>",
      formulaText: "1.5^n",
      ballsExpr: "pow_1_5_n",
      powerExpr: "const_1",
    },
    right: {
      label: "T(n) Power",
      subtitle: "Triangular Power",
      formulaHtml: "T<sub>n</sub>",
      formulaText: "n(n+1)/2",
      ballsExpr: "const_1",
      powerExpr: "triangular_n",
    },
  },
  {
    id: "double-factorial-vs-2n",
    title: "Double Factorial vs 2ⁿ",
    hook: "2ⁿ Balls vs n!! Power — Which one smashes the bottom plate?",
    themeTag: "DOUBLE FACTORIAL",
    left: {
      label: "2ⁿ Balls",
      subtitle: "More Balls (Power = 1)",
      formulaHtml: "2<sup>n</sup>",
      formulaText: "2^n",
      ballsExpr: "pow_2_n",
      powerExpr: "const_1",
    },
    right: {
      label: "n!! Power",
      subtitle: "1 Ball (Double Factorial)",
      formulaHtml: "n!!",
      formulaText: "n!!",
      ballsExpr: "const_1",
      powerExpr: "double_factorial_n",
    },
  },
  {
    id: "n2-balls-n-power-vs-2n",
    title: "Balanced Team vs Doubler",
    hook: "(n² Balls × n Power) vs 2ⁿ Power — Teamwork vs pure multiplier!",
    themeTag: "TEAMWORK VS MULTIPLIER",
    left: {
      label: "n² × n",
      subtitle: "n² Balls × n Power",
      formulaHtml: "n<sup>2</sup>&middot;n",
      formulaText: "n^2 * n",
      ballsExpr: "square_n",
      powerExpr: "linear_n",
    },
    right: {
      label: "2ⁿ Power",
      subtitle: "1 Ball (2ⁿ Power)",
      formulaHtml: "2<sup>n</sup>",
      formulaText: "2^n",
      ballsExpr: "const_1",
      powerExpr: "pow_2_n",
    },
  },
  {
    id: "n-balls-n2-power-vs-factorial",
    title: "Cubic Hybrid vs n!",
    hook: "(n Balls × n² Power) vs n! Power — Wait for level 7!",
    themeTag: "HYBRID VS FACTORIAL",
    left: {
      label: "n × n²",
      subtitle: "n Balls × n² Power",
      formulaHtml: "n&middot;n<sup>2</sup>",
      formulaText: "n * n^2",
      ballsExpr: "linear_n",
      powerExpr: "square_n",
    },
    right: {
      label: "n! Power",
      subtitle: "1 Ball (More Power)",
      formulaHtml: "n!",
      formulaText: "n!",
      ballsExpr: "const_1",
      powerExpr: "factorial_n",
    },
  },
  {
    id: "2n-mirror-match",
    title: "Swarm vs Titan (Same Math)",
    hook: "2ⁿ Balls (Power 1) vs 1 Ball (2ⁿ Power) — Physics decides a tie!",
    themeTag: "EQUAL MATH, DIFFERENT PHYSICS",
    left: {
      label: "2ⁿ Balls",
      subtitle: "More Balls (Power = 1)",
      formulaHtml: "2<sup>n</sup>",
      formulaText: "2^n",
      ballsExpr: "pow_2_n",
      powerExpr: "const_1",
    },
    right: {
      label: "2ⁿ Power",
      subtitle: "1 Ball (More Power)",
      formulaHtml: "2<sup>n</sup>",
      formulaText: "2^n",
      ballsExpr: "const_1",
      powerExpr: "pow_2_n",
    },
  },
  {
    id: "3n-mirror-match",
    title: "3ⁿ Swarm vs 3ⁿ Single Ball",
    hook: "Equal total power per bounce — Does a swarm beat 1 super ball?",
    themeTag: "SWARM VS SINGLE BALL",
    left: {
      label: "3ⁿ Balls",
      subtitle: "More Balls (Power = 1)",
      formulaHtml: "3<sup>n</sup>",
      formulaText: "3^n",
      ballsExpr: "pow_3_n",
      powerExpr: "const_1",
    },
    right: {
      label: "3ⁿ Power",
      subtitle: "1 Ball (More Power)",
      formulaHtml: "3<sup>n</sup>",
      formulaText: "3^n",
      ballsExpr: "const_1",
      powerExpr: "pow_3_n",
    },
  },
  {
    id: "n3-vs-1_8n",
    title: "1.8ⁿ Swarm vs n³ Power",
    hook: "1.8ⁿ Balls vs n³ Power — Who takes the crown at level 9?",
    themeTag: "EXPONENTIAL VS CUBIC",
    left: {
      label: "1.8ⁿ Balls",
      subtitle: "More Balls (Power = 1)",
      formulaHtml: "1.8<sup>n</sup>",
      formulaText: "1.8^n",
      ballsExpr: "pow_1_8_n",
      powerExpr: "const_1",
    },
    right: {
      label: "n³ Power",
      subtitle: "1 Ball (More Power)",
      formulaHtml: "n<sup>3</sup>",
      formulaText: "n^3",
      ballsExpr: "const_1",
      powerExpr: "cube_n",
    },
  },
  {
    id: "4n-vs-n-balls-3n-power",
    title: "4ⁿ Swarm vs n·3ⁿ Strike",
    hook: "4ⁿ Balls vs (n Balls × 3ⁿ Power) — Closest race yet!",
    themeTag: "CLOSE FINISH",
    left: {
      label: "4ⁿ Balls",
      subtitle: "More Balls (Power = 1)",
      formulaHtml: "4<sup>n</sup>",
      formulaText: "4^n",
      ballsExpr: "pow_4_n",
      powerExpr: "const_1",
    },
    right: {
      label: "n × 3ⁿ",
      subtitle: "n Balls × 3ⁿ Power",
      formulaHtml: "n&middot;3<sup>n</sup>",
      formulaText: "n*3^n",
      ballsExpr: "linear_n",
      powerExpr: "pow_3_n",
    },
  },
  {
    id: "n4-vs-fibonacci",
    title: "Fibonacci Swarm vs n⁴",
    hook: "Fibonacci Balls vs n⁴ Power — Can nature survive quartic power?",
    themeTag: "FIBONACCI VS QUARTIC",
    left: {
      label: "F(n) Balls",
      subtitle: "Fibonacci Swarm",
      formulaHtml: "F<sub>n</sub>",
      formulaText: "Fib(n)",
      ballsExpr: "fibonacci_n",
      powerExpr: "const_1",
    },
    right: {
      label: "n⁴ Power",
      subtitle: "1 Ball (More Power)",
      formulaHtml: "n<sup>4</sup>",
      formulaText: "n^4",
      ballsExpr: "const_1",
      powerExpr: "fourth_n",
    },
  },
  {
    id: "2n-balls-vs-double-fact",
    title: "2ⁿ Balls vs n!! Titan",
    hook: "2ⁿ vs n!! — Two weird math giants collide!",
    themeTag: "ODD FACTORIAL BATTLE",
    left: {
      label: "n!! Balls",
      subtitle: "Double Factorial Balls",
      formulaHtml: "n!!",
      formulaText: "n!!",
      ballsExpr: "double_factorial_n",
      powerExpr: "const_1",
    },
    right: {
      label: "3ⁿ Power",
      subtitle: "1 Ball (3ⁿ Power)",
      formulaHtml: "3<sup>n</sup>",
      formulaText: "3^n",
      ballsExpr: "const_1",
      powerExpr: "pow_3_n",
    },
  },
  {
    id: "999-constant-vs-3n",
    title: "999 Head Start vs 3ⁿ",
    hook: "999 Constant Balls vs 3ⁿ Power — Can 3ⁿ ever catch up?",
    themeTag: "DAVID VS GOLIATH",
    left: {
      label: "999 Balls",
      subtitle: "Constant Swarm (999)",
      formulaHtml: "999",
      formulaText: "999",
      ballsExpr: "const_999",
      powerExpr: "const_1",
    },
    right: {
      label: "3ⁿ Power",
      subtitle: "1 Ball (3ⁿ Power)",
      formulaHtml: "3<sup>n</sup>",
      formulaText: "3^n",
      ballsExpr: "const_1",
      powerExpr: "pow_3_n",
    },
    customPlateHPs: [24, 80, 250, 800, 2500, 9200, 35000, 140000, 520000],
  },
  {
    id: "10000-constant-vs-n-factorial",
    title: "10,000 Swarm vs n!",
    hook: "10,000 Constant Balls vs 1 Ball (n! Power) — Wait for Level 8!",
    themeTag: "MASSIVE HEAD START",
    left: {
      label: "10,000 Balls",
      subtitle: "Constant 10,000",
      formulaHtml: "10,000",
      formulaText: "10,000",
      ballsExpr: "const_10000",
      powerExpr: "const_1",
    },
    right: {
      label: "n! Power",
      subtitle: "1 Ball (Factorial)",
      formulaHtml: "n!",
      formulaText: "n!",
      ballsExpr: "const_1",
      powerExpr: "factorial_n",
    },
    customPlateHPs: [8, 25, 90, 380, 1800, 10000, 75000, 600000, 5500000],
  },
  {
    id: "6666-demon-swarm-vs-3n",
    title: "6,666 Swarm vs 3ⁿ",
    hook: "6,666 Constant Balls vs 3ⁿ Power — Who hits Finish first?",
    themeTag: "SWARM TRAP",
    left: {
      label: "6,666 Balls",
      subtitle: "Demon Swarm (6,666)",
      formulaHtml: "6,666",
      formulaText: "6,666",
      ballsExpr: "const_6666",
      powerExpr: "const_1",
    },
    right: {
      label: "3ⁿ Power",
      subtitle: "1 Ball (3ⁿ Power)",
      formulaHtml: "3<sup>n</sup>",
      formulaText: "3^n",
      ballsExpr: "const_1",
      powerExpr: "pow_3_n",
    },
    customPlateHPs: [25, 85, 270, 900, 3200, 12000, 44000, 170000, 640000],
  },
  {
    id: "1000-constant-vs-nn",
    title: "1,000 vs nⁿ Titan",
    hook: "1,000 Constant Balls vs 1 Ball (nⁿ Power) — Insane comeback!",
    themeTag: "HYPER GROWTH",
    left: {
      label: "1,000 Balls",
      subtitle: "Constant 1,000",
      formulaHtml: "1,000",
      formulaText: "1,000",
      ballsExpr: "const_1000",
      powerExpr: "const_1",
    },
    right: {
      label: "nⁿ Power",
      subtitle: "1 Ball (nⁿ Power)",
      formulaHtml: "n<sup>n</sup>",
      formulaText: "n^n",
      ballsExpr: "const_1",
      powerExpr: "pow_n_n",
    },
    customPlateHPs: [8, 55, 360, 3400, 40000, 620000, 11000000, 220000000, 4500000000],
  },
  {
    id: "999-constant-vs-n-factorial",
    title: "999 Balls vs n!",
    hook: "999 Balls lead early — Can 1 Factorial ball still steal the win?",
    themeTag: "FACTORIAL COMEBACK",
    left: {
      label: "999 Balls",
      subtitle: "Constant 999",
      formulaHtml: "999",
      formulaText: "999",
      ballsExpr: "const_999",
      powerExpr: "const_1",
    },
    right: {
      label: "n! Power",
      subtitle: "1 Ball (Factorial)",
      formulaHtml: "n!",
      formulaText: "n!",
      ballsExpr: "const_1",
      powerExpr: "factorial_n",
    },
    customPlateHPs: [6, 28, 85, 340, 1700, 9000, 62000, 500000, 4500000],
  },
  {
    id: "n4-vs-n-factorial",
    title: "Quartic Swarm vs n!",
    hook: "n⁴ Balls vs n! Power — Can 1 ball outlast 6,561 balls?",
    themeTag: "QUARTIC VS FACTORIAL",
    left: {
      label: "n⁴ Balls",
      subtitle: "More Balls (Power = 1)",
      formulaHtml: "n<sup>4</sup>",
      formulaText: "n^4",
      ballsExpr: "fourth_n",
      powerExpr: "const_1",
    },
    right: {
      label: "n! Power",
      subtitle: "1 Ball (Factorial)",
      formulaHtml: "n!",
      formulaText: "n!",
      ballsExpr: "const_1",
      powerExpr: "factorial_n",
    },
    customPlateHPs: [6, 32, 150, 560, 2200, 9000, 44000, 240000, 2000000],
  },
  {
    id: "nn-vs-n-plus-3-factorial",
    title: "nⁿ vs (n+3)! Paradox",
    hook: "Self Power (nⁿ) vs Head-Start (n+3)! — Watch the LAST glass!",
    themeTag: "FINITE HORIZON PARADOX",
    left: {
      label: "nⁿ Power",
      subtitle: "1 Ball (Self Power)",
      formulaHtml: "n<sup>n</sup>",
      formulaText: "n^n",
      ballsExpr: "const_1",
      powerExpr: "pow_n_n",
    },
    right: {
      label: "(n+3)! Power",
      subtitle: "1 Ball (+3 Head Start)",
      formulaHtml: "(n+3)!",
      formulaText: "(n+3)!",
      ballsExpr: "const_1",
      powerExpr: "factorial_n_plus_3",
    },
    customPlateHPs: [150, 1150, 7600, 60000, 530000, 5300000, 57000000, 680000000, 8300000000],
  },
  {
    id: "50000-constant-vs-nn",
    title: "50,000 Swarm vs nⁿ",
    hook: "50,000 Balls vs 1 Ball (nⁿ Power) — Blink and you'll miss Level 7!",
    themeTag: "HYPER COMEBACK",
    left: {
      label: "50,000 Balls",
      subtitle: "Constant 50,000",
      formulaHtml: "50,000",
      formulaText: "50,000",
      ballsExpr: "const_50000",
      powerExpr: "const_1",
    },
    right: {
      label: "nⁿ Power",
      subtitle: "1 Ball (nⁿ Power)",
      formulaHtml: "n<sup>n</sup>",
      formulaText: "n^n",
      ballsExpr: "const_1",
      powerExpr: "pow_n_n",
    },
    customPlateHPs: [12, 58, 390, 3500, 44000, 640000, 11000000, 220000000, 5100000000],
  },
  {
    id: "n2-vs-2n",
    title: "Square Swarm vs 2ⁿ",
    hook: "More Balls (n²) vs More Power (2ⁿ) — Watch until the end!",
    themeTag: "CLASSIC EXPONENTIAL",
    left: {
      label: "n² Balls",
      subtitle: "More Balls (Power = 1)",
      formulaHtml: "n<sup>2</sup>",
      formulaText: "n^2",
      ballsExpr: "square_n",
      powerExpr: "const_1",
    },
    right: {
      label: "2ⁿ Power",
      subtitle: "1 Ball (Doubling Power)",
      formulaHtml: "2<sup>n</sup>",
      formulaText: "2^n",
      ballsExpr: "const_1",
      powerExpr: "pow_2_n",
    },
    customPlateHPs: [15, 42, 105, 230, 460, 920, 1850, 3900, 8500],
  },
];

export function getMatchupSignature(
  m: Pick<MatchupTemplate, "left" | "right">
): string {
  return `${m.left.ballsExpr}:${m.left.powerExpr}|${m.right.ballsExpr}:${m.right.powerExpr}`;
}

interface ExprCatalogEntry {
  expr: ExprType;
  slug: string;
  formulaHtml: string;
  formulaText: string;
  shortLabel: string;
}

const EXPR_CATALOG: ExprCatalogEntry[] = [
  { expr: "linear_n", slug: "n", formulaHtml: "n", formulaText: "n", shortLabel: "n" },
  { expr: "triangular_n", slug: "tn", formulaHtml: "T<sub>n</sub>", formulaText: "n(n+1)/2", shortLabel: "T(n)" },
  { expr: "n_log2_n", slug: "nlogn", formulaHtml: "n&middot;log<sub>2</sub>n", formulaText: "n*log2(n+1)", shortLabel: "n log n" },
  { expr: "square_n", slug: "n2", formulaHtml: "n<sup>2</sup>", formulaText: "n^2", shortLabel: "n²" },
  { expr: "cube_n", slug: "n3", formulaHtml: "n<sup>3</sup>", formulaText: "n^3", shortLabel: "n³" },
  { expr: "fourth_n", slug: "n4", formulaHtml: "n<sup>4</sup>", formulaText: "n^4", shortLabel: "n⁴" },
  { expr: "fibonacci_n", slug: "fib", formulaHtml: "F<sub>n</sub>", formulaText: "Fib(n)", shortLabel: "F(n)" },
  { expr: "double_factorial_n", slug: "dfact", formulaHtml: "n!!", formulaText: "n!!", shortLabel: "n!!" },
  { expr: "pow_1_5_n", slug: "1_5n", formulaHtml: "1.5<sup>n</sup>", formulaText: "1.5^n", shortLabel: "1.5ⁿ" },
  { expr: "pow_1_8_n", slug: "1_8n", formulaHtml: "1.8<sup>n</sup>", formulaText: "1.8^n", shortLabel: "1.8ⁿ" },
  { expr: "pow_2_n", slug: "2n", formulaHtml: "2<sup>n</sup>", formulaText: "2^n", shortLabel: "2ⁿ" },
  { expr: "pow_3_n", slug: "3n", formulaHtml: "3<sup>n</sup>", formulaText: "3^n", shortLabel: "3ⁿ" },
  { expr: "pow_4_n", slug: "4n", formulaHtml: "4<sup>n</sup>", formulaText: "4^n", shortLabel: "4ⁿ" },
  { expr: "pow_5_n", slug: "5n", formulaHtml: "5<sup>n</sup>", formulaText: "5^n", shortLabel: "5ⁿ" },
  { expr: "factorial_n", slug: "nfact", formulaHtml: "n!", formulaText: "n!", shortLabel: "n!" },
];

function isCompetitiveAtLevel9(candidate: MatchupTemplate): boolean {
  const left9 =
    evaluateExpr(candidate.left.ballsExpr, 9) *
    evaluateExpr(candidate.left.powerExpr, 9);
  const right9 =
    evaluateExpr(candidate.right.ballsExpr, 9) *
    evaluateExpr(candidate.right.powerExpr, 9);
  const min9 = Math.max(1, Math.min(left9, right9));
  const max9 = Math.max(left9, right9);
  return max9 / min9 <= 80;
}

export function generateProceduralMatchup(
  usedIds: Set<string>,
  usedSignatures: Set<string>
): MatchupTemplate {
  const tryCandidate = (candidate: MatchupTemplate): MatchupTemplate | null => {
    if (usedIds.has(candidate.id)) return null;
    const sig = getMatchupSignature(candidate);
    if (usedSignatures.has(sig)) return null;
    if (!isCompetitiveAtLevel9(candidate)) return null;
    return {
      ...candidate,
      customPlateHPs: calibratePlateHPs(candidate),
    };
  };

  // 1. Swarm (balls = A, power = 1) vs Titan (balls = 1, power = B)
  for (const a of EXPR_CATALOG) {
    for (const b of EXPR_CATALOG) {
      if (a.expr === b.expr) continue;
      const candidate: MatchupTemplate = {
        id: `proc-${a.slug}-balls-vs-${b.slug}-power`,
        title: `${a.shortLabel} Swarm vs ${b.shortLabel} Power`,
        hook: `${a.shortLabel} Balls vs ${b.shortLabel} Power — Who breaks Level 9 first?`,
        themeTag: "PROCEDURAL MATH BATTLE",
        left: {
          label: `${a.shortLabel} Balls`,
          subtitle: "More Balls (Power = 1)",
          formulaHtml: a.formulaHtml,
          formulaText: a.formulaText,
          ballsExpr: a.expr,
          powerExpr: "const_1",
        },
        right: {
          label: `${b.shortLabel} Power`,
          subtitle: "1 Ball (More Power)",
          formulaHtml: b.formulaHtml,
          formulaText: b.formulaText,
          ballsExpr: "const_1",
          powerExpr: b.expr,
        },
      };
      const valid = tryCandidate(candidate);
      if (valid) return valid;
    }
  }

  // 2. Hybrid (balls = A, power = B) vs Titan (balls = 1, power = C)
  for (const a of EXPR_CATALOG) {
    for (const b of EXPR_CATALOG) {
      for (const c of EXPR_CATALOG) {
        if (a.expr === c.expr || b.expr === c.expr) continue;
        const candidate: MatchupTemplate = {
          id: `proc-${a.slug}-${b.slug}-vs-${c.slug}-power`,
          title: `${a.shortLabel}·${b.shortLabel} vs ${c.shortLabel}`,
          hook: `(${a.shortLabel} Balls × ${b.shortLabel} Power) vs ${c.shortLabel} Power — Who dominates?`,
          themeTag: "HYBRID MATH RACE",
          left: {
            label: `${a.shortLabel} × ${b.shortLabel}`,
            subtitle: `${a.shortLabel} Balls × ${b.shortLabel} Power`,
            formulaHtml: `${a.formulaHtml}&middot;${b.formulaHtml}`,
            formulaText: `${a.formulaText}*${b.formulaText}`,
            ballsExpr: a.expr,
            powerExpr: b.expr,
          },
          right: {
            label: `${c.shortLabel} Power`,
            subtitle: "1 Ball (More Power)",
            formulaHtml: c.formulaHtml,
            formulaText: c.formulaText,
            ballsExpr: "const_1",
            powerExpr: c.expr,
          },
        };
        const valid = tryCandidate(candidate);
        if (valid) return valid;
      }
    }
  }

  // 3. Swarm (balls = C, power = 1) vs Hybrid (balls = A, power = B)
  for (const c of EXPR_CATALOG) {
    for (const a of EXPR_CATALOG) {
      for (const b of EXPR_CATALOG) {
        if (c.expr === a.expr || c.expr === b.expr) continue;
        const candidate: MatchupTemplate = {
          id: `proc-${c.slug}-balls-vs-${a.slug}-${b.slug}`,
          title: `${c.shortLabel} vs ${a.shortLabel}·${b.shortLabel}`,
          hook: `${c.shortLabel} Balls vs (${a.shortLabel} Balls × ${b.shortLabel} Power) — Can quantity survive?`,
          themeTag: "SWARM VS HYBRID",
          left: {
            label: `${c.shortLabel} Balls`,
            subtitle: "More Balls (Power = 1)",
            formulaHtml: c.formulaHtml,
            formulaText: c.formulaText,
            ballsExpr: c.expr,
            powerExpr: "const_1",
          },
          right: {
            label: `${a.shortLabel} × ${b.shortLabel}`,
            subtitle: `${a.shortLabel} Balls × ${b.shortLabel} Power`,
            formulaHtml: `${a.formulaHtml}&middot;${b.formulaHtml}`,
            formulaText: `${a.formulaText}*${b.formulaText}`,
            ballsExpr: a.expr,
            powerExpr: b.expr,
          },
        };
        const valid = tryCandidate(candidate);
        if (valid) return valid;
      }
    }
  }

  throw new Error("Exhausted all procedural matchup combinations without finding an unused candidate.");
}
