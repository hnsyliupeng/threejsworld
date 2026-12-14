/**
 * The school — 1,800 fish suspended inside the standing wave, the detail that
 * tells you the emerald wall is a body of water and not a sheet of glass.
 * Instanced silhouettes, deterministic orbits, no animation data.
 */

import * as THREE from 'three'
import { SplitMix64 } from '../core/rng'

export class FishSchool {
  readonly mesh: THREE.InstancedMesh
  private readonly count: number
  private readonly phase: Float32Array
  private readonly radius: Float32Array
  private readonly height: Float32Array
  private readonly speed: Float32Array
  private readonly scale: Float32Array
  private readonly tmp = new THREE.Object3D()

  constructor(count = 1800) {
    this.count = count
    const geo = new THREE.SphereGeometry(1, 6, 4)
    geo.scale(0.16, 0.042, 0.038)

    const mat = new THREE.MeshStandardMaterial({
      color: 0x0d1a1e,
      roughness: 0.32,
      metalness: 0.55,
      envMapIntensity: 0.8,
    })
    this.mesh = new THREE.InstancedMesh(geo, mat, count)
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 0

    this.phase = new Float32Array(count)
    this.radius = new Float32Array(count)
    this.height = new Float32Array(count)
    this.speed = new Float32Array(count)
    this.scale = new Float32Array(count)

    const rng = new SplitMix64(0x1f15)
    for (let i = 0; i < count; i++) {
      this.phase[i] = rng.range(0, Math.PI * 2)
      this.radius[i] = rng.range(1.2, 5.5)
      this.height[i] = rng.range(-1.0, 5.0)
      this.speed[i] = rng.range(0.05, 0.22) * (rng.next() < 0.5 ? 1 : -1)
      this.scale[i] = rng.range(0.28, 0.58)
    }
    this.update(0, 1)
  }

  update(time: number, visibleAmount: number): void {
    const t = this.tmp
    for (let i = 0; i < this.count; i++) {
      const a = this.phase[i] + time * this.speed[i]
      const r = this.radius[i] * (0.85 + 0.15 * Math.sin(time * 0.3 + this.phase[i]))
      const x = -2.0 + Math.cos(a) * r * 0.55
      const z = Math.sin(a) * r
      const y = this.height[i] + Math.sin(a * 2.0 + this.phase[i]) * 0.6
      t.position.set(x, y, z)
      // face along the tangent of the orbit
      t.rotation.set(0, -a + (this.speed[i] > 0 ? Math.PI / 2 : -Math.PI / 2), Math.sin(a * 3 + i) * 0.2)
      const s = this.scale[i]
      t.scale.set(s, s, s)
      t.updateMatrix()
      this.mesh.setMatrixAt(i, t.matrix)
    }
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.visible = visibleAmount > 0.02
    const mat = this.mesh.material as THREE.MeshStandardMaterial
    mat.opacity = 1
    mat.transparent = false
  }
}
