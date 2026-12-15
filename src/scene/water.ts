/**
 * The sea.
 *
 * Vertex side: seven Gerstner waves (the same table the CPU core integrates, so
 * probes and pixels agree) plus the authored hero wave — a skewed standing
 * crest whose lip is thrown forward as the film reaches 7.46 s.
 *
 * Fragment side: fresnel sky reflection, a low sun with a broken glitter path,
 * cheap but well-behaved subsurface transmission (the "sun shines through the
 * wave" beat), whitewater from the fold/jacobian of the surface, and a separate
 * branch for the look from under the surface (Snell's window, aeration haze).
 */

import * as THREE from 'three'
import type { OceanCore, Wave } from '../core/ocean'
import { NUM_WAVES } from '../core/ocean'

const VERT = /* glsl */ `
precision highp float;

uniform vec4 uWaveA[${NUM_WAVES}]; // dirx, dirz, amp, k
uniform vec4 uWaveB[${NUM_WAVES}]; // steep, phase, omega, len
uniform float uTime;
uniform float uWallAmp;
uniform float uWallLip;
uniform float uCrestX;
uniform float uCrestZ;
uniform float uWallWidth;

// the GPU ocean: a height/foam field computed in WebGPU and handed over as a
// float texture. uSimOn == 0 keeps the analytic wave, so the shader stays
// usable on machines without WebGPU.
uniform sampler2D uSimTex;
uniform float uSimOn;
uniform vec2 uSimOrigin;
uniform float uSimSize;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vFoam;
varying float vHeight;
varying vec2 vSimUv;
varying float vSimMask;

float wallShape(float u) {
  // steep front face, long back: the water piles up on the side that breaks
  float w = u < 0.0 ? 1.75 : 1.0;
  float a = u * w;
  return exp(-a * a) * (1.0 - 0.22 * u);
}

float wallHeightAt(vec2 p) {
  float u = (p.x - uCrestX) / uWallWidth;
  float zn = p.y / uCrestZ;
  return uWallAmp * exp(-zn * zn) * wallShape(u);
}

void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vec2 p = wp.xz;

  // --- simulated surface ---------------------------------------------------
  float simMask = 0.0;
  float simH = 0.0;
  vec2 simUv = vec2(0.0);
  if (uSimOn > 0.5) {
    simUv = (p - uSimOrigin) / uSimSize;
    vec2 edge = smoothstep(vec2(0.0), vec2(0.06), simUv) * smoothstep(vec2(0.0), vec2(0.06), 1.0 - simUv);
    simMask = edge.x * edge.y;
    if (simMask > 0.002) simH = texture2D(uSimTex, simUv).x;
  }
  vSimUv = simUv;
  vSimMask = simMask;

  vec3 disp = vec3(0.0);
  // gerstner tangents
  float px_x = 1.0, px_y = 0.0, px_z = 0.0;
  float pz_x = 0.0, pz_y = 0.0, pz_z = 1.0;
  float jxx = 1.0, jzz = 1.0, jxz = 0.0;

  for (int i = 0; i < ${NUM_WAVES}; i++) {
    vec4 a = uWaveA[i];
    vec4 b = uWaveB[i];
    float amp = a.z;
    float k = a.w;
    float steep = b.x;
    float omega = b.z;
    float f = k * dot(a.xy, p) - omega * uTime + b.y;
    float s = sin(f);
    float c = cos(f);
    float q = steep * amp / max(k, 1e-4);
    q = steep * amp * 0.9;
    disp.x += q * a.x * c;
    disp.z += q * a.y * c;
    disp.y += amp * s;

    px_x -= q * k * a.x * a.x * s;
    px_y += amp * k * a.x * c;
    px_z -= q * k * a.x * a.y * s;
    pz_x -= q * k * a.x * a.y * s;
    pz_y += amp * k * a.y * c;
    pz_z -= q * k * a.y * a.y * s;

    jxx -= q * k * a.x * a.x * s;
    jzz -= q * k * a.y * a.y * s;
    jxz -= q * k * a.x * a.y * s;
  }

  // hero wall
  float wu = (p.x - uCrestX) / uWallWidth;
  float zn = p.y / uCrestZ;
  float zf = exp(-zn * zn);
  float shape = wallShape(wu);
  float ww = wu < 0.0 ? 1.75 : 1.0;
  float aa = wu * ww;
  float dshape = exp(-aa * aa) * (-2.0 * wu * ww * ww * (1.0 - 0.22 * wu) - 0.22);
  float wallY = uWallAmp * zf * shape;
  float wallDX = uWallAmp * zf * dshape / uWallWidth;
  float wallDZ = uWallAmp * shape * (-2.0 * zn / uCrestZ) * zf;

  disp.y += wallY;

  // the lip: as the wave reaches the end of its life the crest is thrown forward
  float lx = (p.x - uCrestX - 3.0) / 10.0;
  float lipBand = exp(-lx * lx) * zf;
  disp.x += -uWallLip * 8.0 * lipBand;
  disp.y += uWallLip * 1.4 * lipBand;

  wp += disp;

  // analytic gerstner normal
  vec3 Px = vec3(px_x, px_y, px_z);
  vec3 Pz = vec3(pz_x, pz_y, pz_z);
  vec3 n = normalize(cross(Pz, Px));
  // fold the wall's height gradient in
  n = normalize(n + vec3(-wallDX, 0.0, -wallDZ));

  float J = jxx * jzz - jxz * jxz;
  float fold = 1.0 - smoothstep(0.02, 0.42, J);
  float wallSteep = clamp(length(vec2(wallDX, wallDZ)) * 0.9, 0.0, 1.0);
  // whitewater lives on the fold of the ambient sea, on the crest line of the
  // hero wave, and on the lip once it is thrown forward — not on the whole face
  float cx = (p.x - uCrestX) / 9.0;
  float crestBand = exp(-cx * cx);
  vFoam = clamp(fold * 0.55 + wallSteep * 0.45 * crestBand + uWallLip * lipBand * 0.7, 0.0, 1.0);
  if (uWallAmp < 0.05) vFoam *= 0.35;

  vWorldPos = wp;
  vNormal = n;
  vHeight = wp.y;

  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`

