//! Procedural humpback — the numerical heart of `whale/whale_gen.cu`.
//!
//! Cubic profile splines for radius and cross-section aspect, a centreline arch,
//! throat pleats as a groove train in the ring parameter, a mouth crease, a
//! rostrum ridge with a blowhole dip, and head tubercles placed by the shared
//! RNG.  The TypeScript core lofts this field into the mesh the browser draws;
//! this module is the same field, callable from WASM and testable on its own.

use crate::rng::SplitMix64;
use crate::timeline::pchip;

pub const BODY_LENGTH: f64 = 16.0;

const RADIUS_XS: [f64; 14] = [0.0, 0.035, 0.08, 0.16, 0.26, 0.38, 0.5, 0.6, 0.7, 0.8, 0.87, 0.93, 0.97, 1.0];
const RADIUS_YS: [f64; 14] = [0.30, 0.38, 0.55, 0.92, 1.28, 1.52, 1.62, 1.58, 1.46, 1.26, 1.06, 0.86, 0.60, 0.13];
const ASPECT_XS: [f64; 8] = [0.0, 0.1, 0.3, 0.55, 0.75, 0.87, 0.95, 1.0];
const ASPECT_Y: [f64; 8] = [0.86, 0.92, 1.0, 1.02, 0.94, 0.80, 0.70, 0.55];
const ASPECT_Z: [f64; 8] = [0.92, 0.96, 1.0, 1.0, 1.02, 1.1, 1.16, 1.05];

