use crate::constants::{METRIC_FOLLOWERS, METRIC_IMPRESSIONS, METRIC_MENTIONS, MIN_STAKE, OUTCOME_NO, OUTCOME_YES};
use crate::errors::PerpsError;
use crate::math::{claim_payout, valid_handle};
use crate::state::{Bet, Config, Prediction, PredictionSettled};
use crate::instructions::trade::pay_from_vault;
use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};

pub fn create_prediction(
    ctx: Context<CreatePrediction>,
    handle: String,
    id: u64,
    metric: u8,
    threshold: u64,
    expiry_ts: i64,
) -> Result<()> {
    require!(valid_handle(&handle), PerpsError::BadHandle);
    require!(
        metric == METRIC_IMPRESSIONS || metric == METRIC_FOLLOWERS || metric == METRIC_MENTIONS,
        PerpsError::BadMetric
    );
    let now = Clock::get()?.unix_timestamp;
    require!(
        expiry_ts > now && expiry_ts <= now + 7 * 24 * 60 * 60,
        PerpsError::BadExpiry
    );
    let prediction = &mut ctx.accounts.prediction;
    prediction.config = ctx.accounts.config.key();
    prediction.handle = handle;
    prediction.id = id;
    prediction.metric = metric;
    prediction.threshold = threshold;
    prediction.expiry_ts = expiry_ts;
    prediction.yes_pool = 0;
    prediction.no_pool = 0;
    prediction.settled = false;
    prediction.outcome = 0;
    prediction.observed = 0;
    prediction.bump = ctx.bumps.prediction;
    Ok(())
}

pub fn buy_prediction(
    ctx: Context<BuyPrediction>,
    handle: String,
    id: u64,
    side: u8,
    amount: u64,
) -> Result<()> {
    require!(ctx.accounts.prediction.handle == handle, PerpsError::BadHandle);
    require!(ctx.accounts.prediction.id == id, PerpsError::BadConfig);
    require!(side == 0 || side == 1, PerpsError::BadOutcome);
    require!(amount >= MIN_STAKE, PerpsError::StakeTooSmall);
    let now = Clock::get()?.unix_timestamp;
    require!(!ctx.accounts.prediction.settled, PerpsError::PredictionClosed);
    require!(now < ctx.accounts.prediction.expiry_ts, PerpsError::PredictionClosed);

    token::transfer(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.user_token.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
                authority: ctx.accounts.user.to_account_info(),
            },
        ),
        amount,
    )?;

    let bet = &mut ctx.accounts.bet;
    if bet.user == Pubkey::default() {
        bet.user = ctx.accounts.user.key();
        bet.prediction = ctx.accounts.prediction.key();
        bet.bump = ctx.bumps.bet;
        bet.yes_stake = 0;
        bet.no_stake = 0;
        bet.claimed = false;
    }
    require!(!bet.claimed, PerpsError::AlreadyClaimed);

    if side == 0 {
        ctx.accounts.prediction.yes_pool = ctx
            .accounts
            .prediction
            .yes_pool
            .checked_add(amount)
            .ok_or(PerpsError::MathOverflow)?;
        bet.yes_stake = bet.yes_stake.checked_add(amount).ok_or(PerpsError::MathOverflow)?;
    } else {
        ctx.accounts.prediction.no_pool = ctx
            .accounts
            .prediction
            .no_pool
            .checked_add(amount)
            .ok_or(PerpsError::MathOverflow)?;
        bet.no_stake = bet.no_stake.checked_add(amount).ok_or(PerpsError::MathOverflow)?;
    }
    Ok(())
}

