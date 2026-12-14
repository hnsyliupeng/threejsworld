//! Physical audio — the Rust side of `audio/score.py`.
//!
//! Minnaert bubble resonators, whitewater from a Poisson train of them, a
//! formant-filtered humpback call, a pressure thump for the lip and a convolver
//! impulse response.  All of it is raw samples; the web app plays them through
//! WebAudio, and the same functions exist in `src/core/audio.ts`.

use crate::rng::SplitMix64;

pub const DEFAULT_SR: f64 = 48000.0;

/// Minnaert resonance of a bubble of radius r (metres): f ≈ 3.26 / r Hz
pub fn minnaert_hz(radius: f64) -> f64 {
    3.26 / radius.max(1e-4)
}

/// one damped bubble resonator
pub fn bubble_sample(radius: f64, sr: f64) -> Vec<f64> {
    let f = minnaert_hz(radius).min(sr * 0.45);
    let ring = 0.0035 + radius * 0.09;
    let len = ((sr * (0.16f64).min(ring * 6.0)).floor() as usize).max(64);
    let decay = 1.0 / (ring * sr);
    let mut out = vec![0.0; len];
    for (i, v) in out.iter_mut().enumerate() {
        let t = i as f64 / sr;
        let env = (-t * decay).exp() * (t * 9000.0).min(1.0);
        *v = (2.0 * std::f64::consts::PI * f * t * (1.0 - 0.06 * t)).sin() * env;
    }
    out
}

/// a Poisson train of bubbles of mixed radii — the sound of whitewater
pub fn whitewater_sample(seconds: f64, sr: f64, seed: u64) -> Vec<f64> {
    let n = (seconds * sr).floor() as usize;
    let mut out = vec![0.0; n];
    let mut rng = SplitMix64::new(seed);
    let density = 900.0;
    let mut cursor = 0usize;

    while cursor < n {
        let r = 0.0009 + rng.next_f64().powf(2.4) * 0.014;
        let amp = 0.10 + rng.next_f64() * 0.22;
        let bub = bubble_sample(r, sr);
        let freq = minnaert_hz(r);
        for (i, b) in bub.iter().enumerate() {
            let idx = cursor + i;
            if idx >= n {
                break;
            }
            out[idx] += b * amp * (1.0 + 0.2 * (freq * 0.01 * i as f64).sin());
        }
        let gap = (-(1.0 - rng.next_f64() * 0.999).ln() / density * sr).floor();
        cursor += (gap as usize).max(1);
    }

    // soften with a one-pole low-pass
    let a = (-2.0 * std::f64::consts::PI * 5200.0 / sr).exp();
    let mut z = 0.0;
    for v in out.iter_mut() {
        z = *v * (1.0 - a) + z * a;
        *v = z;
    }
    let peak = out.iter().fold(1e-9f64, |m, v| m.max(v.abs()));
    for v in out.iter_mut() {
        *v *= 0.55 / peak;
    }
    out
}

/// formant-filtered humpback moan (~3.2 s)
pub fn whale_call_sample(sr: f64) -> Vec<f64> {
    let seconds = 3.2;
    let n = (seconds * sr).floor() as usize;
    let mut out = vec![0.0; n];
    let mut phase = 0.0f64;
    let mut b1 = 0.0f64;
    let mut y1 = 0.0f64;
    let mut y2 = 0.0f64;
    let mut a1 = 0.0f64;
    let mut a2 = 0.0f64;

    for (i, v) in out.iter_mut().enumerate() {
        let t = i as f64 / sr;
        let u = t / seconds;
        let f0 = 128.0 - 54.0 * u + 5.5 * (2.0 * std::f64::consts::PI * 0.9 * t).sin()
            - 9.0 * (-((u - 0.62) / 0.1).powi(2)).exp();
        phase += 2.0 * std::f64::consts::PI * f0 / sr;
        if phase > std::f64::consts::PI * 2.0 {
            phase -= std::f64::consts::PI * 2.0;
        }
        let saw = 2.0 * (phase / (std::f64::consts::PI * 2.0)) - 1.0;
        b1 = saw * 0.25 + b1 * 0.75;

        let f1 = 320.0 + 60.0 * (2.0 * std::f64::consts::PI * 0.23 * t).sin();
        let f2 = 820.0 - 120.0 * u + 40.0 * (2.0 * std::f64::consts::PI * 0.31 * t).sin();
        let (r1, r2) = (0.986, 0.972);
        let w1 = 2.0 * std::f64::consts::PI * f1 / sr;
        let w2 = 2.0 * std::f64::consts::PI * f2 / sr;
        let c1 = 2.0 * r1 * w1.cos();
        let c2 = 2.0 * r2 * w2.cos();
        let s1 = -r1 * r1;
        let s2 = -r2 * r2;

        let y1n = b1 + c1 * y1 + s1 * a1;
        a1 = y1;
        y1 = y1n;
        let y2n = y1 * 0.55 + c2 * y2 + s2 * a2;
        a2 = y2;
        y2 = y2n;

        let env = (std::f64::consts::PI * (u * 1.12).min(1.0)).sin().powf(1.6);
        let tail = 1.0 - ((u - 0.86) / 0.14).clamp(0.0, 1.0);
        *v = (y1 * 0.55 + y2 * 0.45) * env * tail;
    }

    let peak = out.iter().fold(1e-9f64, |m, v| m.max(v.abs()));
    for v in out.iter_mut() {
        *v *= 0.62 / peak;
    }
    out
}

