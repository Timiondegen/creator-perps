use crate::constants::{MAX_MARGIN, MIN_MARGIN, SIDE_LONG, SIDE_SHORT};
use crate::errors::PerpsError;
use crate::math::{
    accrue_funding, equity, funding_payment, is_liquidatable, liquidation_bounty, maintenance,
    pnl, recompute_mark,
};
use crate::state::{Config, Market, Position, PositionClosed, PositionOpened, PriceUpdated, Liquidated};
use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};

pub fn pay_from_vault<'info>(
    token_program: &Program<'info, Token>,
    vault: &Account<'info, TokenAccount>,
    to: &Account<'info, TokenAccount>,
    config: &Account<'info, Config>,
    amount: u64,
) -> Result<()> {
    if amount == 0 {
        return Ok(());
    }
    require!(vault.amount >= amount, PerpsError::VaultInsolvent);
    let bump = config.bump;
    let seeds: &[&[u8]] = &[b"config", &[bump]];
    token::transfer(
        CpiContext::new_with_signer(
            token_program.key(),
            Transfer {
                from: vault.to_account_info(),
                to: to.to_account_info(),
                authority: config.to_account_info(),
            },
            &[seeds],
        ),
        amount,
    )
}

fn pull_from_user<'info>(
    token_program: &Program<'info, Token>,
    from: &Account<'info, TokenAccount>,
    vault: &Account<'info, TokenAccount>,
    owner: &Signer<'info>,
    amount: u64,
) -> Result<()> {
    token::transfer(
        CpiContext::new(
            token_program.key(),
            Transfer {
                from: from.to_account_info(),
                to: vault.to_account_info(),
                authority: owner.to_account_info(),
            },
        ),
        amount,
    )
}

pub fn update_price(ctx: Context<UpdatePrice>, handle: String, price: u64, force: bool) -> Result<()> {
    require!(ctx.accounts.market.handle == handle, PerpsError::BadHandle);
    require!(price > 0, PerpsError::PriceUnavailable);
    let is_admin = ctx.accounts.authority.key() == ctx.accounts.config.admin;
    let is_oracle = ctx.accounts.authority.key() == ctx.accounts.config.oracle;
    require!(is_admin || is_oracle, PerpsError::NotOracle);
    if force {
        require!(is_admin, PerpsError::Unauthorized);
    }

    let now = Clock::get()?.unix_timestamp;
    let market = &mut ctx.accounts.market;
    accrue_funding(market, now);
    if market.index_price > 0 && !force {
        let upper = market.index_price.saturating_mul(3) / 2;
        let lower = market.index_price / 2;
        require!(price <= upper && price >= lower.max(1), PerpsError::PriceBand);
    }
    market.index_price = price;
    market.last_price_ts = now;
    recompute_mark(market);
    emit!(PriceUpdated {
        market: market.key(),
        index_price: market.index_price,
        mark_price: market.mark_price,
        ts: now,
    });
    Ok(())
}

pub fn crank_funding(ctx: Context<CrankFunding>, handle: String) -> Result<()> {
    require!(ctx.accounts.market.handle == handle, PerpsError::BadHandle);
    let now = Clock::get()?.unix_timestamp;
    let market = &mut ctx.accounts.market;
    accrue_funding(market, now);
    recompute_mark(market);
    Ok(())
}

