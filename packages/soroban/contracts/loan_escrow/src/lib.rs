#![no_std]
//! # Fondealo — Loan Escrow
//!
//! Collateral + tranche logic for the funding flow (docs/product-v2.md §5).
//! A business locks a fraction of its working capital as first-loss
//! collateral (size set by its Passport's risk band); investors fund the
//! rest in USDC (a Stellar Asset Contract). On full repayment, investors are
//! paid principal + interest pro-rata, collateral returns to the business,
//! and the business's Passport score improves via `credit_score`. On
//! default, collateral (plus any partial repayment already collected) is
//! seized pro-rata to investors and the score is penalized.
//!
//! `external` — whether a loan was funded by someone other than the
//! business itself — is derived here from the actual funder addresses that
//! called `fund`, not asserted by a caller. That closes the anti-gaming gap
//! left open in Phase 5 (see docs/score-spec.md's anti-gaming checklist).

mod types;

#[cfg(test)]
mod test;

pub use types::{
    collateral_ratio_bps, DataKey, Error, FinancingAuthorization, Opportunity, OpportunityStatus,
    ReputationOutcome,
};

use fondealo_soroban_shared::{
    BusinessPassportClient, CreditScoreClient, KybStatus, Passport, PassportStatus, RiskBand,
};
use soroban_sdk::{
    contract, contractevent, contractimpl, panic_with_error, symbol_short, token, Address, BytesN,
    Env, Map, Symbol,
};

// --- Grace + TTL policy (ledgers/seconds). Testnet ~5s/ledger => ~17,280 ledgers/day. ---
/// Seconds past `due_at` before `default` becomes callable.
const GRACE_PERIOD_SECONDS: u64 = 7 * 86_400;
const SECONDS_PER_DAY: u64 = 86_400;
const TTL_BUMP_THRESHOLD: u32 = 30 * 17_280;
const TTL_EXTEND_TO: u32 = 90 * 17_280;
const MAX_TERM_DAYS: u32 = 720;
const MAX_APR_BPS: u32 = 6000;
const MAX_PRINCIPAL_STROOPS: i128 = 1_000_000 * 10_000_000;

#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AuthorizationGranted {
    #[topic]
    pub opportunity_id: u64,
    pub business: Address,
    pub nonce: BytesN<32>,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AuthorizationRevoked {
    #[topic]
    pub opportunity_id: u64,
}

/// Emitted when a business opens a funding opportunity. Topic: `created`.
#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Created {
    #[topic]
    pub opportunity_id: u64,
    pub business: Address,
    pub principal: i128,
    pub collateral_amount: i128,
    pub apr_bps: u32,
    pub term_days: u32,
}

/// Emitted on each investor contribution. Topic: `funded`.
#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Funded {
    #[topic]
    pub opportunity_id: u64,
    pub investor: Address,
    pub amount: i128,
}

/// Emitted when principal is released to the business. Topic: `released`.
#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Released {
    #[topic]
    pub opportunity_id: u64,
    pub business: Address,
    pub principal: i128,
    pub due_at: u64,
}

/// Emitted on each repayment. `final_payment` is true iff this call brought
/// the loan to `Repaid`. Topic: `repaid`.
#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Repaid {
    #[topic]
    pub opportunity_id: u64,
    pub amount: i128,
    pub final_payment: bool,
}

/// Emitted when an opportunity defaults. Topic: `defaulted`.
#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Defaulted {
    #[topic]
    pub opportunity_id: u64,
    pub business: Address,
    pub recovered: i128,
}

/// Emitted when an opportunity is unwound before release. Topic: `cancelled`.
#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Cancelled {
    #[topic]
    pub opportunity_id: u64,
    pub business: Address,
    /// True when the keeper unwound it because the business stopped being eligible.
    pub by_keeper: bool,
}

/// Emitted when a loan outcome could not be reported to `credit_score` (for
/// example, the Passport is frozen). The money still moved; the reputation
/// update is left for review. Topic: `reputation_not_reported`.
#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ReputationNotReported {
    #[topic]
    pub opportunity_id: u64,
    pub business: Address,
}

#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ReputationReported {
    #[topic]
    pub opportunity_id: u64,
    pub business: Address,
    pub defaulted: bool,
}

/// Emitted when the admin pauses or resumes new activity. Topic: `pause_changed`.
#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PauseChanged {
    pub paused: bool,
}

/// Emitted when a role is set or rotated. Topic: `role_changed`.
#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RoleChanged {
    #[topic]
    pub role: Symbol,
    pub address: Address,
}

