"use client";

import { Avatar } from "@/components/avatar";
import { DevnetBook } from "@/components/devnet-book";
import { useDemo, valuePosition } from "@/components/demo-store";
import { ShareCard } from "@/components/share-card";
import { Button } from "@/components/ui/button";
import { money, pct, px } from "@/lib/utils";
import { SEED_MARKETS, question } from "@creator-perps/core";
import Link from "next/link";

export function Portfolio() {
  const demo = useDemo();
  if (demo.mode === "devnet") return <DevnetBook />;
  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">Portfolio</h1>
          <p className="mt-1 text-sm text-muted">
            {demo.mode === "demo" ? `${money(demo.cash)} demo USDC` : "Devnet positions live in the program. This page shows the demo book."}
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={demo.faucet}>Faucet $2,000</Button>
          <Button size="sm" variant="ghost" onClick={demo.reset}>Reset</Button>
        </div>
      </div>

      <h2 className="mt-8 text-sm uppercase tracking-wide text-muted">Perps</h2>
      {demo.positions.length === 0 ? (
        <p className="mt-3 rounded-2xl border border-dashed border-border p-6 text-sm text-muted">
          No open positions. The sample book starts with a 3x long on INNO-PERP. Reset brings it back, or open one from any market.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {demo.positions.map((position) => {
            const quote = demo.quote(position.handle);
            if (!quote) return null;
            const valued = valuePosition(position, quote.markScaled);
            return (
              <li key={position.handle} className="rounded-2xl border border-border bg-card p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar url={quote.creator.profileImageUrl} name={quote.creator.name} size={36} />
                  <div>
                    <Link href={`/market/${position.handle}`} className="text-sm">{quote.creator.ticker}</Link>
                    <p className="text-xs text-muted">{position.side === 0 ? "LONG" : "SHORT"} {position.leverage}x</p>
                  </div>
                  <div className="ml-auto text-right">
                    <p className={`num text-lg ${valued.pricePnl >= 0n ? "text-long" : "text-short"}`}>{money(valued.pricePnl)}</p>
                    <p className="num text-xs text-muted">{pct(valued.pnlPct)} · liq {px(valued.liq)}</p>
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => demo.close(position.handle)}>Close</Button>
                  {valued.liquidatable ? (
                    <Button size="sm" variant="short" onClick={() => demo.liquidate(position.handle)}>Liquidate</Button>
                  ) : null}
                  <Link href={`/market/${position.handle}`} className="ml-auto self-center text-xs text-muted">Market</Link>
                </div>
                <div className="mt-4">
                  <ShareCard
                    name={quote.creator.name}
                    avatar={quote.creator.profileImageUrl}
                    ticker={quote.creator.ticker}
                    side={position.side === 0 ? "LONG" : "SHORT"}
                    leverage={position.leverage}
                    pnlRaw={valued.pricePnl}
                    pnlPct={valued.pnlPct}
                    history={quote.history.map((p) => p.v)}
                    size={BigInt(position.notional)}
                    entry={BigInt(position.entryPrice)}
                    mark={quote.markScaled}
                    margin={BigInt(position.collateral)}
                    liq={valued.liq}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="mt-8 text-sm uppercase tracking-wide text-muted">Prediction tickets</h2>
      {demo.bets.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No tickets. The Creators board is a set of 24h yes/no markets.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {demo.bets.map((ticket) => {
            const seed = SEED_MARKETS.find((m) => m.id === ticket.marketId);
            const pool = demo.pools[ticket.marketId];
            if (!seed || !pool) return null;
            return (
              <li key={ticket.marketId} className="rounded-2xl border border-border bg-card p-4 text-sm">
                <p>{question(seed.handle, seed.metric, seed.threshold)}</p>
                <p className="mt-1 text-xs text-muted">
                  {ticket.side.toUpperCase()} · {money(BigInt(ticket.stake), 0)}
                  {pool.settled ? ` · settled ${pool.outcome}` : ""}
                </p>
                {pool.settled ? (
                  <Button size="sm" className="mt-2" onClick={() => demo.claim(ticket.marketId)}>Claim</Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
