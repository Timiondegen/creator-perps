import { CREATORS } from "./quote";
import { snapshotBoard, type XBoard, type XMention, type XPost, type XProfile } from "./social";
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

interface TweetRow {
  id?: string;
  text?: string;
  created_at?: string;
  author_id?: string;
  public_metrics?: { like_count?: number; impression_count?: number };
  entities?: { mentions?: { username?: string }[] };
}

interface UserRow {
  id: string;
  name?: string;
  username?: string;
  description?: string;
  profile_image_url?: string;
  public_metrics?: { followers_count?: number; following_count?: number; tweet_count?: number };
}

async function mapPool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      out[index] = await fn(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, () => worker()));
  return out;
}

let mentionCountsOpen = true;

async function mentionCount(username: string, token: string): Promise<number | null> {
  if (!mentionCountsOpen) return null;
  const start = new Date(Date.now() - 24 * 3600_000).toISOString();
  const query = `@${username} -from:${username}`;
  const res = await fetch(
    `${API}/tweets/counts/recent?query=${encodeURIComponent(query)}&granularity=day&start_time=${encodeURIComponent(start)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (res.status === 402 || res.status === 403) {
    mentionCountsOpen = false;
    return null;
  }
  if (!res.ok) return null;
  const body = (await res.json()) as { data?: { tweet_count?: number }[] };
  return (body.data ?? []).reduce((sum, row) => sum + (row.tweet_count ?? 0), 0);
}

async function liveProfile(creator: Creator, token: string, fallback: XProfile | undefined): Promise<{ profile: XProfile; fresh: boolean }> {
  const username = fallback?.xUsername || creator.handle;
  const userRes = await fetch(
    `${API}/users/by/username/${encodeURIComponent(username)}?user.fields=public_metrics,description,name,profile_image_url`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!userRes.ok) {
    if (!fallback) throw new Error(`No snapshot profile for @${creator.handle}`);
    return { profile: fallback, fresh: false };
  }
  const userJson = (await userRes.json()) as { data?: UserRow };
  const user = userJson.data;
  if (!user) {
    if (!fallback) throw new Error(`No X user for @${creator.handle}`);
    return { profile: fallback, fresh: false };
  }

  const postsRes = await fetch(
    `${API}/users/${user.id}/tweets?max_results=5&exclude=replies,retweets&tweet.fields=public_metrics,created_at`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  const postsJson = postsRes.ok ? ((await postsRes.json()) as { data?: TweetRow[] }) : null;
  const posts: XPost[] = postsJson
    ? (postsJson.data ?? [])
        .filter((post) => post.id && post.text)
        .map((post) => ({
          id: post.id!,
          text: post.text!,
          createdAt: post.created_at ?? new Date().toISOString(),
          likeCount: post.public_metrics?.like_count ?? 0,
          viewCount: post.public_metrics?.impression_count ?? 0,
          url: `https://x.com/${user.username}/status/${post.id}`,
        }))
    : (fallback?.posts ?? []);

  const followers = user.public_metrics?.followers_count ?? fallback?.followers ?? creator.followers;
  return {
    fresh: true,
    profile: {
      handle: creator.handle,
      xUsername: user.username || username,
      xId: user.id,
      name: user.name || fallback?.name || creator.name,
      description: user.description ?? fallback?.description ?? creator.description,
      profileImageUrl: user.profile_image_url || fallback?.profileImageUrl || creator.profileImageUrl,
      followers,
      following: user.public_metrics?.following_count ?? fallback?.following ?? creator.following,
      tweetCount: user.public_metrics?.tweet_count ?? fallback?.tweetCount ?? 0,
      followerChange: followers - creator.followers,
      mentions24h: await mentionCount(user.username || username, token),
      posts,
    },
  };
}

async function liveMentions(token: string, profiles: XProfile[]): Promise<{ mentions: XMention[]; note: string | null }> {
  const names = profiles.map((profile) => profile.xUsername);
  const query = `(${names.map((name) => `@${name}`).join(" OR ")}) ${names.map((name) => `-from:${name}`).join(" ")} -is:retweet`;
  const start = new Date(Date.now() - 24 * 3600_000).toISOString();
  const params = new URLSearchParams({
    query,
    max_results: "10",
    start_time: start,
    "tweet.fields": "created_at,public_metrics,entities",
    expansions: "author_id",
    "user.fields": "name,username,profile_image_url",
  });
  const res = await fetch(`${API}/tweets/search/recent?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    return {
      mentions: [],
      note: "Mention search was rejected by the X API. Creator posts above are still from the live read.",
    };
  }
  const body = (await res.json()) as {
    data?: TweetRow[];
    includes?: { users?: UserRow[] };
  };
  const users = new Map((body.includes?.users ?? []).map((user) => [user.id, user]));
  const known = new Set(profiles.map((profile) => profile.xUsername.toLowerCase()));
  const mentions: XMention[] = [];
  for (const post of body.data ?? []) {
    if (!post.id || !post.text || !post.author_id) continue;
    const author = users.get(post.author_id);
    if (!author?.username) continue;
    mentions.push({
      id: post.id,
      text: post.text,
      createdAt: post.created_at ?? new Date().toISOString(),
      likeCount: post.public_metrics?.like_count ?? null,
      viewCount: post.public_metrics?.impression_count ?? null,
      url: `https://x.com/${author.username}/status/${post.id}`,
      authorHandle: author.username,
      authorName: author.name || author.username,
      authorAvatar: author.profile_image_url || "",
      about: (post.entities?.mentions ?? [])
        .map((mention) => mention.username?.toLowerCase())
        .filter((name): name is string => !!name && known.has(name)),
    });
  }
  return { mentions, note: mentions.length ? null : "No mention posts in the last 24 hours." };
}

/** Live profile, posts, and mentions for the seeded creators. Falls back per creator. */
export async function fetchLiveBoard(token: string): Promise<XBoard> {
  mentionCountsOpen = true;
  const snap = snapshotBoard();
  const fallback = new Map(snap.profiles.map((profile) => [profile.handle, profile]));
  const rows = await mapPool(CREATORS, 4, async (creator) => {
    try {
      return await liveProfile(creator, token, fallback.get(creator.handle));
    } catch {
      const profile = fallback.get(creator.handle);
      return profile ? { profile, fresh: false } : null;
    }
  });
  const profiles = rows.flatMap((row) => (row ? [row.profile] : []));
  const fresh = rows.some((row) => row?.fresh);
  const mentionResult = fresh ? await liveMentions(token, profiles) : { mentions: [], note: snap.mentionsNote };
  return {
    source: fresh ? "live" : "snapshot",
    capturedAt: fresh ? new Date().toISOString() : snap.capturedAt,
    mentionsNote: mentionResult.note,
    profiles,
    mentions: mentionResult.mentions,
  };
}
