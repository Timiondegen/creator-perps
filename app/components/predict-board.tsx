"use client";

import { Avatar } from "@/components/avatar";
import { useDemo } from "@/components/demo-store";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/utils";
import { SEED_MARKETS, creatorByHandle, question, type Metric } from "@creator-perps/core";
import { useState } from "react";

const filters: { id: "all" | Metric; label: string }[] = [
  { id: "all", label: "All" },
  { id: "impressions", label: "Impressions" },
  { id: "followers", label: "Followers" },
  { id: "mentions", label: "Mentions" },
];

export function PredictBoard() {
  const demo = useDemo();
  const [filter, setFilter] = useState<(typeof filters)[number]["id"]>("all");
  const [stakes, setStakes] = useState<Record<string, string>>({});
  const markets = SEED_MARKETS.filter((m) => filter === "all" || m.metric === filter);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <p className="text-xs uppercase tracking-[0.18em] text-gold">Category · Creators</p>
      <h1 className="mt-2 font-display text-4xl">24h creator markets</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted">
        Yes or no, settled from the X snapshot. The pool is parimutuel: winners split the whole pot in proportion to their stake. This is the shape of a Creators category, not an order book.
      </p>
      <div className="mt-4 flex gap-1 overflow-x-auto">
        {filters.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs ${filter === f.id ? "bg-white text-ink" : "bg-white/5 text-muted"}`}
          >
            {f.label}
          </button>
        ))}
      </div>
      {markets.length === 0 ? (
        <p className="mt-8 text-sm text-muted">No mention markets in this snapshot. The counts API was not available on Dec 2, so none were listed.</p>
      ) : (
        <ul className="mt-5 grid gap-3 md:grid-cols-2">
          {markets.map((market) => {
            const creator = creatorByHandle(market.handle);
            const pool = demo.pools[market.id];
            if (!creator || !pool) return null;
            const yes = BigInt(pool.yes);
            const no = BigInt(pool.no);
            const total = yes + no;
            const yesPct = total === 0n ? 50 : Number((yes * 100n) / total);
            const ticket = demo.bets.find((b) => b.marketId === market.id);
            const stake = stakes[market.id] ?? "25";
            return (
              <li key={market.id} className="rounded-2xl border border-border bg-card p-4">
                <div className="flex items-center gap-2 text-xs text-muted">
                  <Avatar url={creator.profileImageUrl} name={creator.name} size={22} />
                  <span>@{creator.handle}</span>
                  <span className="rounded-full bg-white/5 px-2 py-0.5 uppercase">{market.metric}</span>
                  {creator.dataQuality !== "full" ? <span className="text-gold">{creator.dataQuality}</span> : null}
                </div>
                <h2 className="mt-2 text-lg leading-snug">{question(market.handle, market.metric, market.threshold)}</h2>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-short/70">
                  <div className="h-full bg-long" style={{ width: `${yesPct}%` }} />
                </div>
                <p className="mt-1 flex justify-between text-xs text-muted">
                  <span>Yes {yesPct}% · {money(yes, 0)}</span>
                  <span>No {100 - yesPct}% · {money(no, 0)}</span>
                </p>
                {pool.settled ? (
                  <p className="mt-3 text-sm">
                    Settled <span className="uppercase">{pool.outcome}</span>
                    {pool.observed != null ? ` · observed ${pool.observed.toLocaleString("en-US")}` : ""}.
                  </p>
                ) : (
                  <p className="mt-3 text-xs text-muted">{market.hoursLeft}h left in the demo window.</p>
                )}
                {ticket ? (
                  <div className="mt-3 flex items-center justify-between text-sm">
                    <span>You are {ticket.side.toUpperCase()} for {money(BigInt(ticket.stake), 0)}</span>
                    {pool.settled ? (
                      <Button size="sm" onClick={() => demo.claim(market.id)}>Claim</Button>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => demo.settle(market.id)}>Settle</Button>
                    )}
                  </div>
                ) : pool.settled ? null : (
                  <div className="mt-3 flex items-center gap-2">
                    <input
                      value={stake}
                      onChange={(e) => setStakes((s) => ({ ...s, [market.id]: e.target.value }))}
                      className="num h-9 w-20 rounded-full border border-border bg-background px-3 text-sm"
                      inputMode="decimal"
                    />
                    <Button size="sm" onClick={() => demo.bet(market.id, "yes", Number(stake) || 0)}>Yes</Button>
                    <Button size="sm" variant="short" onClick={() => demo.bet(market.id, "no", Number(stake) || 0)}>No</Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
