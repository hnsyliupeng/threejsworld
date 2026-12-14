/**
 * Procedural textures — no image files are loaded anywhere in this app.
 * Everything the shaders sample is generated into typed arrays at boot.
 */

import * as THREE from 'three'

function hash2i(i: number, j: number, seed: number): number {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(seed | 0, 2246822519)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** value noise that tiles with the given period (integer lattice) */
function tileNoise(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const fx = x - xi
  const fy = y - yi
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const wrap = (v: number) => ((v % period) + period) % period
  const x0 = wrap(xi)
  const y0 = wrap(yi)
  const x1 = wrap(xi + 1)
  const y1 = wrap(yi + 1)
  const a = hash2i(x0, y0, seed)
  const b = hash2i(x1, y0, seed)
  const c = hash2i(x0, y1, seed)
  const d = hash2i(x1, y1, seed)
  const ab = a + (b - a) * sx
  const cd = c + (d - c) * sx
  return ab + (cd - ab) * sy
}

function tileFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0
  let amp = 0.5
  let norm = 0
  let freq = baseFreq
  for (let o = 0; o < octaves; o++) {
    sum += amp * tileNoise(u * freq, v * freq, freq, seed + o * 131)
    norm += amp
    amp *= 0.5
    freq *= 2
  }
  return sum / norm
}

function finishTexture(data: Uint8Array, size: number, srgb = false): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  // mip chain on, but the water samples it with an explicit bias: automatic
  // mip selection jumps a level as the surface recedes and shows as hard bands
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 4
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.needsUpdate = true
  return tex
}

/** whitewater detail: a tileable grayscale field used to break up foam edges */
export function makeFoamTexture(size = 256, seed = 7): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      const n = tileFbm(u, v, 4, 4, seed) * 0.72 + tileFbm(u, v, 16, 3, seed + 91) * 0.28
      const q = Math.max(0, Math.min(255, Math.round(n * 255)))
      const i = (y * size + x) * 4
      data[i] = q
      data[i + 1] = q
      data[i + 2] = q
      data[i + 3] = 255
    }
  }
  return finishTexture(data, size)
}

export interface SkinTextures {
  albedo: THREE.DataTexture
  normal: THREE.DataTexture
  roughness: THREE.DataTexture
}

/**
 * Humpback hide: charcoal mottling, faint rake marks, a fine tubercle grain.
 * Albedo is multiplied with the per-vertex skin colour that the geometry
 * carries, so the same texture works on flippers and flukes.
 */
export function makeSkinTextures(size = 512, seed = 21): SkinTextures {
  const albedo = new Uint8Array(size * size * 4)
  const rough = new Uint8Array(size * size * 4)
  const normal = new Uint8Array(size * size * 4)
  const height = new Float32Array(size * size)

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      const mottle = tileFbm(u, v, 3, 4, seed)
      const grain = tileFbm(u, v, 24, 3, seed + 5)
      const scars = Math.pow(tileFbm(u * 1.0, v * 4.0, 6, 2, seed + 17), 5) * 1.6
      height[y * size + x] = mottle * 0.55 + grain * 0.45 + scars * 0.35

      const i = (y * size + x) * 4
      // albedo: 0.72 .. 1.0 grey multiplier, scars lighten
      const a = 0.74 + 0.20 * mottle + 0.16 * scars
      albedo[i] = Math.min(255, a * 255)
      albedo[i + 1] = Math.min(255, a * 254)
      albedo[i + 2] = Math.min(255, a * 252)
      albedo[i + 3] = 255
      // roughness: slick water film in the grooves, rough on the tubercles
      const r = 0.42 + 0.34 * grain - 0.18 * scars
      const rq = Math.max(0, Math.min(255, r * 255))
      rough[i] = rq
      rough[i + 1] = rq
      rough[i + 2] = rq
      rough[i + 3] = 255
    }
  }

  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)]
  const strength = 3.4
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength
      let nx = -dx
      let ny = -dy
      let nz = 1
      const l = Math.hypot(nx, ny, nz)
      nx /= l
      ny /= l
      nz /= l
      const i = (y * size + x) * 4
      normal[i] = (nx * 0.5 + 0.5) * 255
      normal[i + 1] = (ny * 0.5 + 0.5) * 255
      normal[i + 2] = (nz * 0.5 + 0.5) * 255
      normal[i + 3] = 255
    }
  }

  return {
    albedo: finishTexture(albedo, size, true),
    normal: finishTexture(normal, size),
    roughness: finishTexture(rough, size),
  }
}

/** soft round sprite for spray / bubbles, generated as an alpha ramp */
export function makeSpriteTexture(size = 64): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size - 0.5
      const dy = (y + 0.5) / size - 0.5
      const r = Math.hypot(dx, dy) * 2
      const a = Math.max(0, 1 - r)
      const q = Math.round(Math.pow(a, 2.4) * 255)
      const i = (y * size + x) * 4
      data[i] = 255
      data[i + 1] = 255
      data[i + 2] = 255
      data[i + 3] = q
    }
  }
  return finishTexture(data, size)
}
