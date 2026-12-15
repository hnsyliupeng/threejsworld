/**
 * The beach — a shore break, seen from the sand.
 *
 * This is the second scene built on the same WebGPU height field as the film
 * (`src/sim/`). Instead of a wave-maker that servos a standing wall, the field
 * runs with a sloping bottom: the wave speed falls as the water shallows, the
 * swell steepens, and where it can no longer stand taller than 78 % of the
 * water under it the kernel dumps the excess as whitewater and lets the bore
 * ride in as a rolling sheet of foam. The foam then drifts shoreward instead of
 * downhill, which is what a wash does.
 *
 * The renderer is still three.js/WebGL: the field arrives as a small float
 * texture (the same throttled read-back the film uses), and everything here is
 * a shader over that texture plus the swash on the sand, which the CPU drives
 * from the field's height at the waterline.
 */

import * as THREE from 'three'
import { Grade } from './post'
import { Sky } from './sky'
import { makeFoamTexture } from './textures'

/** the geometry of this particular beach, in metres */
export const SHORE = {
  /** world z of the waterline */
  z: 24,
  /** depth gained per metre offshore */
  slope: 0.075,
  /** how fast the sand climbs above the waterline */
  sandSlope: 0.035,
}

export interface SimSource {
  texture: THREE.Texture
  size: number
  grid: number
  originX: number
  originZ: number
}

