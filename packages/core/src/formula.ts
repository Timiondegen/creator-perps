export interface MindshareInput {
  followers: number;
  impressionsPerPost: number;
  mentions24h: number;
  engagementRate: number;
}

export interface MindshareParts {
  audience: number;
  attention: number;
  conversation: number;
  heat: number;
  index: number;
}

/**
 * Mindshare index. Four public inputs, all logs so a whale does not trade at 100x a smaller creator.
 *
 *   audience      14 * log10(followers)
 *   attention     16 * log10(median impressions on recent original posts)
 *   conversation   7 * log10(1 + mentions in 24h)
 *   heat          18 * min(engagement / 5%, 1)
 *
 * 5% engagement fills the heat term. A post people actually reply to matters,
 * but it cannot drown out reach. The result is rounded to 0.1, which is the
 * quoted index. On chain that number is scaled by 1e6.
 */
export function mindshareParts(input: MindshareInput): MindshareParts {
  const followers = Math.max(input.followers, 1);
  const impressions = Math.max(input.impressionsPerPost, 1);
  const mentions = Math.max(input.mentions24h, 0);
  const heatRatio = Math.min(Math.max(input.engagementRate, 0) / 0.05, 1);
  const audience = 14 * Math.log10(followers);
  const attention = 16 * Math.log10(impressions);
  const conversation = 7 * Math.log10(1 + mentions);
  const heat = 18 * heatRatio;
  const index = Math.round((audience + attention + conversation + heat) * 10) / 10;
  return { audience, attention, conversation, heat, index };
}

export function scaleIndex(index: number): bigint {
  return BigInt(Math.round(index * 1_000_000));
}
