"use client";

import {
  CAPTURED_AT,
  CREATORS,
  HERO_HANDLE,
  SEED_MARKETS,
  creatorByHandle,
  equity,
  isLiquidatable,
  liquidationPrice,
  maintenance,
  openFee,
  pnl,
  quoteCreator,
  usd,
  type Quote,
} from "@creator-perps/core";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type Scenario = "base" | "rally" | "fade";
export type Mode = "demo" | "devnet";

const MULT: Record<Scenario, number> = { base: 1, rally: 1.12, fade: 0.7 };
const KEY = "creator-perps-demo-v1";

export type DemoPosition = {
  handle: string;
  side: 0 | 1;
  collateral: string;
  notional: string;
  entryPrice: string;
  leverage: number;
};

export type DemoBet = {
  marketId: string;
  side: "yes" | "no";
  stake: string;
};

type Pool = {
  yes: string;
  no: string;
  settled?: boolean;
  outcome?: "yes" | "no";
  observed?: number;
};

type State = {
  cash: string;
  positions: DemoPosition[];
  bets: DemoBet[];
  pools: Record<string, Pool>;
  scenario: Scenario;
};

function fresh(): State {
  const creator = creatorByHandle(HERO_HANDLE)!;
  const quote = quoteCreator(creator, Date.parse(CAPTURED_AT));
  const margin = usd(500);
  const notional = margin * 3n;
  const fee = openFee(notional);
  const entry = (quote.markScaled * 1426n) / 1512n;
  const pools: Record<string, Pool> = {};
  for (const market of SEED_MARKETS) {
    pools[market.id] = {
      yes: usd(market.yesPool).toString(),
      no: usd(market.noPool).toString(),
      settled: market.settled,
      outcome: market.outcome,
      observed: market.observed,
    };
  }
  return {
    cash: (usd(5_000) - margin - fee).toString(),
    positions: [
      {
        handle: HERO_HANDLE,
        side: 0,
        collateral: margin.toString(),
        notional: notional.toString(),
        entryPrice: entry.toString(),
        leverage: 3,
      },
    ],
    bets: [],
    pools,
    scenario: "base",
  };
}

function scaleQuote(q: Quote, scenario: Scenario): Quote {
  const m = MULT[scenario];
  if (m === 1) return q;
  const index = Math.round(q.index * m * 10) / 10;
  const ratio = q.index === 0 ? 1 : index / q.index;
  const history = q.history.map((point, i) =>
    i === q.history.length - 1 ? { ...point, v: index } : point,
  );
  const dayAgo = history[history.length - 25]?.v ?? index;
  return {
    ...q,
    index,
    indexScaled: BigInt(Math.round(Number(q.indexScaled) * ratio)),
    markScaled: BigInt(Math.round(Number(q.markScaled) * ratio)),
    history,
    change24h: dayAgo ? index / dayAgo - 1 : 0,
  };
}

export function valuePosition(position: DemoPosition, mark: bigint) {
  const collateral = BigInt(position.collateral);
  const notional = BigInt(position.notional);
  const entry = BigInt(position.entryPrice);
  const pricePnl = pnl(position.side, notional, entry, mark);
  const eq = equity(collateral, pricePnl, 0n);
  const maint = maintenance(notional);
  return {
    pricePnl,
    equity: eq,
    maintenance: maint,
    liq: liquidationPrice(position.side, collateral, notional, entry),
    liquidatable: isLiquidatable(eq, maint),
    pnlPct: collateral === 0n ? 0 : Number(pricePnl) / Number(collateral),
  };
}

type DemoApi = {
  ready: boolean;
  mode: Mode;
  setMode: (mode: Mode) => void;
  scenario: Scenario;
  setScenario: (scenario: Scenario) => void;
  cash: bigint;
  positions: DemoPosition[];
  bets: DemoBet[];
  pools: Record<string, Pool>;
  notice: string | null;
  clearNotice: () => void;
  quote: (handle: string) => Quote | undefined;
  quotes: Quote[];
  open: (handle: string, side: 0 | 1, marginUsd: number, leverage: number) => string | null;
  close: (handle: string) => string | null;
  liquidate: (handle: string) => string | null;
  bet: (marketId: string, side: "yes" | "no", stakeUsd: number) => string | null;
  settle: (marketId: string) => string | null;
  claim: (marketId: string) => string | null;
  faucet: () => void;
  reset: () => void;
};