const WATER_VERT = /* glsl */ `
precision highp float;
uniform sampler2D uSimTex;
uniform float uSimOn;
uniform float uSimSize;
uniform vec2 uSimOrigin;
varying vec3 vWorld;
varying float vH;
varying float vFace;

float simAt(vec2 w) {
  if (uSimOn < 0.5) return 0.0;
  vec2 uv = (w - uSimOrigin) / uSimSize;
  if (uv.x < 0.002 || uv.y < 0.002 || uv.x > 0.998 || uv.y > 0.998) return 0.0;
  return texture2D(uSimTex, uv).x;
}

float simFoam0(vec2 w) {
  if (uSimOn < 0.5) return 0.0;
  vec2 uv = (w - uSimOrigin) / uSimSize;
  if (uv.x < 0.002 || uv.y < 0.002 || uv.x > 0.998 || uv.y > 0.998) return 0.0;
  return texture2D(uSimTex, uv).z;
}

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float h = simAt(wp.xz);
  float brk = smoothstep(0.22, 0.85, simFoam0(wp.xz));

  // where the surface drops fast toward the beach we are on the front of a
  // crest; where it is also high and breaking, the crest is tilted forward over
  // its own face. A single-valued height field cannot overturn, so this is the
  // authored stand-in for a lip — the silhouette of a wave about to fall.
  float off = 1.7;
  float hOff = simAt(wp.xz - vec2(0.0, off));    // offshore side
  float hShore = simAt(wp.xz + vec2(0.0, off));  // shoreward side
  float face = clamp((hOff - hShore) / off, 0.0, 1.8);
  float lift = smoothstep(0.0, 1.1, h);

  wp.z += face * lift * brk * 2.5;
  wp.y += h * (1.0 + 1.05 * brk) + face * lift * brk * 0.28;

  vFace = face * brk;
  vH = h;
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const WATER_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uSimTex;
uniform float uSimOn;
uniform float uSimSize;
uniform float uSimDx;
uniform vec2 uSimOrigin;
uniform sampler2D uFoamTex;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uFoamColor;
uniform float uTime;
uniform float uShoreZ;
uniform float uSlope;
uniform float uShoreWash;
varying vec3 vWorld;
varying float vH;
varying float vFace;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = noise(p) * 0.5;
  a += noise(p * 2.03 + 7.1) * 0.26;
  a += noise(p * 4.11 + 3.7) * 0.14;
  a += noise(p * 8.27 + 11.3) * 0.07;
  return a;
}
float simFoamAt(vec2 w) {
  if (uSimOn < 0.5) return 0.0;
  vec2 uv = (w - uSimOrigin) / uSimSize;
  if (uv.x < 0.002 || uv.y < 0.002 || uv.x > 0.998 || uv.y > 0.998) return 0.0;
  return texture2D(uSimTex, uv).z;
}

vec3 seaSky(vec3 R) {
  return mix(uSkyHorizon, uSkyZenith, pow(clamp(R.y, 0.0, 1.0), 0.42));
}

void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 L = normalize(uSunDir);
  float dist = length(cameraPosition - vWorld);

  // surface normal: the true slope of the height field, plus a wind ripple that
  // only survives close to the lens
  vec3 N = vec3(0.0, 1.0, 0.0);
  vec2 uv = (vWorld.xz - uSimOrigin) / uSimSize;
  if (uSimOn > 0.5 && uv.x > 0.003 && uv.y > 0.003 && uv.x < 0.997 && uv.y < 0.997) {
    float o = uSimDx * 1.5 / uSimSize;
    float hl = texture2D(uSimTex, uv - vec2(o, 0.0)).x;
    float hr = texture2D(uSimTex, uv + vec2(o, 0.0)).x;
    float hd = texture2D(uSimTex, uv - vec2(0.0, o)).x;
    float hu = texture2D(uSimTex, uv + vec2(0.0, o)).x;
    N = normalize(vec3((hl - hr) * 0.5 / (uSimDx * 1.5), 1.0, (hd - hu) * 0.5 / (uSimDx * 1.5)));
  }
  vec2 rp = vWorld.xz;
  float n1 = texture2D(uFoamTex, rp * 0.21 + vec2(uTime * 0.020, uTime * 0.014), 1.0).r;
  float n2 = texture2D(uFoamTex, rp * 0.07 - vec2(uTime * 0.010, uTime * 0.016), 1.0).r;
  float atten = exp(-dist * 0.010) / (1.0 + dist * 0.035);
  N = normalize(N + vec3(n1 - 0.5, 0.0, n2 - 0.5) * 1.35 * atten);

  // the leaning face has a steeper normal than the field's own slope
  if (vFace > 0.01) {
    N = normalize(vec3(N.x * (1.0 + 0.5 * vFace), N.y * (1.0 - 0.55 * vFace), N.z + 0.75 * vFace));
  }

  float depth = max(0.0, (uShoreZ - vWorld.z) * uSlope);
  float waterDepth = max(0.0, depth + vH);

  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
  // a sheet a few centimetres deep is not a mirror: the broken surface scatters
  // most of the sky away and the sand under it shows through instead
  float sheetF = mix(0.28, 1.0, smoothstep(0.10, 1.20, max(0.0, (uShoreZ - vWorld.z) * uSlope + vH)));
  fres *= sheetF;

  // body colour: turquoise over sand, deep blue offshore
  vec3 body = mix(uShallow, uDeep, smoothstep(0.25, 5.0, waterDepth));
  // light coming through the back of a crest: the lip glows, the trough does not
  float crest = clamp(vH / 1.5, 0.0, 1.2) * smoothstep(0.15, 1.1, waterDepth);
  body += uShallow * crest * crest * 0.55 + uShallow * 0.05;
  body *= 0.50 + 0.62 * clamp(dot(N, L), 0.0, 1.0);

  vec3 R = reflect(-V, N);
  // the reflected sky is dimmed and blued by the water in front of it: without
  // this the sea is a mirror of the sky all the way to the horizon and reads as
  // pale haze instead of deep water
  vec3 refl = mix(seaSky(R), uDeep * 3.0 + uSkyHorizon * 0.12, 0.46) * mix(0.16, 0.72, fres);
  vec3 col = mix(body, refl, fres * 0.80);

  // sun: a tight glint plus a broad sheen of the whole sky
  vec3 H = normalize(L + V);
  float spec = pow(clamp(dot(N, H), 0.0, 1.0), 320.0);
  col += uSunColor * spec * 3.4;
  col += uSunColor * pow(clamp(dot(N, H), 0.0, 1.0), 24.0) * 0.10;

  // whitewater: the field's foam, broken into lace, plus the sheet of wash
  // where the bore runs out over the sand
  // whitewater: the field decides where, world-space fbm decides how it breaks
  // up, so the pattern does not tile into visible squares at distance
  vec2 fp = vec2(vWorld.x * 0.13, vWorld.z * 0.30);
  float fn = fbm(fp + vec2(uTime * 0.030, -uTime * 0.055));
  float fn2 = fbm(fp * 2.7 - vec2(uTime * 0.05, uTime * 0.02));
  float fine = texture2D(uFoamTex, vWorld.xz * 1.7, 0.0).r * exp(-dist * 0.06);
  float cells = fbm(fp * 6.5 + vec2(-uTime * 0.09, uTime * 0.07));
  float simFoam = simFoamAt(vWorld.xz);
  float dzShore = vWorld.z - uShoreZ;                       // landward of the waterline
  float wash = smoothstep(0.30, 0.0, waterDepth) * uShoreWash * smoothstep(1.2, -2.5, dzShore);
  float foamRamp = simFoam * (0.30 + 1.25 * fn) * (0.55 + 0.70 * fn2)
                 + wash * (0.18 + 1.0 * fn2)
                 + fine * 0.05 * simFoam;
  float foam = smoothstep(0.30, 1.00, foamRamp);
  // bubbles break the sheet up: dense lace in the thick of it, holes at the edge
  foam *= 0.55 + 0.75 * cells;
  vec3 foamCol = uFoamColor * (0.62 + 0.42 * clamp(dot(N, L) * 0.5 + 0.7, 0.0, 1.0));
  col = mix(col, foamCol, foam);

  // a thin film of water over the sand is see-through
  float sheet = smoothstep(0.0, 0.26, waterDepth);
  vec3 sheetCol = uShallow * (1.05 + 0.85 * clamp(dot(N, L), 0.0, 1.0)) + uShallow * 0.10;
  col = mix(sheetCol, col, smoothstep(0.05, 0.5, waterDepth));
  float alpha = clamp(smoothstep(0.015, 0.42, waterDepth) * 0.92 + sheet * 0.58 + foam, 0.0, 1.0);
  if (waterDepth < -0.12) alpha = 0.0;
  // the far edge of the mesh melts into the horizon haze
  float far = smoothstep(420.0, 1400.0, dist);
  col = mix(col, uDeep * 2.6 + uSkyHorizon * 0.10, far * 0.85);

  gl_FragColor = vec4(col, alpha);
}
`

