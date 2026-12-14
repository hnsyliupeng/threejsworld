/**
 * Sky dome — a cheap analytic atmosphere tuned to the film's hazy, low-sun,
 * backlit palette, and a completely different dome under the surface (the
 * underside of the sea, which the camera sees after 7.46 s).
 */

import * as THREE from 'three'

const VERT = /* glsl */ `
precision highp float;
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const FRAG = /* glsl */ `
precision highp float;
uniform vec3 uSunDir;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunColor;
uniform float uSunStrength;
uniform float uUnderwater;
uniform float uTime;
uniform float uExposure;
varying vec3 vDir;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  vec3 d = normalize(vDir);
  vec3 L = normalize(uSunDir);
  float sd = max(dot(d, L), 0.0);

  // above the surface: dusty horizon, cooler zenith, wide warm sun bloom
  float up = pow(clamp(d.y, 0.0, 1.0), 0.55);
  vec3 col = mix(uHorizon, uZenith, up);
  col += uSunColor * pow(sd, 6.0) * 0.20 * uSunStrength;
  col += uSunColor * pow(sd, 260.0) * 0.42 * uSunStrength;
  // sun disc
  col += uSunColor * smoothstep(0.99950, 0.99992, sd) * 1.7 * uSunStrength;

  // thin haze bands drifting over the low sun
  float band = noise(vec2(atan(d.z, d.x) * 2.4 + uTime * 0.01, d.y * 26.0));
  col += vec3(0.020, 0.018, 0.015) * band * smoothstep(0.32, 0.0, abs(d.y - 0.16)) * 1.2;

  // near the horizon the haze thickens into the sea's own colour
  col = mix(col, uHorizon * 1.04, smoothstep(0.06, -0.02, d.y) * 0.9);

  // below the surface: a luminous, beating ceiling
  float down = clamp(-d.y, 0.0, 1.0);
  float turb = noise(d.xz * 7.0 + vec2(uTime * 0.15, -uTime * 0.11)) * 0.5
             + noise(d.xz * 19.0 - vec2(uTime * 0.23, uTime * 0.19)) * 0.5;
  vec3 uw = mix(vec3(0.030, 0.110, 0.108), vec3(0.006, 0.026, 0.032), pow(down, 0.7));
  uw += vec3(0.030, 0.070, 0.068) * turb * (1.0 - down) * 1.1;
  col = mix(col, uw, uUnderwater);

  gl_FragColor = vec4(col * uExposure, 1.0);
}
`

export interface SkyState {
  sunDir: THREE.Vector3
  sunStrength: number
  underwater: number
  exposure: number
  time: number
}

export class Sky {
  readonly mesh: THREE.Mesh
  readonly material: THREE.ShaderMaterial

  constructor() {
    const uniforms = {
      uSunDir: { value: new THREE.Vector3(1, 0.045, -0.16).normalize() },
      uZenith: { value: new THREE.Color(0.065, 0.081, 0.100) },
      uHorizon: { value: new THREE.Color(0.134, 0.120, 0.089) },
      uSunColor: { value: new THREE.Color(1.0, 0.78, 0.55) },
      uSunStrength: { value: 1 },
      uUnderwater: { value: 0 },
      uTime: { value: 0 },
      uExposure: { value: 1 },
    }
    this.material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(3800, 48, 24), this.material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -10
  }

  update(s: SkyState): void {
    const u = this.material.uniforms
    u.uSunDir.value.copy(s.sunDir)
    u.uSunStrength.value = s.sunStrength
    u.uUnderwater.value = s.underwater
    u.uExposure.value = s.exposure
    u.uTime.value = s.time
  }
}
