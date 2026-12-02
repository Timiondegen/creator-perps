"use client";

import { Avatar } from "@/components/avatar";
import { ShareCard } from "@/components/share-card";
import { money, pct, px } from "@/lib/utils";
import { PROGRAM_ID } from "@/lib/program";
import Link from "next/link";
import { useEffect, useState } from "react";

type LivePosition = {
  owner: string;
  handle: string;
  symbol: string;
  name: string;
  avatar: string;
  side: number;
  leverage: number;
  collateral: string;
  notional: string;
  entry: string;
  mark: string;
  index: string;
  pnl: string;
  pnlPct: number;
  liq: string;
};

type Book = {
  ok: boolean;
  error?: string;
  positions: LivePosition[];
  config?: string;
  mint?: string;
};

export function DevnetBook() {
  const [book, setBook] = useState<Book | null>(null);

  useEffect(() => {
    let stop = false;
    async function load() {
      try {
        const res = await fetch("/api/devnet");
        const body = (await res.json()) as Book;
        if (!stop) setBook(body);
      } catch (err) {
        if (!stop) setBook({ ok: false, positions: [], error: err instanceof Error ? err.message : "Could not read devnet." });
      }
    }
    const timer = setTimeout(() => void load(), 0);
    const poll = setInterval(() => void load(), 30_000);
    return () => {
      stop = true;
      clearTimeout(timer);
      clearInterval(poll);
    };
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <h1 className="font-display text-4xl">Portfolio</h1>
      <p className="mt-1 text-sm text-muted">
        Open positions on devnet. The program is{" "}
        <a
          className="underline decoration-white/20 underline-offset-2"
          href={`https://explorer.solana.com/address/${PROGRAM_ID}?cluster=devnet`}
          target="_blank"
          rel="noreferrer"
        >
          {PROGRAM_ID.slice(0, 4)}…{PROGRAM_ID.slice(-4)}
        </a>
        . Connect Solflare, set to Devnet, to trade your own.
      </p>
      {book?.mint ? <p className="mt-2 text-xs text-muted">Test USDC mint {book.mint}</p> : null}

      <h2 className="mt-8 text-sm uppercase tracking-wide text-muted">Perps</h2>
      {!book ? (
        <p className="mt-3 text-sm text-muted">Reading the devnet book…</p>
      ) : book.error ? (
        <p className="mt-3 rounded-2xl border border-short/40 bg-short/10 p-4 text-sm text-short">{book.error}</p>
      ) : book.positions.length === 0 ? (
        <p className="mt-3 rounded-2xl border border-dashed border-border p-6 text-sm text-muted">
          No open positions on devnet. Faucet test USDC from a market ticket, then open a long or short.
        </p>
      ) : (
        <ul className="mt-3 space-y-4">
          {book.positions.map((position) => {
            const pnlRaw = BigInt(position.pnl);
            return (
              <li key={`${position.owner}-${position.handle}`} className="rounded-2xl border border-border bg-card p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar url={position.avatar} name={position.name} size={36} />
                  <div>
                    <Link href={`/market/${position.handle}`} className="text-sm">{position.symbol}</Link>
                    <p className="text-xs text-muted">
                      {position.side === 0 ? "LONG" : "SHORT"} {position.leverage}x · {position.owner.slice(0, 4)}…{position.owner.slice(-4)}
                    </p>
                  </div>
                  <div className="ml-auto text-right">
                    <p className={`num text-lg ${pnlRaw >= 0n ? "text-long" : "text-short"}`}>{money(pnlRaw)}</p>
                    <p className="num text-xs text-muted">{pct(position.pnlPct)} on margin</p>
                  </div>
                </div>
                <p className="mt-2 text-xs text-muted">
                  Index {px(BigInt(position.index))} · mark {px(BigInt(position.mark))} · entry {px(BigInt(position.entry))}
                </p>
                <div className="mt-4">
                  <ShareCard
                    name={position.name}
                    avatar={position.avatar}
                    ticker={position.symbol}
                    side={position.side === 0 ? "LONG" : "SHORT"}
                    leverage={position.leverage}
                    pnlRaw={pnlRaw}
                    pnlPct={position.pnlPct}
                    history={[Number(position.entry) / 1e6, Number(position.mark) / 1e6]}
                    size={BigInt(position.notional)}
                    entry={BigInt(position.entry)}
                    mark={BigInt(position.mark)}
                    margin={BigInt(position.collateral)}
                    liq={BigInt(position.liq)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
