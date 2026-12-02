use anchor_lang::prelude::*;

#[error_code]
pub enum PerpsError {
    #[msg("Handle must be 1-15 lowercase letters, numbers, or underscores")]
    BadHandle,
    #[msg("Symbol must be 1-20 letters, numbers, or hyphens")]
    BadSymbol,
    #[msg("Side must be long (0) or short (1)")]
    BadSide,
    #[msg("Leverage is above this market's maximum")]
    LeverageTooHigh,
    #[msg("Margin is outside the allowed range")]
    MarginOutOfRange,
    #[msg("Oracle price is not set yet")]
    PriceUnavailable,
    #[msg("Oracle price is stale. Wait for the keeper, or close instead of opening.")]
    StaleOracle,
    #[msg("Price moved more than 50% in one update. An admin must force it.")]
    PriceBand,
    #[msg("Only the admin can do that")]
    Unauthorized,
    #[msg("Only the oracle or the admin can push a price")]
    NotOracle,
    #[msg("Math overflow")]
    MathOverflow,
    #[msg("The insurance vault cannot cover this payout. Top it up and retry.")]
    VaultInsolvent,
    #[msg("Position is still healthy")]
    NotLiquidatable,
    #[msg("The test-USDC faucet is turned off")]
    FaucetDisabled,
    #[msg("Metric must be impressions (0), followers (1), or mentions (2)")]
    BadMetric,
    #[msg("Prediction window must end in the future and within 7 days")]
    BadExpiry,
    #[msg("That prediction is not open for new bets")]
    PredictionClosed,
    #[msg("That prediction has not reached its expiry yet")]
    NotExpired,
    #[msg("That prediction is already settled")]
    AlreadySettled,
    #[msg("That prediction is not settled yet")]
    NotSettled,
    #[msg("Winnings were already claimed")]
    AlreadyClaimed,
    #[msg("Nothing to claim")]
    NothingToClaim,
    #[msg("Stake is below the 1 USDC minimum")]
    StakeTooSmall,
    #[msg("That setting is out of range")]
    BadConfig,
    #[msg("Outcome side must be yes (0) or no (1)")]
    BadOutcome,
}
