/**
 * Whitewater on screen: one Points cloud that the spray core streams into.
 * Point sprites are procedural (a soft radial ramp), never billboard textures
 * loaded from disk, and the size is attenuated in world units so droplets keep
 * a physical scale when the lens moves.
 */

import * as THREE from 'three'
import type { SprayCore } from '../core/spray'

const VERT = /* glsl */ `
precision highp float;

attribute float aAlpha;
attribute float aSize;
attribute vec3 aColor;

uniform float uPixelScale;
uniform float uUnderwater;
uniform float uOpacity;

varying float vAlpha;
varying vec3 vColor;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = max(-mv.z, 0.05);
  gl_PointSize = max(1.0, aSize * uPixelScale / d);
  float fade = clamp(1.0 - d / 420.0, 0.0, 1.0);
  vAlpha = aAlpha * fade * uOpacity;
  vColor = aColor * mix(vec3(1.0), vec3(0.72, 0.92, 0.95), uUnderwater);
}
`

const FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uSprite;
uniform vec3 uTint;
uniform float uSoftness;

varying float vAlpha;
varying vec3 vColor;

void main() {
  vec4 s = texture2D(uSprite, gl_PointCoord);
  float a = s.a * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor * uTint, a * uSoftness);
}
`

export class SprayView {
  readonly points: THREE.Points
  readonly material: THREE.ShaderMaterial
  private readonly positions: Float32Array
  private readonly alphas: Float32Array
  private readonly sizes: Float32Array
  private readonly colors: Float32Array
  private readonly geo: THREE.BufferGeometry

  constructor(private readonly spray: SprayCore, sprite: THREE.Texture, capacity: number) {
    this.positions = new Float32Array(capacity * 3)
    this.alphas = new Float32Array(capacity)
    this.sizes = new Float32Array(capacity)
    this.colors = new Float32Array(capacity * 3)
    this.geo = new THREE.BufferGeometry()
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3))
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1))
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1))
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3))
    this.geo.setDrawRange(0, 0)
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 500)

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uSprite: { value: sprite },
        uPixelScale: { value: 900 },
        uUnderwater: { value: 0 },
        uOpacity: { value: 0.5 },
        uTint: { value: new THREE.Color(1.85, 1.92, 1.95) },
        uSoftness: { value: 0.55 },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
    })

    this.points = new THREE.Points(this.geo, this.material)
    this.points.frustumCulled = false
    this.points.renderOrder = 3
  }

  update(pixelScale: number, underwater: number): void {
    const n = this.spray.writeTo(this.positions, this.alphas, this.sizes, this.colors)
    this.geo.setDrawRange(0, n)
    this.geo.getAttribute('position').needsUpdate = true
    this.geo.getAttribute('aAlpha').needsUpdate = true
    this.geo.getAttribute('aSize').needsUpdate = true
    this.geo.getAttribute('aColor').needsUpdate = true
    this.material.uniforms.uPixelScale.value = pixelScale
    this.material.uniforms.uUnderwater.value = underwater
    this.material.uniforms.uOpacity.value = 0.5
  }
}

/** drifting suspended matter for the underwater macro — the water is never empty */
export class Motes {
  readonly points: THREE.Points
  private readonly pos: Float32Array
  private readonly base: Float32Array
  private readonly geo: THREE.BufferGeometry
  private readonly count: number

  constructor(count: number, sprite: THREE.Texture) {
    this.count = count
    this.pos = new Float32Array(count * 3)
    this.base = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const r = 2 + Math.random() * 26
      const a = Math.random() * Math.PI * 2
      const y = -9 + Math.random() * 12
      this.base[i * 3] = Math.cos(a) * r * 0.6
      this.base[i * 3 + 1] = y
      this.base[i * 3 + 2] = Math.sin(a) * r
      this.pos.set(this.base.subarray(i * 3, i * 3 + 3), i * 3)
    }
    const sizes = new Float32Array(count)
    const alphas = new Float32Array(count)
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      sizes[i] = 0.012 + Math.random() * 0.05
      alphas[i] = 0.15 + Math.random() * 0.5
      colors[i * 3] = 0.75
      colors[i * 3 + 1] = 0.93
      colors[i * 3 + 2] = 0.95
    }
    this.geo = new THREE.BufferGeometry()
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3))
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1))
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3))
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60)

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uSprite: { value: sprite },
        uPixelScale: { value: 900 },
        uUnderwater: { value: 1 },
        uOpacity: { value: 0.5 },
        uTint: { value: new THREE.Color(0.72, 0.92, 0.95) },
        uSoftness: { value: 0.6 },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    this.points = new THREE.Points(this.geo, material)
    this.points.renderOrder = 4
    this.points.frustumCulled = false
  }

  update(time: number, underwater: number, pixelScale: number): void {
    const m = this.points.material as THREE.ShaderMaterial
    m.uniforms.uPixelScale.value = pixelScale
    m.uniforms.uOpacity.value = underwater
    const arr = this.pos
    for (let i = 0; i < this.count; i++) {
      const b = this.base
      arr[i * 3] = b[i * 3] + Math.sin(time * 0.21 + i) * 0.35
      arr[i * 3 + 1] = b[i * 3 + 1] + Math.sin(time * 0.13 + i * 0.7) * 0.22
      arr[i * 3 + 2] = b[i * 3 + 2] + Math.cos(time * 0.17 + i * 0.4) * 0.35
    }
    this.geo.getAttribute('position').needsUpdate = true
    this.points.visible = underwater > 0.02
  }

  /** follow the lens so the macro shot is always full of drifting matter */
  center(x: number, y: number, z: number): void {
    this.points.position.set(x, y, z)
  }
}
