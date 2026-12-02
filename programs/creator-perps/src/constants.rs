/// Prices and USDC amounts both use 6 decimals.
/// An index of 151.2 is stored as 151_200_000.
pub const PRICE_SCALE: u64 = 1_000_000;

/// 1.0 == 1_000_000_000. Funding is a fraction of notional.
pub const FUNDING_SCALE: i128 = 1_000_000_000;

/// At a 100% long/short imbalance, funding is 0.01% of notional per hour.
pub const MAX_HOURLY_FUNDING: i128 = 100_000;

pub const SIDE_LONG: u8 = 0;
pub const SIDE_SHORT: u8 = 1;

pub const METRIC_IMPRESSIONS: u8 = 0;
pub const METRIC_FOLLOWERS: u8 = 1;
pub const METRIC_MENTIONS: u8 = 2;

pub const OUTCOME_NONE: u8 = 0;
pub const OUTCOME_YES: u8 = 1;
pub const OUTCOME_NO: u8 = 2;

pub const MIN_MARGIN: u64 = 10 * PRICE_SCALE;
pub const MAX_MARGIN: u64 = 25_000 * PRICE_SCALE;
pub const MIN_STAKE: u64 = 1 * PRICE_SCALE;
pub const MAX_SEED: u64 = 10_000_000 * PRICE_SCALE;
