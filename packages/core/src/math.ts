/** Integer perp math. Keep this in lockstep with programs/creator-perps/src/math.rs. */

export const PRICE_SCALE = 1_000_000n;
export const FUNDING_SCALE = 1_000_000_000n;
export const MAX_HOURLY_FUNDING = 100_000n;
export const SIDE_LONG = 0;
export const SIDE_SHORT = 1;
export const FEE_BPS = 10;
export const MAINT_BPS = 800;
export const MAX_LEVERAGE = 3;

export function pnl(side: number, notional: bigint, entry: bigint, mark: bigint): bigint {
  if (entry <= 0n) return 0n;
  const diff = side === SIDE_LONG ? mark - entry : entry - mark;
  return (notional * diff) / entry;
}

export function fundingPayment(
  side: number,
  notional: bigint,
  entryCumulative: bigint,
  cumulative: bigint,
): bigint {
  const delta = cumulative - entryCumulative;
  const raw = (notional * delta) / FUNDING_SCALE;
  return side === SIDE_LONG ? raw : -raw;
}

export function maintenance(notional: bigint, mmBps = MAINT_BPS): bigint {
  return (notional * BigInt(mmBps)) / 10_000n;
}

export function equity(collateral: bigint, pnlValue: bigint, funding: bigint): bigint {
  return collateral + pnlValue - funding;
}

export function isLiquidatable(eq: bigint, maint: bigint): boolean {
  return eq <= maint;
}

export function liquidationPrice(
  side: number,
  collateral: bigint,
  notional: bigint,
  entry: bigint,
  mmBps = MAINT_BPS,
  entryCumulative = 0n,
  cumulative = 0n,
): bigint {
  if (entry <= 0n || notional <= 0n) return 0n;
  const funding = fundingPayment(side, notional, entryCumulative, cumulative);
  const maint = maintenance(notional, mmBps);
  const target = maint - collateral + funding;
  const num = side === SIDE_LONG ? notional + target : notional - target;
  if (num <= 0n) return side === SIDE_LONG ? 1n : 10n ** 15n;
  const liq = (entry * num) / notional;
  return liq > 0n ? liq : 1n;
}

export function openFee(notional: bigint, feeBps = FEE_BPS): bigint {
  return (notional * BigInt(feeBps)) / 10_000n;
}

export function markFromIndex(index: bigint, longOi: bigint, shortOi: bigint): bigint {
  if (index <= 0n) return 0n;
  const total = longOi + shortOi;
  if (total <= 0n) return index;
  const imbalanceBps = ((longOi - shortOi) * 10_000n) / total;
  const premiumBps = imbalanceBps / 100n;
  const mark = (index * (10_000n + premiumBps)) / 10_000n;
  return mark > 0n ? mark : 1n;
}

export function fundingPerHour(longOi: bigint, shortOi: bigint): number {
  const total = longOi + shortOi;
  if (total <= 0n) return 0;
  const imbalance = Number(longOi - shortOi) / Number(total);
  return imbalance * 0.0001;
}

export function usd(amount: number): bigint {
  return BigInt(Math.round(amount * 1_000_000));
}

export function fromRaw(raw: bigint): number {
  return Number(raw) / 1_000_000;
}
