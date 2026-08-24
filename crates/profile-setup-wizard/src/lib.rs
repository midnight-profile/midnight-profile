mod wizard;

pub use wizard::{Phrase, Wizard};

#[derive(Clone, Debug, serde::Deserialize, serde::Serialize)]
pub struct Pair {
    pub idle: String,
    pub done: String,
}

#[derive(Clone, Debug, serde::Deserialize, serde::Serialize)]
pub struct Labels {
    pub brand: String,
    pub heading: String,
    pub connect: Pair,
    pub deploy: Pair,
    pub address: String,
    pub copy: Pair,
}

#[cfg(feature = "csr")]
mod ui;
#[cfg(feature = "csr")]
mod bridge;
#[cfg(feature = "csr")]
mod start;
