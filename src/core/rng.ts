/**
 * Deterministic RNG shared by the TypeScript core and the Rust core
 * (`crates/seareel-core/src/rng.rs`).  SplitMix64 is used because it is
 * bit-exact in both languages: u64 wrapping arithmetic is trivial to mirror
 * with BigInt here and with native u64 in Rust.
 */

const MASK64 = (1n << 64n) - 1n
const GOLDEN = 0x9e3779b97f4a7c15n
const MIX_A = 0xbf58476d1ce4e5b9n
const MIX_B = 0x94d049bb133111ebn
const INV_2_53 = 1 / 9007199254740992

export class SplitMix64 {
  private state: bigint

  constructor(seed: number | bigint) {
    this.state = BigInt(seed) & MASK64
  }

  /** next u64 */
  nextU64(): bigint {
    this.state = (this.state + GOLDEN) & MASK64
    let z = this.state
    z = ((z ^ (z >> 30n)) * MIX_A) & MASK64
    z = ((z ^ (z >> 27n)) * MIX_B) & MASK64
    return (z ^ (z >> 31n)) & MASK64
  }

  /** uniform in [0, 1) with 53 bits of resolution */
  next(): number {
    return Number(this.nextU64() >> 11n) * INV_2_53
  }

  /** uniform in [lo, hi) */
  range(lo: number, hi: number): number {
    return lo + (hi - lo) * this.next()
  }

  /** symmetric uniform in [-a, a) */
  sym(a: number): number {
    return (this.next() * 2 - 1) * a
  }

  /** integer in [0, n) */
  int(n: number): number {
    return Math.floor(this.next() * n)
  }

  /** cheap stateless 2D hash in [0,1), mirrored in Rust (`hash2`) */
  static hash2(i: number, j: number, seed: number): number {
    let h = BigInt(Math.trunc(seed)) * GOLDEN
    h = (h ^ BigInt(Math.trunc(i)) * MIX_A) & MASK64
    h = (h ^ BigInt(Math.trunc(j)) * MIX_B) & MASK64
    h = ((h ^ (h >> 30n)) * MIX_A) & MASK64
    h = ((h ^ (h >> 27n)) * MIX_B) & MASK64
    h = (h ^ (h >> 31n)) & MASK64
    return Number(h >> 11n) * INV_2_53
  }
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t)
}

/** smooth 2D value noise in [0,1) */
export function valueNoise2(x: number, y: number, seed = 0): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const fx = smoothstep(x - xi)
  const fy = smoothstep(y - yi)
  const a = SplitMix64.hash2(xi, yi, seed)
  const b = SplitMix64.hash2(xi + 1, yi, seed)
  const c = SplitMix64.hash2(xi, yi + 1, seed)
  const d = SplitMix64.hash2(xi + 1, yi + 1, seed)
  const ab = a + (b - a) * fx
  const cd = c + (d - c) * fx
  return ab + (cd - ab) * fy
}

/** 3-octave fbm in [0,1) */
export function fbm2(x: number, y: number, seed = 0, octaves = 3): number {
  let sum = 0
  let amp = 0.5
  let norm = 0
  let fx = x
  let fy = y
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise2(fx, fy, seed + o * 1013)
    norm += amp
    amp *= 0.5
    fx *= 2.03
    fy *= 2.01
  }
  return sum / norm
}

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v)
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const smoothstep01 = (e0: number, e1: number, x: number): number => {
  const t = clamp((x - e0) / (e1 - e0 || 1e-9), 0, 1)
  return t * t * (3 - 2 * t)
}
export const DEG = Math.PI / 180