const FRAG = /* glsl */ `
precision highp float;

uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunStrength;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uScatter;
uniform vec3 uFoamColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform sampler2D uFoamTex;
uniform float uTime;
uniform float uUnderwater;
uniform float uClarity;
uniform float uFoamAmount;
uniform float uWallAmp;
uniform float uWallLip;
uniform float uCrestX;
uniform float uWallWidth;
uniform float uDbg;
uniform float uSimOn;
uniform sampler2D uSimTex;
uniform vec2 uSimTexel;
uniform float uSimDx;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uExposure;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying float vFoam;
varying float vHeight;
varying vec2 vSimUv;
varying float vSimMask;

// cheap value noise for the underwater "beaten air"
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float dist = length(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);

  if (uUnderwater < 0.5) {
    // fine wind ripple: two drifting noise fields tilted into the normal
    vec2 rp = vWorldPos.xz;
    float n1 = texture2D(uFoamTex, rp * 0.33 + vec2(uTime * 0.021, uTime * 0.013), 1.0).r;
    float n2 = texture2D(uFoamTex, rp * 0.11 - vec2(uTime * 0.012, uTime * 0.017), 1.0).r;
    float n3 = texture2D(uFoamTex, rp * 0.82 + vec2(-uTime * 0.03, uTime * 0.022), 1.5).r;
    vec2 slope = vec2(n1 - 0.5, n2 - 0.5) * 1.05 + vec2(n3 - 0.5) * 0.55;
    float atten = exp(-dist * 0.024);
    N = normalize(N + vec3(slope.x, 0.0, slope.y) * (0.35 + 0.65 * (1.0 - clamp(N.y, 0.0, 1.0))) * atten);
  }
  float simFoam = 0.0;
  if (uSimOn > 0.5 && vSimMask > 0.01) {
    // central differences on the height field give the true surface normal
    float hl = texture2D(uSimTex, vSimUv - vec2(uSimTexel.x, 0.0)).x;
    float hr = texture2D(uSimTex, vSimUv + vec2(uSimTexel.x, 0.0)).x;
    float hd = texture2D(uSimTex, vSimUv - vec2(0.0, uSimTexel.y)).x;
    float hu = texture2D(uSimTex, vSimUv + vec2(0.0, uSimTexel.y)).x;
    vec3 sn = normalize(vec3((hl - hr) * 0.5 / uSimDx, 1.0, (hd - hu) * 0.5 / uSimDx));
    N = normalize(mix(N, sn, vSimMask * 0.72));
    simFoam = texture2D(uSimTex, vSimUv).z * vSimMask;
  }
  if (!gl_FrontFacing) N = -N;

  vec3 col;
  float alpha = 1.0;

  if (uUnderwater < 0.5) {
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);

    vec3 R = reflect(-V, N);
    // a grazing sea reflects the horizon, but a lake of water is not a mirror of
    // cream sky: the reflection carries the water's own tint
    vec3 skyUp = mix(uSkyHorizon, uSkyZenith, pow(clamp(R.y, 0.0, 1.0), 0.35));
    // reflections that point down see the water, which is much darker
    vec3 skyDown = uDeep * 1.4;
    vec3 skyRefl = mix(skyUp, skyDown, clamp(-R.y * 3.5, 0.0, 1.0)) * 0.55;
    skyRefl = mix(skyRefl, skyRefl * vec3(0.55, 0.98, 0.90), 0.65);

    vec3 H = normalize(L + V);
    float specPow = mix(420.0, 70.0, vFoam);
    float spec = pow(max(dot(N, H), 0.0), specPow) * 2.6;
    float glint = texture2D(uFoamTex, vWorldPos.xz * 0.10 + vec2(uTime * 0.011, 0.0)).r;
    spec *= 0.25 + 1.9 * glint;

    // light that reaches the eye after crossing the body of the wave: the
    // column above this point is roughly what the sun ray has to cross, so the
    // crest glows and the deep face goes emerald, then black
    float back = pow(clamp(dot(-V, L) * 0.5 + 0.5, 0.0, 1.0), 2.2);
    float underCrest = max(0.0, uWallAmp + 0.6 - vHeight);
    vec3 trans = exp(-vec3(0.46, 0.135, 0.115) * underCrest);
    float thin = clamp(trans.g, 0.0, 1.0);
    // the body of the wave is not a slab: slow internal structure reads as the
    // light coming through moving water
    float body1 = texture2D(uFoamTex, vWorldPos.xz * 0.031 + vec2(0.0, vWorldPos.y * 0.045) + vec2(uTime * 0.008, -uTime * 0.005)).r;
    float body2 = texture2D(uFoamTex, vWorldPos.xz * 0.085 - vec2(vWorldPos.y * 0.09, 0.0) - vec2(uTime * 0.014, uTime * 0.010)).r;
    float inner = 0.55 + 0.75 * body1 + 0.35 * body2;
    vec3 sss = uScatter * back * trans * 1.8 * inner;

    // thick water (deep troughs, low on the wall) absorbs; thin crests glow
    float thickness = clamp(1.0 - vHeight * 0.075, 0.10, 1.0);
    vec3 body = mix(uShallow, uDeep, clamp(thickness * 1.25, 0.0, 1.0));
    float refl = fres * 0.62 * (1.0 - 0.55 * vFoam);
    col = body * (1.0 - refl) + skyRefl * refl;
    col += spec * uSunColor * uSunStrength;
    col += sss * uSunStrength;

    float fn = texture2D(uFoamTex, vWorldPos.xz * 0.155 + vec2(uTime * 0.012, -uTime * 0.009), 0.5).r;
    float fn2 = texture2D(uFoamTex, vWorldPos.xz * 0.58 - vec2(uTime * 0.03, uTime * 0.018), 1.5).r;
    // whitewater: the fold of the surface, the top of the crest, and the lip
    float crestNorm = clamp(vHeight / max(uWallAmp, 0.6), 0.0, 1.6);
    // with the simulated field running it brings its own whitewater, so the
    // analytic crest cap stands down (it was tuned for the analytic wave and
    // painted the whole simulated plateau white)
    float crestFoam = smoothstep(0.84, 1.0, crestNorm) * smoothstep(0.2, 1.2, uWallAmp) * (1.0 - uSimOn);
    // where the simulated field saturates (a basin of whitewater) break the lid
    // back into lace with a fast noise so it still reads as foam, not paint
    float fn3 = texture2D(uFoamTex, vWorldPos.xz * 1.65 + vec2(-uTime * 0.02, uTime * 0.05), 3.5).r;
    float simTerm = pow(simFoam, 1.9) * 1.05 * (0.40 + 0.98 * fn3);
    float foamMask = clamp(vFoam * (0.85 - 0.35 * uSimOn) + crestFoam * (0.15 + 1.30 * fn) * smoothstep(0.22, 0.78, fn2 * 0.6 + fn) + simTerm, 0.0, 1.0);
    float streaks = smoothstep(0.34, 0.98, fn * 0.85 + fn2 * 0.5);
    float foam = smoothstep(0.52, 1.02, foamMask + 0.16 * fn2) * (0.26 + 0.98 * streaks);
    foam = clamp(foam, 0.0, 1.0) * 0.92;
    col = mix(col, uFoamColor * (0.50 + 0.62 * uSunStrength), foam * uFoamAmount * 0.86);

    alpha = clamp(mix(0.965, 0.995, max(vFoam, foam)) - 0.13 * thin * back, 0.80, 1.0);

    if (uDbg > 0.5) {
      if (uDbg < 1.5) col = body;
      else if (uDbg < 2.5) col = skyRefl;
      else if (uDbg < 3.5) col = vec3(refl);
      else if (uDbg < 4.5) col = vec3(fres);
      else if (uDbg < 5.5) col = vec3(alpha);
      else if (uDbg < 6.5) col = vec3(vHeight * 0.08);
      else if (uDbg < 7.5) col = vec3(thin, back, clamp(dist / 100.0, 0.0, 1.0));
      else if (uDbg < 8.5) col = vec3(foam);
      else if (uDbg < 9.5) col = vec3(spec);
      else if (uDbg < 10.5) col = vec3(spec * uSunColor * uSunStrength);
      else if (uDbg < 11.5) col = sss;
      else if (uDbg < 12.5) col = trans;
      else col = vec3(thin);
      alpha = 1.0;
    }

    // hand over to the far-sea shell before the detailed mesh runs out
    float edgeFade = smoothstep(150.0, 178.0, max(abs(vWorldPos.x), abs(vWorldPos.z)));
    col = mix(col, uSkyHorizon * 0.55, edgeFade * 0.85);
    alpha *= 1.0 - edgeFade;

    // haze toward the horizon keeps the far sea from reading as a hard edge
    float hz = dist * 0.0072;
    float haze = 1.0 - exp(-pow(hz, 2.2));
    col = mix(col, uSkyHorizon * 1.02, haze * 0.92);
    alpha = mix(alpha, 1.0, haze);
  } else {
    // -------- from below: Snell's window in a bright, aerated ceiling -------
    float upness = clamp(dot(-V, N), 0.0, 1.0);
    float aperture = smoothstep(0.10, 0.85, upness);
    vec3 deepCol = mix(vec3(0.004, 0.016, 0.017), vec3(0.010, 0.040, 0.038), aperture);
    vec3 window = mix(vec3(0.012, 0.044, 0.042), vec3(0.105, 0.180, 0.155), aperture);
    col = mix(deepCol, window, aperture * 0.85);
    // shimmering refraction of the sky through the surface
    float sh = noise(vWorldPos.xz * 0.6 + vec2(uTime * 0.09, -uTime * 0.07));
    float sh2 = noise(vWorldPos.xz * 1.9 - vec2(uTime * 0.13, uTime * 0.05));
    col += vec3(0.032, 0.066, 0.060) * (sh * 0.6 + sh2 * 0.4) * aperture;
    // sun coming down through the broken surface
    float sus = pow(max(dot(reflect(V, N), -L), 0.0), 12.0);
    col += uSunColor * sus * 0.16;
    // the beaten air: soft luminous turbulence
    float air = noise(vWorldPos.xz * 0.18 + vec2(uTime * 0.02, uTime * 0.015));
    col += vec3(0.018, 0.055, 0.052) * air * (1.0 - aperture) * 0.55 * uClarity;
    // seen from below the surface is a translucent ceiling, not a wall
    alpha = clamp(0.42 - 0.30 * aperture, 0.10, 0.55);
  }

  // exponential-squared distance fog, matched to the scene fog colour
  float fogF = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
  col = mix(col, uFogColor, fogF);

  gl_FragColor = vec4(col * uExposure, alpha);
}
`

