export interface ArtworkMeta {
  artworkId: string;
  revealName: string;
  categoryHint: string;
}

function rect(
  u: number,
  v: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): boolean {
  return u >= x0 && u <= x1 && v >= y0 && v <= y1;
}

function circle(u: number, v: number, cx: number, cy: number, r: number): boolean {
  const dx = u - cx;
  const dy = v - cy;
  return dx * dx + dy * dy <= r * r;
}

function triangle(
  u: number,
  v: number,
  tipX: number,
  tipY: number,
  baseY: number,
  halfBaseW: number
): boolean {
  if (v < tipY || v > baseY) return false;
  const t = (v - tipY) / Math.max(1e-5, baseY - tipY);
  return Math.abs(u - tipX) <= t * halfBaseW;
}

function paintPixel(artworkId: string, u: number, v: number): string {
  switch (artworkId) {
    case "lighthouse-coast": {
      let col = v < 0.72 ? (v < 0.35 ? "#0284c7" : "#0ea5e9") : "#0f3d75";
      if (circle(u, v, 0.78, 0.2, 0.08)) col = "#fde047";
      if (v >= 0.65 && circle(u, v, 0.5, 0.92, 0.32)) col = "#334155";
      if (rect(u, v, 0.42, 0.34, 0.58, 0.72)) {
        const taper = 0.055 + (v - 0.34) * 0.14;
        if (Math.abs(u - 0.5) <= taper) {
          const stripe = Math.floor((v - 0.34) / 0.095) % 2;
          col = stripe === 0 ? "#dc2626" : "#f8fafc";
        }
      }
      if (rect(u, v, 0.43, 0.25, 0.57, 0.34)) col = "#fef08a";
      if (triangle(u, v, 0.5, 0.14, 0.25, 0.095)) col = "#b91c1c";
      return col;
    }

    case "space-rocket": {
      let col = (Math.floor(u * 32) * 17 + Math.floor(v * 40) * 31) % 29 === 0 ? "#f8fafc" : "#0f172a";
      if (circle(u, v, 0.8, 0.2, 0.09)) col = "#38bdf8";
      if (triangle(u, v, 0.5, 0.7, 0.92, 0.11)) col = "#f97316";
      if (triangle(u, v, 0.5, 0.72, 0.88, 0.06)) col = "#fde047";
      if (triangle(u, v, 0.35, 0.54, 0.72, 0.12) && u <= 0.4) col = "#dc2626";
      if (triangle(u, v, 0.65, 0.54, 0.72, 0.12) && u >= 0.6) col = "#dc2626";
      if (rect(u, v, 0.39, 0.3, 0.61, 0.72)) col = "#e2e8f0";
      if (triangle(u, v, 0.5, 0.12, 0.3, 0.11)) col = "#ef4444";
      if (circle(u, v, 0.5, 0.44, 0.065)) col = "#38bdf8";
      return col;
    }

    case "saturn-rings": {
      let col = (Math.floor(u * 32) * 13 + Math.floor(v * 40) * 23) % 23 === 0 ? "#e2e8f0" : "#090d1f";
      const rx = (u - 0.5) * 0.88 + (v - 0.5) * 0.42;
      const ry = -(u - 0.5) * 0.42 + (v - 0.5) * 0.88;
      const ringDist = Math.hypot(rx * 1.0, ry * 3.1);
      const inBackRing = ringDist >= 0.27 && ringDist <= 0.43 && ry < 0;
      const inFrontRing = ringDist >= 0.27 && ringDist <= 0.43 && ry >= 0;
      if (inBackRing) col = ringDist < 0.35 ? "#cbd5e1" : "#fbbf24";
      if (circle(u, v, 0.5, 0.5, 0.21)) {
        col = v < 0.45 ? "#f59e0b" : v < 0.55 ? "#fde68a" : "#d97706";
      }
      if (inFrontRing) col = ringDist < 0.35 ? "#e2e8f0" : "#fcd34d";
      return col;
    }

    case "mount-fuji": {
      let col = v < 0.45 ? "#fb7185" : v < 0.72 ? "#fda4af" : "#1e3a8a";
      if (circle(u, v, 0.76, 0.26, 0.095)) col = "#fef08a";
      if (triangle(u, v, 0.5, 0.3, 0.76, 0.44)) {
        col = v < 0.45 + Math.sin(u * 28) * 0.025 ? "#f8fafc" : "#334155";
      }
      if (v > 0.76) {
        col = Math.abs(u - 0.5) < 0.22 && (Math.floor(v * 40) % 2 === 0) ? "#93c5fd" : "#1d4ed8";
      }
      return col;
    }

    case "golden-crown": {
      let col = "#2e1065";
      if (rect(u, v, 0.2, 0.58, 0.8, 0.74)) col = "#f59e0b";
      if (triangle(u, v, 0.24, 0.32, 0.58, 0.13)) col = "#fbbf24";
      if (triangle(u, v, 0.5, 0.22, 0.58, 0.16)) col = "#fde047";
      if (triangle(u, v, 0.76, 0.32, 0.58, 0.13)) col = "#fbbf24";
      if (circle(u, v, 0.5, 0.65, 0.05)) col = "#ef4444";
      if (circle(u, v, 0.3, 0.65, 0.035)) col = "#38bdf8";
      if (circle(u, v, 0.7, 0.65, 0.035)) col = "#22c55e";
      return col;
    }

    case "hot-air-balloon": {
      let col = v < 0.5 ? "#38bdf8" : "#7dd3fc";
      if (circle(u, v, 0.22, 0.24, 0.07) || circle(u, v, 0.78, 0.3, 0.08)) col = "#ffffff";
      if (circle(u, v, 0.5, 0.38, 0.24)) {
        const band = Math.floor((u - 0.26) / 0.095) % 3;
        col = band === 0 ? "#ef4444" : band === 1 ? "#facc15" : "#3b82f6";
      }
      if (rect(u, v, 0.43, 0.7, 0.57, 0.82)) col = "#92400e";
      if (rect(u, v, 0.44, 0.61, 0.46, 0.7) || rect(u, v, 0.54, 0.61, 0.56, 0.7)) col = "#d97706";
      return col;
    }

    case "sailboat-sunset": {
      let col = v < 0.38 ? "#f97316" : v < 0.64 ? "#fbbf24" : "#0369a1";
      if (circle(u, v, 0.5, 0.56, 0.16) && v < 0.64) col = "#fef08a";
      if (rect(u, v, 0.49, 0.22, 0.51, 0.66)) col = "#451a03";
      if (triangle(u, v, 0.51, 0.24, 0.6, 0.22) && u >= 0.51) col = "#f8fafc";
      if (triangle(u, v, 0.48, 0.3, 0.6, 0.16) && u <= 0.48) col = "#fee2e2";
      if (rect(u, v, 0.26, 0.63, 0.74, 0.72) && (v < 0.68 || (u > 0.32 && u < 0.68))) col = "#78350f";
      return col;
    }

    case "erupting-volcano": {
      let col = v < 0.55 ? "#1e1b4b" : "#312e81";
      if (triangle(u, v, 0.5, 0.34, 0.88, 0.42)) col = "#44403c";
      if (rect(u, v, 0.43, 0.34, 0.57, 0.4)) col = "#ef4444";
      if (circle(u, v, 0.5, 0.26, 0.08) || circle(u, v, 0.43, 0.2, 0.05) || circle(u, v, 0.58, 0.21, 0.05)) col = "#f97316";
      if (rect(u, v, 0.47, 0.38, 0.53, 0.66)) col = "#facc15";
      return col;
    }

    case "sakura-bonsai": {
      let col = "#e0f2fe";
      if (v > 0.78) col = "#65a30d";
      if (rect(u, v, 0.45, 0.46, 0.55, 0.8)) col = "#78350f";
      if (circle(u, v, 0.5, 0.34, 0.22) || circle(u, v, 0.34, 0.42, 0.14) || circle(u, v, 0.66, 0.4, 0.15)) {
        col = (Math.floor(u * 32) + Math.floor(v * 40)) % 3 === 0 ? "#fbcfe8" : "#f472b6";
      }
      return col;
    }

    case "retro-robot": {
      let col = "#0f172a";
      if (rect(u, v, 0.49, 0.14, 0.51, 0.25)) col = "#94a3b8";
      if (circle(u, v, 0.5, 0.13, 0.04)) col = "#ef4444";
      if (rect(u, v, 0.3, 0.24, 0.7, 0.52)) col = "#64748b";
      if (circle(u, v, 0.4, 0.36, 0.05) || circle(u, v, 0.6, 0.36, 0.05)) col = "#38bdf8";
      if (rect(u, v, 0.38, 0.45, 0.62, 0.49)) col = "#facc15";
      if (rect(u, v, 0.26, 0.54, 0.74, 0.84)) col = "#475569";
      if (rect(u, v, 0.38, 0.62, 0.62, 0.74)) col = "#22c55e";
      return col;
    }

    case "blue-diamond": {
      let col = "#090d1f";
      const inTop = v >= 0.26 && v <= 0.46 && Math.abs(u - 0.5) <= 0.18 + (v - 0.26) * 0.75;
      const inBot = v > 0.46 && v <= 0.78 && Math.abs(u - 0.5) <= (0.78 - v) * 1.03;
      if (inTop) col = Math.abs(u - 0.5) < 0.1 ? "#bae6fd" : "#38bdf8";
      if (inBot) col = u < 0.5 ? "#0284c7" : "#0ea5e9";
      return col;
    }

    case "crescent-moon": {
      let col = (Math.floor(u * 32) * 19 + Math.floor(v * 40) * 37) % 31 === 0 ? "#fef08a" : "#0f172a";
      if (circle(u, v, 0.48, 0.48, 0.26) && !circle(u, v, 0.58, 0.43, 0.22)) {
        col = "#fde047";
      }
      if (v > 0.76) col = "#1e293b";
      return col;
    }

    case "sword-in-stone": {
      let col = "#1e293b";
      if (v > 0.64 && circle(u, v, 0.5, 0.84, 0.26)) col = "#64748b";
      if (rect(u, v, 0.47, 0.22, 0.53, 0.68)) col = u < 0.5 ? "#f8fafc" : "#cbd5e1";
      if (rect(u, v, 0.34, 0.32, 0.66, 0.36)) col = "#f59e0b";
      if (rect(u, v, 0.47, 0.14, 0.53, 0.32)) col = "#78350f";
      if (circle(u, v, 0.5, 0.13, 0.045)) col = "#fbbf24";
      return col;
    }

    case "tropical-island": {
      let col = v < 0.68 ? "#38bdf8" : "#0284c7";
      if (circle(u, v, 0.2, 0.2, 0.08)) col = "#fde047";
      if (v > 0.62 && circle(u, v, 0.5, 0.8, 0.28)) col = "#fde68a";
      if (rect(u, v, 0.46, 0.4, 0.52, 0.66)) col = "#92400e";
      if (circle(u, v, 0.38, 0.38, 0.12) || circle(u, v, 0.6, 0.38, 0.12) || circle(u, v, 0.5, 0.32, 0.12)) {
        col = "#16a34a";
      }
      return col;
    }

    case "forest-mushroom": {
      let col = "#064e3b";
      if (v > 0.78) col = "#15803d";
      if (rect(u, v, 0.41, 0.5, 0.59, 0.8)) col = "#fef3c7";
      if (circle(u, v, 0.5, 0.5, 0.28) && v <= 0.52) {
        col = "#ef4444";
        if (circle(u, v, 0.38, 0.38, 0.045) || circle(u, v, 0.56, 0.32, 0.04) || circle(u, v, 0.62, 0.44, 0.04)) {
          col = "#ffffff";
        }
      }
      return col;
    }

    case "cozy-campfire": {
      let col = "#0f172a";
      if (v > 0.76) col = "#1e293b";
      if (rect(u, v, 0.28, 0.72, 0.72, 0.79)) col = "#78350f";
      if (triangle(u, v, 0.5, 0.24, 0.73, 0.22)) col = "#f97316";
      if (triangle(u, v, 0.5, 0.38, 0.73, 0.13)) col = "#fde047";
      return col;
    }

    case "treasure-chest": {
      let col = "#172554";
      if (rect(u, v, 0.24, 0.44, 0.76, 0.78)) col = "#92400e";
      if (rect(u, v, 0.24, 0.32, 0.76, 0.44)) col = "#b45309";
      if (rect(u, v, 0.24, 0.43, 0.76, 0.48)) col = "#fbbf24";
      if (rect(u, v, 0.45, 0.45, 0.55, 0.57)) col = "#fde047";
      return col;
    }

    case "golden-hourglass": {
      let col = "#1e1b4b";
      if (rect(u, v, 0.28, 0.18, 0.72, 0.23) || rect(u, v, 0.28, 0.77, 0.72, 0.82)) col = "#d97706";
      if (triangle(u, v, 0.5, 0.5, 0.23, -0.2)) {
        // inverted handled below
      }
      const inUpper = v >= 0.23 && v <= 0.5 && Math.abs(u - 0.5) <= (0.5 - v) * 0.72 + 0.02;
      const inLower = v > 0.5 && v <= 0.77 && Math.abs(u - 0.5) <= (v - 0.5) * 0.72 + 0.02;
      if (inUpper) col = v > 0.36 ? "#fde047" : "#bae6fd";
      if (inLower) col = v > 0.64 ? "#f59e0b" : "#bae6fd";
      return col;
    }

    case "torii-gate": {
      let col = v < 0.65 ? "#fed7aa" : "#1e293b";
      if (circle(u, v, 0.5, 0.42, 0.18)) col = "#fb7185";
      if (rect(u, v, 0.3, 0.32, 0.36, 0.8) || rect(u, v, 0.64, 0.32, 0.7, 0.8)) col = "#dc2626";
      if (rect(u, v, 0.2, 0.26, 0.8, 0.32)) col = "#b91c1c";
      if (rect(u, v, 0.26, 0.4, 0.74, 0.45)) col = "#dc2626";
      return col;
    }

    case "ufo-beam": {
      let col = "#090d1f";
      if (triangle(u, v, 0.5, 0.4, 0.88, 0.28)) col = "#67e8f9";
      if (circle(u, v, 0.5, 0.35, 0.12) && v < 0.38) col = "#a5f3fc";
      if (rect(u, v, 0.24, 0.36, 0.76, 0.43)) col = "#94a3b8";
      if (circle(u, v, 0.34, 0.395, 0.02) || circle(u, v, 0.5, 0.395, 0.02) || circle(u, v, 0.66, 0.395, 0.02)) {
        col = "#facc15";
      }
      return col;
    }

    case "desert-cactus": {
      let col = v < 0.7 ? "#f97316" : "#eab308";
      if (circle(u, v, 0.75, 0.24, 0.1)) col = "#fef08a";
      if (rect(u, v, 0.44, 0.26, 0.56, 0.76)) col = "#16a34a";
      if (rect(u, v, 0.28, 0.38, 0.36, 0.55) || rect(u, v, 0.32, 0.5, 0.44, 0.55)) col = "#16a34a";
      if (rect(u, v, 0.64, 0.34, 0.72, 0.5) || rect(u, v, 0.56, 0.45, 0.68, 0.5)) col = "#16a34a";
      return col;
    }

    case "arctic-penguin": {
      let col = v < 0.76 ? "#7dd3fc" : "#f8fafc";
      if (circle(u, v, 0.5, 0.55, 0.24)) col = "#0f172a";
      if (circle(u, v, 0.5, 0.6, 0.15)) col = "#ffffff";
      if (circle(u, v, 0.5, 0.3, 0.13)) col = "#0f172a";
      if (triangle(u, v, 0.5, 0.36, 0.31, 0.05) || rect(u, v, 0.46, 0.32, 0.54, 0.36)) col = "#f97316";
      if (circle(u, v, 0.44, 0.28, 0.025) || circle(u, v, 0.56, 0.28, 0.025)) col = "#ffffff";
      return col;
    }

    case "watermelon-slice": {
      let col = "#0f172a";
      const d = Math.hypot(u - 0.5, v - 0.32);
      if (v >= 0.32 && d <= 0.36) {
        col = d > 0.31 ? "#16a34a" : d > 0.28 ? "#dcfce7" : "#ef4444";
        if (
          d < 0.23 &&
          (circle(u, v, 0.42, 0.46, 0.018) ||
            circle(u, v, 0.56, 0.48, 0.018) ||
            circle(u, v, 0.5, 0.56, 0.018))
        ) {
          col = "#1e293b";
        }
      }
      return col;
    }

    case "great-pyramids":
    default: {
      let col = v < 0.68 ? "#38bdf8" : "#eab308";
      if (circle(u, v, 0.78, 0.22, 0.09)) col = "#fef08a";
      if (triangle(u, v, 0.64, 0.36, 0.72, 0.26)) col = u < 0.64 ? "#f59e0b" : "#b45309";
      if (triangle(u, v, 0.38, 0.28, 0.74, 0.3)) col = u < 0.38 ? "#fbbf24" : "#d97706";
      return col;
    }
  }
}

export function getArtworkGrid(
  artworkId: string,
  cols: number,
  rows: number
): string[][] {
  const grid: string[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: string[] = [];
    const v = (r + 0.5) / rows;
    for (let c = 0; c < cols; c++) {
      const u = (c + 0.5) / cols;
      row.push(paintPixel(artworkId, u, v));
    }
    grid.push(row);
  }
  return grid;
}
