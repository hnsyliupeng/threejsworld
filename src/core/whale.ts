/**
 * Procedural humpback — the web counterpart of `whale/whale_gen.cu`.
 *
 * The original grew a 74,102-vertex animal analytically from cubic profile
 * splines and smooth-min SDFs.  Here the same idea runs on the CPU at load
 * time: a lofted body tube whose radius / width / height come from monotone
 * splines, ventral throat pleats as a groove train in the ring parameter, a
 * rostrum ridge, head tubercles, a mouth crease, two scalloped pectoral
 * flippers, a dorsal fin, serrated flukes and a dedicated eye patch.
 *
 * No external meshes, no textures: the animal is 100% numbers.
 */

import { pchip } from '../film/curve'
import { SplitMix64, clamp, smoothstep01 } from './rng'

export interface MeshData {
  positions: Float32Array
  normals: Float32Array
  uvs: Float32Array
  colors: Float32Array
  indices: Uint32Array
}

export interface WhaleModel {
  body: MeshData
  flukes: MeshData
  /** local-space eye position (used by the final shot) */
  eyeLocal: [number, number, number]
  /** local-space snout tip */
  snoutLocal: [number, number, number]
  /** local-space fluke hinge */
  flukeLocal: [number, number, number]
  length: number
}

const L = 16.0 // body length, metres

// ---------------------------------------------------------------- profiles --
const radiusAt = pchip(
  [0.0, 0.035, 0.08, 0.16, 0.26, 0.38, 0.5, 0.6, 0.7, 0.8, 0.87, 0.93, 0.97, 1.0],
  [0.30, 0.38, 0.55, 0.92, 1.28, 1.52, 1.62, 1.58, 1.46, 1.26, 1.06, 0.86, 0.60, 0.13],
)
const aspectYAt = pchip(
  [0.0, 0.1, 0.3, 0.55, 0.75, 0.87, 0.95, 1.0],
  [0.86, 0.92, 1.0, 1.02, 0.94, 0.80, 0.70, 0.55],
)
const aspectZAt = pchip(
  [0.0, 0.1, 0.3, 0.55, 0.75, 0.87, 0.95, 1.0],
  [0.92, 0.96, 1.0, 1.0, 1.02, 1.1, 1.16, 1.05],
)

/** centreline arch of the leaping pose */
function arch(s: number): number {
  return 0.62 * Math.sin(Math.PI * s) - 0.10 * s
}

/** where the throat pleats live along the body */
const pleatZone = (s: number): number => smoothstep01(0.24, 0.42, s) * (1 - smoothstep01(0.88, 0.97, s))

interface Tubercle {
  s: number
  th: number
  amp: number
  sig: number
}

const tubercles: Tubercle[] = (() => {
  const rng = new SplitMix64(0x7a17e)
  const list: Tubercle[] = []
  for (let i = 0; i < 26; i++) {
    // head only, s 0.84 .. 0.98, mostly on the dorsal half of the rostrum
    const s = 0.845 + rng.next() * 0.125
    const th = (rng.next() - 0.5) * Math.PI * 1.05
    list.push({ s, th, amp: 0.022 + rng.next() * 0.03, sig: 0.028 + rng.next() * 0.02 })
  }
  return list
})()

function tubercleBump(s: number, th: number): number {
  let b = 0
  for (const t of tubercles) {
    const ds = (s - t.s) / t.sig
    const dt = (th - t.th) / (t.sig * 2.4)
    const q = ds * ds + dt * dt
    if (q < 9) b += t.amp * Math.exp(-q)
  }
  return b
}

