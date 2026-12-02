# Creator snapshot

Captured **2 Dec 2026, 12:00 UTC**. Twenty real X accounts. `@inno_sol` is first and is the hero market. Handles are stored lowercase because the on-chain seed only allows lowercase, digits, and underscore.

The attached brief named this list. The numbers in `packages/core/src/creators.json` are the public profile and recent-post sample from that day. Profile photos are the `profile_image_url` values, served through `/api/avatar` so the share card can be exported.

## How a row was built

- Followers and the bio come from the user object.
- Impressions are the **median** of recent original posts (replies and reposts left out). One viral post does not set the oracle. `@soljakey` is the example: a 1.5M-view post sits in the sample, and the median does not.
- Engagement is impression-weighted: likes + replies + reposts + quotes, divided by impressions.
- `mentions24h` is **null** on every row. The recent-counts endpoint rejected the lookup (billing scope). The index treats a missing count as zero. `npm run refresh-creators` with `X_BEARER_TOKEN` fills it when the token can call that endpoint. Do not invent a count.

## Index

```
14 * log10(followers)
+ 16 * log10(median impressions)
+ 7 * log10(1 + mentions)
+ 18 * min(engagement / 5%, 1)
```

Rounded to 0.1. That print is the oracle price. The mark can sit up to 1% away when open interest is lopsided.

If a refresh finds no original posts, impressions fall back to 4% of followers and engagement to 1%. That row is marked stale and `impressionsArePrior` is true. `@weremeow` is in that state.

## Quality

| Flag | Meaning |
| --- | --- |
| full | Newest original post inside about 48 hours of the snapshot |
| partial | A few days old, or a very short sample |
| stale | Older than about a week, or no original posts |

Stale or partial rows called out in the brief:

- **ANSEM** (`@blknoiz06`) — newest original post in the sample is 27 Nov 2026. Not a 24h attention print.
- **MEOW** (`@weremeow`) — no recent original posts came back. Impressions are the follower prior.
- **BIGBRAIN** (`@SOLBigBrain`, stored as `solbigbrain`) — newest post in the sample is 18 Nov 2026. This is the 308k-follower account, not a smaller `@BigBrain`.

Also stale, for the same reason: `@hsakatrades` (last original post in the sample is 25 Dec 2025) and `@cobie` (13 Nov 2026). Cobie's posts still have huge reach. The flag is about cadence.

`bias` (`long`, `short`, `neutral`, `established`) is only a prior for the demo chart and the simulated book. It is not a claim that someone is falling off. Short-bias charts drift down so the demo has something to short. The headline index at the snapshot time is the formula, not the drift.

## Refresh

```bash
X_BEARER_TOKEN=... npm run refresh-creators
X_BEARER_TOKEN=... npm run refresh-creators -- inno_sol
```

The script keeps each ticker and bias, rewrites followers, photos, impressions, engagement, and mentions, and stamps a new `capturedAt`. A full refresh also rewrites `data/creators.json`, which is the On X snapshot: display name, bio, follower counts, and the text of recent original posts. Then restart the app. The keeper (`npm run keeper`) pushes the new prints on chain.

## On X snapshot

`data/creators.json` is a second public read from the same day, used by the profile panel and the On X tab. It is not the oracle. `followerChange` is that read's follower count minus the index row. `mentions24h` is null. @weremeow's post list is empty because the read returned no original posts. Mention posts are absent on purpose: the search endpoint was rejected, and the file does not contain stand-in posts.
