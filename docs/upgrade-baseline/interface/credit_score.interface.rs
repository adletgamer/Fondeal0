#[soroban_sdk::contractargs(name = "Args")]
#[soroban_sdk::contractclient(name = "Client")]
pub trait Contract {
    fn admin(env: soroban_sdk::Env) -> Result<soroban_sdk::Address, Error>;
    fn preview(
        env: soroban_sdk::Env,
        current_score: u32,
        on_time: bool,
        external: bool,
        streak: u32,
    ) -> u32;
    fn passport(env: soroban_sdk::Env) -> Result<soroban_sdk::Address, Error>;
    fn reporter(env: soroban_sdk::Env) -> Result<soroban_sdk::Address, Error>;
    fn on_default(env: soroban_sdk::Env, business: soroban_sdk::Address) -> Result<u32, Error>;
    fn accept_admin(env: soroban_sdk::Env) -> Result<(), Error>;
    fn on_repayment(
        env: soroban_sdk::Env,
        business: soroban_sdk::Address,
        on_time: bool,
        external: bool,
    ) -> Result<u32, Error>;
    fn set_reporter(env: soroban_sdk::Env, new_reporter: soroban_sdk::Address)
        -> Result<(), Error>;
    fn __constructor(
        env: soroban_sdk::Env,
        admin: soroban_sdk::Address,
        passport: soroban_sdk::Address,
    );
    fn pending_admin(env: soroban_sdk::Env) -> Option<soroban_sdk::Address>;
    fn propose_admin(env: soroban_sdk::Env, proposed: soroban_sdk::Address) -> Result<(), Error>;
    fn was_loan_reported(env: soroban_sdk::Env, escrow: soroban_sdk::Address, loan_id: u64)
        -> bool;
    fn on_default_for_loan(
        env: soroban_sdk::Env,
        loan_id: u64,
        business: soroban_sdk::Address,
    ) -> Result<u32, Error>;
    fn on_repayment_for_loan(
        env: soroban_sdk::Env,
        loan_id: u64,
        business: soroban_sdk::Address,
        on_time: bool,
        external: bool,
    ) -> Result<u32, Error>;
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
    Passport,
    Reporter,
    AppliedLoan(soroban_sdk::Address, u64),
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
    PassportNotFound = 3,
    NoPendingAdmin = 4,
    LoanAlreadyReported = 5,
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
#[soroban_sdk::contractevent(topics = ["scored"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct Scored {
    #[topic]
    pub business: soroban_sdk::Address,
    pub score_before: u32,
    pub score_after: u32,
}
#[soroban_sdk::contractevent(topics = ["loan_scored"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct LoanScored {
    #[topic]
    pub loan_id: u64,
    pub business: soroban_sdk::Address,
    pub escrow: soroban_sdk::Address,
    pub score_after: u32,
}
#[soroban_sdk::contractevent(topics = ["role_changed"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct RoleChanged {
    #[topic]
    pub role: soroban_sdk::Symbol,
    pub address: soroban_sdk::Address,
}
#[soroban_sdk::contractevent(topics = ["admin_proposed"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct AdminProposed {
    pub current: soroban_sdk::Address,
    pub proposed: soroban_sdk::Address,
}
