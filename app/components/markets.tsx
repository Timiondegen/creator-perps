"use client";

import { Avatar } from "@/components/avatar";
import { valuePosition } from "@/components/demo-store";
import { useDemo } from "@/components/demo-store";
import { ShareCard } from "@/components/share-card";
import { Spark } from "@/components/spark";
import { compact, pct, px } from "@/lib/utils";
import type { Bias } from "@creator-perps/core";
import Link from "next/link";
import { useMemo, useState } from "react";

const filters: { id: "all" | Bias; label: string }[] = [
  { id: "all", label: "All" },
  { id: "long", label: "Long bias" },
  { id: "short", label: "Short bias" },
  { id: "established", label: "Established" },
  { id: "neutral", label: "Neutral" },
];

export function Markets() {
  const demo = useDemo();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]["id"]>("all");
  const hero = demo.quote("inno_sol");
  const position = demo.positions.find((p) => p.handle === "inno_sol");
  const valued = hero && position ? valuePosition(position, hero.markScaled) : null;

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase().replace(/^@/, "");
    return demo.quotes.filter((row) => {
      if (filter !== "all" && row.creator.bias !== filter) return false;
      if (!needle) return true;
      return row.creator.handle.includes(needle) || row.creator.name.toLowerCase().includes(needle);
    });
  }, [demo.quotes, filter, q]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_360px]">
        {hero ? (
          <section className="rounded-3xl border border-border bg-card p-5">
            <p className="text-xs uppercase tracking-[0.16em] text-gold">Hero market</p>
            <div className="mt-3 flex items-center gap-3">
              <Avatar url={hero.creator.profileImageUrl} name={hero.creator.name} size={52} />
              <div>
                <h1 className="font-display text-3xl leading-none">{hero.creator.name}</h1>
                <p className="mt-1 text-sm text-muted">@{hero.creator.handle} · {hero.creator.ticker}</p>
              </div>
              <Link href="/market/inno_sol" className="ml-auto hidden rounded-full bg-long px-4 py-2 text-sm font-medium text-ink sm:inline">
                Trade
              </Link>
            </div>
            <div className="mt-5 flex flex-wrap items-end gap-6">
              <div>
                <p className="text-xs text-muted">Mindshare index</p>
                <p className="num text-4xl">{hero.index.toFixed(1)}</p>
              </div>
              <div>
                <p className="text-xs text-muted">24h</p>
                <p className={`num text-xl ${hero.change24h >= 0 ? "text-long" : "text-short"}`}>{pct(hero.change24h)}</p>
              </div>
              <div>
                <p className="text-xs text-muted">Followers</p>
                <p className="num text-xl">{compact(hero.creator.followers)}</p>
              </div>
            </div>
            <div className="mt-4 overflow-hidden">
              <Spark values={hero.history.map((p) => p.v)} up={hero.change24h >= 0} width={520} height={72} />
            </div>
            <p className="mt-3 max-w-xl text-sm text-muted">
              {hero.creator.description} The index is followers, median post views, mentions, and engagement. This chart is the Dec 2 snapshot walked forward by a demo drift, so the number you trade is the real print unless you push a scenario.
            </p>
            <Link href="/market/inno_sol" className="mt-5 inline-block rounded-full bg-long px-4 py-2 text-sm font-medium text-ink sm:hidden">
              Trade INNO-PERP
            </Link>
          </section>
        ) : null}
        {hero && position && valued ? (
          <ShareCard
            name={hero.creator.name}
            avatar={hero.creator.profileImageUrl}
            ticker={hero.creator.ticker}
            side="LONG"
            leverage={position.leverage}
            pnlRaw={valued.pricePnl}
            pnlPct={valued.pnlPct}
            history={hero.history.map((p) => p.v)}
            size={BigInt(position.notional)}
            entry={BigInt(position.entryPrice)}
            mark={hero.markScaled}
            margin={BigInt(position.collateral)}
            liq={valued.liq}
          />
        ) : (
          <section className="rounded-3xl border border-dashed border-border p-5 text-sm text-muted">
            The sample INNO long is closed. Reset the demo book from Portfolio to bring the card back, or open a new one.
          </section>
        )}
      </div>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search creators"
          className="h-10 w-full rounded-full border border-border bg-card px-4 text-sm outline-none focus:border-long sm:max-w-xs"
        />
        <div className="flex gap-1 overflow-x-auto">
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
      </div>

      {rows.length === 0 ? (
        <p className="mt-8 text-sm text-muted">No creator matches that. The book is the 20 accounts snapshotted on Dec 2.</p>
      ) : (
        <div className="mt-4 overflow-hidden rounded-2xl border border-border">
          <div className="hidden grid-cols-[1.6fr_0.7fr_0.6fr_0.8fr_0.7fr_90px] gap-2 border-b border-border px-4 py-2 text-[11px] uppercase tracking-wide text-muted md:grid">
            <span>Creator</span>
            <span>Index</span>
            <span>24h</span>
            <span>Followers</span>
            <span>Data</span>
            <span />
          </div>
          <ul>
            {rows.map((row) => (
              <li key={row.creator.handle} className="border-b border-border last:border-0">
                <Link href={`/market/${row.creator.handle}`} className="grid items-center gap-2 px-4 py-3 hover:bg-white/[0.03] md:grid-cols-[1.6fr_0.7fr_0.6fr_0.8fr_0.7fr_90px]">
                  <span className="flex items-center gap-3">
                    <Avatar url={row.creator.profileImageUrl} name={row.creator.name} size={36} />
                    <span>
                      <span className="block text-sm">{row.creator.name}</span>
                      <span className="num block text-xs text-muted">{row.creator.ticker}</span>
                    </span>
                  </span>
                  <span className="grid grid-cols-3 gap-2 md:contents">
                    <Labeled k="Index" v={px(row.indexScaled)} />
                    <Labeled k="24h" v={pct(row.change24h)} tone={row.change24h >= 0 ? "long" : "short"} />
                    <Labeled k="Followers" v={compact(row.creator.followers)} muted />
                  </span>
                  <Quality quality={row.creator.dataQuality} />
                  <span className="hidden text-right text-xs text-muted md:inline">Trade</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-3 text-xs text-muted">
        Bias is a chart prior for the demo, not a verdict on the person. ANSEM, MEOW, and BIGBRAIN are flagged because their posts were stale or missing on Dec 2. Mention counts are blank until an X token refresh fills them.
      </p>
    </div>
  );
}

function Labeled({ k, v, tone, muted }: { k: string; v: string; tone?: "long" | "short"; muted?: boolean }) {
  const toneClass = tone === "long" ? "text-long" : tone === "short" ? "text-short" : muted ? "text-muted" : "";
  return (
    <span>
      <span className="block text-[10px] uppercase tracking-wide text-muted md:hidden">{k}</span>
      <span className={`num text-sm ${toneClass}`}>{v}</span>
    </span>
  );
}

function Quality({ quality }: { quality: string }) {
  const tone = quality === "full" ? "text-long" : quality === "partial" ? "text-gold" : "text-short";
  return <span className={`text-xs uppercase tracking-wide ${tone}`}>{quality}</span>;
}