#[derive(Clone, Copy, Debug)]
pub struct Tubercle {
    pub s: f64,
    pub th: f64,
    pub amp: f64,
    pub sig: f64,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct RingPoint {
    pub y: f64,
    pub z: f64,
    pub vent: f64,
}

#[derive(Clone, Debug)]
pub struct Whale {
    tubercles: Vec<Tubercle>,
}

fn smoothstep01(e0: f64, e1: f64, x: f64) -> f64 {
    let t = ((x - e0) / (e1 - e0)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

impl Whale {
    pub fn new() -> Self {
        let mut rng = SplitMix64::new(0x7a17e);
        let mut tubercles = Vec::with_capacity(26);
        for _ in 0..26 {
            let s = 0.845 + rng.next_f64() * 0.125;
            let th = (rng.next_f64() - 0.5) * std::f64::consts::PI * 1.05;
            let amp = 0.022 + rng.next_f64() * 0.03;
            let sig = 0.028 + rng.next_f64() * 0.02;
            tubercles.push(Tubercle { s, th, amp, sig });
        }
        Self { tubercles }
    }

    pub fn radius_at(&self, s: f64) -> f64 {
        pchip(&RADIUS_XS, &RADIUS_YS)(s)
    }

    pub fn aspect_y_at(&self, s: f64) -> f64 {
        pchip(&ASPECT_XS, &ASPECT_Y)(s)
    }

    pub fn aspect_z_at(&self, s: f64) -> f64 {
        pchip(&ASPECT_XS, &ASPECT_Z)(s)
    }

    /// centreline arch of the leaping pose
    pub fn arch(&self, s: f64) -> f64 {
        0.62 * (std::f64::consts::PI * s).sin() - 0.10 * s
    }

    pub fn pleat_zone(&self, s: f64) -> f64 {
        smoothstep01(0.24, 0.42, s) * (1.0 - smoothstep01(0.88, 0.97, s))
    }

    pub fn tubercle_bump(&self, s: f64, th: f64) -> f64 {
        let mut b = 0.0;
        for t in &self.tubercles {
            let ds = (s - t.s) / t.sig;
            let dt = (th - t.th) / (t.sig * 2.4);
            let q = ds * ds + dt * dt;
            if q < 9.0 {
                b += t.amp * (-q).exp();
            }
        }
        b
    }

    /// one point of the body cross-section: th = 0 is the dorsal ridge
    pub fn body_ring(&self, s: f64, th: f64) -> RingPoint {
        let r = self.radius_at(s);
        let h = r * self.aspect_y_at(s);
        let w = r * self.aspect_z_at(s);
        let ct = th.cos();
        let st = th.sin();
        let bottom = (-ct).max(0.0);
        let vent = smoothstep01(0.2, -0.65, ct);

        let groove = (th * 23.0).sin() * 0.016 * vent * self.pleat_zone(s);
        let mouth = 0.030
            * (-((st.abs() - 0.86) / 0.075).powi(2)).exp()
            * smoothstep01(0.58, 0.82, s)
            * (1.0 - smoothstep01(0.95, 1.0, s));
        let ridge = 0.10 * h * (-(th / 0.55).powi(2)).exp() * smoothstep01(0.72, 0.92, s);
        let blow = -0.045 * h * (-((s - 0.915) / 0.012).powi(2)).exp() * (-(th / 0.18).powi(2)).exp();

        let mut y = h * ct * (1.0 - 0.09 * bottom * bottom);
        let mut z = w * st * (1.0 + 0.05 * bottom);

        let scale = 1.0 - groove - mouth - 0.02 * bottom * bottom;
        y *= scale;
        z *= scale;

        let bump = self.tubercle_bump(s, th);
        y += (ridge + blow + bump) * (1.0 - vent * 0.7);
        z += st * bump * 0.5;
        y += self.arch(s);

        RingPoint { y, z, vent }
    }

    /// world-ish local position on the body surface (no flippers / flukes)
    pub fn surface_point(&self, s: f64, th: f64) -> [f64; 3] {
        let p = self.body_ring(s, th);
        [-0.5 * BODY_LENGTH + s * BODY_LENGTH, p.y, p.z]
    }

    /// eye on the flank just behind the mouth line
    pub fn eye_local(&self) -> [f64; 3] {
        let s = 0.925;
        let p = self.body_ring(s, std::f64::consts::FRAC_PI_2);
        [-0.5 * BODY_LENGTH + s * BODY_LENGTH, p.y, p.z * 0.915]
    }

    pub fn snout_local(&self) -> [f64; 3] {
        [0.5 * BODY_LENGTH + 0.12, self.arch(1.0) - 0.05, 0.0]
    }

    /// displacement-style volume estimate (m³) by integrating elliptical sections
    pub fn volume(&self) -> f64 {
        let steps = 512;
        let mut v = 0.0;
        for i in 0..steps {
            let s = (i as f64 + 0.5) / steps as f64;
            let r = self.radius_at(s);
            let w = r * self.aspect_z_at(s);
            let h = r * self.aspect_y_at(s);
            v += std::f64::consts::PI * w * h * (BODY_LENGTH / steps as f64);
        }
        v
    }
}

impl Default for Whale {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn proportions_are_humpback_like() {
        let w = Whale::new();
        // a 16 m humpback is ~10 m in girth at the shoulders
        let girth = 2.0 * std::f64::consts::PI * w.radius_at(0.5) * 0.98;
        assert!((7.0..12.0).contains(&girth), "girth {girth}");
        let v = w.volume();
        assert!((30.0..95.0).contains(&v), "volume {v}");
        // the snout is flatter than the trunk
        assert!(w.aspect_y_at(1.0) < w.aspect_y_at(0.5));
    }

    #[test]
    fn ring_is_continuous_around_the_axis() {
        let w = Whale::new();
        let a = w.body_ring(0.5, 0.0);
        let b = w.body_ring(0.5, std::f64::consts::PI * 2.0);
        assert!((a.y - b.y).abs() < 1e-9);
        assert!((a.z - b.z).abs() < 1e-9);
        // dorsal ridge above the ventral pleats
        assert!(a.y > 0.0 && w.body_ring(0.5, std::f64::consts::PI).y < 0.0);
    }

    #[test]
    fn eye_sits_on_the_head_flank() {
        let w = Whale::new();
        let e = w.eye_local();
        assert!(e[0] > 6.0 && e[0] < 8.5, "eye x {}", e[0]);
        assert!(e[2] > 0.6, "eye z {}", e[2]);
    }
}
