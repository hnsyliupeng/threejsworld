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
  // --- shore mode (all zero for the film's deep-water wall) -------------
  /** 1 = a beach: depth comes from a slope, a swell is driven offshore */
  shore: f32,
  shoreZ: f32,
  shoreSlope: f32,
  gravity: f32,
  /** breaking limit, h > breakGamma * depth */
  breakGamma: f32,
  /** shoreward foam drift, m/s */
  shoreDrift: f32,
  swellAmp: f32,
  swellOmega: f32,
  swellZ: f32,
  swellBand: f32,
  // uniform structs must be padded to a multiple of 16 bytes
  pad0: f32,
  pad1: f32,
  pad2: f32,
  pad3: f32,
  pad4: f32,
  pad5: f32,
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

  // ---------------------------------------------------------------- depth
  // In shore mode the bottom is a plane sloping up toward the beach, so the
  // wave speed sqrt(g d) falls off as the water shallows and the front of the
  // swell steepens by itself. In the film's mode the only "bottom" is the mask
  // under the hero crest, and the wave-maker builds the wall.
  var depth = 1000.0;
  if (P.shore > 0.5) {
    depth = max(0.02, (P.shoreZ - worldZ) * P.shoreSlope);
  }

  // shoaling: the water runs shallower where the crest is built, so the front
  // of the wave steepens instead of spreading out
  let su = (worldX - P.crestX) / 26.0;
  let sz = worldZ / P.crestZ;
  var wallMask = exp(-su * su) * exp(-sz * sz);
  if (P.shore > 0.5) {
    wallMask = 0.0;
  }
  var c2 = P.c2 * (1.0 - 0.86 * wallMask);

  // grad of the height field, needed by both the shoaling term and foam flow
  let gx = (r.x - l.x) * 0.5 / P.dx;
  let gz = (u.x - d.x) * 0.5 / P.dx;

  var acc = c2 * lap;
  if (P.shore > 0.5) {
    // linear shallow-water operator in conservation form:
    //   d2h/dt2 = g * div(d * grad h) = g d lap(h) + g grad(d) . grad(h)
    // the second term is what makes the wave grow as the bottom comes up
    c2 = clamp(P.gravity * depth, 0.15, P.c2);
    // g grad(d) . grad(h): the swell has to climb the bottom. The second-order
    // scheme only resolves part of that on a 0.5 m grid, so the term is scaled
    // up; it is the one deliberately "tuned" piece of the shore physics.
    acc = c2 * lap + 3.2 * P.gravity * (-P.shoreSlope) * gz;
  }

  // bottom friction: a bore running over sand loses far more than a swell in
  // deep water
  var damp = P.damping;
  if (P.shore > 0.5) {
    damp = P.damping + 0.05 * clamp(1.0 - depth / 3.0, 0.0, 1.0);
    // offshore, deep water is where the swell comes from: soak up whatever the
    // beach reflects so the pattern stays a clean train of swells
    damp += 0.9 * smoothstep(6.5, 9.0, depth);
  }

  var v = s.y + (acc + P.visc * lapV - damp * s.y) * P.dt;

  // wave maker: a servo band that follows the film's crest envelope
  let mu = (worldX - P.crestX) / P.makerWidth;
  let mz = worldZ / P.makerHalfZ;
  var maker = exp(-mu * mu) * exp(-mz * mz);
  if (P.shore > 0.5) {
    maker = 0.0;
  }
  v += ((P.crestTarget - s.x) * P.makerStrength - s.y * P.makerDamp) * maker * P.dt;

  // shore mode: the offshore edge is a moving wall — a Dirichlet condition that
  // swings up and down with the swell period. Unlike a servo band it adds no
  // water, so the sea does not slowly flood while it makes waves.
  var swell = 0.0;
  if (P.shore > 0.5 && worldZ < P.swellZ) {
    let phase = P.time * P.swellOmega;
    let drive = P.swellAmp * (0.80 * sin(phase) + 0.20 * sin(phase * 1.61 + 1.2));
    v = drive * P.swellOmega * 0.62;
    dst[i] = vec4<f32>(drive, v, s.z, 0.0);
    return;
  }

  // wind: a slow noise field, so the sea is never a flat sheet
  let w1 = hash21(vec2<f32>(floor(worldX * 0.09), floor(worldZ * 0.09)) + floor(P.time * 0.7));
  let w2 = hash21(vec2<f32>(floor(worldX * 0.31 + 11.0), floor(worldZ * 0.31 + 7.0)) + floor(P.time * 1.3));
  v += (w1 - 0.5) * P.windAmp * P.dt + (w2 - 0.5) * P.windAmp * 0.45 * P.dt * max(maker, swell * 0.35);

  // the whale displaces water where its body crosses the surface
  let dwx = worldX - P.whaleX;
  let dwz = worldZ - P.whaleZ;
  let gw = exp(-(dwx * dwx + dwz * dwz) / (P.whaleR * P.whaleR));
  v += P.whaleImpulse * gw * P.dt;

  var h = s.x + v * P.dt;
  if (P.shore > 0.5) {
    // a hard lid: the solver may not throw a 30 m spike at the waterline
    let cap = 2.6 + depth * 0.9;
    if (abs(h) > cap) {
      h = sign(h) * cap;
      v *= 0.4;
    }
  }

  // breaking: in the shallows a wave cannot stand taller than a fraction of
  // the water under it, so the excess is dumped as whitewater and the bore
  // carries on as a foam-covered roller
  var broke = 0.0;
  if (P.shore > 0.5) {
    let limit = P.breakGamma * depth;
    if (h > limit) {
      broke = clamp((h - limit) / max(limit, 0.05), 0.0, 1.0);
      h = limit + (h - limit) * 0.35;
      v *= 0.55;
    }
  }

  // whitewater: born where the surface folds (steep gradient) or moves fast
  let slope = sqrt(gx * gx + gz * gz);
  // whitewater clings to the top of the crest and the steepest part of the
  // face, not to the whole lifted body of water
  let hFrac = clamp(h / max(P.crestTarget, 0.5), 0.0, 1.6);
  let gate = smoothstep(0.58, 0.97, hFrac);
  var burst = smoothstep(P.foamThresh, P.foamThresh * 2.0, (slope * 1.9 + abs(v) * 0.26) * (0.30 + 0.95 * gate));
  if (P.shore > 0.5) {
    // on the beach the whitewater comes from the break itself: a crest that is
    // using up its whole depth allowance is about to fall over, and the cells
    // that actually fell over boil
    let ratio = h / max(P.breakGamma * depth, 0.06);
    burst = max(burst, smoothstep(0.74, 1.02, ratio) * 0.75);
    burst = max(burst, smoothstep(0.004, 0.09, broke));
  }
  // whitewater runs down the face: semi-Lagrangian advection along the
  // downhill direction, sampled at two offsets so it stretches into streaks
  let grad2 = vec2<f32>(gx, gz);
  let gLen = sqrt(grad2.x * grad2.x + grad2.y * grad2.y);
  var carried = s.z;
  var flow = vec2<f32>(0.0, 0.0);
  if (gLen > 1e-4) {
    flow = -grad2 / gLen;
  }
  if (P.shore > 0.5) {
    // the wash does not sit still on a beach: the bore pushes the foam up the
    // sand and the backwash pulls it down again
    flow = normalize(flow * clamp(gLen * 2.0, 0.0, 1.0) + vec2<f32>(0.0, P.shoreDrift));
  }
  if (gLen > 1e-4 || P.shore > 0.5) {
    let speed = (0.7 + 2.4 * abs(v)) * clamp(gLen * 1.8, 0.15, 1.0);
    let stepCells = speed * P.dt / P.dx;
    let here = vec2<f32>(f32(x), f32(y));
    let near = foamNear(here + flow * stepCells, n);
    let far = foamNear(here + flow * stepCells * 2.4, n);
    carried = max(near, far * 0.82);
  }
  let spread = 0.25 * (l.z + r.z + d.z + u.z);
  // dense whitewater drains faster than a thin scum, so foam cannot pool up
  // to a solid white lid inside a basin
  var decay = P.foamDecay;
  if (P.shore > 0.5) {
    // foam lives longer where the water is thin, so the wash lingers on the sand
    decay = P.foamDecay * mix(0.62, 1.0, clamp(depth / 2.5, 0.0, 1.0));
  }
  var foam = carried * (1.0 - decay * (1.0 + 2.2 * carried) * P.dt);
  foam = max(foam, burst);
  foam = mix(foam, spread, clamp(P.foamDiff * P.dt * 0.35, 0.0, 1.0));

  dst[i] = vec4<f32>(h, v, clamp(foam, 0.0, 1.0), wallMask);
}
`
