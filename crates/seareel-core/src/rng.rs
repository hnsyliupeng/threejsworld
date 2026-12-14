//! SplitMix64 — the one RNG used everywhere, bit-identical to the TypeScript
//! mirror in `src/core/rng.ts` (u64 wrapping arithmetic in both languages).

const GOLDEN: u64 = 0x9e37_79b9_7f4a_7c15;
const MIX_A: u64 = 0xbf58_476d_1ce4_e5b9;
const MIX_B: u64 = 0x94d0_49bb_1331_11eb;
const INV_2_53: f64 = 1.0 / 9_007_199_254_740_992.0;

#[derive(Clone, Debug)]
pub struct SplitMix64 {
    state: u64,
}

impl SplitMix64 {
    pub fn new(seed: u64) -> Self {
        Self { state: seed }
    }

    #[inline]
    pub fn next_u64(&mut self) -> u64 {
        self.state = self.state.wrapping_add(GOLDEN);
        let mut z = self.state;
        z = (z ^ (z >> 30)).wrapping_mul(MIX_A);
        z = (z ^ (z >> 27)).wrapping_mul(MIX_B);
        z ^ (z >> 31)
    }

    /// uniform in [0, 1) with 53 bits of resolution
    #[inline]
    pub fn next_f64(&mut self) -> f64 {
        ((self.next_u64() >> 11) as f64) * INV_2_53
    }

    #[inline]
    pub fn range(&mut self, lo: f64, hi: f64) -> f64 {
        lo + (hi - lo) * self.next_f64()
    }

    #[inline]
    pub fn sym(&mut self, a: f64) -> f64 {
        (self.next_f64() * 2.0 - 1.0) * a
    }

    #[inline]
    pub fn int(&mut self, n: usize) -> usize {
        let v = self.next_f64() * n as f64;
        if v < 0.0 {
            0
        } else {
            (v as usize).min(n.saturating_sub(1))
        }
    }

    /// stateless 2D hash in [0,1) — mirrors `SplitMix64.hash2` in TypeScript
    pub fn hash2(i: i64, j: i64, seed: u64) -> f64 {
        let mut h = seed.wrapping_mul(GOLDEN);
        h = (h ^ (i as u64).wrapping_mul(MIX_A)) & u64::MAX;
        h = (h ^ (j as u64).wrapping_mul(MIX_B)) & u64::MAX;
        h = (h ^ (h >> 30)).wrapping_mul(MIX_A);
        h = (h ^ (h >> 27)).wrapping_mul(MIX_B);
        h ^= h >> 31;
        ((h >> 11) as f64) * INV_2_53
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sequence_is_stable() {
        let mut r = SplitMix64::new(0x5ea);
        let a = r.next_u64();
        let b = r.next_u64();
        assert_ne!(a, b);
        let mut r2 = SplitMix64::new(0x5ea);
        assert_eq!(a, r2.next_u64());
    }

    #[test]
    fn uniforms_are_in_range() {
        let mut r = SplitMix64::new(7);
        for _ in 0..1000 {
            let v = r.next_f64();
            assert!((0.0..1.0).contains(&v));
            let u = r.range(-2.0, 3.0);
            assert!((-2.0..3.0).contains(&u));
        }
    }
}
