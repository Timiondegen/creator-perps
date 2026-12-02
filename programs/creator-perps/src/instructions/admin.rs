use crate::constants::MAX_SEED;
use crate::errors::PerpsError;
use crate::math::{valid_handle, valid_symbol};
use crate::state::{Config, Market};
use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, Mint, MintTo, Token, TokenAccount};

pub fn initialize(
    ctx: Context<Initialize>,
    oracle: Pubkey,
    faucet_enabled: bool,
    faucet_amount: u64,
    max_staleness: i64,
) -> Result<()> {
    require!(
        faucet_amount > 0 && faucet_amount <= 10_000 * 1_000_000,
        PerpsError::BadConfig
    );
    require!(max_staleness >= 30, PerpsError::BadConfig);
    let config = &mut ctx.accounts.config;
    config.admin = ctx.accounts.admin.key();
    config.oracle = oracle;
    config.mint = ctx.accounts.mint.key();
    config.vault = ctx.accounts.vault.key();
    config.faucet_enabled = faucet_enabled;
    config.faucet_amount = faucet_amount;
    config.max_staleness = max_staleness;
    config.bump = ctx.bumps.config;
    Ok(())
}

pub fn set_oracle(ctx: Context<SetOracle>, oracle: Pubkey) -> Result<()> {
    ctx.accounts.config.oracle = oracle;
    Ok(())
}

pub fn faucet(ctx: Context<Faucet>) -> Result<()> {
    require!(ctx.accounts.config.faucet_enabled, PerpsError::FaucetDisabled);
    mint_signed(
        &ctx.accounts.token_program,
        &ctx.accounts.mint,
        &ctx.accounts.user_token,
        &ctx.accounts.config,
        ctx.accounts.config.faucet_amount,
    )
}

pub fn seed_vault(ctx: Context<SeedVault>, amount: u64) -> Result<()> {
    require!(amount > 0 && amount <= MAX_SEED, PerpsError::BadConfig);
    mint_signed(
        &ctx.accounts.token_program,
        &ctx.accounts.mint,
        &ctx.accounts.vault,
        &ctx.accounts.config,
        amount,
    )
}

pub fn create_market(
    ctx: Context<CreateMarket>,
    handle: String,
    symbol: String,
    max_leverage: u8,
    maintenance_margin_bps: u16,
    fee_bps: u16,
) -> Result<()> {
    require!(valid_handle(&handle), PerpsError::BadHandle);
    require!(valid_symbol(&symbol), PerpsError::BadSymbol);
    require!(
        (1..=5).contains(&max_leverage),
        PerpsError::BadConfig
    );
    require!(
        (100..=2_000).contains(&maintenance_margin_bps),
        PerpsError::BadConfig
    );
    require!(fee_bps <= 100, PerpsError::BadConfig);

    let market = &mut ctx.accounts.market;
    market.config = ctx.accounts.config.key();
    market.handle = handle;
    market.symbol = symbol;
    market.index_price = 0;
    market.mark_price = 0;
    market.last_price_ts = 0;
    market.max_leverage = max_leverage;
    market.maintenance_margin_bps = maintenance_margin_bps;
    market.fee_bps = fee_bps;
    market.long_oi = 0;
    market.short_oi = 0;
    market.cumulative_funding = 0;
    market.last_funding_ts = Clock::get()?.unix_timestamp;
    market.bump = ctx.bumps.market;
    Ok(())
}

pub fn mint_signed<'info>(
    token_program: &Program<'info, Token>,
    mint: &Account<'info, Mint>,
    to: &Account<'info, TokenAccount>,
    config: &Account<'info, Config>,
    amount: u64,
) -> Result<()> {
    let bump = config.bump;
    let seeds: &[&[u8]] = &[b"config", &[bump]];
    token::mint_to(
        CpiContext::new_with_signer(
            token_program.key(),
            MintTo {
                mint: mint.to_account_info(),
                to: to.to_account_info(),
                authority: config.to_account_info(),
            },
            &[seeds],
        ),
        amount,
    )
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(
        init,
        payer = admin,
        space = 8 + Config::INIT_SPACE,
        seeds = [b"config"],
        bump
    )]
    pub config: Account<'info, Config>,
    #[account(
        init,
        payer = admin,
        mint::decimals = 6,
        mint::authority = config,
    )]
    pub mint: Account<'info, Mint>,
    #[account(
        init,
        payer = admin,
        token::mint = mint,
        token::authority = config,
    )]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SetOracle<'info> {
    pub admin: Signer<'info>,
    #[account(mut, seeds = [b"config"], bump = config.bump, has_one = admin)]
    pub config: Account<'info, Config>,
}

#[derive(Accounts)]
pub struct Faucet<'info> {
    #[account(mut)]
    pub user: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, address = config.mint)]
    pub mint: Account<'info, Mint>,
    #[account(
        init_if_needed,
        payer = user,
        associated_token::mint = mint,
        associated_token::authority = user,
    )]
    pub user_token: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SeedVault<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, has_one = admin)]
    pub config: Account<'info, Config>,
    #[account(mut, address = config.mint)]
    pub mint: Account<'info, Mint>,
    #[account(mut, address = config.vault)]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
#[instruction(handle: String)]
pub struct CreateMarket<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, has_one = admin)]
    pub config: Account<'info, Config>,
    #[account(
        init,
        payer = admin,
        space = 8 + Market::INIT_SPACE,
        seeds = [b"market", handle.as_bytes()],
        bump
    )]
    pub market: Account<'info, Market>,
    pub system_program: Program<'info, System>,
}