export interface WaterState {
  time: number
  wallAmp: number
  wallLip: number
  underwater: number
  clarity: number
  sunDir: THREE.Vector3
  sunStrength: number
  sunColor: THREE.Color
  fogColor: THREE.Color
  fogDensity: number
  exposure: number
  foamAmount: number
  calm: number
}

export class Water {
  readonly mesh: THREE.Mesh
  readonly far: THREE.Mesh
  readonly material: THREE.ShaderMaterial
  private readonly farMaterial: THREE.ShaderMaterial
  private readonly ocean: OceanCore

  constructor(ocean: OceanCore, foamTexture: THREE.Texture) {
    this.ocean = ocean
    const waves: Wave[] = ocean.waves
    const waveA = waves.map((w) => new THREE.Vector4(w.dx, w.dz, w.amp, (Math.PI * 2) / w.len))
    const waveB = waves.map((w) => new THREE.Vector4(w.steep, w.phase, OceanCoreOmega(w.len), w.len))

    const geometry = new THREE.PlaneGeometry(360, 360, 460, 460)
    geometry.rotateX(-Math.PI / 2)

    const uniforms: Record<string, THREE.IUniform> = {
      uWaveA: { value: waveA },
      uWaveB: { value: waveB },
      uTime: { value: 0 },
      uWallAmp: { value: 0 },
      uWallLip: { value: 0 },
      uCrestX: { value: ocean.crestX },
      uCrestZ: { value: ocean.crestZ },
      uWallWidth: { value: ocean.wallWidth },
      uSunDir: { value: new THREE.Vector3(1, 0.045, -0.16).normalize() },
      uSunColor: { value: new THREE.Color(1.0, 0.80, 0.58) },
      uSunStrength: { value: 1.0 },
      uDeep: { value: new THREE.Color(0.0042, 0.0098, 0.0102) },
      uShallow: { value: new THREE.Color(0.0145, 0.0455, 0.0365) },
      uScatter: { value: new THREE.Color(0.0105, 0.0405, 0.0295) },
      uFoamColor: { value: new THREE.Color(0.38, 0.47, 0.465) },
      uSkyZenith: { value: new THREE.Color(0.065, 0.081, 0.100) },
      uSkyHorizon: { value: new THREE.Color(0.134, 0.120, 0.089) },
      uFoamTex: { value: foamTexture },
      uUnderwater: { value: 0 },
      uClarity: { value: 0 },
      uFoamAmount: { value: 1 },
      uDbg: { value: 0 },
      uSimTex: { value: null },
      uSimOn: { value: 0 },
      uSimOrigin: { value: new THREE.Vector2(0, 0) },
      uSimSize: { value: 256 },
      uSimTexel: { value: new THREE.Vector2(1 / 256, 1 / 256) },
      uSimDx: { value: 1 },
      uFogColor: { value: new THREE.Color(0.012, 0.030, 0.030) },
      uFogDensity: { value: 0.006 },
      uExposure: { value: 1 },
    }

    this.material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    this.mesh = new THREE.Mesh(geometry, this.material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 1

    // far sea: a big, cheap shell that carries the horizon and the sun path
    const farGeo = new THREE.PlaneGeometry(12000, 12000, 1, 1)
    farGeo.rotateX(-Math.PI / 2)
    this.farMaterial = new THREE.ShaderMaterial({
      transparent: false,
      depthWrite: true,
      uniforms: {
        uSunDir: uniforms.uSunDir,
        uSunColor: uniforms.uSunColor,
        uSunStrength: uniforms.uSunStrength,
        uSkyHorizon: uniforms.uSkyHorizon,
        uDeep: uniforms.uDeep,
        uScatter: uniforms.uScatter,
        uUnderwater: uniforms.uUnderwater,
        uFogColor: uniforms.uFogColor,
        uExposure: uniforms.uExposure,
      },
      vertexShader: /* glsl */ `
        precision highp float;
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uSunStrength;
        uniform vec3 uSkyHorizon;
        uniform vec3 uDeep;
        uniform vec3 uScatter;
        uniform float uUnderwater;
        uniform vec3 uFogColor;
        uniform float uExposure;
        varying vec3 vWorldPos;
        void main() {
          vec3 V = normalize(vWorldPos - cameraPosition);
          float d = length(vWorldPos.xz - cameraPosition.xz);
          vec3 L = normalize(uSunDir);
          float toSun = pow(max(dot(normalize(vec2(V.x, V.z)), normalize(vec2(L.x, L.z))), 0.0), 26.0);
          vec3 base = mix(uSkyHorizon * 0.55, uDeep * 1.2, 0.28);
          vec3 col = mix(base, uSkyHorizon * 0.60, smoothstep(400.0, 5200.0, d));
          col += uSunColor * toSun * 0.22 * uSunStrength;
          col += uScatter * 0.03;
          col = mix(col, uFogColor, clamp(0.10 + smoothstep(120.0, 2600.0, d) * 0.55, 0.0, 0.8));
          col = mix(col, vec3(0.010, 0.040, 0.045) + uScatter * 0.05, uUnderwater);
          gl_FragColor = vec4(col * uExposure, 1.0);
        }
      `,
    })
    this.far = new THREE.Mesh(farGeo, this.farMaterial)
    this.far.position.y = -3.2
    this.far.renderOrder = 0
    this.far.frustumCulled = false
  }

  update(s: WaterState): void {
    const u = this.material.uniforms
    u.uTime.value = s.time
    u.uWallAmp.value = s.wallAmp
    u.uWallLip.value = s.wallLip
    u.uUnderwater.value = s.underwater
    u.uClarity.value = s.clarity
    u.uSunDir.value.copy(s.sunDir)
    u.uSunStrength.value = s.sunStrength
    u.uSunColor.value.copy(s.sunColor)
    u.uFogColor.value.copy(s.fogColor)
    u.uFogDensity.value = s.fogDensity
    u.uExposure.value = s.exposure
    u.uFoamAmount.value = s.foamAmount
    // the shallow tint follows the sea state: it settles once the wave lands
    u.uShallow.value.setRGB(0.0145 * s.calm, 0.0455 * s.calm, 0.0365 * s.calm)

    const fu = this.farMaterial.uniforms
    fu.uUnderwater.value = s.underwater
    fu.uFogColor.value.copy(s.fogColor)
    fu.uExposure.value = s.exposure
    fu.uSunDir.value.copy(s.sunDir)
    fu.uSunStrength.value = s.sunStrength
  }

  /** hand the GPU ocean over to the shader (called once the compute device is up) */
  setSim(sim: { texture: THREE.Texture; size: number; grid: number; originX: number; originZ: number } | null): void {
    const u = this.material.uniforms
    if (!sim) {
      u.uSimOn.value = 0
      return
    }
    u.uSimTex.value = sim.texture
    u.uSimOrigin.value.set(sim.originX, sim.originZ)
    u.uSimSize.value = sim.size
    u.uSimTexel.value.set(1 / sim.grid, 1 / sim.grid)
    u.uSimDx.value = sim.size / sim.grid
    u.uSimOn.value = 1
  }

  /** CPU probe used by the director to keep the lens out of the water */
  surfaceAt(x: number, z: number, time: number): number {
    return this.ocean.height(x, z, time)
  }
}

function OceanCoreOmega(len: number): number {
  const k = (Math.PI * 2) / len
  return Math.sqrt(9.81 * k)
}