/** points of the body cross-section at spine parameter s, angle th (0 = dorsal) */
function bodyRing(s: number, th: number, out: { y: number; z: number; vent: number }): void {
  const r = radiusAt(s)
  const h = r * aspectYAt(s)
  const w = r * aspectZAt(s)
  const ct = Math.cos(th)
  const st = Math.sin(th)
  const bottom = Math.max(0, -ct)
  const vent = smoothstep01(0.2, -0.65, ct) // 0 dorsal -> 1 ventral

  // pleats: grooves that run the length of the throat and belly
  const groove = Math.sin(th * 23) * 0.016 * vent * pleatZone(s)
  // mouth crease: a line from the snout back along each flank
  const mouth = 0.030 * Math.exp(-Math.pow((Math.abs(st) - 0.86) / 0.075, 2)) * smoothstep01(0.58, 0.82, s) * (1 - smoothstep01(0.95, 1.0, s))
  // rostrum ridge on top + blowhole dip
  const ridge = 0.10 * h * Math.exp(-Math.pow(th / 0.55, 2)) * smoothstep01(0.72, 0.92, s)
  const blow = -0.045 * h * Math.exp(-Math.pow((s - 0.915) / 0.012, 2)) * Math.exp(-Math.pow(th / 0.18, 2))

  let y = h * ct * (1 - 0.09 * bottom * bottom)
  let z = w * st * (1 + 0.05 * bottom)

  const scale = 1 - groove - mouth - 0.02 * bottom * bottom
  y *= scale
  z *= scale
  y += (ridge + blow + tubercleBump(s, th)) * (1 - vent * 0.7)
  z += st * tubercleBump(s, th) * 0.5

  out.y = y + arch(s)
  out.z = z
  out.vent = vent
}

// ------------------------------------------------------------- mesh build --
function emptyMesh(): MeshData {
  return {
    positions: new Float32Array(0),
    normals: new Float32Array(0),
    uvs: new Float32Array(0),
    colors: new Float32Array(0),
    indices: new Uint32Array(0),
  }
}

interface Builder {
  pos: number[]
  uv: number[]
  col: number[]
  idx: number[]
}

const newBuilder = (): Builder => ({ pos: [], uv: [], col: [], idx: [] })

function pushVertex(b: Builder, x: number, y: number, z: number, u: number, v: number, c: [number, number, number]): number {
  const i = b.pos.length / 3
  b.pos.push(x, y, z)
  b.uv.push(u, v)
  b.col.push(c[0], c[1], c[2])
  return i
}

/** area-weighted smooth normals */
export function computeNormals(positions: Float32Array, indices: Uint32Array): Float32Array {
  const n = new Float32Array(positions.length)
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3
    const b = indices[i + 1] * 3
    const c = indices[i + 2] * 3
    const abx = positions[b] - positions[a]
    const aby = positions[b + 1] - positions[a + 1]
    const abz = positions[b + 2] - positions[a + 2]
    const acx = positions[c] - positions[a]
    const acy = positions[c + 1] - positions[a + 1]
    const acz = positions[c + 2] - positions[a + 2]
    const nx = aby * acz - abz * acy
    const ny = abz * acx - abx * acz
    const nz = abx * acy - aby * acx
    n[a] += nx; n[a + 1] += ny; n[a + 2] += nz
    n[b] += nx; n[b + 1] += ny; n[b + 2] += nz
    n[c] += nx; n[c + 1] += ny; n[c + 2] += nz
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1
    n[i] /= l
    n[i + 1] /= l
    n[i + 2] /= l
  }
  return n
}

function finish(b: Builder): MeshData {
  const positions = new Float32Array(b.pos)
  const indices = new Uint32Array(b.idx)
  return {
    positions,
    normals: computeNormals(positions, indices),
    uvs: new Float32Array(b.uv),
    colors: new Float32Array(b.col),
    indices,
  }
}

/**
 * Humpback skin: charcoal dorsal cape, pale mottled flanks and a nearly white
 * pleated throat, with a dark ring around the eye.
 */
function skinColor(s: number, vent: number, y: number, th: number, rng: number): [number, number, number] {
  const dorsal = 1 - vent
  const mottle = 0.82 + 0.32 * rng
  const pale = smoothstep01(0.15, 0.85, vent * (0.55 + 0.6 * mottle))
  const cape = 0.05 + 0.08 * s // slightly bluer toward the head
  let r = (0.048 + cape * 0.14) * mottle
  let g = (0.060 + cape * 0.18) * mottle
  let bl = (0.074 + cape * 0.24) * mottle
  // pale ventral field
  r = r + (0.40 - r) * pale
  g = g + (0.415 - g) * pale
  bl = bl + (0.405 - bl) * pale
  // white flipper / flank streaks behind the eye
  const streak = smoothstep01(0.86, 0.93, s) * Math.exp(-Math.pow((Math.abs(th) - 1.35) / 0.22, 2))
  r += streak * 0.16
  g += streak * 0.17
  bl += streak * 0.16
  // dark eye ring
  const eyeRing = Math.exp(-Math.pow((s - 0.925) / 0.018, 2)) * Math.exp(-Math.pow((Math.abs(th) - Math.PI / 2) / 0.16, 2))
  r -= eyeRing * 0.09
  g -= eyeRing * 0.09
  bl -= eyeRing * 0.085
  // dorsal fin edge lightening
  const dorsalEdge = dorsal * smoothstep01(0.4, 0.2, Math.abs(th - Math.PI)) * 0.5
  r += dorsalEdge * 0.05
  g += dorsalEdge * 0.055
  bl += dorsalEdge * 0.06
  void y
  return [clamp(r, 0, 1), clamp(g, 0, 1), clamp(bl, 0, 1)]
}

