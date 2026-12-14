/**
 * The whale in the scene: geometry from the procedural core, wet-skin material,
 * an articulated fluke group, and a dedicated eye assembly (globe, lid rim,
 * brow and concentric slack skin folds) because the last shot is a macro on it.
 */

import * as THREE from 'three'
import { buildWhale, sphereData } from '../core/whale'
import type { SkinTextures } from './textures'

function toGeometry(data: {
  positions: Float32Array
  normals: Float32Array
  uvs: Float32Array
  colors: Float32Array
  indices: Uint32Array
}): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(data.positions, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2))
  g.setAttribute('color', new THREE.BufferAttribute(data.colors, 3))
  g.setIndex(new THREE.BufferAttribute(data.indices, 1))
  g.computeBoundingSphere()
  return g
}

export interface WhalePose {
  position: THREE.Vector3
  yaw: number
  pitch: number
  roll: number
  /** simulation seconds, drives the fluke beat */
  time: number
  /** 0..1, how hard the animal is working */
  effort: number
  /** 0..1 — the eye turning to the lens */
  gaze: number
  /** world-space direction to the lens, for the eye aim */
  lookDir: THREE.Vector3
}

export class WhaleRig {
  readonly group = new THREE.Group()
  readonly bodyMesh: THREE.Mesh
  readonly flukePivot = new THREE.Group()
  readonly eyeGroup = new THREE.Group()
  readonly eyeLocal: THREE.Vector3
  readonly snoutLocal: THREE.Vector3
  private readonly eyeball = new THREE.Group()
  private readonly eyeAim = new THREE.Vector3(0, 0, 1)

  constructor(skin: SkinTextures) {
    const model = buildWhale()
    this.eyeLocal = new THREE.Vector3(...model.eyeLocal)
    this.snoutLocal = new THREE.Vector3(...model.snoutLocal)

    const bodyMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      map: skin.albedo,
      roughnessMap: skin.roughness,
      normalMap: skin.normal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.78,
      metalness: 0.0,
      clearcoat: 0.12,
      clearcoatRoughness: 0.6,
      sheen: 0.05,
      sheenColor: new THREE.Color(0.42, 0.5, 0.52),
      envMapIntensity: 0.7,
    })
    this.bodyMesh = new THREE.Mesh(toGeometry(model.body), bodyMat)
    this.bodyMesh.castShadow = false
    this.bodyMesh.receiveShadow = false
    this.group.add(this.bodyMesh)

    const flukeMat = bodyMat.clone()
    flukeMat.color = new THREE.Color(0.72, 0.74, 0.74)
    const flukes = new THREE.Mesh(toGeometry(model.flukes), flukeMat)
    this.flukePivot.position.set(...model.flukeLocal)
    flukes.position.set(-model.flukeLocal[0], -model.flukeLocal[1], -model.flukeLocal[2])
    this.flukePivot.add(flukes)
    this.group.add(this.flukePivot)

    // ---- eye assembly ---------------------------------------------------
    this.eyeGroup.position.copy(this.eyeLocal)
    const eyeDark = new THREE.MeshPhysicalMaterial({
      color: 0x090b10,
      roughness: 0.16,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    })
    const globe = new THREE.Mesh(toGeometry(sphereData(0.088, 28, 20)), eyeDark)
    this.eyeball.add(globe)

    const iris = new THREE.Mesh(
      new THREE.CircleGeometry(0.042, 24),
      new THREE.MeshPhysicalMaterial({ color: 0x241a12, roughness: 0.42, clearcoat: 0.6 }),
    )
    iris.position.z = 0.077
    this.eyeball.add(iris)

    const pupil = new THREE.Mesh(
      new THREE.CircleGeometry(0.019, 20),
      new THREE.MeshBasicMaterial({ color: 0x020304 }),
    )
    pupil.position.z = 0.079
    this.eyeball.add(pupil)
    // recess the globe into the socket
    this.eyeball.position.z = -0.03
    this.eyeGroup.add(this.eyeball)

    const skinMat = bodyMat.clone()
    skinMat.color = new THREE.Color(0.7, 0.72, 0.72)

    const lidRim = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.030, 10, 30), skinMat)
    lidRim.position.z = -0.012
    this.eyeGroup.add(lidRim)

    const brow = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.024, 8, 28), skinMat)
    brow.position.set(0.004, 0.012, -0.02)
    brow.rotation.z = 0.18
    brow.scale.set(1.0, 0.82, 1)
    this.eyeGroup.add(brow)

    for (let i = 0; i < 3; i++) {
      const r = 0.215 + i * 0.085
      const fold = new THREE.Mesh(new THREE.TorusGeometry(r, 0.014 - i * 0.002, 8, 34), skinMat)
      fold.position.z = -0.045 - i * 0.012
      fold.rotation.z = 0.1 + i * 0.05
      fold.rotation.x = 0.04 * (i - 1)
      fold.scale.set(1.0, 0.9 + i * 0.02, 1)
      this.eyeGroup.add(fold)
    }

    // orient the eye assembly out along the flank (+z side of the body)
    this.eyeGroup.rotation.y = -0.25
    this.group.add(this.eyeGroup)
  }

  update(pose: WhalePose): void {
    this.group.position.copy(pose.position)
    this.group.quaternion.setFromEuler(new THREE.Euler(pose.roll, pose.yaw, pose.pitch, 'YZX'))

    const beat = Math.sin(pose.time * 2.4) * 0.22 + Math.sin(pose.time * 1.1 + 1.2) * 0.08
    this.flukePivot.rotation.z = beat * (0.4 + 0.8 * pose.effort)
    this.flukePivot.rotation.y = Math.sin(pose.time * 1.7) * 0.06

    // the eye turning: rotate the globe so the iris slides toward the lens
    const local = pose.lookDir.clone().applyQuaternion(this.group.quaternion.clone().invert()).normalize()
    this.eyeAim.lerp(new THREE.Vector3(local.x, local.y, Math.max(0.2, local.z)), 0.15)
    const aim = this.eyeAim.clone().normalize()
    this.eyeball.rotation.y = -aim.x * 0.30 * pose.gaze
    this.eyeball.rotation.x = aim.y * 0.30 * pose.gaze
    this.eyeGroup.rotation.z = -aim.x * 0.05 * pose.gaze
  }

  eyeWorld(out: THREE.Vector3): THREE.Vector3 {
    out.copy(this.eyeLocal)
    this.eyeGroup.localToWorld(out)
    return out
  }

  snoutWorld(out: THREE.Vector3): THREE.Vector3 {
    out.copy(this.snoutLocal)
    this.group.localToWorld(out)
    return out
  }
}
