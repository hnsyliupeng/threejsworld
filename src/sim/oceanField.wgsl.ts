/**
 * WGSL for the GPU ocean.
 *
 * A lightweight height-field sea solved on the GPU: the linear wave equation on
 * a regular grid, with a `shoaling` term that slows the wave where the hero
 * crest stands so the front piles up, a wave-maker that servos a narrow band to
 * the film's target crest height, wind noise that keeps the surface alive, a
 * radial impulse where the whale's body crosses the surface, and a foam field
 * that is born where the surface folds or moves fast and then spreads and
 * decays.
 *
 * State per cell is vec4(h, v, foam, spare): height, vertical velocity, foam.
 * One dispatch per simulation substep, ping-ponging between two storage buffers.
 *
 * Note for anyone editing this: `pow(x, 2.0)` with a negative base is undefined
 * in WGSL as well — always square with a plain multiply.
 */

/** header shared by every entry point */
const PARAMS = /* wgsl */ `
struct Params {
  dt: f32,
  c2: f32,
  dx: f32,
  damping: f32,
  visc: f32,
  foamDecay: f32,
  foamDiff: f32,
  foamThresh: f32,
  crestX: f32,
  crestZ: f32,
  makerStrength: f32,
  crestTarget: f32,
  makerDamp: f32,
  makerHalfZ: f32,
  makerWidth: f32,
  windAmp: f32,
  time: f32,
  whaleX: f32,
  whaleZ: f32,
  whaleR: f32,
  whaleImpulse: f32,
  n: f32,
  originX: f32,
  originZ: f32,
  // uniform structs must be padded to a multiple of 16 bytes
  pad0: f32,
  pad1: f32,
  pad2: f32,
  pad3: f32,
  pad4: f32,
  pad5: f32,
  pad6: f32,
};
`

export const STEP_WGSL = /* wgsl */ `
${PARAMS}

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> src: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read_write> dst: array<vec4<f32>>;

fn hash21(p: vec2<f32>) -> f32 {
  var p3 = fract(vec3<f32>(p.xyx) * 0.1031);
  p3 = p3 + dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

fn cell(x: i32, y: i32, n: i32) -> i32 {
  let cx = clamp(x, 0, n - 1);
  let cy = clamp(y, 0, n - 1);
  return cy * n + cx;
}

fn foamNear(px: vec2<f32>, n: i32) -> f32 {
  let x0 = i32(floor(px.x));
  let y0 = i32(floor(px.y));
  let tx = clamp(px.x - f32(x0), 0.0, 1.0);
  let ty = clamp(px.y - f32(y0), 0.0, 1.0);
  let a = src[cell(x0, y0, n)].z;
  let b = src[cell(x0 + 1, y0, n)].z;
  let c = src[cell(x0, y0 + 1, n)].z;
  let d = src[cell(x0 + 1, y0 + 1, n)].z;
  return mix(mix(a, b, tx), mix(c, d, tx), ty);
}

@compute @workgroup_size(8, 8)
fn step(@builtin(global_invocation_id) gid: vec3<u32>) {
  let n = i32(P.n);
  let x = i32(gid.x);
  let y = i32(gid.y);
  if (x >= n || y >= n) {
    return;
  }
  let i = y * n + x;
  let s = src[i];
  let l = src[cell(x - 1, y, n)];
  let r = src[cell(x + 1, y, n)];
  let d = src[cell(x, y - 1, n)];
  let u = src[cell(x, y + 1, n)];

  let invDx2 = 1.0 / (P.dx * P.dx);
  let lap = (l.x + r.x + d.x + u.x - 4.0 * s.x) * invDx2;
  let lapV = (l.y + r.y + d.y + u.y - 4.0 * s.y) * invDx2;

  let worldX = P.originX + f32(x) * P.dx;
  let worldZ = P.originZ + f32(y) * P.dx;

  // shoaling: the water runs shallower where the crest is built, so the front
  // of the wave steepens instead of spreading out
  let su = (worldX - P.crestX) / 26.0;
  let sz = worldZ / P.crestZ;
  let wallMask = exp(-su * su) * exp(-sz * sz);
  let c2 = P.c2 * (1.0 - 0.86 * wallMask);

  var v = s.y + (c2 * lap + P.visc * lapV - P.damping * s.y) * P.dt;

  // wave maker: a servo band that follows the film's crest envelope
  let mu = (worldX - P.crestX) / P.makerWidth;
  let mz = worldZ / P.makerHalfZ;
  let maker = exp(-mu * mu) * exp(-mz * mz);
  v += ((P.crestTarget - s.x) * P.makerStrength - s.y * P.makerDamp) * maker * P.dt;

  // wind: a slow noise field, so the sea is never a flat sheet
  let w1 = hash21(vec2<f32>(floor(worldX * 0.09), floor(worldZ * 0.09)) + floor(P.time * 0.7));
  let w2 = hash21(vec2<f32>(floor(worldX * 0.31 + 11.0), floor(worldZ * 0.31 + 7.0)) + floor(P.time * 1.3));
  v += (w1 - 0.5) * P.windAmp * P.dt + (w2 - 0.5) * P.windAmp * 0.45 * P.dt * maker;

  // the whale displaces water where its body crosses the surface
  let dwx = worldX - P.whaleX;
  let dwz = worldZ - P.whaleZ;
  let gw = exp(-(dwx * dwx + dwz * dwz) / (P.whaleR * P.whaleR));
  v += P.whaleImpulse * gw * P.dt;

  let h = s.x + v * P.dt;

  // whitewater: born where the surface folds (steep gradient) or moves fast
  let gx = (r.x - l.x) * 0.5 / P.dx;
  let gz = (u.x - d.x) * 0.5 / P.dx;
  let slope = sqrt(gx * gx + gz * gz);
  // whitewater clings to the top of the crest and the steepest part of the
  // face, not to the whole lifted body of water
  let hFrac = clamp(h / max(P.crestTarget, 0.5), 0.0, 1.6);
  let gate = smoothstep(0.58, 0.97, hFrac);
  let burst = smoothstep(P.foamThresh, P.foamThresh * 2.0, (slope * 1.9 + abs(v) * 0.26) * (0.30 + 0.95 * gate));
  // whitewater runs down the face: semi-Lagrangian advection along the
  // downhill direction, sampled at two offsets so it stretches into streaks
  let grad2 = vec2<f32>(gx, gz);
  let gLen = sqrt(grad2.x * grad2.x + grad2.y * grad2.y);
  var carried = s.z;
  if (gLen > 1e-4) {
    let flowDir = -grad2 / gLen;
    let speed = (0.7 + 2.4 * abs(v)) * clamp(gLen * 1.8, 0.15, 1.0);
    let stepCells = speed * P.dt / P.dx;
    let here = vec2<f32>(f32(x), f32(y));
    let near = foamNear(here + flowDir * stepCells, n);
    let far = foamNear(here + flowDir * stepCells * 2.4, n);
    carried = max(near, far * 0.82);
  }
  let spread = 0.25 * (l.z + r.z + d.z + u.z);
  // dense whitewater drains faster than a thin scum, so foam cannot pool up
  // to a solid white lid inside a basin
  var foam = carried * (1.0 - P.foamDecay * (1.0 + 2.2 * carried) * P.dt);
  foam = max(foam, burst);
  foam = mix(foam, spread, clamp(P.foamDiff * P.dt * 0.35, 0.0, 1.0));

  dst[i] = vec4<f32>(h, v, clamp(foam, 0.0, 1.0), wallMask);
}
`
