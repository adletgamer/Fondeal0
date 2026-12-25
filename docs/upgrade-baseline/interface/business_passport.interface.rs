#[soroban_sdk::contractargs(name = "Args")]
#[soroban_sdk::contractclient(name = "Client")]
pub trait Contract {
    fn get(env: soroban_sdk::Env, business: soroban_sdk::Address) -> Option<Passport>;
    fn admin(env: soroban_sdk::Env) -> Result<soroban_sdk::Address, Error>;
    fn issue(
        env: soroban_sdk::Env,
        business: soroban_sdk::Address,
        kyb_status: KybStatus,
        initial_score: u32,
        data_hash: soroban_sdk::BytesN<32>,
    ) -> Result<(), Error>;
    fn exists(env: soroban_sdk::Env, business: soroban_sdk::Address) -> bool;
    fn freeze(env: soroban_sdk::Env, business: soroban_sdk::Address) -> Result<(), Error>;
    fn issuer(env: soroban_sdk::Env) -> Result<soroban_sdk::Address, Error>;
    fn revoke(env: soroban_sdk::Env, business: soroban_sdk::Address) -> Result<(), Error>;
    fn set_kyb(
        env: soroban_sdk::Env,
        business: soroban_sdk::Address,
        status: KybStatus,
    ) -> Result<(), Error>;
    fn bump_ttl(env: soroban_sdk::Env, business: soroban_sdk::Address) -> Result<(), Error>;
    fn unfreeze(env: soroban_sdk::Env, business: soroban_sdk::Address) -> Result<(), Error>;
    fn is_active(env: soroban_sdk::Env, business: soroban_sdk::Address) -> bool;
    fn set_issuer(env: soroban_sdk::Env, new_issuer: soroban_sdk::Address) -> Result<(), Error>;
    fn credentials(
        env: soroban_sdk::Env,
        business: soroban_sdk::Address,
    ) -> soroban_sdk::Vec<Credential>;
    fn accept_admin(env: soroban_sdk::Env) -> Result<(), Error>;
    fn __constructor(
        env: soroban_sdk::Env,
        admin: soroban_sdk::Address,
        issuer: soroban_sdk::Address,
    );
    fn pending_admin(env: soroban_sdk::Env) -> Option<soroban_sdk::Address>;
    fn propose_admin(env: soroban_sdk::Env, proposed: soroban_sdk::Address) -> Result<(), Error>;
    fn add_credential(
        env: soroban_sdk::Env,
        business: soroban_sdk::Address,
        kind: soroban_sdk::Symbol,
        data_hash: soroban_sdk::BytesN<32>,
        expires_at: u64,
    ) -> Result<(), Error>;
    fn get_credential(
        env: soroban_sdk::Env,
        business: soroban_sdk::Address,
        kind: soroban_sdk::Symbol,
    ) -> Option<Credential>;
    fn update_metadata(
        env: soroban_sdk::Env,
        business: soroban_sdk::Address,
        metadata_uri: soroban_sdk::String,
    ) -> Result<(), Error>;
    fn apply_reputation(
        env: soroban_sdk::Env,
        business: soroban_sdk::Address,
        score: u32,
        loans_total: u32,
        loans_repaid: u32,
        on_time_streak: u32,
    ) -> Result<(), Error>;
    fn revoke_credential(
        env: soroban_sdk::Env,
        business: soroban_sdk::Address,
        kind: soroban_sdk::Symbol,
    ) -> Result<(), Error>;
    fn reputation_manager(env: soroban_sdk::Env) -> Result<soroban_sdk::Address, Error>;
    fn is_credential_valid(
        env: soroban_sdk::Env,
        business: soroban_sdk::Address,
        kind: soroban_sdk::Symbol,
    ) -> bool;
    fn issue_with_credential(
        env: soroban_sdk::Env,
        business: soroban_sdk::Address,
        initial_score: u32,
        data_hash: soroban_sdk::BytesN<32>,
        credential_hash: soroban_sdk::BytesN<32>,
        credential_expires_at: u64,
    ) -> Result<(), Error>;
    fn set_reputation_manager(
        env: soroban_sdk::Env,
        new_manager: soroban_sdk::Address,
    ) -> Result<(), Error>;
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
#[soroban_sdk::contractevent(topics = ["issued"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct Issued {
    #[topic]
    pub business: soroban_sdk::Address,
    pub passport_id: u64,
    pub score: u32,
}
#[soroban_sdk::contractevent(topics = ["kyb_updated"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct KybUpdated {
    #[topic]
    pub business: soroban_sdk::Address,
    pub status: KybStatus,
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
#[soroban_sdk::contractevent(topics = ["status_changed"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct StatusChanged {
    #[topic]
    pub business: soroban_sdk::Address,
    pub status: PassportStatus,
}
#[soroban_sdk::contractevent(topics = ["credential_added"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct CredentialAdded {
    #[topic]
    pub business: soroban_sdk::Address,
    pub kind: soroban_sdk::Symbol,
}
#[soroban_sdk::contractevent(topics = ["metadata_updated"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct MetadataUpdated {
    #[topic]
    pub business: soroban_sdk::Address,
}
#[soroban_sdk::contractevent(topics = ["credential_revoked"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct CredentialRevoked {
    #[topic]
    pub business: soroban_sdk::Address,
    pub kind: soroban_sdk::Symbol,
}
#[soroban_sdk::contractevent(topics = ["reputation_updated"], data_format = "map")]
#[derive(Debug, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub struct ReputationUpdated {
    #[topic]
    pub business: soroban_sdk::Address,
    pub score: u32,
}
