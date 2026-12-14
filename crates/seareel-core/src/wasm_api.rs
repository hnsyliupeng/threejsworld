//! wasm-bindgen surface.  Build with the `wasm` feature:
//!
//! ```text
//! cargo build --release --target wasm32-unknown-unknown --features wasm
//! wasm-bindgen --target web --out-dir ../../public/wasm \
//!     target/wasm32-unknown-unknown/release/seareel_core.wasm
//! ```

use wasm_bindgen::prelude::*;

use crate::audio;
use crate::ocean::Ocean;
use crate::rng::SplitMix64;
use crate::spray::{Census, Spray};
use crate::timeline;
use crate::whale::Whale;

#[wasm_bindgen]
pub fn version() -> String {
    crate::VERSION.to_string()
}

#[wasm_bindgen]
pub fn provenance() -> String {
    crate::provenance().to_string()
}

/// The sea: spectrum, hero wave and surface probes.
#[wasm_bindgen]
pub struct SeaOcean {
    inner: Ocean,
}

#[wasm_bindgen]
impl SeaOcean {
    #[wasm_bindgen(constructor)]
    pub fn new(seed: u32) -> SeaOcean {
        SeaOcean {
            inner: Ocean::new(seed as u64),
        }
    }

    pub fn set_wall_amp(&mut self, amp: f64) {
        self.inner.wall_amp = amp;
    }

    pub fn set_wall_lip(&mut self, lip: f64) {
        self.inner.wall_lip = lip;
    }

    pub fn set_calm(&mut self, calm: f64) {
        self.inner.set_calm(calm);
    }

    pub fn height(&self, x: f64, z: f64, t: f64) -> f64 {
        self.inner.height(x, z, t)
    }

    /// [y, nx, ny, nz, crest]
    pub fn sample(&self, x: f64, z: f64, t: f64) -> Vec<f64> {
        let s = self.inner.sample(x, z, t);
        vec![s.y, s.nx, s.ny, s.nz, s.crest]
    }

    pub fn break_factor(&self, x: f64, z: f64, t: f64) -> f64 {
        self.inner.break_factor(x, z, t)
    }

    /// shader packing: 7 * [dirx, dirz, amp, k] then 7 * [steep, phase, omega, len]
    pub fn pack(&self) -> Vec<f64> {
        self.inner.pack()
    }

    pub fn wave_count(&self) -> usize {
        self.inner.waves.len()
    }
}

/// Whitewater: spray, foam, mist and bubbles.
#[wasm_bindgen]
pub struct SeaSpray {
    inner: Spray,
}

#[wasm_bindgen]
impl SeaSpray {
    #[wasm_bindgen(constructor)]
    pub fn new(capacity: usize, seed: u32) -> SeaSpray {
        SeaSpray {
            inner: Spray::new(capacity, seed as u64),
        }
    }

    pub fn emit_crest(&mut self, ocean: &SeaOcean, t: f64, amount: f64) {
        self.inner.emit_crest(&ocean.inner, t, amount);
    }

    pub fn emit_impact(&mut self, x: f64, z: f64, power: f64) {
        self.inner.emit_impact(x, z, power);
    }

    pub fn emit_aeration(&mut self, x: f64, z: f64, radius: f64, power: f64) {
        self.inner.emit_aeration(x, z, radius, power);
    }

    pub fn emit_wake(&mut self, x: f64, y: f64, z: f64, vx: f64, vy: f64, vz: f64, amount: f64) {
        self.inner.emit_wake(x, y, z, vx, vy, vz, amount);
    }

    pub fn step(&mut self, dt: f64, ocean: &SeaOcean, t: f64, wind_x: f64, wind_z: f64) {
        self.inner.step(dt, &ocean.inner, t, wind_x, wind_z);
    }

    /// packed live set: [x, y, z, alpha, size, kind] * n
    pub fn pack(&self) -> Vec<f64> {
        self.inner.pack()
    }

