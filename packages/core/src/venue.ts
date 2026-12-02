/**
 * A venue is where an order actually lands.
 * Creator Perps is the oracle-priced book in this MVP.
 * Phoenix is the seam for a later order-book route. It does not trade yet.
 */

export interface OpenRequest {
  handle: string;
  symbol: string;
  side: "long" | "short";
  marginUsd: number;
  leverage: number;
}

export interface VenueStep {
  name: string;
  detail: string;
}

export interface VenuePlan {
  venue: "creator-perps" | "phoenix";
  available: boolean;
  summary: string;
  steps: VenueStep[];
}

export interface PerpVenue {
  id: "creator-perps" | "phoenix";
  label: string;
  planOpen(req: OpenRequest): VenuePlan;
  planClose(handle: string): VenuePlan;
}

export const creatorPerpsVenue: PerpVenue = {
  id: "creator-perps",
  label: "Creator Perps",
  planOpen(req) {
    const notional = req.marginUsd * req.leverage;
    return {
      venue: "creator-perps",
      available: true,
      summary: `${req.side} ${req.symbol} · $${notional.toLocaleString()} notional at ${req.leverage}x`,
      steps: [
        { name: "transfer", detail: "Move margin plus the 10 bps fee into the test-USDC vault." },
        { name: "open_position", detail: "Record entry at the current mark. Mark is the mindshare index, skewed up to 1% by open interest." },
        { name: "accrue_funding", detail: "Snapshot cumulative funding so this position only pays from here forward." },
      ],
    };
  },
  planClose(handle) {
    return {
      venue: "creator-perps",
      available: true,
      summary: `Close @${handle}`,
      steps: [
        { name: "close_position", detail: "Settle price PnL and funding against the vault and return equity." },
      ],
    };
  },
};

export const phoenixVenue: PerpVenue = {
  id: "phoenix",
  label: "Phoenix",
  planOpen(req) {
    return {
      venue: "phoenix",
      available: false,
      summary: `Phoenix route is not live. ${req.symbol} would be a limit or market order on a Phoenix perp market keyed by the same creator index.`,
      steps: [
        { name: "index_oracle", detail: "Creator Perps keeps publishing the mindshare index." },
        { name: "phoenix_place_order", detail: "A later adapter would send the hedge or the user order to Phoenix instead of the vault." },
      ],
    };
  },
  planClose(handle) {
    return {
      venue: "phoenix",
      available: false,
      summary: `Closing @${handle} on Phoenix is not wired.`,
      steps: [],
    };
  },
};
