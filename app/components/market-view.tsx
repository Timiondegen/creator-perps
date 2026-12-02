"use client";

import { Avatar } from "@/components/avatar";
import { useDemo, valuePosition } from "@/components/demo-store";
import { OnXPanel } from "@/components/on-x";
import { ShareCard } from "@/components/share-card";
import { Spark } from "@/components/spark";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { compact, money, pct, px } from "@/lib/utils";
import { creatorPerpsVenue, liquidationPrice, openFee, usd } from "@creator-perps/core";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { toPng } from "html-to-image";
import Link from "next/link";
import { useState } from "react";

export function MarketView({ handle }: { handle: string }) {
  const demo = useDemo();
  const { connection } = useConnection();
  const wallet = useWallet();
  const quote = demo.quote(handle);
  const [side, setSide] = useState<0 | 1>(0);
  const [margin, setMargin] = useState(500);
  const [leverage, setLeverage] = useState(3);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  if (!quote) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <h1 className="font-display text-3xl">No market for @{handle}</h1>
        <p className="mt-2 text-muted">The book is the 20 creators snapshotted on Dec 2, 2026.</p>
        <Link href="/" className="mt-4 inline-block text-sm text-long">Back to markets</Link>
      </div>
    );
  }

  const c = quote.creator;
  const notional = margin * leverage;
  const fee = openFee(usd(notional));
  const entry = quote.markScaled;
  const liq = liquidationPrice(side, usd(margin), usd(notional), entry);
  const position = demo.positions.find((p) => p.handle === c.handle);
  const valued = position ? valuePosition(position, quote.markScaled) : null;
  const plan = creatorPerpsVenue.planOpen({
    handle: c.handle,
    symbol: c.ticker,
    side: side === 0 ? "long" : "short",
    marginUsd: margin,
    leverage,
  });

  async function submit() {
    setLocalError(null);
    setStatus(null);
    if (demo.mode === "demo") {
      const err = demo.open(c.handle, side, margin, leverage);
      if (err) setLocalError(err);
      return;
    }
    setBusy(true);
    try {
      const { tradeDevnet } = await import("@/lib/chain");
      const sig = await tradeDevnet({
        connection,
        signer:
          wallet.publicKey && wallet.signTransaction && wallet.signAllTransactions
            ? {
                publicKey: wallet.publicKey,
                signTransaction: wallet.signTransaction,
                signAllTransactions: wallet.signAllTransactions,
              }
            : null,
        handle: c.handle,
        side,
        margin,
        leverage,
      });
      setStatus(`Confirmed. https://explorer.solana.com/tx/${sig}?cluster=devnet`);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Devnet trade failed.");
    } finally {
      setBusy(false);
    }
  }

  async function downloadCard() {
    const node = document.getElementById("share-card");
    if (!node) return;
    const url = await toPng(node, { pixelRatio: 2, cacheBust: true });
    const a = document.createElement("a");
    a.href = url;
    a.download = `${c.ticker}-position.png`;
    a.click();
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[1fr_340px]">
      <div>
        <Link href="/" className="text-xs text-muted">Markets</Link>
        <div className="mt-3 flex items-center gap-3">
          <Avatar url={c.profileImageUrl} name={c.name} size={56} />
          <div>
            <h1 className="font-display text-4xl leading-none">{c.name}</h1>
            <p className="mt-1 text-sm text-muted">@{c.handle} · {c.ticker}</p>
          </div>
        </div>
        {c.dataQuality !== "full" ? (
          <p className="mt-4 rounded-xl border border-gold/40 bg-gold/10 px-3 py-2 text-sm text-gold">
            {c.dataQuality === "stale" ? "Stale tape." : "Partial tape."} {c.qualityNote} Devnet refuses new opens while the oracle is older than its staleness window. Closes still go through.
          </p>
        ) : null}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat k="Index" v={quote.index.toFixed(1)} />
          <Stat k="Mark" v={px(quote.markScaled)} />
          <Stat k="24h" v={pct(quote.change24h)} tone={quote.change24h >= 0 ? "long" : "short"} />
          <Stat
            k="Funding"
            v={`${Math.abs(quote.fundingHourly * 100).toFixed(4)}% / hr`}
            hint={quote.fundingHourly >= 0 ? "Longs pay" : "Shorts pay"}
          />
        </div>
        <div className="mt-4 rounded-2xl border border-border bg-card p-4">
          <Spark values={quote.history.map((p) => p.v)} up={quote.change24h >= 0} width={640} height={160} />
          <p className="mt-2 text-xs text-muted">Seven days into the Dec 2 print. Last point is the index. Mark can sit up to 1% away when the book is lopsided.</p>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-border bg-card p-4">
            <p className="text-xs uppercase tracking-wide text-muted">What the index is made of</p>
            <Bar label="Audience" detail={`${compact(c.followers)} followers`} value={quote.parts.audience} max={80} />
            <Bar
              label="Attention"
              detail={c.impressionsArePrior ? "Prior, 4% of followers" : `${compact(c.impressionsPerPost ?? 0)} median views`}
              value={quote.parts.attention}
              max={80}
            />
            <Bar
              label="Conversation"
              detail={c.mentions24h == null ? "Mentions not in this snapshot" : `${compact(c.mentions24h)} mentions / 24h`}
              value={quote.parts.conversation}
              max={20}
            />
            <Bar
              label="Heat"
              detail={c.engagementRate == null ? "—" : `${(c.engagementRate * 100).toFixed(2)}% engagement`}
              value={quote.parts.heat}
              max={18}
            />
          </div>
          <div className="rounded-2xl border border-border bg-card p-4 text-sm">
            <p className="text-xs uppercase tracking-wide text-muted">Book</p>
            <p className="mt-2">Long OI <span className="num">{money(quote.longOi, 0)}</span></p>
            <p>Short OI <span className="num">{money(quote.shortOi, 0)}</span></p>
            <p className="mt-3 text-muted">
              In demo this book is simulated from the bias tag so funding has a sign. On devnet the open interest is whatever wallets have actually posted.
            </p>
            <p className="mt-3 text-muted">{c.description}</p>
          </div>
        </div>
        {position && valued ? (
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm">Your position</p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={downloadCard}>Save card</Button>
                <Button size="sm" variant="outline" onClick={() => demo.close(c.handle)}>Close</Button>
                {valued.liquidatable ? (
                  <Button size="sm" variant="short" onClick={() => demo.liquidate(c.handle)}>Liquidate</Button>
                ) : null}
              </div>
            </div>
            <ShareCard
              name={c.name}
              avatar={c.profileImageUrl}
              ticker={c.ticker}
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
        ) : null}
        <OnXPanel handle={c.handle} />
      </div>

      <aside className="h-fit rounded-3xl border border-border bg-card p-4 lg:sticky lg:top-20">
        <div className="grid grid-cols-2 gap-1 rounded-full bg-black/30 p-1">
          <button className={`rounded-full py-2 text-sm ${side === 0 ? "bg-long text-ink" : "text-muted"}`} onClick={() => setSide(0)}>Long</button>
          <button className={`rounded-full py-2 text-sm ${side === 1 ? "bg-short text-ink" : "text-muted"}`} onClick={() => setSide(1)}>Short</button>
        </div>
        <div className="mt-3 flex gap-2 text-xs">
          <span className="rounded-full bg-white px-2 py-1 text-ink">Market</span>
          <span className="cursor-not-allowed rounded-full border border-border px-2 py-1 text-muted" title="Limit orders are the Phoenix route. Not wired in this MVP.">
            Limit
          </span>
        </div>
        <label className="mt-4 block text-xs text-muted">Margin (USDC)</label>
        <input
          type="number"
          min={10}
          max={25000}
          value={margin}
          onChange={(e) => setMargin(Number(e.target.value))}
          className="num mt-1 h-11 w-full rounded-xl border border-border bg-background px-3 outline-none focus:border-long"
        />
        <div className="mt-4 flex items-center justify-between text-xs text-muted">
          <span>Leverage</span>
          <span className="num text-foreground">{leverage}x</span>
        </div>
        <Slider className="mt-3" min={1} max={3} step={1} value={[leverage]} onValueChange={(v) => setLeverage(v[0] ?? 1)} />
        <dl className="mt-4 space-y-1.5 text-sm">
          <Row k="Index" v={quote.index.toFixed(1)} />
          <Row k="Mark" v={px(quote.markScaled)} />
          <Row k="Size" v={money(usd(notional), 0)} />
          <Row k="Liq. price" v={px(liq)} />
          <Row k="Fee" v={money(fee)} />
        </dl>
        <Button className="mt-4 w-full" variant={side === 0 ? "default" : "short"} size="lg" disabled={busy} onClick={submit}>
          {busy ? "Waiting for Solflare" : `${side === 0 ? "Long" : "Short"} ${c.ticker}`}
        </Button>
        {localError ? <p className="mt-2 text-sm text-short">{localError}</p> : null}
        {status ? <p className="mt-2 break-all text-sm text-long">{status}</p> : null}
        <p className="mt-3 text-xs text-muted">{plan.summary}</p>
        <div className="mt-4 border-t border-border pt-3">
          <p className="text-xs text-muted">Demo tape</p>
          <div className="mt-2 grid grid-cols-3 gap-1">
            {(["base", "rally", "fade"] as const).map((s) => (
              <button
                key={s}
                onClick={() => demo.setScenario(s)}
                className={`rounded-full py-1.5 text-xs capitalize ${demo.scenario === s ? "bg-gold text-ink" : "bg-white/5 text-muted"}`}
              >
                {s}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">Rally lifts every index 12%. Fade cuts them 30%, enough to push the sample 3x INNO long through maintenance.</p>
        </div>
      </aside>
    </div>
  );
}

function Stat({ k, v, tone, hint }: { k: string; v: string; tone?: "long" | "short"; hint?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card px-3 py-2">
      <p className="text-[11px] uppercase tracking-wide text-muted">{k}</p>
      <p className={`num text-lg ${tone === "long" ? "text-long" : tone === "short" ? "text-short" : ""}`}>{v}</p>
      {hint ? <p className="text-[11px] text-muted">{hint}</p> : null}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted">{k}</dt>
      <dd className="num">{v}</dd>
    </div>
  );
}

function Bar({ label, detail, value, max }: { label: string; detail: string; value: number; max: number }) {
  return (
    <div className="mt-3">
      <div className="flex justify-between text-xs">
        <span>{label}</span>
        <span className="num text-muted">{value.toFixed(1)}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full bg-long" style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
      </div>
      <p className="mt-1 text-[11px] text-muted">{detail}</p>
    </div>
  );
}
