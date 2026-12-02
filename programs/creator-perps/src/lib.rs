//! Creator Perps
//!
//! One oracle-priced perpetual per X creator, plus small 24-hour parimutuel
//! markets. The mindshare index is pushed in by a keeper. The program does
//! not talk to X itself.
//!
//! The vault (a test USDC token account) is the counterparty. Wins are paid
//! from it, losses stay in it. That is fine for a devnet demo. A production
//! version would have depositors and could hedge the imbalance on an order
//! book such as Phoenix.

#![allow(unexpected_cfgs)]

use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod instructions;
pub mod math;
pub mod state;

use instructions::*;

declare_id!("2UVYQjrtk8fbDUwu8JPMDcahRZ7vnUmTJNw9S5pgsrKJ");

#[program]
pub mod creator_perps {
    use super::*;

    pub fn initialize(
        ctx: Context<Initialize>,
        oracle: Pubkey,
        faucet_enabled: bool,
        faucet_amount: u64,
        max_staleness: i64,
    ) -> Result<()> {
        instructions::admin::initialize(ctx, oracle, faucet_enabled, faucet_amount, max_staleness)
    }

    pub fn set_oracle(ctx: Context<SetOracle>, oracle: Pubkey) -> Result<()> {
        instructions::admin::set_oracle(ctx, oracle)
    }

    pub fn faucet(ctx: Context<Faucet>) -> Result<()> {
        instructions::admin::faucet(ctx)
    }

    pub fn seed_vault(ctx: Context<SeedVault>, amount: u64) -> Result<()> {
        instructions::admin::seed_vault(ctx, amount)
    }

    pub fn create_market(
        ctx: Context<CreateMarket>,
        handle: String,
        symbol: String,
        max_leverage: u8,
        maintenance_margin_bps: u16,
        fee_bps: u16,
    ) -> Result<()> {
        instructions::admin::create_market(
            ctx,
            handle,
            symbol,
            max_leverage,
            maintenance_margin_bps,
            fee_bps,
        )
    }

    pub fn update_price(ctx: Context<UpdatePrice>, handle: String, price: u64, force: bool) -> Result<()> {
        instructions::trade::update_price(ctx, handle, price, force)
    }

    pub fn crank_funding(ctx: Context<CrankFunding>, handle: String) -> Result<()> {
        instructions::trade::crank_funding(ctx, handle)
    }

    pub fn open_position(
        ctx: Context<OpenPosition>,
        handle: String,
        side: u8,
        margin: u64,
        leverage: u8,
    ) -> Result<()> {
        instructions::trade::open_position(ctx, handle, side, margin, leverage)
    }

    pub fn close_position(ctx: Context<ClosePosition>, handle: String) -> Result<()> {
        instructions::trade::close_position(ctx, handle)
    }

    pub fn liquidate(ctx: Context<Liquidate>, handle: String) -> Result<()> {
        instructions::trade::liquidate(ctx, handle)
    }

    pub fn create_prediction(
        ctx: Context<CreatePrediction>,
        handle: String,
        id: u64,
        metric: u8,
        threshold: u64,
        expiry_ts: i64,
    ) -> Result<()> {
        instructions::predict::create_prediction(ctx, handle, id, metric, threshold, expiry_ts)
    }

    pub fn buy_prediction(ctx: Context<BuyPrediction>, handle: String, id: u64, side: u8, amount: u64) -> Result<()> {
        instructions::predict::buy_prediction(ctx, handle, id, side, amount)
    }

    pub fn settle_prediction(
        ctx: Context<SettlePrediction>,
        handle: String,
        id: u64,
        observed: u64,
    ) -> Result<()> {
        instructions::predict::settle_prediction(ctx, handle, id, observed)
    }

    pub fn claim_prediction(ctx: Context<ClaimPrediction>, handle: String, id: u64) -> Result<()> {
        instructions::predict::claim_prediction(ctx, handle, id)
    }
}
