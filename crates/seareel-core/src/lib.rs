//! # seareel-core
//!
//! The simulation core of the web remake of **Sea Reel** (a 9.80 s single-take
//! ocean film): the wave spectrum, the whitewater particle integrator, the
//! procedural humpback field, the physical-audio DSP and the film clock.
//!
//! Two builds consume this crate:
//!
//! * `cargo test` — the pure-Rust library, checked against golden vectors
//!   generated from the TypeScript mirror that ships in `src/core/`.
//! * `cargo build --target wasm32-unknown-unknown --features wasm` followed by
//!   `wasm-bindgen` — the module the page loads (`public/wasm/seareel_core.js`).
//!   If that module is missing the page falls back to the TypeScript mirror, so
//!   the app runs either way.
//!
//! Everything here is deterministic: the same seed produces the same sea, the
//! same spray and the same sound on every platform.

pub mod audio;
pub mod ocean;
pub mod rng;
pub mod spray;
pub mod timeline;
pub mod whale;

#[cfg(feature = "wasm")]
pub mod wasm_api;

/// Reported in the HUD / console so you can tell which core is live.
pub const VERSION: &str = "1.0.0";

/// Every number the app quotes about "the original film" vs "this build".
pub fn provenance() -> &'static str {
    "sea-reel web core 1.0 — 7 Gerstner bands + 1 hero wave, up to 62k secondary particles, \
     16 m procedural humpback, Minnaert bubble score, 9.80 s film clock"
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn version_is_reported() {
        assert!(VERSION.starts_with("1."));
        assert!(provenance().contains("9.80"));
    }
}
