"use client";

import { Avatar } from "@/components/avatar";
import { Spark } from "@/components/spark";
import { money, pct, px, signedMoney } from "@/lib/utils";

export function ShareCard({
  name,
  avatar,
  ticker,
  side,
  leverage,
  pnlRaw,
  pnlPct,
  history,
  size,
  entry,
  mark,
  margin,
  liq,
}: {
  name: string;
  avatar: string;
  ticker: string;
  side: "LONG" | "SHORT";
  leverage: number;
  pnlRaw: bigint;
  pnlPct: number;
  history: number[];
  size: bigint;
  entry: bigint;
  mark: bigint;
  margin: bigint;
  liq: bigint;
}) {
  const up = pnlRaw >= 0n;
  const tone = up ? "text-long" : "text-short";
  const pill = side === "LONG" ? "bg-long text-ink" : "bg-short text-ink";
  return (
    <article
      id="share-card"
      className="w-[360px] max-w-full rounded-[18px] border border-white/10 bg-[#10120d] p-4 text-[#f4f1ea] shadow-[0_20px_60px_rgba(0,0,0,0.35)]"
    >
      <header className="flex items-center justify-between text-[11px] tracking-[0.16em] text-[#b7b1a6]">
        <span className="font-display text-[15px] tracking-normal text-[#f4f1ea]">Creator Perps</span>
        <span className="inline-flex items-center gap-1.5">
          <i className="size-1.5 rounded-full bg-long" />
          LIVE
        </span>
      </header>
      <div className="mt-4 flex items-center gap-3">
        <Avatar url={avatar} name={name} size={44} />
        <div className="min-w-0">
          <div className="truncate text-base">{name}</div>
          <div className="mt-1 flex items-center gap-2">
            <span className="num text-xs text-[#b7b1a6]">{ticker}</span>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${pill}`}>
              {side} {leverage}x
            </span>
          </div>
        </div>
      </div>
      <p className="mt-4 text-[11px] uppercase tracking-[0.14em] text-[#b7b1a6]">Unrealized PnL</p>
      <p className={`num mt-1 text-[32px] leading-none font-medium ${tone}`}>{signedMoney(pnlRaw)}</p>
      <p className={`num mt-1 text-sm ${tone}`}>({pct(pnlPct)})</p>
      <div className="mt-3">
        <Spark values={history} up={up} width={328} height={46} />
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-y-3 border-t border-white/10 pt-3 text-xs">
        <Cell k="Size" v={money(size, 0)} />
        <Cell k="Entry" v={px(entry)} />
        <Cell k="Mark" v={px(mark)} />
        <Cell k="Margin" v={money(margin, 0)} />
        <Cell k="Liq. price" v={px(liq)} />
        <Cell k="Index" v="X mindshare" />
      </dl>
    </article>
  );
}

function Cell({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-[10px] uppercase tracking-wide text-[#8d877c]">{k}</dt>
      <dd className="num mt-0.5 text-[13px]">{v}</dd>
    </div>
  );
}
