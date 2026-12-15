/**
 * OceanField — a GPU-resident height-field sea, computed in WebGPU and handed to
 * the WebGL renderer as a small float texture.
 *
 * Why a read-back: the film is rendered with three.js's WebGL renderer, and a
 * WebGPU texture cannot be bound by a WebGL2 context. The grid is small
 * (256 × 256, 512 KB) and the read-back is throttled, so the cost is a staging
 * copy ~20 times a second rather than a per-frame stall. Everything else — the
 * wave equation, the shoaling, the foam field — runs on the GPU.
 *
 * On a machine without WebGPU the constructor throws and the stage keeps the
 * analytic ocean it has always had, so the scene never depends on this path.
 */

import * as THREE from 'three'
import { SplitMix64 } from '../core/rng'
import { STEP_WGSL } from './oceanField.wgsl'

/** A sloped beach bottom: the same solver, with depth instead of a wall. */
export interface ShoreParams {
  /** world z of the waterline */
  shoreZ: number
  /** metres of depth gained per metre offshore */
  slope: number
  /** offshore swell height, metres */
  swellAmp: number
  /** swell period, seconds */
  swellPeriod: number
  /** world z of the piston band that drives the swell */
  swellZ: number
  /** half-width of that band, metres */
  swellBand: number
  /** breaking limit: a wave may not exceed this fraction of the local depth */
  breakGamma: number
  /** shoreward drift applied to foam, m/s */
  drift: number
}

export interface OceanParams {
  /** target crest height for the wave-maker band, metres */
  target: number
  crestX: number
  crestZ: number
  /** world position of the whale, for its displacement impulse */
  whaleX: number
  whaleZ: number
  /** upward velocity of the whale where it crosses the surface, m/s */
  whaleImpulse: number
  time: number
  /** present = run the beach solver instead of the deep-water wall */
  shore?: ShoreParams | null
}

export interface OceanStats {
  backend: 'webgpu'
  grid: number
  size: number
  substeps: number
  updates: number
  /** 0…1, mean foam over the grid */
  foam: number
  /** max |height| seen in the last read-back, metres */
  crest: number
}

const GRID = 384
const SIZE = 200 // metres covered by the grid (≈0.52 m cells)
const FLOATS = 40 // uniform struct size in f32 (padded to 160 bytes)

export class OceanField {
  readonly texture: THREE.DataTexture
  readonly stats: OceanStats
  readonly size = SIZE
  readonly grid = GRID
  readonly originX: number
  readonly originZ: number

  private readonly device: GPUDevice
  private readonly module: GPUShaderModule
  private readonly pipeline: GPUComputePipeline
  private readonly uniform: GPUBuffer
  private readonly buffers: [GPUBuffer, GPUBuffer]
  private readonly bindStep: [GPUBindGroup, GPUBindGroup]
  private readonly staging: [GPUBuffer, GPUBuffer]
  private readonly uniformData = new Float32Array(FLOATS)
  private readonly cpu: Float32Array
  private readonly pending: [boolean, boolean] = [false, false]
  private front = 0
  private updates = 0
  private disposeRequested = false

  private constructor(
    device: GPUDevice,
    module: GPUShaderModule,
    pipeline: GPUComputePipeline,
    buffers: [GPUBuffer, GPUBuffer],
    uniform: GPUBuffer,
    bindStep: [GPUBindGroup, GPUBindGroup],
    staging: [GPUBuffer, GPUBuffer],
    texture: THREE.DataTexture,
    cpu: Float32Array,
    originX: number,
    originZ: number,
  ) {
    this.device = device
    this.module = module
    this.pipeline = pipeline
    this.buffers = buffers
    this.uniform = uniform
    this.bindStep = bindStep
    this.staging = staging
    this.texture = texture
    this.cpu = cpu
    this.originX = originX
    this.originZ = originZ
    this.stats = { backend: 'webgpu', grid: GRID, size: SIZE, substeps: 0, updates: 0, foam: 0, crest: 0 }
  }

