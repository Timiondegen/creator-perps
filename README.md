# Creator Perps

Perpetual futures on X creators. You go long the ones getting louder and short the ones going quiet. Each market's oracle is a **mindshare index** built from followers, median post views, mentions, and engagement. A second board is a set of 24-hour yes/no markets, settled from the same data.

This is a hackathon MVP for the Solana Foundation [Perps and Prediction Markets](https://hackathons.solana.com/hackathons/perps-and-prediction-markets) track. It was built during the hackathon with AI assistance. The owner is Timi ([@timiondegen](https://x.com/timiondegen)).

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

Switch the header to **Devnet** when you want Solflare to sign a real transaction. Until the program is bootstrapped on a cluster, that button explains the missing step instead of pretending a trade landed.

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

`solana airdrop` and `requestAirdrop` on `https://api.devnet.solana.com` return HTTP 410. The faucet is closed on that cluster. [faucet.solana.com](https://faucet.solana.com) is the replacement, and it asks you to sign in with GitHub before it will send SOL. This checkout could not get any devnet SOL without that login.

The deployer key for this machine is `keys/deployer.json` (gitignored). Fund this address with **at least 5 SOL**. The program binary needs about 2.16 SOL of rent, and deploy holds a second copy in a buffer until the upload finishes:

`8ZqG8yWG5CgmYhbcdhrtQBCRtg4f6XjDeu7TtiLrkuSs`

On [faucet.solana.com](https://faucet.solana.com), choose Devnet, paste that address, and request SOL. Two requests may be required. Then, from this checkout:

```bash
solana config set --url https://api.devnet.solana.com --keypair keys/deployer.json
solana balance
anchor deploy --provider.cluster devnet --provider.wallet keys/deployer.json
ANCHOR_PROVIDER_URL=https://api.devnet.solana.com \
  ANCHOR_WALLET=keys/deployer.json \
  npm run bootstrap
ANCHOR_PROVIDER_URL=https://api.devnet.solana.com \
  ANCHOR_WALLET=keys/deployer.json \
  npm run keeper
```

If you would rather the upgrade authority be a key you generated, replace `keys/deployer.json` before `anchor deploy`. The program address stays `2UVYQjrtk8fbDUwu8JPMDcahRZ7vnUmTJNw9S5pgsrKJ` as long as `keys/creator-perps-keypair.json` is the program id.

Bootstrap creates the config, mints test USDC into the vault, creates the 20 markets, and writes the snapshot prices. Faucet is on, 2,000 USDC per call, oracle staleness 1 hour.

Keep the prints fresh from the oracle key:

```bash
ANCHOR_PROVIDER_URL=https://api.devnet.solana.com \
  ANCHOR_WALLET=keys/oracle.json \
  npm run keeper
```

The admin is also allowed to push a price, which is what bootstrap uses. Set the oracle to a dedicated key with `set_oracle` before anyone else should be publishing.

The app already talks to public devnet when you switch the header to Devnet. Set `NEXT_PUBLIC_RPC_URL` only if you want a different RPC. Connect Solflare with the wallet set to Devnet, then open a position. The trader needs test USDC from the program faucet first. The faucet button on the portfolio page fills the demo book, not a devnet wallet.

## Public site

Demo mode is the default and needs no environment variables. A production build is `npm run build --prefix app`, then `npm run start --prefix app`.

Vercel, using your own account:

1. Import this repository. Do not change the framework preset from Next.js.
2. Set **Root Directory** to `app`.
3. Turn on **Include source files outside of the Root Directory in the Build Step**. The index package lives in `packages/core`, one level above the app.
4. Leave the environment empty for the demo. Optional: `NEXT_PUBLIC_RPC_URL=https://api.devnet.solana.com`. Optional, server-side only: `X_BEARER_TOKEN` turns On X into a polled live read. Do not prefix that token with `NEXT_PUBLIC_`.
5. Deploy. With no token, the site serves the Dec 2 snapshot, including the On X posts that are in `data/creators.json`.

`vercel.json` at the repo root records the install and build commands for a root-directory setup. The Root Directory setting itself is a project setting, not something the file can force.

## Two-minute demo

1. Land on Markets. Point at the INNO card: real photo, INNO-PERP, LONG 3x, about +18% on a $500 margin. Say the index is followers, views, mentions, and engagement, snapshotted 2 Dec 2026.
2. Open the market. Show index versus mark, the four components, and the stale banner on ANSEM or MEOW if you click through the list.
3. Hit Fade. The long goes through maintenance. Liquidate it. Say a keeper can do that on chain, permissionlessly.
4. Open Predict. "Will @mert clear 80,000 views on a post in 24h?" Buy Yes. Settle. The snapshot decides. Claim.
5. Flip to Devnet and open Connect. Solflare is the recommended wallet. If it isn't installed, the row links to the download. Say the program is the same rules the demo just used, with the vault as counterparty until there's a real book, and that the Phoenix seam is the limit-order slot.

## Submission blurb

Creator Perps is a perpetual on each creator's X mindshare, plus 24-hour yes/no markets on views, followers, and mentions. The index is a public formula over a real 2 Dec 2026 snapshot, refreshable from the X API. The Solana program custodies margin in a test USDC vault, prices off a keeper-fed oracle, charges funding, and lets anyone liquidate. The app trades in a no-key demo and can sign on devnet with Solflare. Built during the Perps and Prediction Markets hackathon with AI assistance.

## What's left

- A funded devnet deploy. Send at least 5 SOL to `8ZqG8yWG5CgmYhbcdhrtQBCRtg4f6XjDeu7TtiLrkuSs` from [faucet.solana.com](https://faucet.solana.com), then run the deploy commands above. The program, the local validator test, and the bootstrap script are ready.
- Mention counts, once a bearer token can call recent search counts.
- Charging funding inside the demo book. The program already does.
- Deposits instead of a program-minted vault, and a real Phoenix hedge for the imbalance.
- A World category submission that lists these questions in their UI. The cards and the "Creators" label are the proposal.
- More than one position per wallet per market, and a partial close.

## What you need to bring

| Thing | Required for |
| --- | --- |
| Nothing | Clicking through the demo |
| `X_BEARER_TOKEN` | Refreshing the index, and the live On X feed |
| A devnet wallet with SOL, and the key you want as upgrade authority | Deploying and keeping the oracle warm |
