use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    pub oracle: Pubkey,
    pub mint: Pubkey,
    pub vault: Pubkey,
    pub faucet_enabled: bool,
    pub faucet_amount: u64,
    pub max_staleness: i64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Market {
    pub config: Pubkey,
    #[max_len(15)]
    pub handle: String,
    #[max_len(20)]
    pub symbol: String,
    pub index_price: u64,
    pub mark_price: u64,
    pub last_price_ts: i64,
    pub max_leverage: u8,
    pub maintenance_margin_bps: u16,
    pub fee_bps: u16,
    pub long_oi: u64,
    pub short_oi: u64,
    pub cumulative_funding: i128,
    pub last_funding_ts: i64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Position {
    pub owner: Pubkey,
    pub market: Pubkey,
    pub side: u8,
    pub collateral: u64,
    pub notional: u64,
    pub entry_price: u64,
    pub leverage: u8,
    pub entry_cumulative_funding: i128,
    pub opened_at: i64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Prediction {
    pub config: Pubkey,
    #[max_len(15)]
    pub handle: String,
    pub id: u64,
    pub metric: u8,
    pub threshold: u64,
    pub expiry_ts: i64,
    pub yes_pool: u64,
    pub no_pool: u64,
    pub settled: bool,
    pub outcome: u8,
    pub observed: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Bet {
    pub user: Pubkey,
    pub prediction: Pubkey,
    pub yes_stake: u64,
    pub no_stake: u64,
    pub claimed: bool,
    pub bump: u8,
}

#[event]
pub struct PriceUpdated {
    pub market: Pubkey,
    pub index_price: u64,
    pub mark_price: u64,
    pub ts: i64,
}

#[event]
pub struct PositionOpened {
    pub market: Pubkey,
    pub owner: Pubkey,
    pub side: u8,
    pub collateral: u64,
    pub notional: u64,
    pub entry_price: u64,
    pub leverage: u8,
}

#[event]
pub struct PositionClosed {
    pub market: Pubkey,
    pub owner: Pubkey,
    pub pnl: i64,
    pub payout: u64,
}

#[event]
pub struct Liquidated {
    pub market: Pubkey,
    pub owner: Pubkey,
    pub liquidator: Pubkey,
    pub bounty: u64,
    pub equity: i64,
}

#[event]
pub struct PredictionSettled {
    pub prediction: Pubkey,
    pub observed: u64,
    pub outcome: u8,
}
