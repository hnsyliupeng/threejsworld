//! Secondary particles — spray, foam, mist and bubbles.
//!
//! Structure-of-arrays, ring-buffer allocation, drag + gravity + wind, and the
//! same emission call order as `src/core/spray.ts` so the two implementations
//! stay numerically identical.

use crate::ocean::Ocean;
use crate::rng::SplitMix64;

pub const KIND_SPRAY: u8 = 0;
pub const KIND_FOAM: u8 = 1;
pub const KIND_BUBBLE: u8 = 2;
pub const KIND_MIST: u8 = 3;

const G: f64 = 9.81;

#[derive(Clone, Debug, Default)]
pub struct Census {
    pub spray: usize,
    pub foam: usize,
    pub bubble: usize,
    pub mist: usize,
}

impl Census {
    pub fn total(&self) -> usize {
        self.spray + self.foam + self.bubble + self.mist
    }
}

#[derive(Clone, Debug)]
pub struct Spray {
    capacity: usize,
    px: Vec<f64>,
    py: Vec<f64>,
    pz: Vec<f64>,
    vx: Vec<f64>,
    vy: Vec<f64>,
    vz: Vec<f64>,
    age: Vec<f64>,
    ttl: Vec<f64>,
    kind: Vec<u8>,
    size: Vec<f64>,
    rng: SplitMix64,
    cursor: usize,
}

impl Spray {
    pub fn new(capacity: usize, seed: u64) -> Self {
        Self {
            capacity,
            px: vec![0.0; capacity],
            py: vec![0.0; capacity],
            pz: vec![0.0; capacity],
            vx: vec![0.0; capacity],
            vy: vec![0.0; capacity],
            vz: vec![0.0; capacity],
            age: vec![1e9; capacity],
            ttl: vec![0.0; capacity],
            kind: vec![0; capacity],
            size: vec![0.0; capacity],
            rng: SplitMix64::new(seed),
            cursor: 0,
        }
    }

    #[inline]
    fn alloc(&mut self) -> usize {
        let i = self.cursor;
        self.cursor = (self.cursor + 1) % self.capacity;
        i
    }

    #[allow(clippy::too_many_arguments)]
    pub fn spawn(
        &mut self,
        x: f64,
        y: f64,
        z: f64,
        vx: f64,
        vy: f64,
        vz: f64,
        kind: u8,
        ttl: f64,
        size: f64,
    ) {
        let i = self.alloc();
        self.px[i] = x;
        self.py[i] = y;
        self.pz[i] = z;
        self.vx[i] = vx;
        self.vy[i] = vy;
        self.vz[i] = vz;
        self.age[i] = 0.0;
        self.ttl[i] = ttl;
        self.kind[i] = kind;
        self.size[i] = size;
    }

    /// whitewater thrown off the breaking crest line
    pub fn emit_crest(&mut self, ocean: &Ocean, t: f64, amount: f64) {
        let n = amount.round().max(0.0) as usize;
        for _ in 0..n {
            let z = self.rng.range(-ocean.crest_z * 0.8, ocean.crest_z * 0.8);
            let x = ocean.crest_x + self.rng.range(-8.0, 5.0);
            let y = ocean.height(x, z, t);
            let up = self.rng.range(1.4, 6.2);
            let spx = x + self.rng.sym(2.5);
            let spy = y + self.rng.range(0.0, 1.6);
            let vx = self.rng.range(-5.5, 1.5);
            let vz = self.rng.sym(2.4);
            let kind = if self.rng.next_f64() < 0.55 {
                KIND_SPRAY
            } else {
                KIND_FOAM
            };
            let ttl = self.rng.range(1.1, 3.2);
            let size = self.rng.range(0.055, 0.22);
            self.spawn(spx, spy, z, vx, up, vz, kind, ttl, size);
        }
    }

    /// the lip hitting the sea
    pub fn emit_impact(&mut self, x: f64, z: f64, power: f64) {
        let n = (2400.0 * power).round().max(0.0) as usize;
        for _ in 0..n {
            let a = self.rng.range(0.0, std::f64::consts::PI * 2.0);
            let r = self.rng.next_f64().powf(0.55) * 14.0 * power;
            let sp = self.rng.range(2.0, 13.0) * power;
            let py = self.rng.range(-1.2, 1.6);
            let vy = self.rng.range(1.5, 9.5) * power;
            let kind = if self.rng.next_f64() < 0.72 {
                KIND_SPRAY
            } else {
                KIND_MIST
            };
            let ttl = self.rng.range(1.4, 4.0);
            let size = self.rng.range(0.08, 0.34);
            self.spawn(x + a.cos() * r, py, z + a.sin() * r * 0.8, a.cos() * sp, vy, a.sin() * sp, kind, ttl, size);
        }
    }

    /// bubbles beaten under the surface by the collapsing lip
    pub fn emit_aeration(&mut self, x: f64, z: f64, radius: f64, power: f64) {
        let n = (1500.0 * power).round().max(0.0) as usize;
        for _ in 0..n {
            let a = self.rng.range(0.0, std::f64::consts::PI * 2.0);
            let r = self.rng.next_f64().powf(0.5) * radius;
            let py = self.rng.range(-9.5, -0.6);
            let vx = self.rng.sym(0.35);
            let vy = self.rng.range(0.1, 0.7);
            let vz = self.rng.sym(0.35);
            let ttl = self.rng.range(2.5, 6.0);
            let size = self.rng.range(0.02, 0.075);
            self.spawn(x + a.cos() * r, py, z + a.sin() * r, vx, vy, vz, KIND_BUBBLE, ttl, size);
        }
    }