pub fn open_position(
    ctx: Context<OpenPosition>,
    handle: String,
    side: u8,
    margin: u64,
    leverage: u8,
) -> Result<()> {
    require!(ctx.accounts.market.handle == handle, PerpsError::BadHandle);
    require!(side == SIDE_LONG || side == SIDE_SHORT, PerpsError::BadSide);
    require!(
        leverage >= 1 && leverage <= ctx.accounts.market.max_leverage,
        PerpsError::LeverageTooHigh
    );
    require!(
        margin >= MIN_MARGIN && margin <= MAX_MARGIN,
        PerpsError::MarginOutOfRange
    );

    let now = Clock::get()?.unix_timestamp;
    let market = &mut ctx.accounts.market;
    require!(market.index_price > 0 && market.mark_price > 0, PerpsError::PriceUnavailable);
    require!(
        now.saturating_sub(market.last_price_ts) <= ctx.accounts.config.max_staleness,
        PerpsError::StaleOracle
    );

    accrue_funding(market, now);
    recompute_mark(market);
    let entry_price = market.mark_price;
    let entry_cumulative = market.cumulative_funding;

    let notional = (margin as u128)
        .checked_mul(leverage as u128)
        .ok_or(PerpsError::MathOverflow)? as u64;
    let fee = (notional as u128)
        .checked_mul(market.fee_bps as u128)
        .ok_or(PerpsError::MathOverflow)?
        / 10_000;
    let pay = margin
        .checked_add(fee as u64)
        .ok_or(PerpsError::MathOverflow)?;

    pull_from_user(
        &ctx.accounts.token_program,
        &ctx.accounts.user_token,
        &ctx.accounts.vault,
        &ctx.accounts.owner,
        pay,
    )?;

    if side == SIDE_LONG {
        market.long_oi = market.long_oi.checked_add(notional).ok_or(PerpsError::MathOverflow)?;
    } else {
        market.short_oi = market.short_oi.checked_add(notional).ok_or(PerpsError::MathOverflow)?;
    }
    recompute_mark(market);

    let position = &mut ctx.accounts.position;
    position.owner = ctx.accounts.owner.key();
    position.market = market.key();
    position.side = side;
    position.collateral = margin;
    position.notional = notional;
    position.entry_price = entry_price;
    position.leverage = leverage;
    position.entry_cumulative_funding = entry_cumulative;
    position.opened_at = now;
    position.bump = ctx.bumps.position;

    emit!(PositionOpened {
        market: market.key(),
        owner: position.owner,
        side,
        collateral: margin,
        notional,
        entry_price,
        leverage,
    });
    Ok(())
}

pub fn close_position(ctx: Context<ClosePosition>, handle: String) -> Result<()> {
    require!(ctx.accounts.market.handle == handle, PerpsError::BadHandle);
    let now = Clock::get()?.unix_timestamp;
    let market = &mut ctx.accounts.market;
    accrue_funding(market, now);
    recompute_mark(market);

    let side = ctx.accounts.position.side;
    let collateral = ctx.accounts.position.collateral;
    let notional = ctx.accounts.position.notional;
    let entry = ctx.accounts.position.entry_price;
    let entry_funding = ctx.accounts.position.entry_cumulative_funding;
    let mark = market.mark_price;

    let pnl_value = pnl(side, notional, entry, mark)?;
    let funding = funding_payment(side, notional, entry_funding, market.cumulative_funding)?;
    let eq = equity(collateral, pnl_value, funding)?;
    let payout = if eq > 0 { eq as u64 } else { 0 };

    if side == SIDE_LONG {
        market.long_oi = market.long_oi.saturating_sub(notional);
    } else {
        market.short_oi = market.short_oi.saturating_sub(notional);
    }
    recompute_mark(market);

    pay_from_vault(
        &ctx.accounts.token_program,
        &ctx.accounts.vault,
        &ctx.accounts.user_token,
        &ctx.accounts.config,
        payout,
    )?;

    emit!(PositionClosed {
        market: market.key(),
        owner: ctx.accounts.owner.key(),
        pnl: pnl_value.clamp(i64::MIN as i128, i64::MAX as i128) as i64,
        payout,
    });
    Ok(())
}

