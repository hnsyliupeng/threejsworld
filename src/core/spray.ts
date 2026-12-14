/**
 * Secondary particles — the web counterpart of the 20.4M spray / foam / bubble
 * particles in `sim/sim.cu`, driven by the same telemetry idea as
 * `audio/drive.py`: the wave's break factor and the whale's surface crossings
 * decide how much whitewater leaves the water.
 *
 * Storage is four flat typed arrays (structure-of-arrays) so the whole set can
 * be streamed straight into a GPU buffer, and so the Rust core can own the same
 * layout: `crates/seareel-core/src/spray.rs`.
 */

import { SplitMix64 } from './rng'
import type { OceanCore } from './ocean'

export const KIND_SPRAY = 0
export const KIND_FOAM = 1
export const KIND_BUBBLE = 2
export const KIND_MIST = 3

export class SprayCore {
  readonly capacity: number
  private readonly px: Float32Array
  private readonly py: Float32Array
  private readonly pz: Float32Array
  private readonly vx: Float32Array
  private readonly vy: Float32Array
  private readonly vz: Float32Array
  private readonly age: Float32Array
  private readonly ttl: Float32Array
  private readonly kind: Uint8Array
  private readonly size: Float32Array
  private readonly rng: SplitMix64
  private cursor = 0
  /** particles handed to the GPU last step */
  active = 0

  constructor(capacity: number, seed = 0x51a7) {
    this.capacity = capacity
    this.px = new Float32Array(capacity)
    this.py = new Float32Array(capacity)
    this.pz = new Float32Array(capacity)
    this.vx = new Float32Array(capacity)
    this.vy = new Float32Array(capacity)
    this.vz = new Float32Array(capacity)
    this.age = new Float32Array(capacity)
    this.ttl = new Float32Array(capacity)
    this.kind = new Uint8Array(capacity)
    this.size = new Float32Array(capacity)
    this.rng = new SplitMix64(seed)
    for (let i = 0; i < capacity; i++) this.age[i] = 1e9
  }

  private alloc(): number {
    const i = this.cursor
    this.cursor = (this.cursor + 1) % this.capacity
    return i
  }

  spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    kind: number,
    ttl: number,
    size: number,
  ): void {
    const i = this.alloc()
    this.px[i] = x
    this.py[i] = y
    this.pz[i] = z
    this.vx[i] = vx
    this.vy[i] = vy
    this.vz[i] = vz
    this.age[i] = 0
    this.ttl[i] = ttl
    this.kind[i] = kind
    this.size[i] = size
  }

  /** whitewater thrown off the breaking crest line */
  emitCrest(ocean: OceanCore, t: number, amount: number): void {
    const n = Math.round(amount)
    for (let k = 0; k < n; k++) {
      const z = this.rng.range(-ocean.crestZ * 0.8, ocean.crestZ * 0.8)
      const x = ocean.crestX + this.rng.range(-8, 5)
      const y = ocean.height(x, z, t)
      const up = this.rng.range(1.4, 6.2)
      this.spawn(
        x + this.rng.sym(2.5),
        y + this.rng.range(0, 1.6),
        z,
        this.rng.range(-5.5, 1.5),
        up,
        this.rng.sym(2.4),
        this.rng.next() < 0.55 ? KIND_SPRAY : KIND_FOAM,
        this.rng.range(1.1, 3.2),
        this.rng.range(0.05, 0.22),
      )
    }
  }

  /** the lip hitting the sea: a hemispherical blast of droplets lifted by the trapped air */
  emitImpact(x: number, z: number, power: number): void {
    const n = Math.round(2400 * power)
    for (let k = 0; k < n; k++) {
      const a = this.rng.range(0, Math.PI * 2)
      const r = Math.pow(this.rng.next(), 0.55) * 14 * power
      const sp = this.rng.range(2, 13) * power
      this.spawn(
        x + Math.cos(a) * r,
        this.rng.range(-1.2, 1.6),
        z + Math.sin(a) * r * 0.8,
        Math.cos(a) * sp,
        this.rng.range(1.5, 9.5) * power,
        Math.sin(a) * sp,
        this.rng.next() < 0.72 ? KIND_SPRAY : KIND_MIST,
        this.rng.range(1.4, 4.0),
        this.rng.range(0.07, 0.30),
      )
    }
  }

  /** bubbles beaten under the surface by the collapsing lip (the aeration cloud) */
  emitAeration(x: number, z: number, radius: number, power: number): void {
    const n = Math.round(1500 * power)
    for (let k = 0; k < n; k++) {
      const a = this.rng.range(0, Math.PI * 2)
      const r = Math.pow(this.rng.next(), 0.5) * radius
      this.spawn(
        x + Math.cos(a) * r,
        this.rng.range(-9.5, -0.6),
        z + Math.sin(a) * r,
        this.rng.sym(0.35),
        this.rng.range(0.1, 0.7),
        this.rng.sym(0.35),
        KIND_BUBBLE,
        this.rng.range(2.5, 6.0),
        this.rng.range(0.02, 0.075),
      )
    }
  }

  /** water sliding off the whale as it leaves the sea */
  emitWake(x: number, y: number, z: number, vx: number, vy: number, vz: number, amount: number): void {
    const n = Math.round(amount)
    for (let k = 0; k < n; k++) {
      this.spawn(
        x + this.rng.sym(2.4),
        y + this.rng.sym(1.2),
        z + this.rng.sym(2.4),
        vx * 0.25 + this.rng.sym(2.4),
        vy * 0.25 + this.rng.range(-1.5, 2.0),
        vz * 0.25 + this.rng.sym(2.4),
        this.rng.next() < 0.6 ? KIND_SPRAY : KIND_MIST,
        this.rng.range(0.8, 2.4),
        this.rng.range(0.04, 0.18),
      )
    }
  }

  /** one step of the drag + gravity + wind integrator */
  step(dt: number, ocean: OceanCore, t: number, windX = 0.9, windZ = 0.35): void {
    const g = 9.81
    let active = 0
    const n = this.capacity
    for (let i = 0; i < n; i++) {
      if (this.age[i] > this.ttl[i]) continue
      this.age[i] += dt
      if (this.age[i] > this.ttl[i]) continue
      const k = this.kind[i]
      if (k === KIND_BUBBLE) {
        // buoyancy + vortical wobble, then pop at the surface
        this.vy[i] += (0.55 + 0.9 * this.size[i]) * dt * 4.0
        this.vx[i] += Math.sin(t * 2.7 + i) * 0.08 * dt * 60 * 0.02
        this.vz[i] += Math.cos(t * 2.1 + i * 0.7) * 0.08 * dt * 60 * 0.02
        const damp = Math.exp(-2.8 * dt)
        this.vx[i] *= damp
        this.vz[i] *= damp
      } else if (k === KIND_MIST) {
        this.vy[i] += -g * 0.10 * dt
        const damp = Math.exp(-1.9 * dt)
        this.vx[i] = this.vx[i] * damp + windX * dt * 2.4
        this.vy[i] *= damp
        this.vz[i] = this.vz[i] * damp + windZ * dt * 2.4
      } else {
        this.vy[i] += -g * dt
        const damp = Math.exp(-(k === KIND_FOAM ? 5.5 : 1.1) * dt)
        this.vx[i] = this.vx[i] * damp + windX * dt * (k === KIND_FOAM ? 0.6 : 1.0)
        this.vz[i] = this.vz[i] * damp + windZ * dt * (k === KIND_FOAM ? 0.6 : 1.0)
        if (k === KIND_FOAM) this.vy[i] *= damp
      }

      this.px[i] += this.vx[i] * dt
      this.py[i] += this.vy[i] * dt
      this.pz[i] += this.vz[i] * dt

      const surface = ocean.height(this.px[i], this.pz[i], t)
      if (k === KIND_BUBBLE) {
        if (this.py[i] > surface - 0.2) this.age[i] = this.ttl[i] + 1
      } else if (this.py[i] < surface - 1.5) {
        this.age[i] = this.ttl[i] + 1
      }
      active++
    }
    this.active = active
  }

  /** resets every particle (used when the film loops or the user scrubs) */
  clear(): void {
    this.age.fill(1e9)
    this.active = 0
  }

  /** stream the live set into the buffers used by the points shader */
  writeTo(positions: Float32Array, alphas: Float32Array, sizes: Float32Array, colors: Float32Array): number {
    let o = 0
    for (let i = 0; i < this.capacity; i++) {
      if (this.age[i] > this.ttl[i]) continue
      const fade = Math.min(1, (this.ttl[i] - this.age[i]) / (this.ttl[i] * 0.35))
      positions[o * 3] = this.px[i]
      positions[o * 3 + 1] = this.py[i]
      positions[o * 3 + 2] = this.pz[i]
      alphas[o] = fade
      sizes[o] = this.size[i]
      const k = this.kind[i]
      const tint = k === KIND_SPRAY ? 1.0 : k === KIND_FOAM ? 0.88 : k === KIND_MIST ? 0.80 : 0.55
      colors[o * 3] = tint
      colors[o * 3 + 1] = tint * (k === KIND_BUBBLE ? 1.02 : 1.0)
      colors[o * 3 + 2] = tint * (k === KIND_BUBBLE ? 1.1 : 0.97)
      o++
    }
    return o
  }

  /** live particle count by kind — shown in the HUD as "spray / foam / bubbles" */
  census(): { spray: number; foam: number; bubble: number; mist: number } {
    let spray = 0
    let foam = 0
    let bubble = 0
    let mist = 0
    for (let i = 0; i < this.capacity; i++) {
      if (this.age[i] > this.ttl[i]) continue
      if (this.kind[i] === KIND_SPRAY) spray++
      else if (this.kind[i] === KIND_FOAM) foam++
      else if (this.kind[i] === KIND_MIST) mist++
      else bubble++
    }
    return { spray, foam, bubble, mist }
  }
}
