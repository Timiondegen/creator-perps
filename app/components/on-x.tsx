"use client";

import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { compact, signedCount, stamp } from "@/lib/utils";
import {
  CREATORS,
  creatorPosts,
  mean,
  profileFor,
  snapshotBoard,
  type FeedPost,
  type XBoard,
  type XMention,
} from "@creator-perps/core";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

function isBoard(value: unknown): value is XBoard {
  if (!value || typeof value !== "object") return false;
  const board = value as XBoard;
  return (board.source === "live" || board.source === "snapshot") && Array.isArray(board.profiles);
}

function useXBoard() {
  const [board, setBoard] = useState<XBoard>(() => snapshotBoard());
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (refresh = false) => {
    setLoading(true);
    try {
      const res = await fetch(refresh ? "/api/x?refresh=1" : "/api/x");
      if (!res.ok) return;
      const body: unknown = await res.json();
      if (isBoard(body)) setBoard(body);
    } catch {
      // Keep the bundled snapshot already on screen.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void load(false), 0);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (board.source !== "live") return;
    const timer = setInterval(() => void load(false), 60_000);
    return () => clearInterval(timer);
  }, [board.source, load]);

  return { board, loading, refresh: () => void load(true) };
}

function SourceBadge({ board }: { board: XBoard }) {
  if (board.source === "live") {
    return (
      <span className="rounded-full bg-long/15 px-2 py-0.5 text-[10px] uppercase tracking-wide text-long">
        Live
      </span>
    );
  }
  return (
    <span className="rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 text-[10px] uppercase tracking-wide text-gold">
      Snapshot · 2 Dec 2026
    </span>
  );
}

function Stat({ k, v, hint, tone }: { k: string; v: string; hint?: string; tone?: "long" | "short" }) {
  return (
    <div className="rounded-2xl border border-border bg-background/40 px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-muted">{k}</p>
      <p className={`num text-sm sm:text-base ${tone === "long" ? "text-long" : tone === "short" ? "text-short" : ""}`}>{v}</p>
      {hint ? <p className="text-[10px] text-muted">{hint}</p> : null}
    </div>
  );
}

function PostBody({ post }: { post: { text: string; createdAt: string; likeCount: number | null; viewCount: number | null; url: string } }) {
  return (
    <article className="border-t border-border py-3 first:border-t-0">
      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{post.text}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        <span className="num">{post.likeCount == null ? "—" : compact(post.likeCount)} likes</span>
        <span className="num">{post.viewCount == null ? "—" : compact(post.viewCount)} views</span>
        <span>{stamp(post.createdAt)}</span>
        <a href={post.url} target="_blank" rel="noreferrer" className="text-foreground underline decoration-white/20 underline-offset-2">
          Open
        </a>
      </div>
    </article>
  );
}

export function OnXPanel({ handle }: { handle: string }) {
  const { board, loading, refresh } = useXBoard();
  const profile = profileFor(board, handle);
  if (!profile) return null;
  const avgViews = mean(profile.posts.map((post) => post.viewCount));
  const avgLikes = mean(profile.posts.map((post) => post.likeCount));
  const changeTone = profile.followerChange == null ? undefined : profile.followerChange > 0 ? "long" : profile.followerChange < 0 ? "short" : undefined;

  return (
    <section id="on-x" className="mt-4 rounded-3xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs uppercase tracking-[0.16em] text-gold">On X</p>
        <div className="flex items-center gap-2">
          <SourceBadge board={board} />
          <Button size="sm" variant="ghost" onClick={refresh} disabled={loading}>
            {loading ? "Refreshing" : "Refresh"}
          </Button>
        </div>
      </div>
      <div className="mt-4 flex items-start gap-3">
        <Avatar url={profile.profileImageUrl} name={profile.name} size={52} />
        <div className="min-w-0">
          <h2 className="font-display text-2xl leading-none">{profile.name}</h2>
          <a
            href={`https://x.com/${profile.xUsername}`}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-block text-sm text-muted underline decoration-white/20 underline-offset-2 hover:text-foreground"
          >
            @{profile.xUsername}
          </a>
        </div>
      </div>
      {profile.description ? (
        <p className="mt-3 whitespace-pre-wrap text-sm text-muted">{profile.description}</p>
      ) : null}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat k="Followers" v={compact(profile.followers)} />
        <Stat k="Following" v={compact(profile.following)} />
        <Stat k="Posts" v={compact(profile.tweetCount)} />
        <Stat k="Avg views" v={avgViews == null ? "—" : compact(avgViews)} hint="Mean of the posts below" />
        <Stat k="Avg likes" v={avgLikes == null ? "—" : compact(avgLikes)} hint="Mean of the posts below" />
        <Stat
          k="Mentions, 24h"
          v={profile.mentions24h == null ? "—" : compact(profile.mentions24h)}
          hint={profile.mentions24h == null ? "Not in this snapshot" : undefined}
        />
        <Stat k="Follower change" v={signedCount(profile.followerChange)} hint="Since the index print" tone={changeTone} />
      </div>
      <div className="mt-5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-sm">Recent posts</h3>
          <Link href="/live" className="text-xs text-muted underline decoration-white/20 underline-offset-2">
            All creators
          </Link>
        </div>
        {profile.posts.length ? (
          <div className="mt-2">
            {profile.posts.map((post) => (
              <PostBody key={post.id} post={post} />
            ))}
          </div>
        ) : (
          <div className="mt-3 rounded-2xl border border-dashed border-border px-4 py-5 text-sm text-muted">
            <p>No post text in this snapshot. The 2 Dec read for @{profile.xUsername} returned no original posts.</p>
            <p className="mt-2">Connect the X API for a live check. Set X_BEARER_TOKEN and restart the app.</p>
          </div>
        )}
      </div>
      {board.source === "snapshot" ? (
        <p className="mt-4 text-xs text-muted">
          Snapshot of the public read on 2 Dec 2026, not a live firehose. The index still uses the morning print.
        </p>
      ) : (
        <p className="mt-4 text-xs text-muted">Live read. The page polls about once a minute. Follower change is versus the index snapshot.</p>
      )}
    </section>
  );
}