function buildBody(): MeshData {
  const SEG = 156 // along the spine
  const RING = 124 // around
  const b = newBuilder()
  const rng = new SplitMix64(0xc0ffee)
  const ring: { y: number; z: number; vent: number } = { y: 0, z: 0, vent: 0 }

  // ring vertex grid
  for (let i = 0; i <= SEG; i++) {
    const s = i / SEG
    const x = -0.5 * L + s * L
    for (let j = 0; j <= RING; j++) {
      const th = (j / RING) * Math.PI * 2
      bodyRing(s, th, ring)
      const c = skinColor(s, ring.vent, ring.y, th, rng.next())
      pushVertex(b, x, ring.y, ring.z, j / RING, s, c)
    }
  }
  const row = RING + 1
  for (let i = 0; i < SEG; i++) {
    for (let j = 0; j < RING; j++) {
      const a = i * row + j
      const c = a + row
      b.idx.push(a, c, a + 1, a + 1, c, c + 1)
    }
  }

  // snout cap: converge the last ring to a point
  const capIndex = pushVertex(b, 0.5 * L + 0.16, arch(1) - 0.02, 0, 0.5, 1, [0.10, 0.12, 0.135])
  const lastRow = SEG * row
  for (let j = 0; j < RING; j++) {
    b.idx.push(lastRow + j, capIndex, lastRow + j + 1)
  }
  // tail stem cap
  const tailIndex = pushVertex(b, -0.5 * L - 0.05, arch(0) + 0.02, 0, 0.5, 0, [0.10, 0.12, 0.135])
  for (let j = 0; j < RING; j++) {
    b.idx.push(j + 1, tailIndex, j)
  }

  buildFlipper(b, 1)
  buildFlipper(b, -1)
  buildDorsalFin(b)

  return finish(b)
}

/** lofted blade helper: a closed loop per span station */
function loftBlade(
  b: Builder,
  stations: number,
  loop: number,
  pointAt: (u: number, v: number) => [number, number, number],
  colorAt: (u: number, v: number) => [number, number, number],
): void {
  const base = b.pos.length / 3
  for (let i = 0; i <= stations; i++) {
    const u = i / stations
    for (let j = 0; j <= loop; j++) {
      const v = j / loop
      const p = pointAt(u, v)
      const c = colorAt(u, v)
      pushVertex(b, p[0], p[1], p[2], v, u, c)
    }
  }
  const row = loop + 1
  for (let i = 0; i < stations; i++) {
    for (let j = 0; j < loop; j++) {
      const a = base + i * row + j
      const c = a + row
      b.idx.push(a, c, a + 1, a + 1, c, c + 1)
    }
  }
}

const FLIPPER_LEN = 4.9

