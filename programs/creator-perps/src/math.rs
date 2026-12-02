use crate::constants::{FUNDING_SCALE, MAX_HOURLY_FUNDING, SIDE_LONG};
use crate::errors::PerpsError;
use crate::state::Market;
use anchor_lang::prelude::*;

/// Quote PnL for a position. Positive means the trader is up.
/// Long: notional * (mark - entry) / entry
/// Short: notional * (entry - mark) / entry
pub fn pnl(side: u8, notional: u64, entry: u64, mark: u64) -> Result<i128> {
    require!(entry > 0, PerpsError::PriceUnavailable);
    let notional = notional as i128;
    let entry = entry as i128;
    let mark = mark as i128;
    let diff = if side == SIDE_LONG {
        mark.checked_sub(entry)
    } else {
        entry.checked_sub(mark)
    }
    .ok_or(PerpsError::MathOverflow)?;
    notional
        .checked_mul(diff)
        .ok_or(PerpsError::MathOverflow)?
        .checked_div(entry)
        .ok_or(PerpsError::MathOverflow.into())
}

/// Positive means the trader pays funding. Longs pay when cumulative funding rose.
pub fn funding_payment(side: u8, notional: u64, entry_cumulative: i128, cumulative: i128) -> Result<i128> {
    let delta = cumulative
        .checked_sub(entry_cumulative)
        .ok_or(PerpsError::MathOverflow)?;
    let raw = (notional as i128)
        .checked_mul(delta)
        .ok_or(PerpsError::MathOverflow)?
        / FUNDING_SCALE;
    Ok(if side == SIDE_LONG { raw } else { -raw })
}

pub fn equity(collateral: u64, pnl_value: i128, funding: i128) -> Result<i128> {
    (collateral as i128)
        .checked_add(pnl_value)
        .ok_or(PerpsError::MathOverflow)?
        .checked_sub(funding)
        .ok_or(PerpsError::MathOverflow.into())
}

pub fn maintenance(notional: u64, mm_bps: u16) -> Result<i128> {
    (notional as i128)
        .checked_mul(mm_bps as i128)
        .ok_or(PerpsError::MathOverflow)?
        .checked_div(10_000)
        .ok_or(PerpsError::MathOverflow.into())
}

pub fn is_liquidatable(eq: i128, maint: i128) -> bool {
    eq <= maint
}

/// Mark = index, skewed up to ±1% by the long/short imbalance.
pub fn recompute_mark(market: &mut Market) {
    let index = market.index_price as i128;
    if index <= 0 {
        market.mark_price = 0;
        return;
    }
    let long = market.long_oi as i128;
    let short = market.short_oi as i128;
    let total = long + short;
    if total <= 0 {
        market.mark_price = market.index_price;
        return;
    }
    let imbalance_bps = (long - short) * 10_000 / total;
    let premium_bps = imbalance_bps / 100;
    let mark = index * (10_000 + premium_bps) / 10_000;
    market.mark_price = if mark <= 0 { 1 } else { mark as u64 };
}

/// Longs pay shorts (via the vault) when long open interest is larger.
pub fn accrue_funding(market: &mut Market, now: i64) {
    if market.last_funding_ts == 0 {
        market.last_funding_ts = now;
        return;
    }
    if now <= market.last_funding_ts {
        return;
    }
    let elapsed = (now - market.last_funding_ts) as i128;
    let long = market.long_oi as i128;
    let short = market.short_oi as i128;
    let total = long + short;
    if total > 0 {
        let imbalance_bps = (long - short) * 10_000 / total;
        let delta = imbalance_bps * MAX_HOURLY_FUNDING * elapsed / (10_000 * 3_600);
        market.cumulative_funding = market.cumulative_funding.saturating_add(delta);
    }
    market.last_funding_ts = now;
}

