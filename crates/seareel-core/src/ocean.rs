//! Ocean core — the browser-scale counterpart of `sim/sim.cu`.
//!
//! A real 3D pressure solve is out of reach for a 60 fps browser frame, so the
//! reproduction keeps seven directional Gerstner bands plus one authored hero
//! wave (the wall that stands between the lens and the sun).  The surface is
//! evaluated analytically and identically in the vertex shader.

use crate::rng::SplitMix64;

pub const GRAVITY: f64 = 9.81;
pub const NUM_WAVES: usize = 7;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Wave {
    pub dx: f64,
    pub dz: f64,
    pub amp: f64,
    pub len: f64,
    pub steep: f64,
    pub phase: f64,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct SurfaceSample {
    pub y: f64,
    pub nx: f64,
    pub ny: f64,
    pub nz: f64,
    pub crest: f64,
}

#[derive(Clone, Debug)]
pub struct Ocean {
    pub waves: Vec<Wave>,
    pub wall_amp: f64,
    pub wall_lip: f64,
    pub crest_x: f64,
    pub crest_z: f64,
    pub wall_width: f64,
    /// ambient amplitude scale (the sea settles after the wave lands)
    pub calm: f64,
    base_amps: Vec<f64>,
}

impl Ocean {
    pub fn new(seed: u64) -> Self {
        let mut rng = SplitMix64::new(seed);
        let lengths = [64.0, 41.0, 26.0, 16.5, 10.4, 6.6, 4.2];
        let amps = [1.05, 0.92, 0.80, 0.66, 0.52, 0.36, 0.24];
        let spread = [-0.42, 0.18, -0.12, 0.34, -0.28, 0.5, 0.06];

        let mut waves = Vec::with_capacity(NUM_WAVES);
        for i in 0..NUM_WAVES {
            // the call order matches src/core/ocean.ts exactly
            let a = spread[i] + rng.sym(0.16);
            let dx = a.cos();
            let dz = a.sin();
            let amp = amps[i] * rng.range(0.86, 1.14);
            let len = lengths[i];
            let steep = 0.62 + 0.26 * rng.next_f64();
            let phase = rng.range(0.0, std::f64::consts::PI * 2.0);
            waves.push(Wave {
                dx,
                dz,
                amp,
                len,
                steep,
                phase,
            });
        }

        let base_amps = waves.iter().map(|w| w.amp).collect();
        Self {
            waves,
            wall_amp: 0.0,
            wall_lip: 0.0,
            crest_x: 0.0,
            crest_z: 58.0,
            wall_width: 19.0,
            calm: 1.0,
            base_amps,
        }
    }

    /// the sea settles after the wave lands — scale the ambient bands
    pub fn set_calm(&mut self, calm: f64) {
        self.calm = calm;
        for (w, base) in self.waves.iter_mut().zip(self.base_amps.iter()) {
            w.amp = base * calm;
        }
    }

    /// deep-water dispersion: omega = sqrt(g k)
    pub fn omega(len: f64) -> f64 {
        let k = std::f64::consts::PI * 2.0 / len;
        (GRAVITY * k).sqrt()
    }

    /// ambient swell only
    pub fn swell_height(&self, x: f64, z: f64, t: f64) -> f64 {
        let mut y = 0.0;
        for w in &self.waves {
            let k = std::f64::consts::PI * 2.0 / w.len;
            let f = k * (w.dx * x + w.dz * z) - Self::omega(w.len) * t + w.phase;
            y += w.amp * f.sin();
        }
        y
    }

    /// the authored standing crest (skewed toward the lens)
    pub fn wall_height(&self, x: f64, z: f64) -> f64 {
        if self.wall_amp <= 0.0001 {
            return 0.0;
        }
        let d = x - self.crest_x;
        let u = d / self.wall_width;
        let zn = z / self.crest_z;
        let zf = (-(zn * zn)).exp();
        // steep front face, long back — identical to the vertex shader
        let w = if u < 0.0 { 1.75 } else { 1.0 };
        let a = u * w;
        let shape = (-(a * a)).exp() * (1.0 - 0.22 * u);
        self.wall_amp * zf * shape
    }

    pub fn height(&self, x: f64, z: f64, t: f64) -> f64 {
        self.swell_height(x, z, t) + self.wall_height(x, z)
    }

    /// analytic normal, numeric over the total height field (as in the shader)
    pub fn sample(&self, x: f64, z: f64, t: f64) -> SurfaceSample {
        let mut py = 0.0;
        let mut crest = 0.0;
        for w in &self.waves {
            let k = std::f64::consts::PI * 2.0 / w.len;
            let f = k * (w.dx * x + w.dz * z) - Self::omega(w.len) * t + w.phase;
            let s = f.sin();
            py += w.amp * s;
            crest += s.max(0.0) * w.amp * 0.06;
        }

        let e = 0.35;
        let hx = (self.height(x + e, z, t) - self.height(x - e, z, t)) / (2.0 * e);
        let hz = (self.height(x, z + e, t) - self.height(x, z - e, t)) / (2.0 * e);
        let mut nx = -hx;
        let mut ny = 1.0;
        let mut nz = -hz;
        let il = 1.0 / (nx * nx + ny * ny + nz * nz).sqrt();
        nx *= il;
        ny *= il;
        nz *= il;

        SurfaceSample {
            y: py + self.wall_height(x, z),
            nx,
            ny,
            nz,
            crest: crest.min(1.0),
        }
    }

    /// how broken the water is — drives whitewater emission
    pub fn break_factor(&self, x: f64, z: f64, t: f64) -> f64 {
        let s = self.sample(x, z, t);
        let slope = (s.nx * s.nx + (1.0 - s.ny) * (1.0 - s.ny) + s.nz * s.nz).sqrt();
        (slope * 1.4 - 0.18 + s.crest).clamp(0.0, 1.0)
    }

    /// wave pack for the vertex shader: [dirx, dirz, amp, k] + [steep, phase, omega, len]
    pub fn pack(&self) -> Vec<f64> {
        let mut out = Vec::with_capacity(NUM_WAVES * 8);
        for w in &self.waves {
            let k = std::f64::consts::PI * 2.0 / w.len;
            out.push(w.dx);
            out.push(w.dz);
            out.push(w.amp);
            out.push(k);
        }
        for w in &self.waves {
            out.push(w.steep);
            out.push(w.phase);
            out.push(Self::omega(w.len));
            out.push(w.len);
        }
        out
    }
}

impl Default for Ocean {
    fn default() -> Self {
        Self::new(0x5ea)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn spectrum_shape() {
        let o = Ocean::new(0x5ea);
        assert_eq!(o.waves.len(), NUM_WAVES);
        for w in &o.waves {
            assert!((w.dx * w.dx + w.dz * w.dz - 1.0).abs() < 1e-12);
            assert!(w.amp > 0.0 && w.amp < 1.0);
            assert!(w.len > 1.0);
        }
    }

    #[test]
    fn dispersion_is_physical() {
        // a 64 m swell travels at ~10 m/s
        let c = Ocean::omega(64.0) * 64.0 / (std::f64::consts::PI * 2.0);
        assert!((c - 10.0).abs() < 0.1, "phase speed {c}");
    }

    #[test]
    fn hero_wall_dominates_at_the_crest() {
        let mut o = Ocean::new(0x5ea);
        o.wall_amp = 5.0;
        let crest = o.height(0.0, 0.0, 3.0) - o.swell_height(0.0, 0.0, 3.0);
        assert!(crest > 4.5, "crest {crest}");
        assert!(o.height(40.0, 0.0, 3.0) - o.swell_height(40.0, 0.0, 3.0) < 0.01);
    }

    #[test]
    fn normals_are_unit() {
        let o = Ocean::new(3);
        for i in 0..50 {
            let x = i as f64 * 1.7 - 40.0;
            let s = o.sample(x, 3.0, 1.0);
            let l = (s.nx * s.nx + s.ny * s.ny + s.nz * s.nz).sqrt();
            assert!((l - 1.0).abs() < 1e-9);
        }
    }
}
