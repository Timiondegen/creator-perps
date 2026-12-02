import { quotes } from "@creator-perps/core";

export async function GET() {
  const rows = quotes(Date.parse("2026-12-02T12:00:00.000Z")).map((q) => ({
    handle: q.creator.handle,
    ticker: q.creator.ticker,
    index: q.index,
    mark: Number(q.markScaled) / 1e6,
    followers: q.creator.followers,
    impressionsPerPost: q.creator.impressionsPerPost,
    engagementRate: q.creator.engagementRate,
    mentions24h: q.creator.mentions24h,
    dataQuality: q.creator.dataQuality,
    profileImageUrl: q.creator.profileImageUrl,
    bias: q.creator.bias,
  }));
  return Response.json({ capturedAt: "2026-12-02T12:00:00.000Z", mode: "snapshot", creators: rows });
}
