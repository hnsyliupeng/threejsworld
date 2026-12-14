/**
 * Headless self-test for the numeric / geometry core.
 *
 * The build sandbox has no GPU, so this exercises everything that does not need
 * a WebGL context: the procedural whale mesh, the ocean field, the spray
 * integrator, the DSP buffers, the director curves and every camera pose across
 * the 9.8 s film.  Run it with `npm run test:core`.
 */
import * as THREE from 'three'
import { buildWhale, mergeMeshData, sphereData } from '../src/core/whale'
import { OceanCore, packWaves } from '../src/core/ocean'
import { SprayCore } from '../src/core/spray'
import * as TL from '../src/film/timeline'
import { pchip } from '../src/film/curve'
import { bubbleSample, whaleCallSample, whitewaterSample, reverbIR, minnaertHz } from '../src/core/audio'
import { Water } from '../src/scene/water'
import { Sky } from '../src/scene/sky'
import { WhaleRig } from '../src/scene/whale'
import { FishSchool } from '../src/scene/fish'
import { makeFoamTexture, makeSkinTextures, makeSpriteTexture } from '../src/scene/textures'

let failures = 0
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures++
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`)
}
function finite(arr: ArrayLike<number>): boolean {
  for (let i = 0; i < arr.length; i++) if (!Number.isFinite(arr[i])) return false
  return true
}

// ---------------------------------------------------------------- geometry --
const model = buildWhale()
const body = model.body
check('whale body has vertices', body.positions.length > 3 * 18000, `${body.positions.length / 3} verts`)
check('whale body is finite', finite(body.positions) && finite(body.normals))
check('whale indices in range', body.indices.every((i) => i < body.positions.length / 3))
check('whale flukes built', model.flukes.positions.length > 3 * 500, `${model.flukes.positions.length / 3} verts`)

check(
  'whale length sane',
  Math.abs(model.length - 16) < 1e-6 && model.snoutLocal[0] > model.flukeLocal[0],
  `${model.length} m nose→fluke`,
)

const sphere = sphereData(1, 12, 8)
check('sphere data built', sphere.positions.length === 13 * 9 * 3)
const merged = mergeMeshData([sphere, sphere])
check('merge doubles vertex count', merged.indices.length === sphere.indices.length * 2)

// flipper / snout extents: the animal should be roughly 16 m long, 3.2 m girth
let minX = Infinity, maxX = -Infinity, maxY = -Infinity, minY = Infinity, maxZ = -Infinity
for (let i = 0; i < body.positions.length; i += 3) {
  minX = Math.min(minX, body.positions[i]); maxX = Math.max(maxX, body.positions[i])
  minY = Math.min(minY, body.positions[i + 1]); maxY = Math.max(maxY, body.positions[i + 1])
  maxZ = Math.max(maxZ, body.positions[i + 2])
}
check('body spans the full length', maxX - minX > 15 && maxX - minX < 22, `${(maxX - minX).toFixed(2)} m`)
check('flippers reach out', maxZ > 2.6, `half span ${maxZ.toFixed(2)} m`)
check('body height plausible', maxY - minY > 2.2 && maxY - minY < 6, `${(maxY - minY).toFixed(2)} m`)

// ------------------------------------------------------------------ ocean ---
const ocean = new OceanCore(0x5ea)
ocean.wallAmp = 5
const packed = packWaves(ocean.waves)
check('wave pack length', packed.a.length === ocean.waves.length * 4)
check('7 ambient bands', ocean.waves.length === 7)
let hMin = Infinity, hMax = -Infinity
for (let x = -60; x <= 60; x += 2) {
  for (let z = -60; z <= 60; z += 2) {
    const h = ocean.height(x, z, 3)
    if (!Number.isFinite(h)) failures++
    hMin = Math.min(hMin, h)
    hMax = Math.max(hMax, h)
  }
}
check('sea height range', hMax - hMin > 2 && hMax < 14, `${hMin.toFixed(2)} .. ${hMax.toFixed(2)} m`)
ocean.wallAmp = 0
check('wall off == swell only', Math.abs(ocean.height(0, 0, 3) - ocean.swellHeight(0, 0, 3)) < 1e-9)
const s = ocean.sample(0, 0, 3)
check('normal normalized', Math.abs(Math.hypot(s.nx, s.ny, s.nz) - 1) < 1e-6)

// ------------------------------------------------------------------ spray ---
const spray = new SprayCore(20000, 0x51a7)
spray.emitCrest(ocean, 3, 4000)
spray.emitImpact(0, 0, 1)
spray.emitAeration(0, 0, 12, 1)
spray.emitWake(0, 4, 0, 0, 1, 0, 400)
for (let i = 0; i < 60; i++) spray.step(1 / 60, ocean, 3 + i / 60)
const census = spray.census()
check('spray lives', census.spray > 0 && census.mist >= 0, JSON.stringify(census))
const pos = new Float32Array(20000 * 3)
const alpha = new Float32Array(20000)
const size = new Float32Array(20000)
const col = new Float32Array(20000 * 3)
const written = spray.writeTo(pos, alpha, size, col)
check('spray streams into buffers', written > 0 && finite(pos.subarray(0, written * 3)))

// ------------------------------------------------------------------ audio ---
check('minnaert 1 cm ≈ 326 Hz', Math.abs(minnaertHz(0.01) - 326) < 1, `${minnaertHz(0.01).toFixed(1)} Hz`)
const bub = bubbleSample(0.01, 22050)
check('bubble buffer', bub.length > 64 && finite(bub))
const white = whitewaterSample(0.2, 22050)
check('whitewater buffer', white.length === Math.floor(0.2 * 22050) && finite(white))
const call = whaleCallSample(22050)
check('whale call length', Math.abs(call.length / 22050 - 3.2) < 0.01, `${(call.length / 22050).toFixed(2)} s`)
const [irl, irr] = reverbIR(22050, 1.0)
check('reverb IR stereo', irl.length === irr.length && irl.length === 22050)

// ----------------------------------------------------------------- curves ---
const curve = pchip([0, 1, 2], [0, 1, 0])
check('pchip no overshoot', curve(0.5) > 0 && curve(0.5) < 1 && curve(1.5) < 1, `${curve(0.5).toFixed(3)}`)
check('film clock monotone', TL.simTime(0) < TL.simTime(2) && TL.simTime(2) < TL.simTime(5) && TL.simTime(9.8) === 6.25)
check('lip hinge', Math.abs(TL.underwater(7.3)) < 1e-6 && TL.underwater(8.2) > 0.9)
check('blast peaks at the hinge', TL.blast(7.42) > TL.blast(7.0) && TL.blast(7.42) > TL.blast(8.5))

let poseOK = true
let minDist = Infinity
for (let T = 0; T <= 9.8; T += 0.05) {
  const p = TL.cameraPose(T)
  const wp = TL.whalePos(T)
  if (![...p.eye, ...p.at, ...wp].every(Number.isFinite)) poseOK = false
  if (p.fov < 20 || p.fov > 90) poseOK = false
  const d = Math.hypot(p.eye[0] - wp[0], p.eye[1] - wp[1], p.eye[2] - wp[2])
  minDist = Math.min(minDist, d)
}
check('camera poses finite', poseOK)
check('lens keeps out of the whale centre', minDist > 2.4, `closest ${minDist.toFixed(2)} m`)

// --------------------------------------------------------------- objects ----
const foam = makeFoamTexture(64)
const skin = makeSkinTextures(128)
const sprite = makeSpriteTexture(32)
check('procedural textures', !!foam.image && !!skin.albedo.image && !!sprite.image)

const water = new Water(ocean, foam)
water.update({
  time: 3,
  wallAmp: 5,
  wallLip: 0.2,
  underwater: 0,
  clarity: 0,
  sunDir: new THREE.Vector3(1, 0.15, -0.2).normalize(),
  sunStrength: 1,
  sunColor: new THREE.Color(1, 0.85, 0.6),
  fogColor: new THREE.Color(0.7, 0.65, 0.55),
  fogDensity: 0.003,
  exposure: 1,
  foamAmount: 1,
  calm: 1,
})
check('water geometry', (water.mesh.geometry.attributes.position.count ?? 0) > 100000)

const sky = new Sky()
sky.update({ sunDir: new THREE.Vector3(1, 0.1, 0).normalize(), sunStrength: 1, underwater: 0, exposure: 1, time: 1 })
check('sky dome', !!sky.mesh)

const rig = new WhaleRig(skin)
rig.update({
  position: new THREE.Vector3(0, 4, 0),
  yaw: Math.PI,
  pitch: 0.3,
  roll: 0,
  time: 2,
  effort: 1,
  gaze: 0.5,
  lookDir: new THREE.Vector3(1, 0, 0),
})
rig.group.updateMatrixWorld(true)
const eye = rig.eyeWorld(new THREE.Vector3())
check('eye transforms to world', Number.isFinite(eye.x) && Math.abs(eye.length()) < 40, `${eye.toArray().map((v) => v.toFixed(2)).join(', ')}`)

const fish = new FishSchool(120)
fish.update(3, 1)
check('fish instanced mesh', fish.mesh.count === 120 && fish.mesh.instanceMatrix.array.length === 120 * 16)

// ------------------------------------------------------------- the verdict --
console.log(`\n${failures === 0 ? 'all checks passed' : `${failures} check(s) failed`}`)
process.exit(failures === 0 ? 0 : 1)
