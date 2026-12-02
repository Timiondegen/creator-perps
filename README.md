# Creator Perps

Built during the Solana Foundation [Perps and Prediction Markets](https://hackathons.solana.com/hackathons/perps-and-prediction-markets) hackathon, with AI assistance.

**Live demo:** the Vercel deployment. Import steps are in [Public site](#public-site). A trycloudflare tunnel is not part of this repo and will expire.

**Devnet program:** [`2UVYQjrtk8fbDUwu8JPMDcahRZ7vnUmTJNw9S5pgsrKJ`](https://explorer.solana.com/address/2UVYQjrtk8fbDUwu8JPMDcahRZ7vnUmTJNw9S5pgsrKJ?cluster=devnet)

A fresh wallet opened a 3x INNO long, the index moved 10%, and the close paid **$666.50** ($500 margin + $166.50).

- [Open](https://explorer.solana.com/tx/51R6dmn914W83FnqXtVf1ULiKNHk4Ku9JZo5tTKkYShVUhXRiPxD6UWTt1KSkeRR6aHL4GEFMYLYAEX5AgTPwoYt?cluster=devnet)
- [Index update](https://explorer.solana.com/tx/5KfidXtkepbQLaddW6fR4pusQuwwXteQr8fCoDFrSCnTzNHzFjSMJA6M3kAL6HWQHHrBgNtmNDBbyYuDuypPxuV2?cluster=devnet)
- [Close](https://explorer.solana.com/tx/3Ce1Nb3BhiZjkfwqxQMtdqe2iJVJKEXh1Qg2aKSEEp2UyL29he8UXAXWQmrJJvJoDqz3YWyWqBQb32xybXXLRrqG?cluster=devnet)

The position left open after that test: [live 3x long](https://explorer.solana.com/tx/61EXHyWR3H3VcXYe5n4RvND8anehEtXB6MFzfL3QyjAXLhGcTawzk1s756otTHt9xphJcKRy9Q65nR3ohTyNupVf?cluster=devnet).

Perpetual futures on X creators. You go long the ones getting louder and short the ones going quiet. Each market's oracle is a **mindshare index** built from followers, median post views, mentions, and engagement. A second board is a set of 24-hour yes/no markets, settled from the same data. The owner is Timi ([@timiondegen](https://x.com/timiondegen)).

The idea came from [@jussy_world](https://x.com/jussy_world): perps on creators, long the ones blowing up, short the ones falling off, settled on views, mentions, and followers. He named [@inno_sol](https://x.com/inno_sol). That market is first.

## Try it

Demo mode needs no wallet and no API key. It ships with a 2 Dec 2026 snapshot of 20 real accounts.

```bash
npm install
npm install --prefix app
npm run dev
```

Open [http://127.0.0.1:43123](http://127.0.0.1:43123).

You start with $5,000 of demo USDC and a 3x long on INNO-PERP. Margin is $500, so the position is $1,500. Entry sits at 1426/1512 of the mark, which is an unrealized gain of about **+18.1%** on margin at the snapshot. The dollar PnL follows the live index (about +$90 at the Dec 2 print), not a hard-coded $90.40. The card's Index cell says "X mindshare".

On a market page, **Rally** lifts every index 12%. **Fade** cuts them 30%, which pushes that 3x long through the 8% maintenance band so you can liquidate it. **Base** puts the tape back.

Switch the header to **Devnet** when you want Solflare to sign a real transaction. Portfolio then reads the open positions on the cluster above. Connect Solflare with the wallet set to Devnet. The program faucet mints test USDC.

## What a judge can click through

1. Markets. INNO is the hero. The card is the position you already have. The list is the other 19 creators, with a stale/partial flag where the Dec 2 sample was thin.
2. Open INNO. Index and mark are separate. The order ticket is market-only. Limit is visible and disabled: that route is where a Phoenix order would go later.
3. Portfolio. Close, or hit Fade and then Liquidate.
4. Predict. The eyebrow is "Category · Creators". Yes/no pools, then claim after you settle against the snapshot.
5. On X. Open INNO and scroll to the profile, or use the On X tab. It is the 2 Dec public read: real post text where that read returned it, stats only where it did not. @weremeow has no original posts in the file.
6. Devnet → Connect. Solflare is first and marked Recommended. Install link goes to solflare.com if the extension is missing.

## How the index works

```
14 * log10(followers)
+ 16 * log10(median impressions on recent original posts)
+ 7 * log10(1 + mentions in 24 hours)
+ 18 * min(engagement / 5%, 1)
```

Rounded to one decimal. Logs keep a huge account from trading at 100x a smaller one. The median, not the mean, keeps one viral post from setting the oracle. Engagement caps once it hits 5%.

Mention counts are empty in this snapshot. The counts endpoint was not available on 2 Dec, and a blank is not a zero we measured. The formula treats "unknown" as no contribution. A refresh with a token that can call recent counts fills the field.

Full method, and why ANSEM, MEOW, and BIGBRAIN are flagged, is in [data/CREATORS.md](data/CREATORS.md).

Refresh the seed, then restart the app:

```bash
X_BEARER_TOKEN=... npm run refresh-creators
```

## On X

Each market has a profile panel: avatar, display name, a link to the X account, bio, followers, following, post count, average views and likes of the stored posts, 24h mentions, and follower change since the index print. Under that is the creator's recent posts, each linking to the post. The On X tab is the same posts across the book, newest first, plus a Mentions filter.

Without `X_BEARER_TOKEN` this is the file `data/creators.json`, labeled **Snapshot · 2 Dec 2026**. Post text is copied from that public read. Creators with an empty post list, @weremeow in this file, show stats and a line that a live check needs the token. Mention posts are not in the file. The recent-search call was rejected, and the app does not invent them.

With `X_BEARER_TOKEN` set on the server, `/api/x` reads the X API, caches for a minute, and the page polls. A failed live read falls back to the snapshot. The trading demo does not change.

Print the snapshot the demo is using:

```bash
npm run index
```

## How the perp works

The program is oracle-priced. A keeper pushes the index. The mark is that index, skewed by at most 1% toward whichever side has more open interest.

- Margin is a test USDC the program mints. 6 decimals. Leverage is 1x to 3x.
- Fee is 10 bps of notional, paid on top of margin.
- Funding is small: at a fully one-sided book, 0.01% of notional per hour. Longs pay when the cumulative rate rises.
- Maintenance is 8% of notional. A keeper liquidates at or under that and takes a 1% bounty, at least $1, capped by what's left.
- Opens are refused when the oracle is older than the staleness window. Closes still work, so a stale tape is not a trap.
- A price update that is not forced has to stay inside half to 1.5x of the last print. Only the admin can force through that.

The vault is the counterparty. If you win, it pays you. If you lose, the vault keeps it. That is the right shape for a devnet demo and the wrong shape for production. A later version would take deposits and could hedge the imbalance on an order book.

Demo PnL is price-only, so the card stays readable. The on-chain program does charge funding. The demo book (the long/short open interest you see) is simulated from the bias tag until wallets have actually traded.

## Why this is a Solana program

The position, the funding clock, and the liquidation are an account, not a row in a server. Anyone can crank funding or liquidate. The index is a number a keeper writes, so the trading rules stay checkable even though X is off chain. Settlement of the 24h markets is the same idea: after expiry, the oracle writes the observed value and the winner's claim is math.

## Why Solflare, Phoenix, and World should care

**Solflare.** It is the first wallet in the adapter, labeled Recommended, on Devnet. The connect step says to switch the wallet to Devnet before signing, and a confirmed transaction links to the devnet explorer. Phantom is there as a second option. Creator Perps does not use Solflare's logo.

**Phoenix.** The ticket already speaks mark, index, funding, and liquidation price, and it shows them as different fields. Limit orders are on the ticket and switched off, with a note that they are the order-book route. The code has a `PerpVenue` interface (`packages/core/src/venue.ts`) with a Creator Perps implementation and a Phoenix stub that does not fake a fill. A later adapter can send the hedge, or the user order, to a Phoenix market keyed by the same creator index. This MVP does not route there.

**World.** The predict page is a category called Creators: impression, follower, and mention questions, each a card with a pool. A World "Creators" category could list the same questions and settle them from this index. What we built is parimutuel, not World's order book. That's the honest MVP, and it's the shape of the category we'd propose.

## Layout

```
programs/creator-perps   Anchor program (perps + 24h markets)
packages/core            Index formula, snapshot, demo quotes, venue seam
app                      Next.js trading UI
scripts                  print, refresh, keeper, devnet bootstrap
tests                    Local validator tests
data/CREATORS.md         How the 20-creator snapshot was taken
```

Program address (devnet and localnet): `2UVYQjrtk8fbDUwu8JPMDcahRZ7vnUmTJNw9S5pgsrKJ`

`keys/creator-perps-keypair.json` is that address. It is not a funded wallet. `keys/deployer.json` and `keys/oracle.json` are gitignored. If you deploy from a fresh checkout, generate your own deployer and deploy with it so the upgrade authority is yours.

## Run the program tests

Toolchain used here: Anchor CLI 1.2.2, Solana CLI 4.1.2, Rust stable.

```bash
npm run test:math       # the PnL, funding, and liquidation identities
npm run test:program    # local validator: open, 4x reject, +10% close, circuit breaker, liquidation, prediction claim
```

`test:program` skips the rebuild and uses the classic `solana-test-validator` (`anchor test --validator legacy`). Anchor 1.2's default runner is Surfpool, which this script does not require. Use `npm run build:program` after a Rust change. The first build downloads platform tools.

The integration test, in one pass:

- Mints test USDC, seeds the vault, faucets the trader.
- Rejects 4x.
- Opens a 3x long, marks the index up 10%, closes, and checks the wallet was paid about $666.50. That is the $500 margin, a $150 price gain, and about $16.50 from the 1% mark premium on a one-sided book.
- Rejects a price jump outside the band, then drops the index enough to liquidate.
- Runs a yes/no market to expiry and pays the winner the whole pot.

## Deploy to devnet

The program is on devnet at `2UVYQjrtk8fbDUwu8JPMDcahRZ7vnUmTJNw9S5pgsrKJ`. Config `FPcKRPyHCwGqaPh4PFC6Cp8eDDcJPXBhkohKwCX2fiGp`. Test USDC mint `FUrnh3Pj5XZXZSjJrgnQEUAnBsZB2RT4CFqduvdjTJiz`. Public keys only are in `data/devnet.json`. The deployer key stays in `keys/deployer.json`, which is gitignored, and is not shipped to the browser.

Switch the header to Devnet. Portfolio reads open positions from the cluster. No key is required to look. Connect Solflare on Devnet to trade. The program faucet mints 2,000 test USDC per call. The Faucet button in Demo mode only fills the demo book.

The index has to stay inside the one-hour staleness window. GitHub Actions does that on a 10-minute schedule. Locally, the same script is:

```bash
ANCHOR_PROVIDER_URL=https://api.devnet.solana.com \
  ANCHOR_WALLET=keys/deployer.json \
  npm run keeper
```

`ANCHOR_WALLET` is a gitignored keypair file. `KEEPER_KEYPAIR`, when set, is that same file's JSON array and takes priority. The script never writes the key. With `X_BEARER_TOKEN` set it refreshes each creator from the X API, then pushes. With no token it pushes the bundled snapshot.

The admin is the oracle. `set_oracle` can point that at another key later. A fresh deploy, if you ever need one, is `anchor deploy` then `npm run bootstrap` with the same env. The program address stays put as long as `keys/creator-perps-keypair.json` is the program id.

### Keeper on GitHub Actions

Workflow: [`.github/workflows/keeper.yml`](.github/workflows/keeper.yml). It runs on `cron: */10 * * * *` and on **workflow_dispatch**. GitHub may start a scheduled run a few minutes late. Overlapping runs wait, they do not cancel the one in progress.

Add the secrets at `https://github.com/Timiondegen/creator-perps/settings/secrets/actions` → **New repository secret**. Actions has to be enabled on the repository (Actions tab → enable workflows) or the schedule never fires.

| Secret | Required | Value |
| --- | --- | --- |
| `KEEPER_KEYPAIR` | Yes | The JSON array inside `keys/deployer.json` from the machine that deployed this devnet program. That key is the admin, and the admin is the oracle. Paste the array itself, `[1,2,3,…]`, with no surrounding quotes and no filename. |
| `X_BEARER_TOKEN` | No | An X API bearer token. Omit it and each run pushes the 2 Dec 2026 snapshot. Set it and the run refreshes mindshare first. This is the same token as `npm run refresh-creators`. Do not create a `NEXT_PUBLIC_` copy. |

`keys/deployer.json` was written by the deploy agent `bc-d694a92d-f01f-5390-a4f5-f69141779864` and is gitignored. It is not in this repository. The keeper wallet also needs a little devnet SOL for fees: 20 updates every 10 minutes is a fraction of a SOL per day, and a drained fee payer skips those updates.

## Public site

Demo mode is the default and needs no environment variables. The devnet program, config, and test USDC mint are the defaults of `NEXT_PUBLIC_PROGRAM_ID`, `NEXT_PUBLIC_CONFIG_ADDRESS`, and `NEXT_PUBLIC_USDC_MINT` in `app/lib/program.ts`. `/live` and `/api/x` serve `data/creators.json` whenever `X_BEARER_TOKEN` is absent, and a failed live read falls back to that same snapshot.

A production build is `npm run build --prefix app`, then `npm run start --prefix app`.

Vercel Hobby (free) is enough. Do not add a Vercel Cron; the keeper is the GitHub Action above. Hobby crons are daily.

One-click import, using your own Vercel account:

1. [Import the Git repository](https://vercel.com/new). Pick `Timiondegen/creator-perps`.
2. **Framework Preset:** Next.js. Leave the detected preset.
3. **Root Directory:** `app`. Use Edit, choose `app`, and continue.
4. Turn **Include source files outside of the Root Directory in the Build Step** on. The index package is `packages/core` and the On X snapshot is `data/creators.json`, both one level above `app`. If the import screen hides the checkbox, it is later at Project → Settings → Build and Deployment → Root Directory.
5. **Environment Variables:** leave the list empty. No key is required to view or to trade from a browser wallet.
6. Deploy.

`app/vercel.json` sets the framework, install command `npm ci --legacy-peer-deps`, and build command `npm run build`. Leave those as they are. Plain `npm install` on current npm tries to rewrite the lockfile around optional Solana peers. Do not set the root directory to the repository root: the Next app is not there.

Optional environment variables, only if you want to override the defaults:

| Name | Where it is read | Default when unset |
| --- | --- | --- |
| `NEXT_PUBLIC_PROGRAM_ID` | browser and server | `2UVYQjrtk8fbDUwu8JPMDcahRZ7vnUmTJNw9S5pgsrKJ` |
| `NEXT_PUBLIC_CONFIG_ADDRESS` | server | `FPcKRPyHCwGqaPh4PFC6Cp8eDDcJPXBhkohKwCX2fiGp` |
| `NEXT_PUBLIC_USDC_MINT` | server | `FUrnh3Pj5XZXZSjJrgnQEUAnBsZB2RT4CFqduvdjTJiz` |
| `NEXT_PUBLIC_RPC_URL` | browser and server | `https://api.devnet.solana.com` |
| `X_BEARER_TOKEN` | server only | unset, so `/live` stays on the bundled snapshot |

Do not prefix the bearer token with `NEXT_PUBLIC_`. It would be shipped to the browser.

## Two-minute demo

1. Land on Markets. Point at the INNO card: real photo, INNO-PERP, LONG 3x, about +18% on a $500 margin. Say the index is followers, views, mentions, and engagement, snapshotted 2 Dec 2026.
2. Open the market. Show index versus mark, the four components, and the stale banner on ANSEM or MEOW if you click through the list.
3. Hit Fade. The long goes through maintenance. Liquidate it. Say a keeper can do that on chain, permissionlessly.
4. Open Predict. "Will @mert clear 80,000 views on a post in 24h?" Buy Yes. Settle. The snapshot decides. Claim.
5. Flip to Devnet and open Portfolio. A 3x INNO long is already on the cluster. Connect is Solflare, marked Recommended. Say the program is the same rules the demo just used, with the vault as counterparty until there's a real book, and that the Phoenix seam is the limit-order slot.

## Submission blurb

Creator Perps is a perpetual on each creator's X mindshare, plus 24-hour yes/no markets on views, followers, and mentions. The index is a public formula over a real 2 Dec 2026 snapshot, refreshable from the X API. The Solana program custodies margin in a test USDC vault, prices off a keeper-fed oracle, charges funding, and lets anyone liquidate. The app trades in a no-key demo and can sign on devnet with Solflare. Built during the Perps and Prediction Markets hackathon with AI assistance.

## What's left

- Mention counts, once a bearer token can call recent search counts.
- Charging funding inside the demo book. The program already does.
- Deposits instead of a program-minted vault, and a real Phoenix hedge for the imbalance.
- A World category submission that lists these questions in their UI. The cards and the "Creators" label are the proposal.
- More than one position per wallet per market, and a partial close.

## What you need to bring

| Thing | Required for |
| --- | --- |
| Nothing | Clicking through the demo, including `/live` on the bundled snapshot |
| `X_BEARER_TOKEN` | Refreshing the index, and turning On X into a live read |
| `KEEPER_KEYPAIR` (the `keys/deployer.json` array) plus a little devnet SOL | The 10-minute oracle job |
