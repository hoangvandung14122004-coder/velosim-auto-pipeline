import fs from "node:fs";
import path from "node:path";
import type { CustomRemixSpec, TemplateId } from "../planner/schemas.js";

export interface GoldenHourSlot {
  id: string;
  label: string;
  utcHour: number;
  utcMinute: number;
  vnTime: string;
  cronUtc: string;
}

export interface GoldenQueueItem {
  queueId: string;
  template?: TemplateId;
  matchupId: string;
  customRemix?: CustomRemixSpec;
  dryRunPublish: boolean;
  targetPublishUtc: string;
  targetPublishVn: string;
  slotLabel: string;
  queuedAt: string;
}

export const DEFAULT_GOLDEN_HOURS: GoldenHourSlot[] = [
  {
    id: "us-prime-vn-morning",
    label: "08:00 VN (01:00 UTC • 20:00 EST US Prime)",
    utcHour: 1,
    utcMinute: 0,
    vnTime: "08:00",
    cronUtc: "48 0 * * *",
  },
  {
    id: "global-peak-vn-night",
    label: "21:00 VN (14:00 UTC • EU Afternoon & US Morning)",
    utcHour: 14,
    utcMinute: 0,
    vnTime: "21:00",
    cronUtc: "48 13 * * *",
  },
];

export function loadGoldenHours(rootDir: string): GoldenHourSlot[] {
  const brandPath = path.join(rootDir, "config", "brand.json");
  if (!fs.existsSync(brandPath)) {
    return DEFAULT_GOLDEN_HOURS;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(brandPath, "utf8")) as {
      goldenHours?: GoldenHourSlot[];
    };
    if (Array.isArray(parsed.goldenHours) && parsed.goldenHours.length > 0) {
      return parsed.goldenHours;
    }
  } catch {
    // Fallback to defaults if brand.json cannot be read
  }
  return DEFAULT_GOLDEN_HOURS;
}

export function loadGoldenQueue(rootDir: string): GoldenQueueItem[] {
  const queuePath = path.join(rootDir, "data", "golden_queue.json");
  if (!fs.existsSync(queuePath)) {
    return [];
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(queuePath, "utf8")) as unknown;
    return Array.isArray(parsed) ? (parsed as GoldenQueueItem[]) : [];
  } catch {
    return [];
  }
}

export function saveGoldenQueue(rootDir: string, items: GoldenQueueItem[]): void {
  const queuePath = path.join(rootDir, "data", "golden_queue.json");
  fs.mkdirSync(path.dirname(queuePath), { recursive: true });
  fs.writeFileSync(queuePath, JSON.stringify(items, null, 2) + "\n", "utf8");
}

export function formatVnDateTime(date: Date): string {
  const formatted = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return `${formatted} (Giờ VN)`;
}

export function getNextGoldenSlotUtc(
  afterDate: Date,
  slots: GoldenHourSlot[] = DEFAULT_GOLDEN_HOURS
): { publishAt: Date; slot: GoldenHourSlot; vnFormatted: string } {
  const activeSlots = slots.length > 0 ? slots : DEFAULT_GOLDEN_HOURS;
  const baseYear = afterDate.getUTCFullYear();
  const baseMonth = afterDate.getUTCMonth();
  const baseDay = afterDate.getUTCDate();

  const candidates: Array<{ publishAt: Date; slot: GoldenHourSlot }> = [];
  for (let dayOffset = 0; dayOffset <= 2; dayOffset++) {
    for (const slot of activeSlots) {
      const ts = Date.UTC(
        baseYear,
        baseMonth,
        baseDay + dayOffset,
        slot.utcHour,
        slot.utcMinute,
        0,
        0
      );
      candidates.push({ publishAt: new Date(ts), slot });
    }
  }

  candidates.sort((a, b) => a.publishAt.getTime() - b.publishAt.getTime());

  // Require at least 12 minutes lead time so the pre-render cron (at :48) is still in the future
  const leadMs = 12 * 60 * 1000;
  const picked =
    candidates.find((c) => c.publishAt.getTime() - leadMs > afterDate.getTime()) ??
    candidates[candidates.length - 1];

  return {
    publishAt: picked.publishAt,
    slot: picked.slot,
    vnFormatted: formatVnDateTime(picked.publishAt),
  };
}

export function popNextGoldenQueueItem(rootDir: string): GoldenQueueItem | null {
  const queue = loadGoldenQueue(rootDir);
  if (queue.length === 0) {
    return null;
  }
  const [nextItem, ...rest] = queue;
  saveGoldenQueue(rootDir, rest);
  return nextItem;
}