const SAND_VERT = /* glsl */ `
precision highp float;
uniform float uShoreZ;
uniform float uSandSlope;
varying vec3 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  // the beach climbs as it leaves the water
  wp.y += max(0.0, wp.z - uShoreZ) * uSandSlope;
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const SAND_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uFoamTex;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform float uTime;
uniform float uShoreZ;
uniform float uRunup;
uniform float uSwash;
uniform vec3 uSandDry;
uniform vec3 uSandWet;
varying vec3 vWorld;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  float dz = vWorld.z - uShoreZ;              // landward from the waterline
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 L = normalize(uSunDir);

  // sand: grain, wind ripples, a few darker shell fragments
  float grain = texture2D(uFoamTex, vWorld.xz * 3.1, 0.0).r;
  float rip = vWorld.z * 1.1 + noise(vWorld.xz * 0.9) * 9.0 + noise(vWorld.xz * 3.3) * 2.0;
  float ripple = sin(rip) * 0.5 + 0.5;
  float slopeZ = cos(rip) * 0.10;
  vec3 N = normalize(vec3(0.0, 1.0, -slopeZ));

  // the wet band: everything the last few washes reached, darker and glossy
  float wet = smoothstep(uRunup + 4.5, uRunup - 0.8, dz);
  vec3 base = mix(uSandDry, uSandWet, wet * 0.92);
  base *= 0.84 + 0.26 * grain + 0.055 * ripple;

  float ndl = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = base * (0.42 + 0.72 * ndl);
  col += uSkyHorizon * 0.10 * (0.5 + 0.5 * N.y);

  // wet sand is a mirror of the sky at grazing angles
  vec3 R = reflect(-V, N);
  float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
  // a wet surface is a broad sheen, not a mirror: the sky is smeared across it
  col += mix(uSkyHorizon, uSkyZenith, 0.35) * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0) * wet * 0.22;
  col = mix(col, mix(vec3(0.22, 0.235, 0.235), uSkyHorizon * 0.95, 0.45), wet * fres * 0.20);
  // a wet beach mirrors the sun along the waterline
  vec3 H = normalize(normalize(uSunDir) + V);
  col += uSunColor * pow(clamp(dot(normalize(vec3(0.0, 1.0, -slopeZ)), H), 0.0, 1.0), 90.0) * wet * 0.55;

  // the swash itself: a thin sheet of water with a lacy edge, and the backwash
  // pulling narrow streams back toward the sea
  float sheet = smoothstep(uRunup - 0.3, uRunup - 3.4, dz) * smoothstep(-1.2, 0.6, dz);
  float lace = texture2D(uFoamTex, vWorld.xz * 0.85 + vec2(0.0, -uTime * 0.35), 0.0).r;
  float lace2 = texture2D(uFoamTex, vWorld.xz * 2.6 + vec2(uTime * 0.2, -uTime * 0.9), 0.0).r;
  float edge = smoothstep(uRunup + 0.9, uRunup - 0.4, dz) * smoothstep(uRunup - 2.6, uRunup - 0.6, dz);
  float foam = clamp(sheet * (0.30 + 0.95 * lace) + edge * (0.55 + 0.75 * lace2), 0.0, 1.0);
  foam *= uSwash;
  vec3 foamCol = vec3(0.94, 0.97, 0.98) * (0.62 + 0.45 * ndl);
  col = mix(col, foamCol, clamp(foam, 0.0, 0.92));

  gl_FragColor = vec4(col, 1.0);
}
`

