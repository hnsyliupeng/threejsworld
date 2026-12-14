/**
 * Framing report: where the whale actually lands on screen at each of the six
 * shot marks, with the same director maths the stage uses (including the final
 * eye blend).  Run with `npm run framing`.
 */
import * as THREE from 'three'
import * as TL from '../src/film/timeline'
import { WhaleRig } from '../src/scene/whale'
import { makeSkinTextures } from '../src/scene/textures'
import { OceanCore } from '../src/core/ocean'

const ocean = new OceanCore(0x5ea)
const sunDir = new THREE.Vector3(1, 0.045, -0.16).normalize()
const skin = makeSkinTextures(64)
const rig = new WhaleRig(skin)
const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 6000)

for (const shot of TL.SHOTS) {
  const T = shot.t
  const pose = TL.cameraPose(T)
  const eye = new THREE.Vector3(...pose.eye)
  const at = new THREE.Vector3(...pose.at)
  const wp = TL.whalePos(T)
  const whalePos = new THREE.Vector3(...wp)

  rig.group.position.copy(whalePos)
  rig.group.quaternion.setFromEuler(new THREE.Euler(TL.whaleRoll(T), TL.whaleYaw(T), TL.whalePitch(T), 'YZX'))
  rig.update({
    position: whalePos,
    yaw: TL.whaleYaw(T),
    pitch: TL.whalePitch(T),
    roll: TL.whaleRoll(T),
    time: TL.simTime(T),
    effort: 1,
    gaze: TL.gaze(T),
    lookDir: new THREE.Vector3(0, 0, 1),
  })
  rig.group.updateMatrixWorld(true)

  const eyeWorld = rig.eyeWorld(new THREE.Vector3())
  const snout = rig.snoutWorld(new THREE.Vector3())
  const eyeBlend = Math.max(0, Math.min(1, (T - 8.55) / 0.85))
  const e = Math.min(1, Math.max(0, (T - 8.55) / 0.85))
  const smooth = e * e * (3 - 2 * e)
  if (smooth > 0) {
    at.lerp(eyeWorld, smooth)
    eye.lerp(eyeWorld.clone().add(new THREE.Vector3(-1.75, 0.18, -2.05)), smooth * 0.72)
  }

  camera.position.copy(eye)
  camera.lookAt(at)
  camera.fov = pose.fov
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld(true)

  const ndc = (v: THREE.Vector3) => v.clone().project(camera)
  const nc = ndc(whalePos)
  const ne = ndc(eyeWorld)
  const ns = ndc(snout)
  const dist = camera.position.distanceTo(whalePos)
  const eyeDist = camera.position.distanceTo(eyeWorld)
  const lengthDeg = (2 * Math.atan(8 / dist) * 180) / Math.PI
  const inFrame = (v: THREE.Vector3) => Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1

  // where the crest and the sun land on screen
  ocean.wallAmp = TL.wallAmp(T)
  ocean.wallLip = TL.wallLip(T)
  const crestH = ocean.height(0, 0, TL.simTime(T))
  const crestNdc = ndc(new THREE.Vector3(0, crestH, 0))
  const sunNdc = ndc(camera.position.clone().add(sunDir.clone().multiplyScalar(2000)))
  const crestTop = ndc(new THREE.Vector3(0, ocean.height(0, 0, TL.simTime(T)), 0))

  console.log(
    `${T.toFixed(1)}s ${shot.title.padEnd(13)} fov ${pose.fov.toFixed(0).padStart(2)}  ` +
      `body ${inFrame(nc) ? 'IN ' : 'OUT'} (${nc.x.toFixed(2)},${nc.y.toFixed(2)})  ` +
      `eye ${inFrame(ne) ? 'IN ' : 'OUT'} (${ne.x.toFixed(2)},${ne.y.toFixed(2)})  ` +
      `snout ${inFrame(ns) ? 'IN ' : 'OUT'}  d=${dist.toFixed(1)}m eyeD=${eyeDist.toFixed(2)}m ` +
      `~${lengthDeg.toFixed(0)}° long  | crest y=${crestH.toFixed(1)}m ndc(${crestNdc.x.toFixed(2)},${crestNdc.y.toFixed(2)}) ` +
      `sun ndc(${sunNdc.x.toFixed(2)},${sunNdc.y.toFixed(2)}) behind=${sunNdc.y < crestTop.y ? 'YES' : 'no'}`,
  )
  void eyeBlend
}