const Ctx = createContext<DemoApi | null>(null);

export function DemoProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(fresh);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<Mode>("demo");
  const [now, setNow] = useState(Date.parse(CAPTURED_AT));
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let saved: State | null = null;
    const raw = localStorage.getItem(KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as State;
        if (parsed.positions && parsed.pools) saved = parsed;
      } catch {
        saved = null;
      }
    }
    const tick = window.setTimeout(() => {
      if (saved) setState(saved);
      setNow(Date.now());
      setReady(true);
    }, 0);
    const id = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      window.clearTimeout(tick);
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem(KEY, JSON.stringify(state));
  }, [state, ready]);

  const quotes = useMemo(
    () => CREATORS.map((c) => scaleQuote(quoteCreator(c, now), state.scenario)),
    [now, state.scenario],
  );
  const byHandle = useMemo(() => new Map(quotes.map((q) => [q.creator.handle, q])), [quotes]);

  const fail = useCallback((message: string) => {
    setNotice(message);
    return message;
  }, []);

  const open = useCallback(
    (handle: string, side: 0 | 1, marginUsd: number, leverage: number) => {
      const q = byHandle.get(handle);
      if (!q) return fail("That creator isn't in the book.");
      if (marginUsd < 10 || marginUsd > 25_000) return fail("Margin is between $10 and $25,000.");
      if (leverage < 1 || leverage > 3) return fail("Leverage stops at 3x.");
      const margin = usd(marginUsd);
      const notional = margin * BigInt(leverage);
      const fee = openFee(notional);
      if (BigInt(state.cash) < margin + fee) return fail("Not enough demo USDC. Hit the faucet.");
      if (state.positions.some((p) => p.handle === handle)) {
        return fail("One position per creator. Close it before flipping.");
      }
      setState((prev) => ({
        ...prev,
        cash: (BigInt(prev.cash) - margin - fee).toString(),
        positions: [
          ...prev.positions,
          {
            handle,
            side,
            collateral: margin.toString(),
            notional: notional.toString(),
            entryPrice: q.markScaled.toString(),
            leverage,
          },
        ],
      }));
      setNotice(null);
      return null;
    },
    [byHandle, fail, state.cash, state.positions],
  );

  const close = useCallback(
    (handle: string) => {
      const position = state.positions.find((p) => p.handle === handle);
      const q = byHandle.get(handle);
      if (!position || !q) return fail("No open position.");
      const { equity: eq } = valuePosition(position, q.markScaled);
      const payout = eq > 0n ? eq : 0n;
      setState((prev) => ({
        ...prev,
        cash: (BigInt(prev.cash) + payout).toString(),
        positions: prev.positions.filter((p) => p.handle !== handle),
      }));
      setNotice(null);
      return null;
    },
    [byHandle, fail, state.positions],
  );

  const liquidate = useCallback(
    (handle: string) => {
      const position = state.positions.find((p) => p.handle === handle);
      const q = byHandle.get(handle);
      if (!position || !q) return fail("No open position.");
      const valued = valuePosition(position, q.markScaled);
      if (!valued.liquidatable) return fail("Equity is still above the 8% maintenance band.");
      setState((prev) => ({
        ...prev,
        positions: prev.positions.filter((p) => p.handle !== handle),
      }));
      setNotice("Liquidated. The vault kept what was left. On devnet a keeper is paid the bounty.");
      return null;
    },
    [byHandle, fail, state.positions],
  );

  const bet = useCallback(
    (marketId: string, side: "yes" | "no", stakeUsd: number) => {
      const pool = state.pools[marketId];
      if (!pool) return fail("Unknown market.");
      if (pool.settled) return fail("That market is already settled.");
      if (stakeUsd < 1) return fail("Minimum stake is $1.");
      const stake = usd(stakeUsd);
      if (BigInt(state.cash) < stake) return fail("Not enough demo USDC.");
      if (state.bets.some((b) => b.marketId === marketId)) return fail("You already have a side on this market.");
      setState((prev) => {
        const current = prev.pools[marketId];
        return {
          ...prev,
          cash: (BigInt(prev.cash) - stake).toString(),
          bets: [...prev.bets, { marketId, side, stake: stake.toString() }],
          pools: {
            ...prev.pools,
            [marketId]: {
              ...current,
              yes: (BigInt(current.yes) + (side === "yes" ? stake : 0n)).toString(),
              no: (BigInt(current.no) + (side === "no" ? stake : 0n)).toString(),
            },
          },
        };
      });
      setNotice(null);
      return null;
    },
    [fail, state.bets, state.cash, state.pools],
  );

  const settle = useCallback(
    (marketId: string) => {
      const seed = SEED_MARKETS.find((m) => m.id === marketId);
      const creator = seed ? creatorByHandle(seed.handle) : undefined;
      if (!seed || !creator || !state.pools[marketId] || state.pools[marketId].settled) {
        return fail("Nothing to settle.");
      }
      const observed =
        seed.metric === "impressions"
          ? creator.impressionsPerPost ?? 0
          : seed.metric === "followers"
            ? creator.followers
            : creator.mentions24h ?? 0;
      const outcome: "yes" | "no" = observed >= seed.threshold ? "yes" : "no";
      setState((prev) => ({
        ...prev,
        pools: {
          ...prev.pools,
          [marketId]: { ...prev.pools[marketId], settled: true, outcome, observed },
        },
      }));
      setNotice(`Settled ${outcome.toUpperCase()} on the Dec 2 snapshot (${observed.toLocaleString("en-US")}).`);
      return null;
    },
    [fail, state.pools],
  );

  const claim = useCallback(
    (marketId: string) => {
      const pool = state.pools[marketId];
      const ticket = state.bets.find((b) => b.marketId === marketId);
      if (!pool || !ticket) return fail("No ticket on that market.");
      if (!pool.settled || !pool.outcome) return fail("Wait for the oracle to settle it.");
      const stake = BigInt(ticket.stake);
      const yes = BigInt(pool.yes);
      const no = BigInt(pool.no);
      const winning = pool.outcome === "yes" ? yes : no;
      let payout = 0n;
      if (ticket.side === pool.outcome) {
        payout = winning === 0n ? stake : (stake * (yes + no)) / winning;
      } else if (winning === 0n) {
        payout = stake;
      }
      setState((prev) => ({
        ...prev,
        cash: (BigInt(prev.cash) + payout).toString(),
        bets: prev.bets.filter((b) => b.marketId !== marketId),
      }));
      setNotice(payout > 0n ? "Claimed." : "That side lost. The stake stays in the pool.");
      return null;
    },
    [fail, state.bets, state.pools],
  );

  const api = useMemo<DemoApi>(
    () => ({
      ready,
      mode,
      setMode,
      scenario: state.scenario,
      setScenario: (scenario) => setState((prev) => ({ ...prev, scenario })),
      cash: BigInt(state.cash),
      positions: state.positions,
      bets: state.bets,
      pools: state.pools,
      notice,
      clearNotice: () => setNotice(null),
      quote: (handle) => byHandle.get(handle.toLowerCase().replace(/^@/, "")),
      quotes,
      open,
      close,
      liquidate,
      bet,
      settle,
      claim,
      faucet: () => setState((prev) => ({ ...prev, cash: (BigInt(prev.cash) + usd(2_000)).toString() })),
      reset: () => {
        const next = fresh();
        setState(next);
        setNotice("Demo book reset. The INNO long is back.");
      },
    }),
    [bet, byHandle, claim, close, liquidate, mode, notice, open, quotes, ready, settle, state],
  );

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useDemo() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useDemo outside provider");
  return ctx;
}
