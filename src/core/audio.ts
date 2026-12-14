/**
 * Physical audio core — the browser cousin of `audio/score.py`.
 *
 * The original synthesized a score blind from per-frame fluid telemetry:
 * Poisson trains of damped Minnaert bubble resonators, pressure thumps, a
 * blowhole breath, droplet rings, formant-filtered humpback calls with
 * convolution reverb, and a low-pass "acoustic cliff" at the 7.46 s lip
 * submersion.  The same primitives are generated here as raw float buffers and
 * played by WebAudio, and the same functions exist in
 * `crates/seareel-core/src/audio.rs`.
 */

import { SplitMix64 } from './rng'

export const DEFAULT_SR = 48000

/**
 * Minnaert resonance of a bubble of radius r (metres):
 *   f = (1 / 2πr) * sqrt(3 γ P / ρ)  ≈  3.26 / r  Hz
 */
export function minnaertHz(radius: number): number {
  return 3.26 / Math.max(radius, 1e-4)
}

/** single damped bubble resonator, mono */
export function bubbleSample(radius: number, sr = DEFAULT_SR): Float32Array {
  const f = Math.min(minnaertHz(radius), sr * 0.45)
  const ring = 0.0035 + radius * 0.09 // seconds
  const len = Math.max(64, Math.floor(sr * Math.min(0.16, ring * 6)))
  const buf = new Float32Array(len)
  const decay = 1 / (ring * sr)
  for (let i = 0; i < len; i++) {
    const t = i / sr
    const env = Math.exp(-t * decay) * Math.min(1, t * 9000)
    // slight downward chirp as the bubble loses volume
    buf[i] = Math.sin(2 * Math.PI * f * t * (1 - 0.06 * t)) * env
  }
  return buf
}

/** a train of bubbles of mixed radii — the sound of whitewater */
export function whitewaterSample(seconds: number, sr = DEFAULT_SR, seed = 0x9e1): Float32Array {
  const n = Math.floor(seconds * sr)
  const out = new Float32Array(n)
  const rng = new SplitMix64(seed)
  const density = 900 // bubbles per second at full level
  let cursor = 0
  while (cursor < n) {
    const r = 0.0009 + Math.pow(rng.next(), 2.4) * 0.014
    const when = cursor
    const amp = 0.10 + rng.next() * 0.22
    const bub = bubbleSample(r, sr)
    const freq = minnaertHz(r)
    for (let i = 0; i < bub.length; i++) {
      const idx = when + i
      if (idx >= n) break
      out[idx] += bub[i] * amp * (1 + 0.2 * Math.sin(freq * 0.01 * i))
    }
    // Poisson gaps
    cursor += Math.max(1, Math.floor((-Math.log(1 - rng.next() * 0.999) / density) * sr))
  }
  // soften: one-pole low-pass
  const a = Math.exp(-2 * Math.PI * 5200 / sr)
  let z = 0
  for (let i = 0; i < n; i++) {
    z = out[i] * (1 - a) + z * a
    out[i] = z
  }
  let peak = 1e-9
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]))
  const g = 0.55 / peak
  for (let i = 0; i < n; i++) out[i] *= g
  return out
}

/**
 * Formant-filtered humpback moan: a glottal-ish sawtooth with vibrato, through
 * two resonant band-passes, plus a slow amplitude swell.  ~3.2 s.
 */
export function whaleCallSample(sr = DEFAULT_SR): Float32Array {
  const seconds = 3.2
  const n = Math.floor(seconds * sr)
  const out = new Float32Array(n)
  let phase = 0
  let b1 = 0
  let y1 = 0
  let y2 = 0
  let a1 = 0
  let a2 = 0
  for (let i = 0; i < n; i++) {
    const t = i / sr
    const u = t / seconds
    // fundamental glides 128 -> 74 Hz, with a slow vibrato and a "groan" dip
    const f0 = 128 - 54 * u + 5.5 * Math.sin(2 * Math.PI * 0.9 * t) - 9 * Math.exp(-Math.pow((u - 0.62) / 0.1, 2))
    phase += (2 * Math.PI * f0) / sr
    if (phase > Math.PI * 2) phase -= Math.PI * 2
    const saw = 2 * (phase / (Math.PI * 2)) - 1
    // gentle low-passed source
    b1 = saw * 0.25 + b1 * 0.75
    // two formants (a moan sits around 320 Hz and 820 Hz)
    const f1 = 320 + 60 * Math.sin(2 * Math.PI * 0.23 * t)
    const f2 = 820 - 120 * u + 40 * Math.sin(2 * Math.PI * 0.31 * t)
    const r1 = 0.986
    const r2 = 0.972
    const w1 = (2 * Math.PI * f1) / sr
    const w2 = (2 * Math.PI * f2) / sr
    const c1 = 2 * r1 * Math.cos(w1)
    const c2 = 2 * r2 * Math.cos(w2)
    const s1 = -r1 * r1
    const s2 = -r2 * r2
    const y1n = b1 + c1 * y1 + s1 * a1
    a1 = y1
    y1 = y1n
    const y2n = y1 * 0.55 + c2 * y2 + s2 * a2
    a2 = y2
    y2 = y2n
    const env = Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.12)), 1.6)
    const tail = 1 - Math.min(1, Math.max(0, (u - 0.86) / 0.14))
    out[i] = (y1 * 0.55 + y2 * 0.45) * env * tail
  }
  let peak = 1e-9
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]))
  const g = 0.62 / peak
  for (let i = 0; i < n; i++) out[i] *= g
  return out
}

