/**
 * Grade — a direct port of `render/post.py`'s AgX-like chain, done in one
 * shader pass: exposure, the dive white balance, lens droplets refracting the
 * frame, the log-encode / matrix-inset / polynomial-sigmoid tone curve, the teal
 * pull on saturated greens, the S-curve film finish, vignette and grain.
 */

import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'

const M = [0.842479, 0.0784336, 0.0792237, 0.0423303, 0.878468, 0.0791661, 0.0423757, 0.0784336, 0.879142]
const MI = invert3(M)

function invert3(m: number[]): number[] {
  const [a, b, c, d, e, f, g, h, i] = m
  const A = e * i - f * h
  const B = -(d * i - f * g)
  const C = d * h - e * g
  const det = a * A + b * B + c * C
  const id = 1 / det
  return [
    A * id, -(b * i - c * h) * id, (b * f - c * e) * id,
    B * id, (a * i - c * g) * id, -(a * f - c * d) * id,
    C * id, -(a * h - b * g) * id, (a * e - b * d) * id,
  ]
}

const f = (v: number) => v.toFixed(7)

const FRAG = /* glsl */ `
precision highp float;

uniform sampler2D tDiffuse;
uniform float uExposure;
uniform float uUW;
uniform float uTime;
uniform float uDroplet;
uniform float uBlast;
uniform float uVignette;
uniform float uGrain;
uniform float uCaustic;
uniform float uDbgRaw;
uniform vec2 uResolution;

varying vec2 vUv;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 agx(vec3 x) {
  const mat3 M = mat3(
    ${f(M[0])}, ${f(M[3])}, ${f(M[6])},
    ${f(M[1])}, ${f(M[4])}, ${f(M[7])},
    ${f(M[2])}, ${f(M[5])}, ${f(M[8])}
  );
  const mat3 Mi = mat3(
    ${f(MI[0])}, ${f(MI[3])}, ${f(MI[6])},
    ${f(MI[1])}, ${f(MI[4])}, ${f(MI[7])},
    ${f(MI[2])}, ${f(MI[5])}, ${f(MI[8])}
  );
  vec3 v = log2(max(M * x, vec3(1e-8)) / 0.18);
  v = clamp((v + 9.5) / 15.0, 0.0, 1.0);
  vec3 v2 = v * v;
  vec3 v4 = v2 * v2;
  vec3 y = 15.5 * v4 * v2 - 40.14 * v4 * v + 31.96 * v4 - 6.868 * v2 * v + 0.4298 * v2 + 0.1191 * v - 0.00232;
  y = clamp(Mi * y, 0.0, 1.0);
  float l = dot(y, vec3(0.2126, 0.7152, 0.0722));
  y = l + (y - l) * 1.42;
  y = clamp(y, 0.0, 1.0);
  float gx = max(0.0, y.g - max(y.r, y.b));
  y.b += 0.24 * gx;
  y.g -= 0.10 * gx;
  y = y + 0.95 * (y * y * (3.0 - 2.0 * y) - y);
  y = pow(clamp((y - 0.020) / 0.980, 0.0, 1.0), vec3(1.02));
  return y;
}

// droplets sitting on / flying past the lens: a hash grid of round lenses
vec2 droplets(vec2 uv, float t, float amount) {
  if (amount < 0.001) return uv;
  vec2 p = uv * uResolution / uResolution.y;
  vec2 grad = vec2(0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 cell = floor(p * 6.0) + vec2(float(i), float(j));
      float h = hash12(cell);
      float h2 = hash12(cell + 7.31);
      float h3 = hash12(cell + 3.77);
      // each cell carries one drop, drifting across the frame
      vec2 aspect = vec2(uResolution.x / uResolution.y, 1.0);
      vec2 c = vec2(h, h2) * aspect
             + vec2(sin(t * (0.4 + h3) + h * 31.4), cos(t * (0.3 + h) + h2 * 17.7)) * 0.35;
      vec2 d = p - c;
      float rad = mix(0.012, 0.075, h3) * (0.35 + amount);
      float dist = length(d);
      float m = smoothstep(rad, rad * 0.15, dist);
      grad += normalize(d + 1e-5) * m * (1.0 - dist / rad);
      // a bright rim where the drop bends the light
      grad += normalize(d + 1e-5) * smoothstep(rad * 0.92, rad, dist) * 0.35 * m;
    }
  }
  return uv + grad * 0.055 * amount;
}

void main() {
  vec2 uv = vUv;

  // lens droplets refract the frame (6.5 s pass and the lip blast)
  vec2 ruv = droplets(uv, uTime, clamp(uDroplet + uBlast * 0.8, 0.0, 1.4));
  float ca = 0.00035 + 0.0012 * clamp(uDroplet + uBlast, 0.0, 1.0);

  vec3 col;
  col.r = texture2D(tDiffuse, ruv + vec2(ca, 0.0)).r;
  col.g = texture2D(tDiffuse, ruv).g;
  col.b = texture2D(tDiffuse, ruv - vec2(ca, 0.0)).b;

  // look-dev probe: write the linear HDR value straight out (scaled) so a
  // screenshot can be read back as numbers without the tone curve in the way
  if (uDbgRaw > 0.5) {
    vec3 lin = clamp(col * 0.5, 0.0, 1.0);
    gl_FragColor = vec4(mix(1.055 * pow(lin, vec3(1.0 / 2.4)) - 0.055, lin * 12.92, step(lin, vec3(0.0031308))), 1.0);
    return;
  }

  col *= uExposure;

  // white balance for the dive: the water under the broken surface is cooler
  col *= vec3(1.0 + 0.10 * uUW, 1.0 + 0.16 * uUW, 1.0 - 0.22 * uUW);

  // a little extra caustic shimmer under water
  if (uCaustic > 0.001) {
    vec2 q = (uv - 0.5) * vec2(uResolution.x / uResolution.y, 1.0);
    float c = sin(q.x * 26.0 + uTime * 1.7) * sin(q.y * 19.0 - uTime * 1.3);
    float c2 = sin(q.x * 47.0 - uTime * 2.1) * sin(q.y * 38.0 + uTime * 1.1);
    col += vec3(0.02, 0.05, 0.05) * (0.5 + 0.5 * c * c2) * uCaustic;
  }

  col = max(col, vec3(0.0));
  col = agx(col);

  // vignette, like post.py's radial falloff
  vec2 vv = (uv - 0.5) * vec2(1.0, 0.8);
  float vr = dot(vv, vv) / 0.41;
  col *= pow(2.0, -uVignette * pow(max(vr, 0.0), 1.5));

  // grain
  float g = hash12(uv * uResolution + fract(uTime) * 431.7);
  col += (g - 0.5) * uGrain;

  col = clamp(col, 0.0, 1.0);
  // manual sRGB encode: the composite target is linear
  vec3 srgb = mix(1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, col * 12.92, step(col, vec3(0.0031308)));
  gl_FragColor = vec4(srgb, 1.0);
}
`