  /** null when the browser has no usable WebGPU adapter — never throws */
  static async create(
    renderer?: THREE.WebGLRenderer,
    origin?: { x: number; z: number },
  ): Promise<OceanField | null> {
    if (typeof navigator === 'undefined' || !('gpu' in navigator)) return null
    try {
      const adapter = await navigator.gpu.requestAdapter()
      if (!adapter) return null
      const device = await adapter.requestDevice()
      const module = device.createShaderModule({ code: STEP_WGSL })
      const pipeline = device.createComputePipeline({
        layout: 'auto',
        compute: { module, entryPoint: 'step' },
      })

      const cells = GRID * GRID
      // initial state: a calm-but-alive sea from the same RNG the CPU core uses
      const init = new Float32Array(cells * 4)
      const rng = new SplitMix64(0x0cea11)
      for (let i = 0; i < cells; i++) {
        init[i * 4] = (rng.next() - 0.5) * 0.35
        init[i * 4 + 1] = (rng.next() - 0.5) * 0.5
        init[i * 4 + 2] = 0
        init[i * 4 + 3] = 0
      }
      const byteSize = cells * 16
      const makeState = (data?: Float32Array): GPUBuffer => {
        const buf = device.createBuffer({
          size: byteSize,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
          mappedAtCreation: true,
        })
        if (data) new Float32Array(buf.getMappedRange()).set(data)
        buf.unmap()
        return buf
      }
      const a = makeState(init)
      const b = makeState()

      const uniform = device.createBuffer({
        size: FLOATS * 4,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      })

      const layout = pipeline.getBindGroupLayout(0)
      const bind = (read: GPUBuffer, write: GPUBuffer): GPUBindGroup =>
        device.createBindGroup({
          layout,
          entries: [
            { binding: 0, resource: { buffer: uniform } },
            { binding: 1, resource: { buffer: read } },
            { binding: 2, resource: { buffer: write } },
          ],
        })

      const makeStaging = (): GPUBuffer =>
        device.createBuffer({
          size: byteSize,
          usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
        })

      // two float textures would be wasteful; one texture whose data array is
      // replaced on every refresh is all the water shader needs
      const cpu = new Float32Array(cells * 4)
      const data = new Float32Array(cells * 4)
      const linear = renderer ? renderer.extensions.has('OES_texture_float_linear') : false
      const texture = new THREE.DataTexture(data, GRID, GRID, THREE.RGBAFormat, THREE.FloatType)
      texture.minFilter = linear ? THREE.LinearFilter : THREE.NearestFilter
      texture.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter
      texture.wrapS = THREE.ClampToEdgeWrapping
      texture.wrapT = THREE.ClampToEdgeWrapping
      texture.needsUpdate = true

      // by default the patch is centred a little ahead of the film's camera
      // path, where the wall stands; the beach page puts it offshore of the
      // waterline instead
      const originX = origin ? origin.x : -96
      const originZ = origin ? origin.z : -100

      return new OceanField(
        device,
        module,
        pipeline,
        [a, b],
        uniform,
        [bind(a, b), bind(b, a)],
        [makeStaging(), makeStaging()],
        texture,
        cpu,
        originX,
        originZ,
      )
    } catch (err) {
      console.warn('[ocean] WebGPU sim unavailable, using the analytic ocean:', err)
      return null
    }
  }

  /** WGSL diagnostics, surfaced by the headless probes when a pipeline is invalid */
  async compileLog(): Promise<string[]> {
    const info = await this.module.getCompilationInfo()
    return info.messages.map((m) => `${m.type} ${m.lineNum}:${m.linePos} ${m.message}`)
  }

  /** run `n` fixed steps; `dt` is the film's frame delta, clamped for stability */
  step(p: OceanParams, dt: number, substeps: number): void {
    if (this.disposeRequested) return
    const h = Math.min(dt / Math.max(1, substeps), 1 / 120)
    this.stats.substeps = substeps
    for (let i = 0; i < substeps; i++) this.dispatch(p, h)
  }

