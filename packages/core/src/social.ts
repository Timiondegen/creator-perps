import file from "../../../data/creators.json";

export interface XPost {
  id: string;
  text: string;
  createdAt: string;
  likeCount: number;
  viewCount: number;
  url: string;
}

export interface XProfile {
  handle: string;
  xUsername: string;
  xId: string;
  name: string;
  description: string;
  profileImageUrl: string;
  followers: number;
  following: number;
  tweetCount: number;
  /** Followers now, minus the index snapshot. Null when we have no second reading. */
  followerChange: number | null;
  mentions24h: number | null;
  posts: XPost[];
}

export interface XMention {
  id: string;
  text: string;
  createdAt: string;
  likeCount: number | null;
  viewCount: number | null;
  url: string;
  authorHandle: string;
  authorName: string;
  authorAvatar: string;
  about: string[];
}

export interface XBoard {
  source: "snapshot" | "live";
  capturedAt: string;
  mentionsNote: string | null;
  profiles: XProfile[];
  mentions: XMention[];
}

export interface FeedPost {
  id: string;
  handle: string;
  xUsername: string;
  name: string;
  profileImageUrl: string;
  text: string;
  createdAt: string;
  likeCount: number | null;
  viewCount: number | null;
  url: string;
}

const SNAPSHOT_NOTE =
  "Mention posts are not in the 2 Dec snapshot. Recent search needs an X API token. Set X_BEARER_TOKEN and this feed will poll for them.";

export function snapshotBoard(): XBoard {
  return {
    source: "snapshot",
    capturedAt: file.capturedAt,
    mentionsNote: SNAPSHOT_NOTE,
    profiles: file.profiles as XProfile[],
    mentions: [],
  };
}

export function profileFor(board: XBoard, handle: string): XProfile | undefined {
  const key = handle.toLowerCase().replace(/^@/, "");
  return board.profiles.find((profile) => profile.handle === key);
}

export function mean(values: number[]): number | null {
  if (!values.length) return null;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

export function creatorPosts(board: XBoard): FeedPost[] {
  return board.profiles
    .flatMap((profile) =>
      profile.posts.map((post) => ({
        id: post.id,
        handle: profile.handle,
        xUsername: profile.xUsername,
        name: profile.name,
        profileImageUrl: profile.profileImageUrl,
        text: post.text,
        createdAt: post.createdAt,
        likeCount: post.likeCount,
        viewCount: post.viewCount,
        url: post.url,
      })),
    )
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}
