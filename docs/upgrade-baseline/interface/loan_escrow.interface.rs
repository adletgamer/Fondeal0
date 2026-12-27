#[soroban_sdk::contractargs(name = "Args")]
#[soroban_sdk::contractclient(name = "Client")]
pub trait Contract {
    fn fund(
        env: soroban_sdk::Env,
        opportunity_id: u64,
        investor: soroban_sdk::Address,
        amount: i128,
    ) -> Result<(), Error>;
    fn admin(env: soroban_sdk::Env) -> Result<soroban_sdk::Address, Error>;
    fn repay(env: soroban_sdk::Env, opportunity_id: u64, amount: i128) -> Result<(), Error>;
    fn score(env: soroban_sdk::Env) -> Result<soroban_sdk::Address, Error>;
    fn token(env: soroban_sdk::Env) -> Result<soroban_sdk::Address, Error>;
    fn cancel(env: soroban_sdk::Env, opportunity_id: u64) -> Result<(), Error>;
    fn create(
        env: soroban_sdk::Env,
        opportunity_id: u64,
        business: soroban_sdk::Address,
        principal: i128,
        term_days: u32,
        collateral_amount: i128,
        apr_bps: u32,
    ) -> Result<(), Error>;
    fn keeper(env: soroban_sdk::Env) -> Result<soroban_sdk::Address, Error>;
    fn paused(env: soroban_sdk::Env) -> bool;
    fn default(env: soroban_sdk::Env, opportunity_id: u64) -> Result<(), Error>;
    fn release(env: soroban_sdk::Env, opportunity_id: u64) -> Result<(), Error>;
    fn passport(env: soroban_sdk::Env) -> Result<soroban_sdk::Address, Error>;
    fn authorizer(env: soroban_sdk::Env) -> Result<soroban_sdk::Address, Error>;
    fn set_keeper(env: soroban_sdk::Env, new_keeper: soroban_sdk::Address) -> Result<(), Error>;
    fn set_paused(env: soroban_sdk::Env, paused: bool) -> Result<(), Error>;
    fn accept_admin(env: soroban_sdk::Env) -> Result<(), Error>;
    fn force_cancel(env: soroban_sdk::Env, opportunity_id: u64) -> Result<(), Error>;
    fn get_position(
        env: soroban_sdk::Env,
        opportunity_id: u64,
        investor: soroban_sdk::Address,
    ) -> i128;
    fn __constructor(
        env: soroban_sdk::Env,
        admin: soroban_sdk::Address,
        passport: soroban_sdk::Address,
        score: soroban_sdk::Address,
        token: soroban_sdk::Address,
        keeper: soroban_sdk::Address,
        authorizer: soroban_sdk::Address,
    );
    fn pending_admin(env: soroban_sdk::Env) -> Option<soroban_sdk::Address>;
    fn propose_admin(env: soroban_sdk::Env, proposed: soroban_sdk::Address) -> Result<(), Error>;
    fn get_reputation(env: soroban_sdk::Env, opportunity_id: u64) -> Option<ReputationOutcome>;
    fn set_authorizer(
        env: soroban_sdk::Env,
        new_authorizer: soroban_sdk::Address,
    ) -> Result<(), Error>;
    fn get_opportunity(env: soroban_sdk::Env, opportunity_id: u64) -> Option<Opportunity>;
    fn retry_reputation(env: soroban_sdk::Env, opportunity_id: u64) -> Result<(), Error>;
    fn revoke_financing(env: soroban_sdk::Env, opportunity_id: u64) -> Result<(), Error>;
    fn get_authorization(
        env: soroban_sdk::Env,
        opportunity_id: u64,
    ) -> Option<FinancingAuthorization>;
    fn authorize_financing(
        env: soroban_sdk::Env,
        opportunity_id: u64,
        authorization: FinancingAuthorization,
    ) -> Result<(), Error>;
    fn maintain_opportunity(env: soroban_sdk::Env, opportunity_id: u64) -> Result<(), Error>;
}
#[soroban_sdk::contracttype]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct Opportunity {
    pub apr_bps: u32,
    pub business: soroban_sdk::Address,
    pub collateral_amount: i128,
    pub due_at: u64,
    pub funded: i128,
    pub principal: i128,
    pub repaid: i128,
    pub status: OpportunityStatus,
    pub term_days: u32,
}
#[soroban_sdk::contracttype]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct ReputationOutcome {
    pub business: soroban_sdk::Address,
    pub defaulted: bool,
    pub external: bool,
    pub on_time: bool,
    pub reported: bool,
    pub settled_at: u64,
}
#[soroban_sdk::contracttype]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct FinancingAuthorization {
    pub business: soroban_sdk::Address,
    pub consumed: bool,
    pub decision_hash: soroban_sdk::BytesN<32>,
    pub expires_at: u64,
    pub max_apr_bps: u32,
    pub max_principal: i128,
    pub max_term_days: u32,
    pub nonce: soroban_sdk::BytesN<32>,
    pub policy_hash: soroban_sdk::BytesN<32>,
    pub revoked: bool,
}
#[soroban_sdk::contracttype]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct Passport {
    pub data_hash: soroban_sdk::BytesN<32>,
    pub issued_at: u64,
    pub kyb_status: KybStatus,
    pub loans_repaid: u32,
    pub loans_total: u32,
    pub metadata_uri: soroban_sdk::String,
    pub on_time_streak: u32,
    pub owner: soroban_sdk::Address,
    pub passport_id: u64,
    pub risk_band: RiskBand,
    pub score: u32,
    pub status: PassportStatus,
    pub updated_at: u64,
}
#[soroban_sdk::contracttype]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct Credential {
    pub data_hash: soroban_sdk::BytesN<32>,
    pub expires_at: u64,
    pub issued_at: u64,
    pub issuer: soroban_sdk::Address,
    pub kind: soroban_sdk::Symbol,
    pub status: CredentialStatus,
}
#[soroban_sdk::contracttype]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub enum DataKey {
    Admin,
    PendingAdmin,
    Paused,
    Passport,
    Score,
    Token,
    Keeper,
    Authorizer,
    Authorization(u64),
    UsedNonce(soroban_sdk::BytesN<32>),
    Opportunity(u64),
    Shares(u64),
    Reputation(u64),
}
#[soroban_sdk::contracttype]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub enum DataKey {
    Admin,
    PendingAdmin,
    Issuer,
    RepManager,
    NextId,
    Passport(soroban_sdk::Address),
    Credential(soroban_sdk::Address, soroban_sdk::Symbol),
    CredentialKinds(soroban_sdk::Address),
}
#[soroban_sdk::contracttype]
#[derive(Debug, Copy, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub enum OpportunityStatus {
    Open = 0,
    Funded = 1,
    Active = 2,
    Repaid = 3,
    Defaulted = 4,
    Cancelled = 5,
}
#[soroban_sdk::contracttype]
#[derive(Debug, Copy, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub enum RiskBand {
    A = 0,
    B = 1,
    C = 2,
    D = 3,
    E = 4,
}
#[soroban_sdk::contracttype]
#[derive(Debug, Copy, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub enum KybStatus {
    None = 0,
    Processing = 1,
    Accepted = 2,
    Rejected = 3,
}
#[soroban_sdk::contracttype]
#[derive(Debug, Copy, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub enum PassportStatus {
    Active = 0,
    Frozen = 1,
    Revoked = 2,
}
#[soroban_sdk::contracttype]
#[derive(Debug, Copy, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub enum CredentialStatus {
    Active = 0,
    Revoked = 1,
}
#[soroban_sdk::contracterror]
#[derive(Debug, Copy, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub enum Error {
    NotInitialized = 1,
    AlreadyInitialized = 2,
    OpportunityNotFound = 3,
    OpportunityAlreadyExists = 4,
    PassportNotFound = 5,
    CollateralMismatch = 6,
    InvalidStatus = 7,
    InvalidAmount = 8,
    OverFunding = 9,
    RepaymentExceedsDue = 10,
    NotYetDue = 11,
    PassportNotActive = 12,
    KybNotAccepted = 13,
    Paused = 14,
    RolesMustDiffer = 15,
    NoPendingAdmin = 16,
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
#[soroban_sdk::contracterror]
#[derive(Debug, Copy, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub enum Error {
    NotInitialized = 1,
    AlreadyInitialized = 2,
    NotAuthorized = 3,
    PassportNotFound = 4,
    PassportAlreadyIssued = 5,
    InvalidScore = 6,
    NotAccepted = 7,
    PassportFrozen = 8,
    PassportRevoked = 9,
    MetadataTooLong = 10,
    CredentialNotFound = 11,
    CredentialAlreadyExists = 12,
    TooManyCredentials = 13,
    InvalidStatusTransition = 14,
    RolesMustDiffer = 15,
    NoPendingAdmin = 16,
    InvalidExpiry = 17,
}
#[soroban_sdk::contractevent(topics = ["funded"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct Funded {
    #[topic]
    pub opportunity_id: u64,
    pub investor: soroban_sdk::Address,
    pub amount: i128,
}
#[soroban_sdk::contractevent(topics = ["repaid"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct Repaid {
    #[topic]
    pub opportunity_id: u64,
    pub amount: i128,
    pub final_payment: bool,
}
#[soroban_sdk::contractevent(topics = ["created"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct Created {
    #[topic]
    pub opportunity_id: u64,
    pub business: soroban_sdk::Address,
    pub principal: i128,
    pub collateral_amount: i128,
    pub apr_bps: u32,
    pub term_days: u32,
}
#[soroban_sdk::contractevent(topics = ["released"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct Released {
    #[topic]
    pub opportunity_id: u64,
    pub business: soroban_sdk::Address,
    pub principal: i128,
    pub due_at: u64,
}
#[soroban_sdk::contractevent(topics = ["cancelled"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct Cancelled {
    #[topic]
    pub opportunity_id: u64,
    pub business: soroban_sdk::Address,
    pub by_keeper: bool,
}
#[soroban_sdk::contractevent(topics = ["defaulted"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct Defaulted {
    #[topic]
    pub opportunity_id: u64,
    pub business: soroban_sdk::Address,
    pub recovered: i128,
}
#[soroban_sdk::contractevent(topics = ["role_changed"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct RoleChanged {
    #[topic]
    pub role: soroban_sdk::Symbol,
    pub address: soroban_sdk::Address,
}
#[soroban_sdk::contractevent(topics = ["pause_changed"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct PauseChanged {
    pub paused: bool,
}
#[soroban_sdk::contractevent(topics = ["admin_proposed"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct AdminProposed {
    pub current: soroban_sdk::Address,
    pub proposed: soroban_sdk::Address,
}
#[soroban_sdk::contractevent(topics = ["reputation_reported"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct ReputationReported {
    #[topic]
    pub opportunity_id: u64,
    pub business: soroban_sdk::Address,
    pub defaulted: bool,
}
#[soroban_sdk::contractevent(topics = ["authorization_granted"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct AuthorizationGranted {
    #[topic]
    pub opportunity_id: u64,
    pub business: soroban_sdk::Address,
    pub nonce: soroban_sdk::BytesN<32>,
}
#[soroban_sdk::contractevent(topics = ["authorization_revoked"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct AuthorizationRevoked {
    #[topic]
    pub opportunity_id: u64,
}
#[soroban_sdk::contractevent(topics = ["reputation_not_reported"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct ReputationNotReported {
    #[topic]
    pub opportunity_id: u64,
    pub business: soroban_sdk::Address,
}
