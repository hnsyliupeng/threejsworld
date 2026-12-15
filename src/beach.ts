/**
 * Entry for the beach page (`beach.html`).
 *
 * Same contract as the film's entry: the scene renders with three.js/WebGL, the
 * water is computed by the WebGPU field, and the numbers come back through a
 * throttled read-back. `?sim=0` runs the page without the compute path (a flat
 * sea), `?t=<seconds>` warms the field to that time and holds the still, which
 * is what the headless captures use.
 */

import * as THREE from 'three'
import { Beach, SHORE } from './scene/beach'
import { OceanField, type ShoreParams } from './sim/oceanField'

const params = new URLSearchParams(location.search)
const simOff = params.get('sim') === '0'
const quality = params.get('q') === 'low' ? 'low' : 'high'
const freeze = params.has('t') ? Number(params.get('t')) : null

const canvas = document.getElementById('view') as HTMLCanvasElement
const hudSim = document.getElementById('hud-sim')
const hudTime = document.getElementById('hud-time')
const loading = document.getElementById('loading')
const loadingText = document.getElementById('loading-text') as HTMLElement

const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'high', alpha: false })
renderer.setClearColor(0x0a0d12, 1)
renderer.outputColorSpace = THREE.LinearSRGBColorSpace

const width = window.innerWidth
const height = window.innerHeight
const pixelRatio = Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.75 : 1.2)
renderer.setPixelRatio(pixelRatio)
renderer.setSize(width, height, false)

const beach = new Beach(renderer, width, height)
beach.resize(width, height, pixelRatio)

/** this beach's bottom: a 1:17 slope, a 7 s swell pushed in 170 m offshore */
const SHORE_PARAMS: ShoreParams = {
  shoreZ: SHORE.z,
  slope: SHORE.slope,
  swellAmp: 1.35,
  swellPeriod: 9.5,
  swellZ: -140,
  swellBand: 15,
  breakGamma: 0.50,
  drift: 1.6,
}

let field: OceanField | null = null
let time = freeze ?? 0
let harvesting = false
let tick = 0
let runningWash = 3.2

function stepField(dt = 1 / 60): void {
  if (!field) return
  field.step(
    {
      target: 0,
      crestX: 0,
      crestZ: 0,
      whaleX: 0,
      whaleZ: 0,
      whaleImpulse: 0,
      time,
      shore: SHORE_PARAMS,
    },
    dt,
    2,
  )
}

/** read the field where the swash is decided: just offshore of the waterline */
function sampleWash(): void {
  if (!field) return
  const h = field.heightAt(0, SHORE.z - 6) ?? 0
  const f = field.foamAt(0, SHORE.z - 6)
  beach.setWash(h, f)
  runningWash = 2.4 + Math.max(0, h) * 2.1 + f * 2.6
}

async function boot(): Promise<void> {
  if (!simOff) {
    loadingText.textContent = '创建 WebGPU 设备…'
    field = await OceanField.create(renderer, { x: -100, z: -150 })
    if (field) {
      beach.setSim(field)
      const log = await field.compileLog()
      console.info('[beach] WebGPU field up', log.length ? log : '')
    } else {
      console.warn('[beach] no WebGPU adapter — the sea is a flat sheet')
    }
  }
  beach.setSim(field)
  if (hudSim) {
    hudSim.textContent = field ? `core: webgpu ${field.grid}²` : 'core: flat (no sim)'
    hudSim.classList.toggle('off', !field)
  }

  if (freeze !== null) {
    // warm the field to the requested instant, then hold the frame
    const steps = Math.round(freeze * 120)
    loadingText.textContent = `预热 ${steps} 步…`
    for (let i = 0; i < steps; i++) {
      time = freeze - (steps - i) / 120
      stepField(1 / 120)
    }
    time = freeze
    if (field) await field.harvest()
    sampleWash()
    for (let i = 0; i < 40; i++) beach.update(1 / 60, freeze - (40 - i) / 60)
    beach.update(1 / 60, freeze)
    beach.render()
    loading?.classList.add('hidden')
    return
  }

  loading?.classList.add('hidden')
  requestAnimationFrame(frame)
}

let last = performance.now()
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  time += dt
  tick++

  stepField(dt)
  if (field && tick % 3 === 0 && !harvesting) {
    harvesting = true
    void field
      .harvest()
      .then(() => sampleWash())
      .finally(() => {
        harvesting = false
      })
  }

  beach.update(dt, time)
  beach.render()
  if (hudTime) hudTime.textContent = `${time.toFixed(1)} s`
  requestAnimationFrame(frame)
}

window.addEventListener('resize', () => {
  const w = window.innerWidth
  const h = window.innerHeight
  renderer.setSize(w, h, false)
  beach.resize(w, h, pixelRatio)
})

// headless captures drive the field through this
interface BeachDebug {
  water: unknown
  getSim: () => OceanField | null
  step: (n: number, dt?: number) => void
  harvest: () => Promise<void>
  render: () => void
  probe: (x: number, z: number) => { h: number | null; foam: number }
  setTime: (t: number) => void
  runup: () => number
  show: (what: string, on: boolean) => void
  field: () => OceanField | null
  beach: Beach
}

const debug: BeachDebug = {
  water: beach.water.material,
  getSim: () => field,
  step: (n: number, dt = 1 / 60) => {
    for (let i = 0; i < n; i++) {
      time += dt
      stepField(dt)
    }
  },
  harvest: async () => {
    if (!field) return
    await field.harvest()
    sampleWash()
  },
  render: () => {
    beach.update(1 / 60, time)
    beach.render()
  },
  probe: (x: number, z: number) => ({ h: field ? field.heightAt(x, z) : null, foam: field ? field.foamAt(x, z) : 0 }),
  setTime: (t: number) => {
    time = t
  },
  runup: () => runningWash,
  field: () => field,
  show: (what: string, on: boolean) => {
    if (what === 'water') beach.showWater(on)
    if (what === 'sand') beach.showSand(on)
  },
  beach,
}

;(window as unknown as { __beach: BeachDebug }).__beach = debug

void boot()