/// Emitted when the admin proposes a successor. Topic: `admin_proposed`.
#[contractevent]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AdminProposed {
    pub current: Address,
    pub proposed: Address,
}

#[contract]
pub struct LoanEscrowContract;

#[contractimpl]
impl LoanEscrowContract {
    /// Fix every address at deployment, atomically with the deploy.
    /// `passport`/`score` are the deployed Fondealo contracts; `token` is the
    /// Stellar Asset Contract escrowed (Testnet: a test asset); `keeper` may
    /// call `default` past due + grace and unwind ineligible opportunities.
    /// The admin may not also be the keeper.
    pub fn __constructor(
        env: Env,
        admin: Address,
        passport: Address,
        score: Address,
        token: Address,
        keeper: Address,
        authorizer: Address,
    ) {
        if admin == keeper || admin == authorizer || keeper == authorizer {
            panic_with_error!(&env, Error::RolesMustDiffer);
        }
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Passport, &passport);
        env.storage().instance().set(&DataKey::Score, &score);
        env.storage().instance().set(&DataKey::Token, &token);
        env.storage().instance().set(&DataKey::Keeper, &keeper);
        env.storage()
            .instance()
            .set(&DataKey::Authorizer, &authorizer);
        env.storage()
            .instance()
            .extend_ttl(TTL_BUMP_THRESHOLD, TTL_EXTEND_TO);
        RoleChanged {
            role: symbol_short!("admin"),
            address: admin,
        }
        .publish(&env);
        RoleChanged {
            role: symbol_short!("keeper"),
            address: keeper,
        }
        .publish(&env);
        RoleChanged {
            role: symbol_short!("authz"),
            address: authorizer,
        }
        .publish(&env);
    }

    /// Register one off-chain underwriting decision without publishing case data.
    pub fn authorize_financing(
        env: Env,
        opportunity_id: u64,
        authorization: FinancingAuthorization,
    ) -> Result<(), Error> {
        Self::require_authorizer(&env)?;
        if env
            .storage()
            .persistent()
            .has(&DataKey::Authorization(opportunity_id))
        {
            return Err(Error::AuthorizationConsumed);
        }
        if env
            .storage()
            .persistent()
            .has(&DataKey::UsedNonce(authorization.nonce.clone()))
        {
            return Err(Error::NonceAlreadyUsed);
        }
        if authorization.max_principal <= 0
            || authorization.max_principal > MAX_PRINCIPAL_STROOPS
            || authorization.max_term_days == 0
            || authorization.max_term_days > MAX_TERM_DAYS
            || authorization.max_apr_bps > MAX_APR_BPS
            || authorization.expires_at <= env.ledger().timestamp()
            || authorization.consumed
            || authorization.revoked
        {
            return Err(Error::AuthorizationMismatch);
        }
        env.storage()
            .persistent()
            .set(&DataKey::Authorization(opportunity_id), &authorization);
        env.storage()
            .persistent()
            .set(&DataKey::UsedNonce(authorization.nonce.clone()), &true);
        env.storage().persistent().extend_ttl(
            &DataKey::Authorization(opportunity_id),
            TTL_BUMP_THRESHOLD,
            TTL_EXTEND_TO,
        );
        env.storage().persistent().extend_ttl(
            &DataKey::UsedNonce(authorization.nonce.clone()),
            TTL_BUMP_THRESHOLD,
            TTL_EXTEND_TO,
        );
        AuthorizationGranted {
            opportunity_id,
            business: authorization.business,
            nonce: authorization.nonce,
        }
        .publish(&env);
        Ok(())
    }

    pub fn revoke_financing(env: Env, opportunity_id: u64) -> Result<(), Error> {
        Self::require_authorizer(&env)?;
        let key = DataKey::Authorization(opportunity_id);
        let mut auth: FinancingAuthorization = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(Error::AuthorizationMissing)?;
        auth.revoked = true;
        env.storage().persistent().set(&key, &auth);
        Self::bump_authorization(&env, opportunity_id, &auth.nonce);
        AuthorizationRevoked { opportunity_id }.publish(&env);
        Ok(())
    }

    pub fn get_authorization(env: Env, opportunity_id: u64) -> Option<FinancingAuthorization> {
        env.storage()
            .persistent()
            .get(&DataKey::Authorization(opportunity_id))
    }

    /// Keeper maintenance for long-lived loans and replay markers. Must run
    /// before any key archives; an archived key requires a separate restore.
    pub fn maintain_opportunity(env: Env, opportunity_id: u64) -> Result<(), Error> {
        Self::require_keeper(&env)?;
        let authorization: FinancingAuthorization = env
            .storage()
            .persistent()
            .get(&DataKey::Authorization(opportunity_id))
            .ok_or(Error::AuthorizationMissing)?;
        if !env
            .storage()
            .persistent()
            .has(&DataKey::UsedNonce(authorization.nonce.clone()))
        {
            return Err(Error::NonceMarkerMissing);
        }
        Self::bump_authorization(&env, opportunity_id, &authorization.nonce);
        if env
            .storage()
            .persistent()
            .has(&DataKey::Opportunity(opportunity_id))
        {
            Self::bump(&env, opportunity_id);
        }
        Ok(())
    }

    /// Business-gated: open a funding opportunity and lock `collateral_amount`
    /// of the business's own USDC as first-loss collateral. The collateral
    /// must equal `principal * collateralRatio(band)` for the business's
    /// *current* Passport risk band — read here, not trusted from the caller.
    pub fn create(
        env: Env,
        opportunity_id: u64,
        business: Address,
        principal: i128,
        term_days: u32,
        collateral_amount: i128,
        apr_bps: u32,
    ) -> Result<(), Error> {
        business.require_auth();
        if principal <= 0
            || principal > MAX_PRINCIPAL_STROOPS
            || term_days == 0
            || term_days > MAX_TERM_DAYS
            || apr_bps > MAX_APR_BPS
        {
            return Err(Error::InvalidAmount);
        }

        let key = DataKey::Opportunity(opportunity_id);
        if env.storage().persistent().has(&key) {
            return Err(Error::OpportunityAlreadyExists);
        }

        Self::require_not_paused(&env)?;
        let p = Self::require_eligible(&env, &business)?;
        let mut authorization =
            Self::require_authorization(&env, opportunity_id, &business, false)?;
        if principal > authorization.max_principal
            || term_days > authorization.max_term_days
            || apr_bps > authorization.max_apr_bps
        {
            return Err(Error::TermsExceedApproval);
        }
        let required = Self::required_collateral(principal, p.risk_band);
        if collateral_amount != required {
            return Err(Error::CollateralMismatch);
        }
        authorization.consumed = true;
        env.storage()
            .persistent()
            .set(&DataKey::Authorization(opportunity_id), &authorization);

        Self::token_client(&env).transfer(
            &business,
            env.current_contract_address(),
            &collateral_amount,
        );

        let opportunity = Opportunity {
            business: business.clone(),
            principal,
            collateral_amount,
            apr_bps,
            term_days,
            funded: 0,
            repaid: 0,
            status: OpportunityStatus::Open,
            due_at: 0,
        };
        env.storage().persistent().set(&key, &opportunity);
        env.storage().persistent().set(
            &DataKey::Shares(opportunity_id),
            &Map::<Address, i128>::new(&env),
        );
        Self::bump(&env, opportunity_id);

        Created {
            opportunity_id,
            business,
            principal,
            collateral_amount,
            apr_bps,
            term_days,
        }
        .publish(&env);
        Ok(())
    }

    /// Investor-gated (self-authorizing, no allowlist): pull `amount` USDC
    /// from `investor` into escrow. Rejects funding past `principal`. Once
    /// `funded == principal`, the opportunity closes to further funding.
    pub fn fund(
        env: Env,
        opportunity_id: u64,
        investor: Address,
        amount: i128,
    ) -> Result<(), Error> {
        investor.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }

        Self::require_not_paused(&env)?;
        let key = DataKey::Opportunity(opportunity_id);
        let mut opportunity = Self::load(&env, &key)?;
        if opportunity.status != OpportunityStatus::Open {
            return Err(Error::InvalidStatus);
        }
        Self::require_eligible(&env, &opportunity.business)?;
        Self::require_authorization(&env, opportunity_id, &opportunity.business, true)?;
        let new_funded = opportunity.funded + amount;
        if new_funded > opportunity.principal {
            return Err(Error::OverFunding);
        }

        Self::token_client(&env).transfer(&investor, env.current_contract_address(), &amount);

        let shares_key = DataKey::Shares(opportunity_id);
        let mut shares: Map<Address, i128> = env.storage().persistent().get(&shares_key).unwrap();
        let prior = shares.get(investor.clone()).unwrap_or(0);
        shares.set(investor.clone(), prior + amount);
        env.storage().persistent().set(&shares_key, &shares);

        opportunity.funded = new_funded;
        if new_funded == opportunity.principal {
            opportunity.status = OpportunityStatus::Funded;
        }
        env.storage().persistent().set(&key, &opportunity);
        Self::bump(&env, opportunity_id);

        Funded {
            opportunity_id,
            investor,
            amount,
        }
        .publish(&env);
        Ok(())
    }

    /// Business-gated: once fully funded, transfer `principal` to the
    /// business. Collateral stays locked in escrow. Starts the repayment
    /// clock (`due_at`).
    pub fn release(env: Env, opportunity_id: u64) -> Result<(), Error> {
        let key = DataKey::Opportunity(opportunity_id);
        let mut opportunity = Self::load(&env, &key)?;
        opportunity.business.require_auth();
        if opportunity.status != OpportunityStatus::Funded {
            return Err(Error::InvalidStatus);
        }
        Self::require_not_paused(&env)?;
        Self::require_eligible(&env, &opportunity.business)?;
        Self::require_authorization(&env, opportunity_id, &opportunity.business, true)?;

        Self::token_client(&env).transfer(
            &env.current_contract_address(),
            &opportunity.business,
            &opportunity.principal,
        );

        opportunity.status = OpportunityStatus::Active;
        opportunity.due_at =
            env.ledger().timestamp() + (opportunity.term_days as u64) * SECONDS_PER_DAY;
        env.storage().persistent().set(&key, &opportunity);
        Self::bump(&env, opportunity_id);

        Released {
            opportunity_id,
            business: opportunity.business,
            principal: opportunity.principal,
            due_at: opportunity.due_at,
        }
        .publish(&env);
        Ok(())
    }

    /// Business-gated: repay `amount` USDC. May be called multiple times.
    /// The call that brings cumulative `repaid` to the full amount due
    /// distributes principal + interest to investors pro-rata, returns
    /// collateral to the business, and reports the repayment to
    /// `credit_score` with `external` derived from the actual funder set
    /// (not asserted).
    pub fn repay(env: Env, opportunity_id: u64, amount: i128) -> Result<(), Error> {
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        let key = DataKey::Opportunity(opportunity_id);
        let mut opportunity = Self::load(&env, &key)?;
        opportunity.business.require_auth();
        if opportunity.status != OpportunityStatus::Active {
            return Err(Error::InvalidStatus);
        }

        let total_due = Self::total_due(
            opportunity.principal,
            opportunity.apr_bps,
            opportunity.term_days,
        );
        let new_repaid = opportunity.repaid + amount;
        if new_repaid > total_due {
            return Err(Error::RepaymentExceedsDue);
        }

        let token = Self::token_client(&env);
        token.transfer(
            &opportunity.business,
            env.current_contract_address(),
            &amount,
        );
        opportunity.repaid = new_repaid;

        let final_payment = new_repaid == total_due;
        if final_payment {
            let shares: Map<Address, i128> = env
                .storage()
                .persistent()
                .get(&DataKey::Shares(opportunity_id))
                .unwrap();

            Self::distribute_pro_rata(&env, &token, &shares, opportunity.principal, total_due);
            token.transfer(
                &env.current_contract_address(),
                &opportunity.business,
                &opportunity.collateral_amount,
            );

            let on_time = env.ledger().timestamp() <= opportunity.due_at;
            let external = Self::has_external_funder(&shares, &opportunity.business);
            // The money has moved; a frozen Passport must not trap the final
            // payment, so a failed reputation report is recorded, not fatal.
            let mut outcome = ReputationOutcome {
                business: opportunity.business.clone(),
                defaulted: false,
                on_time,
                external,
                settled_at: env.ledger().timestamp(),
                reported: false,
            };
            if Self::score_client(&env)
                .try_on_repayment_for_loan(
                    &opportunity_id,
                    &opportunity.business,
                    &on_time,
                    &external,
                )
                .is_ok()
            {
                outcome.reported = true;
                ReputationReported {
                    opportunity_id,
                    business: opportunity.business.clone(),
                    defaulted: false,
                }
                .publish(&env);
            } else {
                ReputationNotReported {
                    opportunity_id,
                    business: opportunity.business.clone(),
                }
                .publish(&env);
            }
            Self::save_reputation(&env, opportunity_id, &outcome);

            opportunity.status = OpportunityStatus::Repaid;
        }

        env.storage().persistent().set(&key, &opportunity);
        Self::bump(&env, opportunity_id);

        Repaid {
            opportunity_id,
            amount,
            final_payment,
        }
        .publish(&env);
        Ok(())
    }

    /// Keeper-gated: after `due_at` + the grace period, seize collateral
    /// (plus any partial repayment already collected) pro-rata to investors
    /// and report the default to `credit_score`.
    pub fn default(env: Env, opportunity_id: u64) -> Result<(), Error> {
        Self::require_keeper(&env)?;
        let key = DataKey::Opportunity(opportunity_id);
        let mut opportunity = Self::load(&env, &key)?;
        if opportunity.status != OpportunityStatus::Active {
            return Err(Error::InvalidStatus);
        }
        if env.ledger().timestamp() < opportunity.due_at + GRACE_PERIOD_SECONDS {
            return Err(Error::NotYetDue);
        }

        let token = Self::token_client(&env);
        let shares: Map<Address, i128> = env
            .storage()
            .persistent()
            .get(&DataKey::Shares(opportunity_id))
            .unwrap();
        let recovered = opportunity.collateral_amount + opportunity.repaid;
        Self::distribute_pro_rata(&env, &token, &shares, opportunity.principal, recovered);

        let mut outcome = ReputationOutcome {
            business: opportunity.business.clone(),
            defaulted: true,
            on_time: false,
            external: false,
            settled_at: env.ledger().timestamp(),
            reported: false,
        };
        if Self::score_client(&env)
            .try_on_default_for_loan(&opportunity_id, &opportunity.business)
            .is_ok()
        {
            outcome.reported = true;
            ReputationReported {
                opportunity_id,
                business: opportunity.business.clone(),
                defaulted: true,
            }
            .publish(&env);
        } else {
            ReputationNotReported {
                opportunity_id,
                business: opportunity.business.clone(),
            }
            .publish(&env);
        }
        Self::save_reputation(&env, opportunity_id, &outcome);

        opportunity.status = OpportunityStatus::Defaulted;
        env.storage().persistent().set(&key, &opportunity);
        Self::bump(&env, opportunity_id);

        Defaulted {
            opportunity_id,
            business: opportunity.business,
            recovered,
        }
        .publish(&env);
        Ok(())
    }

    /// Business-gated: unwind an opportunity that has not been released yet.
    /// Every investor gets back exactly what they put in and the business gets
    /// its collateral. Works while paused, so funds are never trapped.
    pub fn cancel(env: Env, opportunity_id: u64) -> Result<(), Error> {
        let key = DataKey::Opportunity(opportunity_id);
        let opportunity = Self::load(&env, &key)?;
        opportunity.business.require_auth();
        Self::unwind(&env, opportunity_id, opportunity, false)
    }

    /// Keeper-gated: unwind an unreleased opportunity whose business is no
    /// longer eligible (Passport frozen or revoked, or KYB no longer accepted),
    /// so investors are not left waiting on a business that cannot draw.
    pub fn force_cancel(env: Env, opportunity_id: u64) -> Result<(), Error> {
        Self::require_keeper(&env)?;
        let key = DataKey::Opportunity(opportunity_id);
        let opportunity = Self::load(&env, &key)?;
        if Self::require_eligible(&env, &opportunity.business).is_ok()
            && Self::require_authorization(&env, opportunity_id, &opportunity.business, true)
                .is_ok()
        {
            return Err(Error::StillEligible);
        }
        Self::unwind(&env, opportunity_id, opportunity, true)
    }

    /// Admin-gated: stop or resume new opportunities, funding and releases.
    /// Repayments, defaults and cancellations are never paused.
    pub fn set_paused(env: Env, paused: bool) -> Result<(), Error> {
        Self::require_admin(&env)?;
        env.storage().instance().set(&DataKey::Paused, &paused);
        PauseChanged { paused }.publish(&env);
        Ok(())
    }

    pub fn paused(env: Env) -> bool {
        env.storage()
            .instance()
            .get(&DataKey::Paused)
            .unwrap_or(false)
    }

    /// Step one of an admin handover. Admin-gated.
    pub fn propose_admin(env: Env, proposed: Address) -> Result<(), Error> {
        let current = Self::require_admin(&env)?;
        env.storage()
            .instance()
            .set(&DataKey::PendingAdmin, &proposed);
        AdminProposed { current, proposed }.publish(&env);
        Ok(())
    }

    /// Step two: the proposed admin accepts and becomes admin.
    pub fn accept_admin(env: Env) -> Result<(), Error> {
        let proposed: Address = env
            .storage()
            .instance()
            .get(&DataKey::PendingAdmin)
            .ok_or(Error::NoPendingAdmin)?;
        proposed.require_auth();
        let keeper: Address = env
            .storage()
            .instance()
            .get(&DataKey::Keeper)
            .ok_or(Error::NotInitialized)?;
        let authorizer: Address = env
            .storage()
            .instance()
            .get(&DataKey::Authorizer)
            .ok_or(Error::NotInitialized)?;
        if proposed == keeper || proposed == authorizer {
            return Err(Error::RolesMustDiffer);
        }
        env.storage().instance().set(&DataKey::Admin, &proposed);
        env.storage().instance().remove(&DataKey::PendingAdmin);
        RoleChanged {
            role: symbol_short!("admin"),
            address: proposed,
        }
        .publish(&env);
        Ok(())
    }

    pub fn pending_admin(env: Env) -> Option<Address> {
        env.storage().instance().get(&DataKey::PendingAdmin)
    }

    pub fn passport(env: Env) -> Result<Address, Error> {
        env.storage()
            .instance()
            .get(&DataKey::Passport)
            .ok_or(Error::NotInitialized)
    }

    pub fn score(env: Env) -> Result<Address, Error> {
        env.storage()
            .instance()
            .get(&DataKey::Score)
            .ok_or(Error::NotInitialized)
    }

    pub fn token(env: Env) -> Result<Address, Error> {
        env.storage()
            .instance()
            .get(&DataKey::Token)
            .ok_or(Error::NotInitialized)
    }

    /// Read one opportunity. Public.
    pub fn get_opportunity(env: Env, opportunity_id: u64) -> Option<Opportunity> {
        env.storage()
            .persistent()
            .get(&DataKey::Opportunity(opportunity_id))
    }

    /// Read one investor's contribution to an opportunity (0 if none). Public.
    pub fn get_position(env: Env, opportunity_id: u64, investor: Address) -> i128 {
        let shares: Option<Map<Address, i128>> = env
            .storage()
            .persistent()
            .get(&DataKey::Shares(opportunity_id));
        shares.and_then(|m| m.get(investor)).unwrap_or(0)
    }

    pub fn get_reputation(env: Env, opportunity_id: u64) -> Option<ReputationOutcome> {
        env.storage()
            .persistent()
            .get(&DataKey::Reputation(opportunity_id))
    }

    /// Keeper-only retry of the original settlement facts; no caller-supplied score inputs.
    pub fn retry_reputation(env: Env, opportunity_id: u64) -> Result<(), Error> {
        Self::require_keeper(&env)?;
        let key = DataKey::Reputation(opportunity_id);
        let mut outcome: ReputationOutcome = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(Error::ReputationNotReady)?;
        if outcome.reported {
            return Err(Error::ReputationAlreadyReported);
        }
        let succeeded = if outcome.defaulted {
            Self::score_client(&env)
                .try_on_default_for_loan(&opportunity_id, &outcome.business)
                .is_ok()
        } else {
            Self::score_client(&env)
                .try_on_repayment_for_loan(
                    &opportunity_id,
                    &outcome.business,
                    &outcome.on_time,
                    &outcome.external,
                )
                .is_ok()
        };
        if !succeeded {
            return Err(Error::ReputationNotReady);
        }
        outcome.reported = true;
        Self::save_reputation(&env, opportunity_id, &outcome);
        ReputationReported {
            opportunity_id,
            business: outcome.business,
            defaulted: outcome.defaulted,
        }
        .publish(&env);
        Ok(())
    }

    pub fn admin(env: Env) -> Result<Address, Error> {
        env.storage()
            .instance()
            .get(&DataKey::Admin)
            .ok_or(Error::NotInitialized)
    }

    pub fn keeper(env: Env) -> Result<Address, Error> {
        env.storage()
            .instance()
            .get(&DataKey::Keeper)
            .ok_or(Error::NotInitialized)
    }

    pub fn authorizer(env: Env) -> Result<Address, Error> {
        env.storage()
            .instance()
            .get(&DataKey::Authorizer)
            .ok_or(Error::NotInitialized)
    }

    pub fn set_authorizer(env: Env, new_authorizer: Address) -> Result<(), Error> {
        let admin = Self::require_admin(&env)?;
        let keeper: Address = env
            .storage()
            .instance()
            .get(&DataKey::Keeper)
            .ok_or(Error::NotInitialized)?;
        if new_authorizer == admin || new_authorizer == keeper {
            return Err(Error::RolesMustDiffer);
        }
        env.storage()
            .instance()
            .set(&DataKey::Authorizer, &new_authorizer);
        RoleChanged {
            role: symbol_short!("authz"),
            address: new_authorizer,
        }
        .publish(&env);
        Ok(())
    }

    /// Rotate the keeper. Admin-gated.
    pub fn set_keeper(env: Env, new_keeper: Address) -> Result<(), Error> {
        let admin = Self::require_admin(&env)?;
        let authorizer: Address = env
            .storage()
            .instance()
            .get(&DataKey::Authorizer)
            .ok_or(Error::NotInitialized)?;
        if new_keeper == admin || new_keeper == authorizer {
            return Err(Error::RolesMustDiffer);
        }
        env.storage().instance().set(&DataKey::Keeper, &new_keeper);
        RoleChanged {
            role: symbol_short!("keeper"),
            address: new_keeper,
        }
        .publish(&env);
        Ok(())
    }

    // ---------------- internal ----------------

    fn required_collateral(principal: i128, band: RiskBand) -> i128 {
        (principal * collateral_ratio_bps(band)) / 10_000
    }

    /// Simple interest over the full term: `principal * aprBps/10000 * termDays/365`.
    /// MUST match `buildRepaymentSchedule`'s total in packages/types/src/collateral.ts.
    fn total_due(principal: i128, apr_bps: u32, term_days: u32) -> i128 {
        let interest = principal * (apr_bps as i128) * (term_days as i128) / (10_000i128 * 365i128);
        principal + interest
    }

    /// Split `total` across `shares` in proportion to each investor's
    /// contribution relative to `principal`. The last entry (by iteration
    /// order) absorbs the rounding remainder so the sum distributed is
    /// always exactly `total` — never a stroop left stranded in the contract.
    fn distribute_pro_rata(
        env: &Env,
        token: &token::Client,
        shares: &Map<Address, i128>,
        principal: i128,
        total: i128,
    ) {
        let len = shares.len();
        let mut distributed: i128 = 0;
        for (i, (investor, contribution)) in shares.iter().enumerate() {
            let is_last = (i as u32) + 1 == len;
            let payout = if is_last {
                total - distributed
            } else {
                (total * contribution) / principal
            };
            distributed += payout;
            if payout > 0 {
                token.transfer(&env.current_contract_address(), &investor, &payout);
            }
        }
    }

    /// Whether at least one funder is not the business itself — derived from
    /// actual on-chain contributions, never a caller-supplied flag.
    fn has_external_funder(shares: &Map<Address, i128>, business: &Address) -> bool {
        shares
            .iter()
            .any(|(investor, _amount)| &investor != business)
    }

    fn load(env: &Env, key: &DataKey) -> Result<Opportunity, Error> {
        env.storage()
            .persistent()
            .get(key)
            .ok_or(Error::OpportunityNotFound)
    }

    fn token_client(env: &Env) -> token::Client<'_> {
        let addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::Token)
            .expect("not initialized");
        token::Client::new(env, &addr)
    }

    fn passport_client(env: &Env) -> BusinessPassportClient<'_> {
        let addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::Passport)
            .expect("not initialized");
        BusinessPassportClient::new(env, &addr)
    }

    fn score_client(env: &Env) -> CreditScoreClient<'_> {
        let addr: Address = env
            .storage()
            .instance()
            .get(&DataKey::Score)
            .expect("not initialized");
        CreditScoreClient::new(env, &addr)
    }

    fn require_admin(env: &Env) -> Result<Address, Error> {
        let admin: Address = env
            .storage()
            .instance()
            .get(&DataKey::Admin)
            .ok_or(Error::NotInitialized)?;
        admin.require_auth();
        Ok(admin)
    }

    fn require_authorizer(env: &Env) -> Result<Address, Error> {
        let authorizer: Address = env
            .storage()
            .instance()
            .get(&DataKey::Authorizer)
            .ok_or(Error::NotInitialized)?;
        authorizer.require_auth();
        Ok(authorizer)
    }

    fn require_authorization(
        env: &Env,
        opportunity_id: u64,
        business: &Address,
        consumed: bool,
    ) -> Result<FinancingAuthorization, Error> {
        let auth: FinancingAuthorization = env
            .storage()
            .persistent()
            .get(&DataKey::Authorization(opportunity_id))
            .ok_or(Error::AuthorizationMissing)?;
        if !env
            .storage()
            .persistent()
            .has(&DataKey::UsedNonce(auth.nonce.clone()))
        {
            return Err(Error::NonceMarkerMissing);
        }
        if auth.business != *business {
            return Err(Error::AuthorizationMismatch);
        }
        if auth.revoked {
            return Err(Error::AuthorizationRevoked);
        }
        if auth.expires_at <= env.ledger().timestamp() {
            return Err(Error::AuthorizationExpired);
        }
        if auth.consumed != consumed {
            return Err(Error::AuthorizationConsumed);
        }
        Ok(auth)
    }

    fn require_not_paused(env: &Env) -> Result<(), Error> {
        if env
            .storage()
            .instance()
            .get(&DataKey::Paused)
            .unwrap_or(false)
        {
            return Err(Error::Paused);
        }
        Ok(())
    }

    /// New value only flows to a business whose Passport is `Active` and whose
    /// KYB is `Accepted`, read from the Passport, never from the caller.
    fn require_eligible(env: &Env, business: &Address) -> Result<Passport, Error> {
        let p = Self::passport_client(env)
            .get(business)
            .ok_or(Error::PassportNotFound)?;
        if p.status != PassportStatus::Active {
            return Err(Error::PassportNotActive);
        }
        if p.kyb_status != KybStatus::Accepted {
            return Err(Error::KybNotAccepted);
        }
        if !Self::passport_client(env).is_credential_valid(business, &symbol_short!("KYB")) {
            return Err(Error::KybNotAccepted);
        }
        Ok(p)
    }

    /// Refund every investor their exact contribution and the business its
    /// collateral, then close the opportunity as `Cancelled`.
    fn unwind(
        env: &Env,
        opportunity_id: u64,
        mut opportunity: Opportunity,
        by_keeper: bool,
    ) -> Result<(), Error> {
        if opportunity.status != OpportunityStatus::Open
            && opportunity.status != OpportunityStatus::Funded
        {
            return Err(Error::InvalidStatus);
        }
        let token = Self::token_client(env);
        let shares: Map<Address, i128> = env
            .storage()
            .persistent()
            .get(&DataKey::Shares(opportunity_id))
            .unwrap_or_else(|| Map::new(env));
        for (investor, contribution) in shares.iter() {
            if contribution > 0 {
                token.transfer(&env.current_contract_address(), &investor, &contribution);
            }
        }
        token.transfer(
            &env.current_contract_address(),
            &opportunity.business,
            &opportunity.collateral_amount,
        );
        opportunity.status = OpportunityStatus::Cancelled;
        env.storage()
            .persistent()
            .set(&DataKey::Opportunity(opportunity_id), &opportunity);
        Self::bump(env, opportunity_id);
        Cancelled {
            opportunity_id,
            business: opportunity.business,
            by_keeper,
        }
        .publish(env);
        Ok(())
    }

    fn require_keeper(env: &Env) -> Result<(), Error> {
        let keeper: Address = env
            .storage()
            .instance()
            .get(&DataKey::Keeper)
            .ok_or(Error::NotInitialized)?;
        keeper.require_auth();
        Ok(())
    }

    fn save_reputation(env: &Env, opportunity_id: u64, outcome: &ReputationOutcome) {
        let key = DataKey::Reputation(opportunity_id);
        env.storage().persistent().set(&key, outcome);
        env.storage()
            .persistent()
            .extend_ttl(&key, TTL_BUMP_THRESHOLD, TTL_EXTEND_TO);
    }

    fn bump(env: &Env, opportunity_id: u64) {
        if let Some(auth) = env
            .storage()
            .persistent()
            .get::<_, FinancingAuthorization>(&DataKey::Authorization(opportunity_id))
        {
            Self::bump_authorization(env, opportunity_id, &auth.nonce);
        }
        env.storage().persistent().extend_ttl(
            &DataKey::Opportunity(opportunity_id),
            TTL_BUMP_THRESHOLD,
            TTL_EXTEND_TO,
        );
        env.storage().persistent().extend_ttl(
            &DataKey::Shares(opportunity_id),
            TTL_BUMP_THRESHOLD,
            TTL_EXTEND_TO,
        );
        let reputation_key = DataKey::Reputation(opportunity_id);
        if env.storage().persistent().has(&reputation_key) {
            env.storage().persistent().extend_ttl(
                &reputation_key,
                TTL_BUMP_THRESHOLD,
                TTL_EXTEND_TO,
            );
        }
        env.storage()
            .instance()
            .extend_ttl(TTL_BUMP_THRESHOLD, TTL_EXTEND_TO);
    }

    fn bump_authorization(env: &Env, opportunity_id: u64, nonce: &BytesN<32>) {
        env.storage().persistent().extend_ttl(
            &DataKey::Authorization(opportunity_id),
            TTL_BUMP_THRESHOLD,
            TTL_EXTEND_TO,
        );
        if env
            .storage()
            .persistent()
            .has(&DataKey::UsedNonce(nonce.clone()))
        {
            env.storage().persistent().extend_ttl(
                &DataKey::UsedNonce(nonce.clone()),
                TTL_BUMP_THRESHOLD,
                TTL_EXTEND_TO,
            );
        }
        env.storage()
            .instance()
            .extend_ttl(TTL_BUMP_THRESHOLD, TTL_EXTEND_TO);
    }
}
