use fondealo_soroban_shared::RiskBand;
use soroban_sdk::{contracterror, contracttype, Address, BytesN};

/// One underwriting decision, bound to a single opportunity. No KYB PII is stored.
#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FinancingAuthorization {
    pub business: Address,
    pub decision_hash: BytesN<32>,
    pub policy_hash: BytesN<32>,
    pub nonce: BytesN<32>,
    pub max_principal: i128,
    pub max_term_days: u32,
    pub max_apr_bps: u32,
    pub expires_at: u64,
    pub consumed: bool,
    pub revoked: bool,
}

/// Reputation-adjusted collateral ratio, in basis points of principal.
/// MUST match `COLLATERAL_CONFIG_V1` in `packages/types/src/collateral.ts` and
/// docs/product-v2.md §2 exactly: A 20%, B 35%, C 50%, D 75%, E 100%.
pub fn collateral_ratio_bps(band: RiskBand) -> i128 {
    match band {
        RiskBand::A => 2000,
        RiskBand::B => 3500,
        RiskBand::C => 5000,
        RiskBand::D => 7500,
        RiskBand::E => 10000,
    }
}

/// Lifecycle of a funding opportunity held by this escrow.
#[contracttype]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum OpportunityStatus {
    /// Collateral locked; accepting investor funding.
    Open = 0,
    /// Fully funded; awaiting release of principal to the business.
    Funded = 1,
    /// Principal released to the business; loan is live.
    Active = 2,
    /// Fully repaid: investors paid, collateral returned, score updated.
    Repaid = 3,
    /// Defaulted after due + grace: collateral (and any partial repayment)
    /// seized pro-rata to investors, score penalized.
    Defaulted = 4,
    /// Unwound before the principal was released: investors and collateral refunded.
    Cancelled = 5,
}

/// One funding opportunity. Amounts are USDC (the SAC token configured at
/// `init`), in the token's native `i128` unit (stroops).
#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Opportunity {
    pub business: Address,
    pub principal: i128,
    pub collateral_amount: i128,
    pub apr_bps: u32,
    pub term_days: u32,
    /// USDC pulled from investors so far. Capped at `principal`.
    pub funded: i128,
    /// USDC pulled from the business so far, toward `total_due`.
    pub repaid: i128,
    pub status: OpportunityStatus,
    /// Unix seconds the loan is due. Set when `release` is called
    /// (the clock starts when the business actually receives the money).
    pub due_at: u64,
}

/// The settlement facts are fixed when funds move. A keeper may retry only these facts.
#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ReputationOutcome {
    pub business: Address,
    pub defaulted: bool,
    pub on_time: bool,
    pub external: bool,
    pub settled_at: u64,
    pub reported: bool,
}

/// Storage keys. Roles live in instance storage; each opportunity and its
/// investor shares are persistent entries keyed by the caller-supplied id.
#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,
    /// An admin handover in progress (two-step: propose, then accept).
    PendingAdmin,
    /// When true, no new opportunity, funding or release; repayments, defaults
    /// and cancellations still work.
    Paused,
    /// Address of the deployed `business_passport` contract.
    Passport,
    /// Address of the deployed `credit_score` contract.
    Score,
    /// USDC Stellar Asset Contract address.
    Token,
    /// Address allowed to call `default` after due + grace.
    Keeper,
    Authorizer,
    Authorization(u64),
    UsedNonce(BytesN<32>),
    Opportunity(u64),
    /// Per-opportunity map of investor address -> amount funded.
    Shares(u64),
    Reputation(u64),
}

#[contracterror]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Error {
    NotInitialized = 1,
    AlreadyInitialized = 2,
    OpportunityNotFound = 3,
    OpportunityAlreadyExists = 4,
    PassportNotFound = 5,
    /// `collateral_amount` didn't equal `principal * collateralRatio(band)`.
    CollateralMismatch = 6,
    /// The call isn't valid for the opportunity's current status.
    InvalidStatus = 7,
    /// `amount` is zero, negative, or otherwise out of range.
    InvalidAmount = 8,
    /// `fund` would push `funded` past `principal`.
    OverFunding = 9,
    /// `repay` would push `repaid` past the total amount due.
    RepaymentExceedsDue = 10,
    /// `default` called before `due_at` + the grace period.
    NotYetDue = 11,
    /// The business's Passport is frozen or revoked.
    PassportNotActive = 12,
    /// The business's Passport does not carry an accepted KYB.
    KybNotAccepted = 13,
    Paused = 14,
    /// The admin may not also hold an operational role.
    RolesMustDiffer = 15,
    NoPendingAdmin = 16,
    /// The keeper may only unwind an opportunity whose business is no longer eligible.
    StillEligible = 17,
    AuthorizationMissing = 18,
    AuthorizationExpired = 19,
    AuthorizationRevoked = 20,
    AuthorizationConsumed = 21,
    AuthorizationMismatch = 22,
    TermsExceedApproval = 23,
    NonceAlreadyUsed = 24,
    ArithmeticOverflow = 25,
    NonceMarkerMissing = 26,
    ReputationNotReady = 27,
    ReputationAlreadyReported = 28,
}