    pub fn alive(&self) -> usize {
        let c: Census = self.inner.census();
        c.total()
    }

    pub fn clear(&mut self) {
        self.inner.clear();
    }

    pub fn capacity(&self) -> usize {
        self.inner.capacity()
    }
}

/// The whale field: profile splines and cross-sections.
#[wasm_bindgen]
pub struct SeaWhale {
    inner: Whale,
}

#[wasm_bindgen]
impl SeaWhale {
    #[wasm_bindgen(constructor)]
    pub fn new() -> SeaWhale {
        SeaWhale {
            inner: Whale::new(),
        }
    }

    /// [radius, aspect_y, aspect_z, arch]
    pub fn profile(&self, s: f64) -> Vec<f64> {
        vec![
            self.inner.radius_at(s),
            self.inner.aspect_y_at(s),
            self.inner.aspect_z_at(s),
            self.inner.arch(s),
        ]
    }

    /// [y, z, vent] on the body ring
    pub fn ring(&self, s: f64, th: f64) -> Vec<f64> {
        let p = self.inner.body_ring(s, th);
        vec![p.y, p.z, p.vent]
    }

    /// [x, y, z]
    pub fn eye_local(&self) -> Vec<f64> {
        self.inner.eye_local().to_vec()
    }

    pub fn snout_local(&self) -> Vec<f64> {
        self.inner.snout_local().to_vec()
    }

    pub fn volume(&self) -> f64 {
        self.inner.volume()
    }
}

impl Default for SeaWhale {
    fn default() -> Self {
        Self::new()
    }
}

#[wasm_bindgen]
pub fn sim_time(t: f64) -> f64 {
    timeline::sim_time(t)
}

#[wasm_bindgen]
pub fn exposure(t: f64) -> f64 {
    timeline::exposure(t)
}

#[wasm_bindgen]
pub fn underwater(t: f64) -> f64 {
    timeline::underwater(t)
}

#[wasm_bindgen]
pub fn clarity(t: f64) -> f64 {
    timeline::clarity(t)
}

#[wasm_bindgen]
pub fn blast(t: f64) -> f64 {
    timeline::blast(t)
}

#[wasm_bindgen]
pub fn wall_amp(t: f64) -> f64 {
    timeline::wall_amp(t)
}

#[wasm_bindgen]
pub fn wall_lip(t: f64) -> f64 {
    timeline::wall_lip(t)
}

#[wasm_bindgen]
pub fn minnaert_hz(radius: f64) -> f64 {
    audio::minnaert_hz(radius)
}

#[wasm_bindgen]
pub fn bubble_sample(radius: f64, sr: f64) -> Vec<f64> {
    audio::bubble_sample(radius, sr)
}

#[wasm_bindgen]
pub fn whitewater_sample(seconds: f64, sr: f64, seed: u32) -> Vec<f64> {
    audio::whitewater_sample(seconds, sr, seed as u64)
}

#[wasm_bindgen]
pub fn whale_call_sample(sr: f64) -> Vec<f64> {
    audio::whale_call_sample(sr)
}

#[wasm_bindgen]
pub fn thump_sample(sr: f64) -> Vec<f64> {
    audio::thump_sample(sr)
}

#[wasm_bindgen]
pub fn breath_sample(sr: f64) -> Vec<f64> {
    audio::breath_sample(sr)
}

/// [left, right] interleaved as two halves of one buffer
#[wasm_bindgen]
pub fn reverb_ir(sr: f64, seconds: f64, seed: u32) -> Vec<f64> {
    let (l, r) = audio::reverb_ir(sr, seconds, seed as u64);
    let mut out = l;
    out.extend_from_slice(&r);
    out
}

#[wasm_bindgen]
pub fn splitmix(seed: u32, n: usize) -> Vec<f64> {
    let mut rng = SplitMix64::new(seed as u64);
    (0..n).map(|_| rng.next_f64()).collect()
}