/// Price at which equity equals maintenance margin. Funding already owed is included.
pub fn liquidation_price(
    side: u8,
    collateral: u64,
    notional: u64,
    entry: u64,
    mm_bps: u16,
    entry_cumulative: i128,
    cumulative: i128,
) -> Result<u64> {
    require!(entry > 0 && notional > 0, PerpsError::PriceUnavailable);
    let funding = funding_payment(side, notional, entry_cumulative, cumulative)?;
    let maint = maintenance(notional, mm_bps)?;
    let target = maint
        .checked_sub(collateral as i128)
        .ok_or(PerpsError::MathOverflow)?
        .checked_add(funding)
        .ok_or(PerpsError::MathOverflow)?;
    let notional = notional as i128;
    let entry = entry as i128;
    let num = if side == SIDE_LONG {
        notional.checked_add(target)
    } else {
        notional.checked_sub(target)
    }
    .ok_or(PerpsError::MathOverflow)?;
    if num <= 0 {
        return Ok(if side == SIDE_LONG { 1 } else { u64::MAX / 4 });
    }
    let liq = entry
        .checked_mul(num)
        .ok_or(PerpsError::MathOverflow)?
        / notional;
    Ok(if liq <= 0 { 1 } else { liq as u64 })
}

/// 1% of notional, at least 1 USDC, never more than remaining equity.
/// Underwater positions still pay a 1 USDC keeper tip when the vault can.
pub fn liquidation_bounty(eq: i128, notional: u64) -> u64 {
    let tip = 1_000_000u64;
    if eq <= 0 {
        return tip;
    }
    let pct = notional / 100;
    let floor = pct.max(tip);
    floor.min(eq as u64)
}

pub fn valid_handle(s: &str) -> bool {
    (1..=15).contains(&s.len())
        && s.bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_')
}

pub fn valid_symbol(s: &str) -> bool {
    (1..=20).contains(&s.len())
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-')
}

pub fn claim_payout(
    yes_stake: u64,
    no_stake: u64,
    yes_pool: u64,
    no_pool: u64,
    outcome_yes: bool,
) -> Result<u64> {
    let total = yes_pool
        .checked_add(no_pool)
        .ok_or(PerpsError::MathOverflow)?;
    if outcome_yes {
        if yes_pool == 0 {
            return Ok(yes_stake
                .checked_add(no_stake)
                .ok_or(PerpsError::MathOverflow)?);
        }
        Ok(((yes_stake as u128) * (total as u128) / (yes_pool as u128)) as u64)
    } else if no_pool == 0 {
        Ok(yes_stake
            .checked_add(no_stake)
            .ok_or(PerpsError::MathOverflow)?)
    } else {
        Ok(((no_stake as u128) * (total as u128) / (no_pool as u128)) as u64)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn share_card_pnl_is_about_ninety_dollars() {
        let pnl = pnl(SIDE_LONG, 1_500_000_000, 142_600_000, 151_200_000).unwrap();
        assert_eq!(pnl, 90_462_833);
    }

    #[test]
    fn long_liq_sits_below_entry() {
        let liq = liquidation_price(SIDE_LONG, 500_000_000, 1_500_000_000, 142_600_000, 800, 0, 0).unwrap();
        assert_eq!(liq, 106_474_666);
    }

    #[test]
    fn short_liq_sits_above_entry() {
        let liq = liquidation_price(1, 500_000_000, 1_500_000_000, 142_600_000, 800, 0, 0).unwrap();
        assert!(liq > 142_600_000);
    }

    #[test]
    fn funding_sign_flips_with_side() {
        let delta = FUNDING_SCALE / 100;
        let long_pays = funding_payment(SIDE_LONG, 1_000_000_000, 0, delta).unwrap();
        let short_receives = funding_payment(1, 1_000_000_000, 0, delta).unwrap();
        assert_eq!(long_pays, 10_000_000);
        assert_eq!(short_receives, -10_000_000);
    }

    #[test]
    fn parimutuel_winner_takes_the_pool() {
        let payout = claim_payout(100_000_000, 0, 100_000_000, 100_000_000, true).unwrap();
        assert_eq!(payout, 200_000_000);
        let loser = claim_payout(0, 100_000_000, 100_000_000, 100_000_000, true).unwrap();
        assert_eq!(loser, 0);
    }
}
