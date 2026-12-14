/**
 * Ocean core — a compact stand-in for `sim/sim.cu` (the 503M-cell APIC/FLIP
 * solver in the original film).  A real 3D pressure solve is not something a
 * browser can do at 60 fps, so the reproduction keeps the *shape of the
 * problem* in the same place: a small directional wave spectrum plus one
 * authored "hero" wave (the wall that stands up between the lens and the sun),
 * integrated here on the CPU and mirrored verbatim in the vertex shader.
 *
 * Every number in this file is also implemented in `crates/seareel-core/src/ocean.rs`
 * and cross-checked by `scripts/gen-golden.mjs` -> `crates/seareel-core/tests`.
 */

import { SplitMix64 } from './rng'

export interface Wave {
  /** horizontal direction (unit vector) */
  dx: number
  dz: number
  /** amplitude, metres */
  amp: number
  /** wavelength, metres */
  len: number
  /** Gerstner choppiness 0..1 */
  steep: number
  /** phase offset, radians */
  phase: number
}

export const GRAVITY = 9.81
export const NUM_WAVES = 7

export interface SurfaceSample {
  y: number
  nx: number
  ny: number
  nz: number
  /** 0 = flat water, 1 = fully broken / whitewater */
  crest: number
}

export class OceanCore {
  readonly waves: Wave[]
  /** amplitude of the standing hero wave at the crest, metres */
  wallAmp = 0.0
  /** 0 = glassy, 1 = lip fully thrown forward */
  wallLip = 0.0
  /** x position of the hero crest line */
  readonly crestX = 0
  /** along-crest half width of the hero wave, metres */
  readonly crestZ = 58
  /** horizontal half width of the hero bump, metres */
  readonly wallWidth = 19

  constructor(seed = 0x5ea) {
    const rng = new SplitMix64(seed)
    const lengths = [64, 41, 26, 16.5, 10.4, 6.6, 4.2]
    const amps = [1.05, 0.92, 0.80, 0.66, 0.52, 0.36, 0.24]
    const spread = [-0.42, 0.18, -0.12, 0.34, -0.28, 0.5, 0.06]
    this.waves = lengths.map((len, i) => {
      const a = spread[i] + rng.sym(0.16)
      return {
        dx: Math.cos(a),
        dz: Math.sin(a),
        amp: amps[i] * rng.range(0.86, 1.14),
        len,
        steep: 0.62 + 0.26 * rng.next(),
        phase: rng.range(0, Math.PI * 2),
      }
    })
  }

  /** deep-water dispersion: omega = sqrt(g k) */
  static omega(len: number): number {
    const k = (Math.PI * 2) / len
    return Math.sqrt(GRAVITY * k)
  }

  /** vertical height of the ambient swell only (no hero wall) */
  swellHeight(x: number, z: number, t: number): number {
    let y = 0
    for (const w of this.waves) {
      const k = (Math.PI * 2) / w.len
      const f = k * (w.dx * x + w.dz * z) - OceanCore.omega(w.len) * t + w.phase
      y += w.amp * Math.sin(f)
    }
    return y
  }

  /**
   * The hero wave: a skewed standing crest along z, with the steep face toward
   * -x (the lens).  `shape` is shared with `wallHeight()` in ocean.glsl.ts.
   */
  wallHeight(x: number, z: number): number {
    if (this.wallAmp <= 0.0001) return 0
    const d = x - this.crestX
    const u = d / this.wallWidth
    const zf = Math.exp(-((z / this.crestZ) * (z / this.crestZ)))
    const w = u < 0 ? 1.75 : 1.0
    const shape = Math.exp(-(u * w) * (u * w)) * (1 - 0.22 * u)
    return this.wallAmp * zf * shape
  }

  /** full vertical surface height (CPU-side probe: spray collisions, camera clearance) */
  height(x: number, z: number, t: number): number {
    return this.swellHeight(x, z, t) + this.wallHeight(x, z)
  }

  /** analytic Gerstner + hero normal */
  sample(x: number, z: number, t: number): SurfaceSample {
    let px = 0
    let py = 0
    let pz = 0
    let crest = 0
    for (const w of this.waves) {
      const k = (Math.PI * 2) / w.len
      const f = k * (w.dx * x + w.dz * z) - OceanCore.omega(w.len) * t + w.phase
      const s = Math.sin(f)
      const c = Math.cos(f)
      const q = w.steep * w.amp
      px += q * w.dx * c
      py += w.amp * s
      pz += q * w.dz * c
      crest += Math.max(0, s) * w.amp * 0.06
    }

    // derivative-free numeric normal over the total height field: robust and
    // exactly consistent with what the vertex shader displaces.
    const e = 0.35
    const hx = (this.height(x + e, z, t) - this.height(x - e, z, t)) / (2 * e)
    const hz = (this.height(x, z + e, t) - this.height(x, z - e, t)) / (2 * e)
    let nx = -hx
    let ny = 1
    let nz = -hz
    const il = 1 / Math.hypot(nx, ny, nz)
    nx *= il
    ny *= il
    nz *= il

    return { y: py + this.wallHeight(x, z), nx, ny, nz, crest: Math.min(1, crest) }
  }

  /** how broken the water is: drives whitewater emission in the spray core */
  breakFactor(x: number, z: number, t: number): number {
    const s = this.sample(x, z, t)
    const slope = Math.hypot(s.nx, 1 - s.ny, s.nz)
    return Math.max(0, Math.min(1, slope * 1.4 - 0.18 + s.crest))
  }
}

/** wave pack uploaded to the shader: [dirx, dirz, amp, k] + [steep, phase, omega, len] */
export function packWaves(waves: Wave[]): { a: Float32Array; b: Float32Array } {
  const a = new Float32Array(waves.length * 4)
  const b = new Float32Array(waves.length * 4)
  waves.forEach((w, i) => {
    const k = (Math.PI * 2) / w.len
    a.set([w.dx, w.dz, w.amp, k], i * 4)
    b.set([w.steep, w.phase, OceanCore.omega(w.len), w.len], i * 4)
  })
  return { a, b }
}