function buildFlipper(b: Builder, side: 1 | -1): void {
  // attach on the flank, a third of the way back from the head
  const s0 = 0.705
  const attachRadius = radiusAt(s0) * aspectZAt(s0) * 0.85
  const stations = 34
  const loop = 26

  // local frame: span sweeps out / back / down; chord runs fore-aft; normal is up
  const spanVec = [-0.80, -0.46, side * 0.62]
  const sl = Math.hypot(spanVec[0], spanVec[1], spanVec[2])
  const sx = spanVec[0] / sl, sy = spanVec[1] / sl, sz = spanVec[2] / sl
  const chordVec = [1, 0.08, 0]
  const d = chordVec[0] * sx + chordVec[1] * sy + chordVec[2] * sz
  const cxv = chordVec[0] - sx * d
  const cyv = chordVec[1] - sy * d
  const czv = chordVec[2] - sz * d
  const cl = Math.hypot(cxv, cyv, czv)
  const cx = cxv / cl, cy = cyv / cl, cz = czv / cl
  const nx = sy * cz - sz * cy
  const ny = sz * cx - sx * cz
  const nz = sx * cy - sy * cx

  const ring: { y: number; z: number; vent: number } = { y: 0, z: 0, vent: 0 }
  bodyRing(s0, side > 0 ? Math.PI / 2 : -Math.PI / 2, ring)
  const rootX = -0.5 * L + s0 * L
  const rootY = ring.y
  const rootZ = side * attachRadius

  const pointAt = (u: number, v: number): [number, number, number] => {
    const span = u * FLIPPER_LEN
    // knobbly leading edge, like a humpback flipper
    const knob = Math.sin(u * Math.PI * 8.0) * 0.05 * u
    const halfChord = (0.42 + 0.72 * Math.sin(Math.pow(u, 0.55) * Math.PI * 0.85)) * 0.5 * (1 - 0.22 * u) + knob
    const thickness = 0.17 * (1 - 0.5 * u) + 0.004
    const phi = v * Math.PI * 2
    const chordPos = -halfChord * Math.cos(phi)
    const offset = thickness * Math.sin(phi)
    const droop = Math.sin(u * Math.PI) * 0.30
    return [
      rootX + sx * span + cx * chordPos + nx * offset - 0.15 * u * u,
      rootY + sy * span + cy * chordPos + ny * offset - droop,
      rootZ + sz * span + cz * chordPos + nz * offset,
    ]
  }

  loftBlade(b, stations, loop, pointAt, (u, v) => {
    // flippers are the palest part of a humpback, with a dark leading edge
    const lead = smoothstep01(0.30, 0.05, Math.abs(v - 0.0)) + smoothstep01(0.30, 0.05, Math.abs(v - 1.0))
    const base = 0.62 + 0.09 * Math.sin(u * 11.0) - u * 0.08
    const c = base - lead * 0.22
    return [c, c * 1.005, c * 0.975]
  })
}

function buildDorsalFin(b: Builder): void {
  const s0 = 0.415
  const x0 = -0.5 * L + s0 * L
  const y0 = arch(s0) + radiusAt(s0) * aspectYAt(s0) * 0.96
  const stations = 12
  const loop = 14

  const pointAt = (u: number, v: number): [number, number, number] => {
    // u: base -> tip along the fin, v: around its cross-section
    const phi = v * Math.PI * 2
    const chord = (0.55 - 0.42 * u) * (1 - 0.25 * u)
    const thick = 0.075 * (1 - 0.75 * u) + 0.004
    return [x0 - u * 0.62 - chord * Math.cos(phi), y0 + u * 0.78, thick * Math.sin(phi)]
  }
  loftBlade(b, stations, loop, pointAt, (u) => {
    const c = 0.145 - 0.05 * u
    return [c, c * 1.05, c * 1.12]
  })
}

function buildFlukes(): MeshData {
  const b = newBuilder()
  const x0 = -0.5 * L - 0.02
  const y0 = arch(0)
  const stations = 26
  const loop = 24
  const span = 2.65

  const pointAt = (u: number, v: number): [number, number, number] => {
    // u: 0 at the hinge -> 1 at the tip, v: around the fluke cross-section
    const halfChord = (0.55 + 1.35 * Math.sin(Math.pow(u, 0.55) * Math.PI * 0.72)) * (1 - 0.3 * u)
    const thick = 0.14 * (1 - 0.45 * u) + 0.004
    const phi = v * Math.PI * 2
    // serrated trailing edge: every knot pulls the edge in
    const serration = 1 + 0.06 * Math.sin(u * 42.0) * u
    const chordPos = -halfChord * Math.cos(phi) * (Math.cos(phi) > 0 ? serration : 1)
    const offset = thick * Math.sin(phi)
    const sweep = -0.42 * Math.pow(u, 1.5)
    return [x0 + sweep + chordPos, y0 + offset + Math.sin(u * Math.PI) * 0.10, span * u]
  }

  loftBlade(b, stations, loop, pointAt, (u) => {
    const c = 0.20 - 0.09 * u
    return [c, c * 1.03, c * 1.08]
  })
  // mirror the second lobe
  const base = b.pos.length / 3
  const vertCount = base
  for (let i = 0; i < vertCount; i++) {
    const x = b.pos[i * 3]
    const y = b.pos[i * 3 + 1]
    const z = b.pos[i * 3 + 2]
    pushVertex(b, x, y, -z, b.uv[i * 2], b.uv[i * 2 + 1], [b.col[i * 3], b.col[i * 3 + 1], b.col[i * 3 + 2]])
  }
  const idxCount = b.idx.length
  for (let i = 0; i < idxCount / 3; i++) {
    const a = b.idx[i * 3] + base
    const c = b.idx[i * 3 + 1] + base
    const e = b.idx[i * 3 + 2] + base
    b.idx.push(a, e, c) // flipped winding for the mirrored lobe
  }
  return finish(b)
}