function FeedCard({ post }: { post: FeedPost }) {
  const ticker = CREATORS.find((creator) => creator.handle === post.handle)?.ticker;
  return (
    <li className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center gap-3">
        <Avatar url={post.profileImageUrl} name={post.name} size={36} />
        <div className="min-w-0">
          <p className="truncate text-sm">{post.name}</p>
          <a href={`https://x.com/${post.xUsername}`} target="_blank" rel="noreferrer" className="text-xs text-muted hover:text-foreground">
            @{post.xUsername}
          </a>
        </div>
        {ticker ? (
          <Link href={`/market/${post.handle}`} className="num ml-auto shrink-0 text-xs text-gold">
            {ticker}
          </Link>
        ) : null}
      </div>
      <div className="mt-3">
        <PostBody post={post} />
      </div>
    </li>
  );
}

function MentionCard({ mention }: { mention: XMention }) {
  return (
    <li className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center gap-3">
        <Avatar url={mention.authorAvatar} name={mention.authorName} size={36} />
        <div className="min-w-0">
          <p className="truncate text-sm">{mention.authorName}</p>
          <a href={`https://x.com/${mention.authorHandle}`} target="_blank" rel="noreferrer" className="text-xs text-muted hover:text-foreground">
            @{mention.authorHandle}
          </a>
        </div>
        <span className="ml-auto shrink-0 text-[10px] uppercase tracking-wide text-gold">Mention</span>
      </div>
      {mention.about.length ? (
        <p className="mt-2 text-xs text-muted">About {mention.about.map((name) => `@${name}`).join(", ")}</p>
      ) : null}
      <div className="mt-2">
        <PostBody post={mention} />
      </div>
    </li>
  );
}

export function LiveOnX() {
  const { board, loading, refresh } = useXBoard();
  const [filter, setFilter] = useState<"all" | "mentions" | string>("all");
  const posts = useMemo(() => creatorPosts(board), [board]);
  const visible = filter === "all" || filter === "mentions" ? posts : posts.filter((post) => post.handle === filter);

  return (
    <div className="mx-auto min-w-0 max-w-3xl px-4 py-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-gold">Live on X</p>
          <h1 className="mt-2 font-display text-4xl leading-none">What the book is posting</h1>
        </div>
        <div className="flex items-center gap-2">
          <SourceBadge board={board} />
          <Button size="sm" variant="outline" onClick={refresh} disabled={loading}>
            {loading ? "Refreshing" : "Refresh"}
          </Button>
        </div>
      </div>
      <p className="mt-3 text-sm text-muted">
        {board.source === "live"
          ? "Posts and mentions from the X API, polled about once a minute."
          : "This is the 2 Dec 2026 public read, not a live firehose. Post text is only shown where that read returned it."}
      </p>
      <div className="mt-4 flex w-full min-w-0 gap-1 overflow-x-auto pb-1">
        <FilterChip on={filter === "all"} onClick={() => setFilter("all")}>Posts</FilterChip>
        <FilterChip on={filter === "mentions"} onClick={() => setFilter("mentions")}>Mentions</FilterChip>
        {board.profiles.map((profile) => (
          <FilterChip key={profile.handle} on={filter === profile.handle} onClick={() => setFilter(profile.handle)}>
            {CREATORS.find((creator) => creator.handle === profile.handle)?.ticker?.replace("-PERP", "") ?? profile.handle}
          </FilterChip>
        ))}
      </div>
      {filter === "mentions" ? (
        <MentionList board={board} />
      ) : visible.length ? (
        <ul className="mt-4 space-y-3">
          {visible.map((post) => (
            <FeedCard key={post.id} post={post} />
          ))}
        </ul>
      ) : (
        <p className="mt-6 text-sm text-muted">No posts for that creator in this read.</p>
      )}
    </div>
  );
}

function MentionList({ board }: { board: XBoard }) {
  if (!board.mentions.length) {
    return (
      <div className="mt-4 rounded-2xl border border-dashed border-border px-4 py-6 text-sm text-muted">
        <p>{board.mentionsNote}</p>
      </div>
    );
  }
  return (
    <ul className="mt-4 space-y-3">
      {board.mentions.map((mention) => (
        <MentionCard key={mention.id} mention={mention} />
      ))}
    </ul>
  );
}

function FilterChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 rounded-full px-3 py-1.5 text-xs ${on ? "bg-white text-[#10120d]" : "bg-white/5 text-muted"}`}
    >
      {children}
    </button>
  );
}