export class Beach {
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  readonly renderer: THREE.WebGLRenderer
  readonly grade: Grade
  readonly sky = new Sky()
  readonly water: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  readonly sand: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>

  /** metres the last wash reached up the sand */
  private runup = 3.2
  private swash = 0.55
  private targetRunup = 3.2
  private foamTex = makeFoamTexture(256, 7)
  private simOn = 0

  time = 0

  constructor(renderer: THREE.WebGLRenderer, width: number, height: number) {
    this.renderer = renderer
    this.scene.fog = null
    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 6000)
    // standing at the top of the wash, eye height, looking out to sea
    this.camera.position.set(0.5, 1.92 + 12 * SHORE.sandSlope, SHORE.z + 12)
    this.camera.lookAt(0.0, 0.86, -30)

    this.sky.material.uniforms.uZenith.value.setRGB(0.045, 0.140, 0.380)
    this.sky.material.uniforms.uHorizon.value.setRGB(0.185, 0.310, 0.450)
    this.sky.material.uniforms.uSunColor.value.setRGB(1.0, 0.94, 0.84)
    this.scene.add(this.sky.mesh)

    // ---------------------------------------------------------------- water
    // the plane runs from far offshore to behind the camera, so its near edge
    // never shows up as a line across the sand
    const waterGeo = new THREE.PlaneGeometry(900, 308, 430, 158)
    waterGeo.rotateX(-Math.PI / 2)
    waterGeo.translate(0, 0, -116) // z from -270 to +38
    const waterMat = new THREE.ShaderMaterial({
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uSimTex: { value: null },
        uSimOn: { value: 0 },
        uSimSize: { value: 200 },
        uSimDx: { value: 200 / 384 },
        uSimOrigin: { value: new THREE.Vector2(-100, -150) },
        uFoamTex: { value: this.foamTex },
        uSunDir: { value: new THREE.Vector3(-0.42, 0.70, 0.58).normalize() },
        uSunColor: { value: new THREE.Color(1.0, 0.96, 0.88) },
        uSkyZenith: { value: new THREE.Color(0.045, 0.140, 0.380) },
        uSkyHorizon: { value: new THREE.Color(0.185, 0.310, 0.450) },
        uDeep: { value: new THREE.Color(0.010, 0.048, 0.088) },
        uShallow: { value: new THREE.Color(0.030, 0.135, 0.130) },
        uFoamColor: { value: new THREE.Color(0.86, 0.91, 0.93) },
        uTime: { value: 0 },
        uShoreZ: { value: SHORE.z },
        uSlope: { value: SHORE.slope },
        uShoreWash: { value: 0.12 },
      },
    })
    this.water = new THREE.Mesh(waterGeo, waterMat)
    this.water.frustumCulled = false
    this.water.renderOrder = 1
    this.scene.add(this.water)

    // ----------------------------------------------------------------- sand
    const sandGeo = new THREE.PlaneGeometry(1100, 420, 220, 84)
    sandGeo.rotateX(-Math.PI / 2)
    sandGeo.translate(0, 0, SHORE.z - 26 + 210) // starts a little offshore, runs inland
    const sandMat = new THREE.ShaderMaterial({
      vertexShader: SAND_VERT,
      fragmentShader: SAND_FRAG,
      uniforms: {
        uFoamTex: { value: this.foamTex },
        uSunDir: { value: new THREE.Vector3(-0.42, 0.70, 0.58).normalize() },
        uSunColor: { value: new THREE.Color(1.0, 0.96, 0.88) },
        uSkyZenith: { value: new THREE.Color(0.045, 0.140, 0.380) },
        uSkyHorizon: { value: new THREE.Color(0.185, 0.310, 0.450) },
        uTime: { value: 0 },
        uShoreZ: { value: SHORE.z },
        uSandSlope: { value: SHORE.sandSlope },
        uRunup: { value: 3.2 },
        uSwash: { value: 0.55 },
        uSandDry: { value: new THREE.Color(0.072, 0.050, 0.032) },
        uSandWet: { value: new THREE.Color(0.078, 0.055, 0.036) },
      },
    })
    this.sand = new THREE.Mesh(sandGeo, sandMat)
    this.sand.frustumCulled = false
    this.sand.renderOrder = 0
    this.scene.add(this.sand)

    this.grade = new Grade(renderer, this.scene, this.camera, width, height)
  }

  /** bind the GPU field (null = run analytically, a flat sea) */
  setSim(sim: SimSource | null): void {
    // only the water shader reads the field; the sand only needs the wash
    const u = this.water.material.uniforms
    this.simOn = sim ? 1 : 0
    u.uSimTex.value = sim ? sim.texture : null
    u.uSimOn.value = sim ? 1 : 0
    if (sim) {
      u.uSimSize.value = sim.size
      u.uSimDx.value = sim.size / sim.grid
      u.uSimOrigin.value.set(sim.originX, sim.originZ)
    }
  }

  /** the field's height at the waterline this frame, feeding the swash */
  setWash(height: number, foam: number): void {
    this.targetRunup = 2.4 + Math.max(0, height) * 2.1 + foam * 2.6
  }

  update(dt: number, time: number): void {
    this.time = time
    // the wash runs up fast and drains slowly, like a real swash
    const k = this.targetRunup > this.runup ? 1 - Math.exp(-dt * 3.4) : 1 - Math.exp(-dt * 1.1)
    this.runup += (this.targetRunup - this.runup) * k
    this.swash = 0.55 + 0.45 * Math.min(1, this.targetRunup / 5)

    for (const set of [this.water.material.uniforms, this.sand.material.uniforms]) {
      set.uTime.value = time
    }
    this.water.material.uniforms.uShoreWash.value = this.swash
    this.sand.material.uniforms.uRunup.value = this.runup
    this.sand.material.uniforms.uSwash.value = this.swash

    this.sky.update({
      sunDir: this.water.material.uniforms.uSunDir.value,
      sunStrength: 1.0,
      underwater: 0,
      exposure: 1.0,
      time,
    })

    // a slow drift of the eye, and the horizon breathing with it
    const sway = Math.sin(time * 0.31) * 0.30 + Math.sin(time * 0.13 + 1.7) * 0.18
    const bob = Math.sin(time * 0.47) * 0.035 + Math.sin(time * 0.19 + 2.1) * 0.022
    this.camera.position.set(0.5 + sway, 1.92 + 12 * SHORE.sandSlope + bob, SHORE.z + 12)
    this.camera.lookAt(sway * 1.6, 0.86 + bob * 0.5, -30)

    this.grade.update({
      exposure: 0.74,
      uw: 0,
      time,
      droplet: 0,
      blast: 0,
      caustic: 0,
    })
  }

  resize(width: number, height: number, pixelRatio = 1): void {
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.grade.setSize(width, height, pixelRatio)
  }

  render(): void {
    this.grade.render()
  }

  /** look-dev: hide a layer to see what is actually drawing a band of pixels */
  showWater(on: boolean): void {
    this.water.visible = on
  }
  showSand(on: boolean): void {
    this.sand.visible = on
  }

  get simActive(): boolean {
    return this.simOn === 1
  }
}
