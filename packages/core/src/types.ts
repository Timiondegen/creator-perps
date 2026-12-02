export type Bias = "long" | "short" | "neutral" | "established";
export type DataQuality = "full" | "partial" | "stale";

export interface Creator {
  handle: string;
  name: string;
  ticker: string;
  bias: Bias;
  followers: number;
  following: number;
  engagementRate: number | null;
  mentions24h: number | null;
  impressionsPerPost: number | null;
  impressionsArePrior: boolean;
  profileImageUrl: string;
  description: string;
  dataQuality: DataQuality;
  qualityNote: string;
  newestPostAt: string | null;
  capturedAt: string;
  sampleSize: number;
}

export interface Point {
  t: number;
  v: number;
}

export interface Quote {
  creator: Creator;
  index: number;
  indexScaled: bigint;
  markScaled: bigint;
  change24h: number;
  history: Point[];
  fundingHourly: number;
  longOi: bigint;
  shortOi: bigint;
  parts: {
    audience: number;
    attention: number;
    conversation: number;
    heat: number;
  };
}
