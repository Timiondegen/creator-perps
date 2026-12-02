import { mindshareParts, scaleIndex } from "./formula";
import { fundingPerHour, markFromIndex, usd } from "./math";
import type { Bias, Creator, Point, Quote } from "./types";
import snapshot from "./creators.json";

export const CAPTURED_AT = snapshot.capturedAt;
export const CREATORS = snapshot.creators as Creator[];
export const HERO_HANDLE = "inno_sol";

export function hero(): Creator {
  return CREATORS.find((c) => c.handle === HERO_HANDLE) ?? CREATORS[0];
}

export function creatorByHandle(handle: string): Creator | undefined {
  const key = handle.toLowerCase().replace(/^@/, "");
  return CREATORS.find((c) => c.handle === key);
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function drift7d(c: Creator): number {
  if (c.handle === "inno_sol") return 0.34;
  const n = hash(c.handle) % 100;
  if (c.bias === "long") return 0.12 + (n % 16) / 100;
  if (c.bias === "short") return -(0.08 + (n % 10) / 100);
  if (c.bias === "established") return ((n % 5) - 2) / 200;
  return ((n % 9) - 4) / 100;
}

export function bookFor(bias: Bias): { long: bigint; short: bigint } {
  const u = (n: number) => usd(n);
  if (bias === "long") return { long: u(820_000), short: u(340_000) };
  if (bias === "short") return { long: u(260_000), short: u(880_000) };
  if (bias === "established") return { long: u(1_500_000), short: u(1_420_000) };
  return { long: u(480_000), short: u(450_000) };
}

function resolved(c: Creator) {
  return {
    followers: c.followers,
    impressionsPerPost: c.impressionsPerPost ?? Math.max(1, Math.round(c.followers * 0.04)),
    mentions24h: c.mentions24h ?? 0,
    engagementRate: c.engagementRate ?? 0.01,
  };
}

export function quoteCreator(c: Creator, now = Date.now()): Quote {
  const parts = mindshareParts(resolved(c));
  const captured = Date.parse(c.capturedAt);
  const hours = Math.max(0, (now - captured) / 3_600_000);
  const drift = drift7d(c);
  const index = Math.round(parts.index * (1 + (drift * hours) / (24 * 7)) * 10) / 10;
  const book = bookFor(c.bias);
  const indexScaled = scaleIndex(index);
  const markScaled = markFromIndex(indexScaled, book.long, book.short);
  const history = buildHistory(index, drift, hash(c.handle));
  const dayAgo = history[history.length - 25]?.v ?? index;
  const change24h = dayAgo ? index / dayAgo - 1 : 0;
  return {
    creator: c,
    index,
    indexScaled,
    markScaled,
    change24h,
    history,
    fundingHourly: fundingPerHour(book.long, book.short),
    longOi: book.long,
    shortOi: book.short,
    parts: {
      audience: parts.audience,
      attention: parts.attention,
      conversation: parts.conversation,
      heat: parts.heat,
    },
  };
}

function buildHistory(indexNow: number, drift: number, seed: number): Point[] {
  const points: Point[] = [];
  const phase = (seed % 628) / 100;
  for (let age = 24 * 7; age >= 0; age--) {
    const path = indexNow / (1 + (drift * age) / (24 * 7));
    const wave = age === 0 ? 0 : 0.012 * Math.sin((age / 18) * Math.PI + phase);
    points.push({ t: age, v: Math.round(path * (1 + wave) * 10) / 10 });
  }
  points[points.length - 1] = { t: 0, v: indexNow };
  return points;
}

export function quotes(now = Date.now()): Quote[] {
  return CREATORS.map((c) => quoteCreator(c, now));
}

export type Metric = "impressions" | "followers" | "mentions";

export interface SeedMarket {
  id: string;
  handle: string;
  metric: Metric;
  threshold: number;
  hoursLeft: number;
  yesPool: number;
  noPool: number;
  settled?: boolean;
  outcome?: "yes" | "no";
  observed?: number;
}

/** 24h markets a keeper would open. Thresholds sit next to the Dec 2 snapshot. */
export const SEED_MARKETS: SeedMarket[] = [
  { id: "inno-views", handle: "inno_sol", metric: "impressions", threshold: 25_000, hoursLeft: 18, yesPool: 4200, noPool: 6100 },
  { id: "jussy-views", handle: "jussy_world", metric: "impressions", threshold: 15_000, hoursLeft: 14, yesPool: 2800, noPool: 1900 },
  { id: "timi-followers", handle: "timiondegen", metric: "followers", threshold: 2_500, hoursLeft: 20, yesPool: 900, noPool: 1400 },
  { id: "mert-views", handle: "mert", metric: "impressions", threshold: 80_000, hoursLeft: 9, yesPool: 7600, noPool: 2400 },
  { id: "murad-followers", handle: "muststopmurad", metric: "followers", threshold: 730_000, hoursLeft: 22, yesPool: 3100, noPool: 2700 },
  { id: "ansem-views", handle: "blknoiz06", metric: "impressions", threshold: 500_000, hoursLeft: 6, yesPool: 5400, noPool: 8700 },
  { id: "jakey-views", handle: "soljakey", metric: "impressions", threshold: 100_000, hoursLeft: 11, yesPool: 6400, noPool: 2200 },
  { id: "frank-settled", handle: "frankdegods", metric: "impressions", threshold: 50_000, hoursLeft: 0, yesPool: 2000, noPool: 1500, settled: true, outcome: "yes", observed: 69_363 },
];

export function question(handle: string, metric: Metric, threshold: number): string {
  const n = threshold.toLocaleString("en-US");
  if (metric === "impressions") return `Will @${handle} clear ${n} views on a post in 24h?`;
  if (metric === "followers") return `Will @${handle} reach ${n} followers within 24h?`;
  return `Will @${handle} be mentioned ${n}+ times in 24h?`;
}
