import type { Creator } from "./types";

const API = "https://api.x.com/2";

interface LiveUser {
  id: string;
  name: string;
  username: string;
  description?: string;
  profile_image_url?: string;
  public_metrics?: { followers_count: number; following_count: number };
}

interface LivePost {
  public_metrics?: {
    impression_count?: number;
    like_count?: number;
    reply_count?: number;
    retweet_count?: number;
    quote_count?: number;
  };
  created_at?: string;
}

/**
 * Refresh one creator from the X API. Preserves ticker, bias, and notes.
 * Needs a bearer token with user lookup and recent tweet read.
 * Mention counts are requested from recent search and left null if that call is rejected.
 */
export async function refreshCreator(creator: Creator, token: string): Promise<Creator> {
  const userRes = await fetch(
    `${API}/users/by/username/${encodeURIComponent(creator.handle)}?user.fields=public_metrics,description,name,profile_image_url`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!userRes.ok) {
    throw new Error(`X user lookup for @${creator.handle} failed (${userRes.status})`);
  }
  const userJson = (await userRes.json()) as { data?: LiveUser };
  const user = userJson.data;
  if (!user) throw new Error(`No X user for @${creator.handle}`);

  const postsRes = await fetch(
    `${API}/users/${user.id}/tweets?max_results=10&exclude=replies,retweets&tweet.fields=public_metrics,created_at`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  const postsJson = postsRes.ok ? ((await postsRes.json()) as { data?: LivePost[] }) : { data: [] };
  const posts = postsJson.data ?? [];
  const usable = posts.filter((p) => (p.public_metrics?.impression_count ?? 0) > 0);

  let impressions: number | null = creator.impressionsPerPost;
  let engagement = creator.engagementRate;
  let prior = creator.impressionsArePrior;
  let newest = creator.newestPostAt;
  let quality = creator.dataQuality;
  let note = creator.qualityNote;

  if (usable.length) {
    const imps = usable.map((p) => p.public_metrics!.impression_count!).sort((a, b) => a - b);
    const mid = Math.floor(imps.length / 2);
    impressions = imps.length % 2 ? imps[mid] : Math.round((imps[mid - 1] + imps[mid]) / 2);
    const impSum = usable.reduce((s, p) => s + (p.public_metrics?.impression_count ?? 0), 0);
    const engSum = usable.reduce((s, p) => {
      const m = p.public_metrics!;
      return s + (m.like_count ?? 0) + (m.reply_count ?? 0) + (m.retweet_count ?? 0) + (m.quote_count ?? 0);
    }, 0);
    engagement = impSum ? engSum / impSum : 0;
    prior = false;
    newest = usable.map((p) => p.created_at).filter(Boolean).sort().at(-1) ?? newest;
    const ageMs = newest ? Date.now() - Date.parse(newest) : Infinity;
    quality = ageMs < 48 * 3600_000 ? "full" : ageMs < 7 * 86400_000 ? "partial" : "stale";
    note = `Refreshed ${new Date().toISOString()}. Median of ${usable.length} original posts.`;
  } else {
    impressions = Math.round((user.public_metrics?.followers_count ?? creator.followers) * 0.04);
    engagement = engagement ?? 0.01;
    prior = true;
    quality = "stale";
    note = "Refresh found no recent original posts. Impressions fell back to 4% of followers.";
  }

  let mentions: number | null = creator.mentions24h;
  const start = new Date(Date.now() - 24 * 3600_000).toISOString();
  const countRes = await fetch(
    `${API}/tweets/counts/recent?query=${encodeURIComponent(`@${user.username} -from:${user.username}`)}&granularity=day&start_time=${encodeURIComponent(start)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (countRes.ok) {
    const counts = (await countRes.json()) as { data?: { tweet_count: number }[] };
    mentions = (counts.data ?? []).reduce((s, row) => s + (row.tweet_count ?? 0), 0);
  }

  return {
    ...creator,
    name: user.name || creator.name,
    followers: user.public_metrics?.followers_count ?? creator.followers,
    following: user.public_metrics?.following_count ?? creator.following,
    description: user.description || creator.description,
    profileImageUrl: user.profile_image_url || creator.profileImageUrl,
    engagementRate: engagement,
    mentions24h: mentions,
    impressionsPerPost: impressions,
    impressionsArePrior: prior,
    dataQuality: quality,
    qualityNote: note,
    newestPostAt: newest,
    capturedAt: new Date().toISOString(),
    sampleSize: usable.length,
  };
}