/// exponentially decaying stereo noise — convolution reverb tail
pub fn reverb_ir(sr: f64, seconds: f64, seed: u64) -> (Vec<f64>, Vec<f64>) {
    let n = (seconds * sr).floor() as usize;
    let mut l = vec![0.0; n];
    let mut r = vec![0.0; n];
    let mut rng = SplitMix64::new(seed);
    let decay = 5.2 / seconds;
    for i in 0..n {
        let t = i as f64 / sr;
        let env = (-t * decay).exp() * (1.0 - t / seconds);
        let nl = (rng.next_f64() * 2.0 - 1.0) * env;
        let nr = (rng.next_f64() * 2.0 - 1.0) * env;
        l[i] = if i > 0 { l[i - 1] * 0.55 } else { 0.0 } + nl * 0.45;
        r[i] = if i > 0 { r[i - 1] * 0.55 } else { 0.0 } + nr * 0.45;
    }
    (l, r)
}

/// short pressure thump for the lip slamming shut
pub fn thump_sample(sr: f64) -> Vec<f64> {
    let n = (sr * 0.9).floor() as usize;
    let mut out = vec![0.0; n];
    let mut rng = SplitMix64::new(0x71);
    let mut lp = 0.0;
    for (i, v) in out.iter_mut().enumerate() {
        let t = i as f64 / sr;
        let env = (-t * 5.5).exp();
        let body = (2.0 * std::f64::consts::PI * 42.0 * t * (1.0 - 0.2 * t)).sin() * env;
        lp = lp * 0.985 + (rng.next_f64() * 2.0 - 1.0) * 0.015;
        *v = body * 0.9 + lp * 4.0 * (-t * 9.0).exp();
    }
    out
}

/// blowhole exhale: band-passed noise with a wet start
pub fn breath_sample(sr: f64) -> Vec<f64> {
    let n = (sr * 1.4).floor() as usize;
    let mut out = vec![0.0; n];
    let mut rng = SplitMix64::new(0x33a);
    let mut lp = 0.0;
    let mut bp = 0.0;
    for (i, v) in out.iter_mut().enumerate() {
        let t = i as f64 / sr;
        let env = (t * 12.0).min(1.0) * (-t * 1.9).exp();
        let nz = rng.next_f64() * 2.0 - 1.0;
        lp = lp * 0.94 + nz * 0.06;
        bp = bp * 0.55 + (nz - lp) * 0.45;
        *v = bp * env * 0.8;
    }
    out
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum EventKind {
    Impact,
    Breath,
    Call,
    Heartbeat,
    Bubble,
}

/// the score's event list, on the film clock
pub const SCORE: &[(f64, EventKind, f64)] = &[
    (0.0, EventKind::Bubble, 0.32),
    (1.35, EventKind::Bubble, 0.2),
    (2.42, EventKind::Breath, 0.55),
    (2.58, EventKind::Bubble, 0.26),
    (3.9, EventKind::Bubble, 0.22),
    (4.52, EventKind::Bubble, 0.4),
    (5.72, EventKind::Bubble, 0.3),
    (6.42, EventKind::Bubble, 0.36),
    (7.46, EventKind::Impact, 1.0),
    (7.62, EventKind::Bubble, 0.5),
    (8.45, EventKind::Call, 0.62),
    (8.62, EventKind::Heartbeat, 0.5),
    (9.12, EventKind::Heartbeat, 0.36),
    (9.36, EventKind::Bubble, 0.25),
];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn minnaert_matches_the_textbook() {
        // a 1 cm bubble rings at ~326 Hz
        assert!((minnaert_hz(0.01) - 326.0).abs() < 1.0);
        // half the radius, double the pitch
        assert!((minnaert_hz(0.005) / minnaert_hz(0.01) - 2.0).abs() < 1e-9);
    }

    #[test]
    fn buffers_are_well_formed() {
        let sr = 22050.0;
        let b = bubble_sample(0.01, sr);
        assert!(b.len() >= 64 && b.iter().all(|v| v.is_finite()));
        let w = whitewater_sample(0.2, sr, 0x9e1);
        assert_eq!(w.len(), (0.2 * sr) as usize);
        assert!(w.iter().fold(0.0f64, |m, v| m.max(v.abs())) <= 0.56);
        let c = whale_call_sample(sr);
        assert_eq!(c.len(), (3.2 * sr) as usize);
        let (l, r) = reverb_ir(sr, 1.0, 3);
        assert_eq!(l.len(), r.len());
        assert!(thump_sample(sr).len() > 1000);
        assert!(breath_sample(sr).len() > 1000);
    }

    #[test]
    fn score_hinges_on_the_lip() {
        assert_eq!(SCORE.len(), 14);
        assert!(SCORE.iter().any(|(t, k, _)| (*t - 7.46).abs() < 1e-9 && *k == EventKind::Impact));
    }
}