    /// water sliding off the whale
    #[allow(clippy::too_many_arguments)]
    pub fn emit_wake(&mut self, x: f64, y: f64, z: f64, vx: f64, vy: f64, vz: f64, amount: f64) {
        let n = amount.round().max(0.0) as usize;
        for _ in 0..n {
            let px = x + self.rng.sym(2.4);
            let py = y + self.rng.sym(1.2);
            let pz = z + self.rng.sym(2.4);
            let nvx = vx * 0.25 + self.rng.sym(2.4);
            let nvy = vy * 0.25 + self.rng.range(-1.5, 2.0);
            let nvz = vz * 0.25 + self.rng.sym(2.4);
            let kind = if self.rng.next_f64() < 0.6 {
                KIND_SPRAY
            } else {
                KIND_MIST
            };
            let ttl = self.rng.range(0.8, 2.4);
            let size = self.rng.range(0.05, 0.2);
            self.spawn(px, py, pz, nvx, nvy, nvz, kind, ttl, size);
        }
    }

    /// drag + gravity + wind, then the surface test
    pub fn step(&mut self, dt: f64, ocean: &Ocean, t: f64, wind_x: f64, wind_z: f64) {
        for i in 0..self.capacity {
            if self.age[i] > self.ttl[i] {
                continue;
            }
            self.age[i] += dt;
            if self.age[i] > self.ttl[i] {
                continue;
            }
            let k = self.kind[i];
            if k == KIND_BUBBLE {
                self.vy[i] += (0.55 + 0.9 * self.size[i]) * dt * 4.0;
                self.vx[i] += (t * 2.7 + i as f64).sin() * 0.08 * dt * 60.0 * 0.02;
                self.vz[i] += (t * 2.1 + i as f64 * 0.7).cos() * 0.08 * dt * 60.0 * 0.02;
                let damp = (-2.8 * dt).exp();
                self.vx[i] *= damp;
                self.vz[i] *= damp;
            } else if k == KIND_MIST {
                self.vy[i] += -G * 0.10 * dt;
                let damp = (-1.9 * dt).exp();
                self.vx[i] = self.vx[i] * damp + wind_x * dt * 2.4;
                self.vy[i] *= damp;
                self.vz[i] = self.vz[i] * damp + wind_z * dt * 2.4;
            } else {
                self.vy[i] += -G * dt;
                let kd = if k == KIND_FOAM { 5.5 } else { 1.1 };
                let damp = (-kd * dt).exp();
                let w = if k == KIND_FOAM { 0.6 } else { 1.0 };
                self.vx[i] = self.vx[i] * damp + wind_x * dt * w;
                self.vz[i] = self.vz[i] * damp + wind_z * dt * w;
                if k == KIND_FOAM {
                    self.vy[i] *= damp;
                }
            }

            self.px[i] += self.vx[i] * dt;
            self.py[i] += self.vy[i] * dt;
            self.pz[i] += self.vz[i] * dt;

            let surface = ocean.height(self.px[i], self.pz[i], t);
            if k == KIND_BUBBLE {
                if self.py[i] > surface - 0.2 {
                    self.age[i] = self.ttl[i] + 1.0;
                }
            } else if self.py[i] < surface - 1.5 {
                self.age[i] = self.ttl[i] + 1.0;
            }
        }
    }

    pub fn clear(&mut self) {
        for a in self.age.iter_mut() {
            *a = 1e9;
        }
    }

    /// packed live set: x, y, z, alpha, size, kind
    pub fn pack(&self) -> Vec<f64> {
        let mut out = Vec::with_capacity(self.capacity * 6);
        for i in 0..self.capacity {
            if self.age[i] > self.ttl[i] {
                continue;
            }
            let fade = (1.0f64).min((self.ttl[i] - self.age[i]) / (self.ttl[i] * 0.35));
            out.push(self.px[i]);
            out.push(self.py[i]);
            out.push(self.pz[i]);
            out.push(fade);
            out.push(self.size[i]);
            out.push(self.kind[i] as f64);
        }
        out
    }

    pub fn census(&self) -> Census {
        let mut c = Census::default();
        for i in 0..self.capacity {
            if self.age[i] > self.ttl[i] {
                continue;
            }
            match self.kind[i] {
                KIND_SPRAY => c.spray += 1,
                KIND_FOAM => c.foam += 1,
                KIND_BUBBLE => c.bubble += 1,
                _ => c.mist += 1,
            }
        }
        c
    }

    pub fn capacity(&self) -> usize {
        self.capacity
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn particles_take_off_and_die() {
        let ocean = Ocean::new(0x5ea);
        let mut spray = Spray::new(2000, 0x51a7);
        spray.emit_crest(&ocean, 3.0, 500.0);
        let c0 = spray.census();
        assert_eq!(c0.total(), 500);
        for k in 0..120 {
            spray.step(1.0 / 60.0, &ocean, 3.0 + k as f64 / 60.0, 0.9, 0.35);
        }
        let packed = spray.pack();
        assert!(packed.len() > 0 && packed.len() % 6 == 0);
        assert!(packed.iter().all(|v| v.is_finite()));
        // the ring buffer never exceeds capacity
        assert!(spray.census().total() <= spray.capacity());
    }

    #[test]
    fn impact_is_denser_than_crest() {
        let mut spray = Spray::new(20000, 1);
        spray.emit_impact(0.0, 0.0, 1.0);
        assert!(spray.census().total() > 2000);
    }
}