/** exponentially decaying stereo noise — convolution reverb tail */
export function reverbIR(sr = DEFAULT_SR, seconds = 1.9, seed = 0x2f1): [Float32Array, Float32Array] {
  const n = Math.floor(seconds * sr)
  const l = new Float32Array(n)
  const r = new Float32Array(n)
  const rng = new SplitMix64(seed)
  const decay = 5.2 / seconds
  for (let i = 0; i < n; i++) {
    const t = i / sr
    const env = Math.exp(-t * decay) * (1 - t / seconds)
    // darker tail: one-pole smoothing of the noise
    const nl = (rng.next() * 2 - 1) * env
    const nr = (rng.next() * 2 - 1) * env
    l[i] = (i > 0 ? l[i - 1] * 0.55 : 0) + nl * 0.45
    r[i] = (i > 0 ? r[i - 1] * 0.55 : 0) + nr * 0.45
  }
  return [l, r]
}

/** short pressure thump for the lip slamming shut (low sine + noise burst) */
export function thumpSample(sr = DEFAULT_SR): Float32Array {
  const n = Math.floor(sr * 0.9)
  const out = new Float32Array(n)
  const rng = new SplitMix64(0x71)
  let lp = 0
  for (let i = 0; i < n; i++) {
    const t = i / sr
    const env = Math.exp(-t * 5.5)
    const body = Math.sin(2 * Math.PI * 42 * t * (1 - 0.2 * t)) * env
    lp = lp * 0.985 + (rng.next() * 2 - 1) * 0.015
    out[i] = body * 0.9 + lp * 4.0 * Math.exp(-t * 9)
  }
  return out
}

/** blowhole exhale: band-passed noise with a wet start */
export function breathSample(sr = DEFAULT_SR): Float32Array {
  const n = Math.floor(sr * 1.4)
  const out = new Float32Array(n)
  const rng = new SplitMix64(0x33a)
  let lp = 0
  let bp = 0
  for (let i = 0; i < n; i++) {
    const t = i / sr
    const env = Math.min(1, t * 12) * Math.exp(-t * 1.9)
    const nz = rng.next() * 2 - 1
    lp = lp * 0.94 + nz * 0.06
    bp = bp * 0.55 + (nz - lp) * 0.45
    out[i] = bp * env * 0.8
  }
  return out
}

export interface AudioEvent {
  /** film time, seconds */
  at: number
  kind: 'impact' | 'breath' | 'call' | 'heartbeat' | 'bubble'
  gain: number
}

/**
 * The score's event list, derived from the same telemetry the visuals use.
 * Times match the film: 7.46 s lip submersion, 8.45-9.7 s call, heartbeat at the
 * end, blowhole breath as the whale clears the surface.
 */
export function scoreEvents(): AudioEvent[] {
  return [
    { at: 0.0, kind: 'bubble', gain: 0.32 },
    { at: 1.35, kind: 'bubble', gain: 0.2 },
    { at: 2.42, kind: 'breath', gain: 0.55 },
    { at: 2.58, kind: 'bubble', gain: 0.26 },
    { at: 3.9, kind: 'bubble', gain: 0.22 },
    { at: 4.52, kind: 'bubble', gain: 0.4 },
    { at: 5.72, kind: 'bubble', gain: 0.3 },
    { at: 6.42, kind: 'bubble', gain: 0.36 },
    { at: 7.46, kind: 'impact', gain: 1.0 },
    { at: 7.62, kind: 'bubble', gain: 0.5 },
    { at: 8.45, kind: 'call', gain: 0.62 },
    { at: 8.62, kind: 'heartbeat', gain: 0.5 },
    { at: 9.12, kind: 'heartbeat', gain: 0.36 },
    { at: 9.36, kind: 'bubble', gain: 0.25 },
  ]
}