export class Grade {
  readonly composer: EffectComposer
  readonly bloom: UnrealBloomPass
  readonly pass: ShaderPass

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, width: number, height: number) {
    this.composer = new EffectComposer(renderer)
    this.composer.setSize(width, height)
    this.composer.addPass(new RenderPass(scene, camera))

    this.bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.22, 0.68, 1.05)
    this.composer.addPass(this.bloom)

    this.pass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uExposure: { value: 1 },
        uUW: { value: 0 },
        uTime: { value: 0 },
        uDroplet: { value: 0 },
        uBlast: { value: 0 },
        uVignette: { value: 0.65 },
        uGrain: { value: 0.022 },
        uCaustic: { value: 0 },
        uDbgRaw: { value: 0 },
        uResolution: { value: new THREE.Vector2(width, height) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: FRAG,
    })
    this.composer.addPass(this.pass)
  }

  setSize(width: number, height: number, pixelRatio = 1): void {
    this.composer.setPixelRatio(pixelRatio)
    this.composer.setSize(width, height)
    this.pass.uniforms.uResolution.value.set(width * pixelRatio, height * pixelRatio)
  }

  update(s: {
    exposure: number
    uw: number
    time: number
    droplet: number
    blast: number
    caustic: number
  }): void {
    const u = this.pass.uniforms
    u.uExposure.value = s.exposure
    u.uUW.value = s.uw
    u.uTime.value = s.time
    u.uDroplet.value = s.droplet
    u.uBlast.value = s.blast
    u.uCaustic.value = s.caustic
  }

  render(): void {
    this.composer.render()
  }
}