pub fn liquidate(ctx: Context<Liquidate>, handle: String) -> Result<()> {
    require!(ctx.accounts.market.handle == handle, PerpsError::BadHandle);
    let now = Clock::get()?.unix_timestamp;
    let market = &mut ctx.accounts.market;
    require!(market.mark_price > 0, PerpsError::PriceUnavailable);
    require!(
        now.saturating_sub(market.last_price_ts) <= ctx.accounts.config.max_staleness,
        PerpsError::StaleOracle
    );
    accrue_funding(market, now);
    recompute_mark(market);

    let side = ctx.accounts.position.side;
    let collateral = ctx.accounts.position.collateral;
    let notional = ctx.accounts.position.notional;
    let entry = ctx.accounts.position.entry_price;
    let entry_funding = ctx.accounts.position.entry_cumulative_funding;
    let pnl_value = pnl(side, notional, entry, market.mark_price)?;
    let funding = funding_payment(side, notional, entry_funding, market.cumulative_funding)?;
    let eq = equity(collateral, pnl_value, funding)?;
    let maint = maintenance(notional, market.maintenance_margin_bps)?;
    require!(is_liquidatable(eq, maint), PerpsError::NotLiquidatable);

    let mut bounty = liquidation_bounty(eq, notional);
    if bounty > ctx.accounts.vault.amount {
        bounty = ctx.accounts.vault.amount;
    }

    if side == SIDE_LONG {
        market.long_oi = market.long_oi.saturating_sub(notional);
    } else {
        market.short_oi = market.short_oi.saturating_sub(notional);
    }
    recompute_mark(market);

    pay_from_vault(
        &ctx.accounts.token_program,
        &ctx.accounts.vault,
        &ctx.accounts.liquidator_token,
        &ctx.accounts.config,
        bounty,
    )?;

    emit!(Liquidated {
        market: market.key(),
        owner: ctx.accounts.position.owner,
        liquidator: ctx.accounts.liquidator.key(),
        bounty,
        equity: eq.clamp(i64::MIN as i128, i64::MAX as i128) as i64,
    });
    Ok(())
}

#[derive(Accounts)]
#[instruction(handle: String)]
pub struct UpdatePrice<'info> {
    pub authority: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [b"market", handle.as_bytes()], bump = market.bump)]
    pub market: Account<'info, Market>,
}

#[derive(Accounts)]
#[instruction(handle: String)]
pub struct CrankFunding<'info> {
    #[account(mut, seeds = [b"market", handle.as_bytes()], bump = market.bump)]
    pub market: Account<'info, Market>,
}

#[derive(Accounts)]
#[instruction(handle: String)]
pub struct OpenPosition<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [b"market", handle.as_bytes()], bump = market.bump, has_one = config)]
    pub market: Account<'info, Market>,
    #[account(
        init,
        payer = owner,
        space = 8 + Position::INIT_SPACE,
        seeds = [b"position", market.key().as_ref(), owner.key().as_ref()],
        bump
    )]
    pub position: Account<'info, Position>,
    #[account(address = config.mint)]
    pub mint: Account<'info, Mint>,
    #[account(mut, address = config.vault)]
    pub vault: Account<'info, TokenAccount>,
    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = owner,
    )]
    pub user_token: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(handle: String)]
pub struct ClosePosition<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [b"market", handle.as_bytes()], bump = market.bump)]
    pub market: Account<'info, Market>,
    #[account(
        mut,
        close = owner,
        seeds = [b"position", market.key().as_ref(), owner.key().as_ref()],
        bump = position.bump,
        has_one = owner,
    )]
    pub position: Account<'info, Position>,
    #[account(address = config.mint)]
    pub mint: Account<'info, Mint>,
    #[account(mut, address = config.vault)]
    pub vault: Account<'info, TokenAccount>,
    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = owner,
    )]
    pub user_token: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
#[instruction(handle: String)]
pub struct Liquidate<'info> {
    #[account(mut)]
    pub liquidator: Signer<'info>,
    /// CHECK: rent from the closed position goes back to the trader.
    #[account(mut, address = position.owner)]
    pub owner: UncheckedAccount<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [b"market", handle.as_bytes()], bump = market.bump)]
    pub market: Account<'info, Market>,
    #[account(
        mut,
        close = owner,
        seeds = [b"position", market.key().as_ref(), owner.key().as_ref()],
        bump = position.bump,
    )]
    pub position: Account<'info, Position>,
    #[account(address = config.mint)]
    pub mint: Account<'info, Mint>,
    #[account(mut, address = config.vault)]
    pub vault: Account<'info, TokenAccount>,
    #[account(
        init_if_needed,
        payer = liquidator,
        associated_token::mint = mint,
        associated_token::authority = liquidator,
    )]
    pub liquidator_token: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}