/** CPU probe on the body field — mirrors `Whale::body_ring` in the Rust core */
export function profileProbe(s: number): { r: number; ay: number; az: number; arch: number } {
  return { r: radiusAt(s), ay: aspectYAt(s), az: aspectZAt(s), arch: arch(s) }
}

/** one point of the body cross-section (th = 0 is the dorsal ridge) */
export function sectionPoint(s: number, th: number): { y: number; z: number; vent: number } {
  const out = { y: 0, z: 0, vent: 0 }
  bodyRing(s, th, out)
  return out
}

/** displacement volume (m³) from the elliptical sections */
export function whaleVolume(steps = 512): number {
  let v = 0
  for (let i = 0; i < steps; i++) {
    const s = (i + 0.5) / steps
    const r = radiusAt(s)
    v += Math.PI * r * aspectZAt(s) * r * aspectYAt(s) * (L / steps)
  }
  return v
}

export function buildWhale(): WhaleModel {
  const body = buildBody()
  const flukes = buildFlukes()

  // eye: on the flank just behind the mouth line, right side (+z)
  const sEye = 0.925
  const ring: { y: number; z: number; vent: number } = { y: 0, z: 0, vent: 0 }
  bodyRing(sEye, Math.PI / 2, ring)
  const eyeLocal: [number, number, number] = [-0.5 * L + sEye * L, ring.y, ring.z * 0.915]
  const snoutLocal: [number, number, number] = [0.5 * L + 0.12, arch(1) - 0.05, 0]
  const flukeLocal: [number, number, number] = [-0.5 * L - 0.05, arch(0), 0]

  return { body, flukes, eyeLocal, snoutLocal, flukeLocal, length: L }
}

/** small helper reused by the scene: a UV sphere as MeshData (eye globe, bubbles) */
export function sphereData(radius: number, widthSegments = 24, heightSegments = 16): MeshData {
  const b = newBuilder()
  for (let iy = 0; iy <= heightSegments; iy++) {
    const v = iy / heightSegments
    const phi = v * Math.PI
    for (let ix = 0; ix <= widthSegments; ix++) {
      const u = ix / widthSegments
      const th = u * Math.PI * 2
      pushVertex(
        b,
        radius * Math.sin(phi) * Math.cos(th),
        radius * Math.cos(phi),
        radius * Math.sin(phi) * Math.sin(th),
        u,
        v,
        [1, 1, 1],
      )
    }
  }
  const row = widthSegments + 1
  for (let iy = 0; iy < heightSegments; iy++) {
    for (let ix = 0; ix < widthSegments; ix++) {
      const a = iy * row + ix
      const c = a + row
      b.idx.push(a, c, a + 1, a + 1, c, c + 1)
    }
  }
  return finish(b)
}

/** merge several MeshData into one (positions/normals/uvs/colors/indices) */
export function mergeMeshData(parts: MeshData[]): MeshData {
  if (parts.length === 0) return emptyMesh()
  let vCount = 0
  let iCount = 0
  for (const p of parts) {
    vCount += p.positions.length / 3
    iCount += p.indices.length
  }
  const positions = new Float32Array(vCount * 3)
  const normals = new Float32Array(vCount * 3)
  const uvs = new Float32Array(vCount * 2)
  const colors = new Float32Array(vCount * 3)
  const indices = new Uint32Array(iCount)
  let vo = 0
  let io = 0
  for (const p of parts) {
    positions.set(p.positions, vo * 3)
    normals.set(p.normals, vo * 3)
    uvs.set(p.uvs, vo * 2)
    colors.set(p.colors, vo * 3)
    for (let i = 0; i < p.indices.length; i++) indices[io + i] = p.indices[i] + vo
    vo += p.positions.length / 3
    io += p.indices.length
  }
  return { positions, normals, uvs, colors, indices }
}
