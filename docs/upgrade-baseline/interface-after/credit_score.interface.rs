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
#[soroban_sdk::contracterror]
#[derive(Debug, Copy, Clone, Eq, PartialEq, Ord, PartialOrd)]
pub enum Error {
    NotInitialized = 1,
    AlreadyInitialized = 2,
    PassportNotFound = 3,
    NoPendingAdmin = 4,
    LoanAlreadyReported = 5,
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