pub fn settle_prediction(ctx: Context<SettlePrediction>, handle: String, id: u64, observed: u64) -> Result<()> {
    require!(ctx.accounts.prediction.handle == handle, PerpsError::BadHandle);
    require!(ctx.accounts.prediction.id == id, PerpsError::BadConfig);
    let is_admin = ctx.accounts.authority.key() == ctx.accounts.config.admin;
    let is_oracle = ctx.accounts.authority.key() == ctx.accounts.config.oracle;
    require!(is_admin || is_oracle, PerpsError::NotOracle);
    let now = Clock::get()?.unix_timestamp;
    require!(now >= ctx.accounts.prediction.expiry_ts, PerpsError::NotExpired);
    require!(!ctx.accounts.prediction.settled, PerpsError::AlreadySettled);

    let prediction = &mut ctx.accounts.prediction;
    prediction.observed = observed;
    prediction.outcome = if observed >= prediction.threshold {
        OUTCOME_YES
    } else {
        OUTCOME_NO
    };
    prediction.settled = true;
    emit!(PredictionSettled {
        prediction: prediction.key(),
        observed,
        outcome: prediction.outcome,
    });
    Ok(())
}

pub fn claim_prediction(ctx: Context<ClaimPrediction>, handle: String, id: u64) -> Result<()> {
    require!(ctx.accounts.prediction.handle == handle, PerpsError::BadHandle);
    require!(ctx.accounts.prediction.id == id, PerpsError::BadConfig);
    require!(ctx.accounts.prediction.settled, PerpsError::NotSettled);
    require!(!ctx.accounts.bet.claimed, PerpsError::AlreadyClaimed);
    require!(
        ctx.accounts.bet.yes_stake > 0 || ctx.accounts.bet.no_stake > 0,
        PerpsError::NothingToClaim
    );

    let payout = claim_payout(
        ctx.accounts.bet.yes_stake,
        ctx.accounts.bet.no_stake,
        ctx.accounts.prediction.yes_pool,
        ctx.accounts.prediction.no_pool,
        ctx.accounts.prediction.outcome == OUTCOME_YES,
    )?;
    ctx.accounts.bet.claimed = true;
    pay_from_vault(
        &ctx.accounts.token_program,
        &ctx.accounts.vault,
        &ctx.accounts.user_token,
        &ctx.accounts.config,
        payout,
    )
}

#[derive(Accounts)]
#[instruction(handle: String, id: u64)]
pub struct CreatePrediction<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, has_one = admin)]
    pub config: Account<'info, Config>,
    #[account(
        init,
        payer = admin,
        space = 8 + Prediction::INIT_SPACE,
        seeds = [b"prediction", handle.as_bytes(), &id.to_le_bytes()],
        bump
    )]
    pub prediction: Account<'info, Prediction>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(handle: String, id: u64)]
pub struct BuyPrediction<'info> {
    #[account(mut)]
    pub user: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [b"prediction", handle.as_bytes(), &id.to_le_bytes()], bump = prediction.bump)]
    pub prediction: Account<'info, Prediction>,
    #[account(
        init_if_needed,
        payer = user,
        space = 8 + Bet::INIT_SPACE,
        seeds = [b"bet", prediction.key().as_ref(), user.key().as_ref()],
        bump
    )]
    pub bet: Account<'info, Bet>,
    #[account(address = config.mint)]
    pub mint: Account<'info, Mint>,
    #[account(mut, address = config.vault)]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, associated_token::mint = mint, associated_token::authority = user)]
    pub user_token: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(handle: String, id: u64)]
pub struct SettlePrediction<'info> {
    pub authority: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [b"prediction", handle.as_bytes(), &id.to_le_bytes()], bump = prediction.bump)]
    pub prediction: Account<'info, Prediction>,
}

#[derive(Accounts)]
#[instruction(handle: String, id: u64)]
pub struct ClaimPrediction<'info> {
    #[account(mut)]
    pub user: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(seeds = [b"prediction", handle.as_bytes(), &id.to_le_bytes()], bump = prediction.bump)]
    pub prediction: Account<'info, Prediction>,
    #[account(
        mut,
        close = user,
        seeds = [b"bet", prediction.key().as_ref(), user.key().as_ref()],
        bump = bet.bump,
        has_one = user,
    )]
    pub bet: Account<'info, Bet>,
    #[account(address = config.mint)]
    pub mint: Account<'info, Mint>,
    #[account(mut, address = config.vault)]
    pub vault: Account<'info, TokenAccount>,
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
