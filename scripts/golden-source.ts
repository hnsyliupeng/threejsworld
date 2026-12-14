/**
 * Golden vectors for the Rust core.
 *
 * The TypeScript mirror is the executable reference in this repository (because
 * the app runs it), so `scripts/gen-golden.mjs` evaluates these numbers from it
 * and writes `crates/seareel-core/tests/golden_data.rs`.  `cargo test` then
 * proves the Rust side computes the same thing.
 */
import { OceanCore, packWaves } from '../src/core/ocean'
import { profileProbe, sectionPoint, whaleVolume } from '../src/core/whale'
import { bubbleSample, minnaertHz, whaleCallSample } from '../src/core/audio'
import { pchip } from '../src/film/curve'
import * as TL from '../src/film/timeline'

const ocean = new OceanCore(0x5ea)
const packed = packWaves(ocean.waves)

ocean.wallAmp = 4.0
const heightSamples: [number, number, number][] = [
  [0, 0, 3.7],
  [-6, 2, 3.7],
  [8, -12, 5.1],
  [20, 30, 1.2],
  [-30, 0, 7.46],
  [0, 40, 7.46],
  [4.5, -18, 9.0],
  [-14, 6, 2.0],
]

const profile: [number, number, number, number][] = []
for (const s of [0.1, 0.25, 0.4, 0.5, 0.65, 0.8, 0.925, 0.99]) {
  const p = profileProbe(s)
  profile.push([p.r, p.ay, p.az, p.arch])
}

const ring: [number, number, number, number][] = []
for (const [s, th] of [
  [0.5, 0],
  [0.5, Math.PI / 2],
  [0.5, Math.PI],
  [0.925, Math.PI / 2],
  [0.9, 0.2],
  [0.7, -1.1],
] as [number, number][]) {
  const p = sectionPoint(s, th)
  ring.push([s, th, p.y, p.z])
}

const curve = pchip([0, 1, 2], [0, 1, 0])
const bubble = bubbleSample(0.01, 8000)
const call = whaleCallSample(16000)

export const golden = {
  version: '1.0.0',
  wavePack: Array.from(packed.a),
  heights: heightSamples.map(([x, z, t]) => ocean.height(x, z, t)),
  heightArgs: heightSamples,
  profile,
  ring,
  whaleVolume: whaleVolume(),
  eyeLocal: [0.925, Math.PI / 2],
  clock: [0, 1.3, 2.5, 4.5, 7.46, 9.8].map((t) => TL.simTime(t)),
  clockArgs: [0, 1.3, 2.5, 4.5, 7.46, 9.8],
  underwater: [7.3, 7.6, 8.1, 8.7, 9.2].map((t) => TL.underwater(t)),
  blade: [7.3, 7.42, 8.1].map((t) => TL.blast(t)),
  exposure: [7.0, 7.6, 8.6, 9.5].map((t) => TL.exposure(t)),
  wall: [0, 4.5, 7.46, 8.6].map((t) => TL.wallAmp(t)),
  pchip: [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((x) => curve(x)),
  minnaert: [0.0015, 0.01, 0.05].map((r) => minnaertHz(r)),
  bubble: Array.from(bubble.slice(0, 48)),
  call: Array.from(call.filter((_, i) => i % 1500 === 0).slice(0, 24)),
}