  private dispatch(p: OceanParams, dt: number): void {
    const u = this.uniformData
    u[0] = dt
    u[1] = 64 // c² (m²/s²) → 8 m/s gravity-wave phase speed
    u[2] = SIZE / GRID
    u[3] = 0.10 // damping
    u[4] = 0.04 // viscosity
    u[5] = 2.2 // foam decay per second
    u[6] = 1.5 // foam spread
    u[7] = 2.0 // foam threshold
    u[8] = p.crestX
    u[9] = p.crestZ
    u[10] = 6.0 // maker strength
    u[11] = p.target
    u[12] = 3.0 // maker damping: the servo converges instead of ringing
    u[13] = p.crestZ * 0.8
    u[14] = 3.6 // maker band width
    u[15] = 0.6 // wind amplitude
    u[16] = p.time
    u[17] = p.whaleX
    u[18] = p.whaleZ
    u[19] = 7.0
    u[20] = p.whaleImpulse
    u[21] = GRID
    u[22] = this.originX
    u[23] = this.originZ

    // shore mode: a sloping bottom and a swell driven from offshore
    const sh = p.shore
    if (sh) {
      u[24] = 1
      u[25] = sh.shoreZ
      u[26] = sh.slope
      u[27] = 9.81
      u[28] = sh.breakGamma
      u[29] = sh.drift
      u[30] = sh.swellAmp
      u[31] = (Math.PI * 2) / Math.max(1, sh.swellPeriod)
      u[32] = sh.swellZ
      u[33] = sh.swellBand
    } else {
      for (let i = 24; i <= 33; i++) u[i] = 0
    }
    this.device.queue.writeBuffer(this.uniform, 0, u)

    const encoder = this.device.createCommandEncoder()
    const pass = encoder.beginComputePass()
    pass.setPipeline(this.pipeline)
    pass.setBindGroup(0, this.bindStep[this.front])
    pass.dispatchWorkgroups(GRID / 8, GRID / 8)
    pass.end()
    this.device.queue.submit([encoder.finish()])
    this.front ^= 1
  }

  /**
   * Copy the newest state into a staging buffer and, when an earlier copy has
   * landed, hand the numbers to the CPU: the texture for the shader, and a grid
   * the director can probe for camera clearance.
   */
  async harvest(): Promise<boolean> {
    if (this.disposeRequested) return false
    const slot = this.pending[0] ? (this.pending[1] ? -1 : 1) : 0
    if (slot < 0) return false
    const staging = slot === 0 ? this.staging[0] : this.staging[1]
    this.pending[slot === 0 ? 0 : 1] = true
    const encoder = this.device.createCommandEncoder()
    encoder.copyBufferToBuffer(this.buffers[this.front ^ 1], 0, staging, 0, GRID * GRID * 16)
    this.device.queue.submit([encoder.finish()])
    await staging.mapAsync(GPUMapMode.READ)
    const view = new Float32Array(staging.getMappedRange())
    this.cpu.set(view)
    staging.unmap()
    this.pending[slot === 0 ? 0 : 1] = false

    let foam = 0
    let crest = 0
    for (let i = 0; i < GRID * GRID; i++) {
      foam += this.cpu[i * 4 + 2]
      const a = Math.abs(this.cpu[i * 4])
      if (a > crest) crest = a
    }
    this.stats.foam = foam / (GRID * GRID)
    this.stats.crest = crest
    this.updates++
    this.stats.updates = this.updates

    const data = this.texture.image.data as Float32Array
    data.set(this.cpu)
    this.texture.needsUpdate = true
    return true
  }

  /** bilinear height probe in world space (0 outside the patch) */
  heightAt(x: number, z: number): number | null {
    const fx = (x - this.originX) / (SIZE / GRID)
    const fz = (z - this.originZ) / (SIZE / GRID)
    if (fx < 0 || fz < 0 || fx >= GRID - 1 || fz >= GRID - 1) return null
    const x0 = Math.floor(fx)
    const z0 = Math.floor(fz)
    const tx = fx - x0
    const tz = fz - z0
    const i00 = (z0 * GRID + x0) * 4
    const i10 = i00 + 4
    const i01 = i00 + GRID * 4
    const i11 = i01 + 4
    const d = this.cpu
    const a = d[i00] * (1 - tx) + d[i10] * tx
    const b = d[i01] * (1 - tx) + d[i11] * tx
    return a * (1 - tz) + b * tz
  }

  foamAt(x: number, z: number): number {
    const fx = (x - this.originX) / (SIZE / GRID)
    const fz = (z - this.originZ) / (SIZE / GRID)
    if (fx < 0 || fz < 0 || fx >= GRID - 1 || fz >= GRID - 1) return 0
    return this.cpu[(Math.round(fz) * GRID + Math.round(fx)) * 4 + 2]
  }

  dispose(): void {
    this.disposeRequested = true
    this.texture.dispose()
    for (const b of this.buffers) b.destroy()
    for (const s of this.staging) s.destroy()
    this.uniform.destroy()
    this.device.destroy()
  }
}
