# sea-reel-web

An interactive, real-time reconstruction of **[JimGHTB12/sea-reel](https://github.com/JimGHTB12/sea-reel)** — a 9.8 s deep-sea film in which a huge wave stands up between the lens and a low sun, a humpback breaches through its face, the whitewater collapses, and the camera dives to a macro shot of the whale's eye.

The original is an offline HPC pipeline (CUDA FLIP/APIC solver + OptiX path tracer + Python grade, ~83 GB of simulation, 1024 spp per frame). This project rebuilds the *behaviour* and the *look* so it runs in a browser at interactive rates, and mirrors the non-rendering half of it in Rust.

| 0.8 s — the wall stands up | 4.5 s — apex of the breach (GPU ocean) |
|---|---|
| ![wave](docs/frame-0.8s.png) | ![breach](docs/frame-4.5s.png) |

The same instant with the WebGPU field switched off, i.e. the analytic fallback: [docs/frame-4.5s-fallback.png](docs/frame-4.5s-fallback.png).

Both stills are real captures from the app (headless Chromium + SwiftShader, `?q=low`), not mock-ups — see [What is and is not verified](#what-is-and-is-not-verified).

---

## Run it

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # static bundle in dist/ (relative asset paths, drops on any host)
npm run preview
```

The page is a small "release page" for the film: an interactive stage with transport (play / scrub / loop), a ladder of six baked stills, a build table, a sound section and notes. Scroll the stage into view and it plays itself; drag to orbit; the keys `space`, `←/→`, `f`, `m`, `h` work anywhere on the page.

Useful query parameters (handy for stills and look-dev):

| param | meaning |
|---|---|
| `?t=4.5` | freeze the film at that time (seconds) |
| `?q=low\|med\|high` | quality preset (particle budget, pixel ratio, bloom) |
| `?bake=0` | skip baking the six gallery stills (much faster first paint) |
| `?sim=0` | force the analytic ocean, even when WebGPU is available |

There is a second page built on the same field: **`/beach.html`** — a shore break
seen from the sand (see [below](#a-second-scene-the-shore-break-beachhtml)). It
takes `?sim=0` and `?t=<seconds>` too.

---

## How the film is put together

Everything is driven by one clock, `src/film/timeline.ts`, which is a direct port of the original's `render/clock.py` + `render/cam.py`:

* **9.8 s, 30 fps** → the same beats: wall (0–2.5 s), whale inside the face (2.5 s), breach (4.5 s), close pass (6.5 s), lip down at **7.46 s** with the lens inside the wave, dive (8.1 s), eye macro (9.3 s).
* Camera keys are PCHIP-interpolated eye/target/FOV tracks with a shake envelope; from 8.6 s the camera is handed to the eye position with a gaze PCHIP, exactly as `cam.py` does.
* Exposure follows the original's curve (`0 → 2.1 @ 7.48 s → 4.9 @ 9.5 s`), scaled down for a real-time renderer.

### The ocean: a GPU height field (`src/sim/`)

The water is simulated, not authored. `src/sim/oceanField.ts` runs a height-field
ocean on the GPU in **WebGPU compute**, in the spirit of
[matsuoka-601/WebGPU-Ocean](https://github.com/matsuoka-601/WebGPU-Ocean):

* A 384 × 384 field over a 200 m patch (0.52 m cells, origin `(-96, -100)`), state
  `vec4(h, v, foam, wallMask)` in two storage buffers that ping-pong once per substep;
  one `@compute @workgroup_size(8,8)` dispatch of the linear wave equation per substep,
  a 32-float uniform block (dt, c², dx, damping, viscosity, foam decay/diffusion/threshold,
  crest frame, maker, wind, time, whale impulse, grid) driving every knob from the CPU.
* **Shoaling**: the wave speed drops to 26 % where the hero crest stands, so the
  front piles up and steepens instead of spreading out — the cheap stand-in for a
  FLIP solve's wave face.
* **Wave maker**: a narrow servo band follows the film's `wallAmp` track and damps
  its own velocity, so the modelled crest converges to the authored envelope
  (probe: 12.51 m against the film's 12.5 m apex) instead of ringing.
* **The whale displaces water**: its vertical speed near the surface is injected as
  a radial impulse each step, so the breach leaves a real wake.
* **Whitewater** is born where the field folds or moves fast (`slope·1.9 + |v|·0.26`),
  gated to the top of the crest, then **advects downhill** with a semi-Lagrangian step at
  two scales before it decays — without that the foam sat on the crest like a cornice
  instead of streaking down the face. The foam channel drives the shader's foam mask.
* Wind noise keeps the surface alive between beats; the grid also feeds the CPU
  probes (`surfaceAt`), so the lens clearance follows the simulated crest.

Crossing back to the renderer: the film is drawn with three.js's WebGL renderer, and
a WebGL2 context cannot read a WebGPU texture, so the field is copied into a staging
buffer and `mapAsync`'d every second or third frame (quality-dependent); the numbers
become (a) a 384² float texture the water shader samples (bilinear on the GPU, and the
shader re-derives the normal from it at 0.72 weight against the analytic one), and (b) a
grid the director probes. The cost is a 2.4 MB round trip every 2–3 frames, measured —
not a per-frame stall.

If the browser has no WebGPU adapter, `?sim=0` is set, or the create call throws,
`uSimOn` stays 0 and the water falls back to the analytic Gerstner + hero wall that
this project started with. The HUD reports which ocean is actually running
(`core: webgpu 384²` vs `ts`), and the page never depends on the compute path.

### The sea shading (`src/scene/water.ts`, `src/core/ocean.ts`)

Seven Gerstner waves carry the far field and (in fallback mode) a skewed standing crest (`exp(-u²)`, steeper front face, long back) that grows to ~12.5 m, throws its lip forward at 7.46 s and collapses. With the GPU ocean on, the analytic wall stands down inside the simulated patch (`1 - simMask`) and the field supplies both the displacement and the surface normal. The same wave table is evaluated on the CPU (`OceanCore`) for spray collisions, camera clearance, framing reports and the Rust mirror, and in the vertex shader for the pixels, so probes and pixels agree by construction.

Fragment shading: fresnel sky reflection, a low sun with a broken glitter path, *optical* subsurface transmission (`exp(-σ · column)` above the point, so the crest glows and the deep face goes emerald then black), whitewater from the Jacobian fold + crest band + lip, an explicit aerial-perspective haze, and a separate branch for the view from *under* the surface.

### A second scene: the shore break (`beach.html`)

![shore break](docs/beach-shorebreak.png)

The same kernel runs a beach when it is given a sloping bottom instead of a
wall (`ShoreParams` on `field.step()`). In that mode:

* **Depth** is `(shoreZ - z) · slope` — 1:13 here — and the wave speed is
  `√(g·d)`, so the swell slows and shortens as it climbs the bottom. The
  `g·∇d·∇h` term of the conservation-form shallow-water equation is carried
  explicitly (scaled ×3.2: on a 0.5 m grid the finite differences only resolve
  part of Green's law — this is the one deliberately tuned piece).
* **The wavemaker is a moving wall**, a Dirichlet row at the offshore edge
  swinging with the swell period. A servo band, which is what the film uses,
  injects water and the sea slowly floods; a wall injects crests and troughs
  equally, so the mean level stays put.
* **Breaking**: a crest may not exceed `0.50 · d`. The excess is dumped as
  whitewater, the velocity is cut, the bore rolls on. Measured on the
  SwiftShader adapter after 12 s: 1.5 m swell in 4.4 m of water, breaking from
  z ≈ −20 shoreward, foam 0.5–0.9 through the surf zone, and a swash that runs
  up the sand.
* **Foam drifts shoreward** (`drift`, m/s) instead of downhill, and decays more
  slowly in thin water, so the wash lingers where the sand is wet.
* `src/scene/beach.ts` renders it: a displaced water plane sampling the field
  texture, a sand plane with a wet band and a lacy swash whose reach the CPU
  drives from `field.heightAt(0, shoreZ - 6)`.

**What the height field cannot do here**: it cannot overturn, so there is no
tube or lip. Two pieces of the look are therefore authored on top of the field:
the vertex shader lifts a breaking crest by up to 2× (`smoothstep(0.22, 0.85,
foam)`) and tilts it forward over its own face (the local `dh/dz` of the front),
which gives the silhouette of a wave about to fall; the fragment shader then
leans the normal with that tilt. It reads as a white-capped roller, not as a
curling wave. The swash sheet is a shader, not a second fluid.

### The whale (`src/core/whale.ts`, `src/scene/whale.ts`)

A procedural humpback built ring by ring from a body-width profile (`profileProbe`), ~19 k vertices: 16.2 m long, 4.6 m tall, 8.3 m flipper half-span, with a hump behind the dorsal, a throat-pleat field, scalloped flippers, serrated flukes, a tubercled rostrum and a pale ventral field. The rig animates pitch/roll/yaw, a travelling body undulation, flipper and fluke oscillation, and a gaze target; the eye is a local frame used by the camera handoff at the end.

### Whitewater, fish, mist

`src/core/spray.ts` is a compactor over a fixed particle pool with four kinds (spray / foam / bubble / mist) and a *census* exposed to the HUD. Emission is driven by a break factor sampled from the surface, so whitewater appears where the water actually folds. A school of 1 800 instanced fish rides inside the wall.

### The grade (`src/scene/post.ts`)

A single pass that ports `render/post.py`: AgX-style inset matrix → log2/pivot polynomial sigmoid → outset → saturation (1.42) → teal pull → S-curve → sRGB, plus lens droplets that refract the frame, a dive white balance, caustic shimmer, bloom, vignette and grain.

Colour is authored for that curve: the pipeline keeps `LinearSRGBColorSpace` + `NoToneMapping` and the grade does the tone mapping, so every palette constant in the scene is a **linear radiance** value calibrated against the AgX response (the useful range is roughly `0.005 … 0.5`; `0.5` is already near white).

### Sound (`src/audio/score.ts`)

Synthesised, no samples on disk: Minnaert bubble resonances (60–80 bands), pressure thumps, a blowhole breath, droplet rings, formant whale calls, the 7.46 s underwater cutoff (low-pass sweep) and a heartbeat, mixed to a −15.4 LUFS-ish target with a small convolution reverb built from a generated impulse.

---

## The Rust half

`crates/seareel-core` mirrors the simulation and audio core: `SplitMix64` RNG, the ocean (waves, hero wall, probes, normals, break factor), the spray compactor, the whale geometry generator and volume, the audio equations (Minnaert frequency, bubble/whitewater/call/thump/breath samples, reverb IR) and the timeline curves — plus `wasm-bindgen` exports (`SeaOcean`, `SeaSpray`, `SeaWhale`).

Two things to be clear about:

* **It has never been compiled.** This sandbox has no `cargo`/`rustc` and no route to a Rust toolchain. The crate is *source only*; treat it as a specification that has been reviewed by eye, not as tested code.
* The web app does not run it. `src/core/*` is a TypeScript mirror of the same maths, and that is what the browser executes. `src/core/index.ts` has a `detectBackend()` probe so a built WASM module is picked up if one is dropped in `public/wasm/` (see `scripts/build-wasm.sh`), but no module is shipped).

To keep the two halves honest, `scripts/gen-golden.mjs` runs the TypeScript core and writes `crates/seareel-core/tests/golden_data.rs`; `crates/seareel-core/tests/golden.rs` asserts the Rust mirror matches it to `1e-11` (whale volume 77.93 m³, ocean heights at 8 probes, Minnaert frequencies, bubble/call sample slices).

---

## What is and is not verified

| | status |
|---|---|
| TypeScript build | `npx tsc --noEmit` clean, `npx vite build` clean |
| GLSL | `npm run check:glsl` — 10 shader strings parsed, plus a **per-stage declaration check** (a uniform used by a fragment shader must be declared *there*; three.js only injects built-ins). This caught a real bug: `uWallAmp` was declared only in the vertex stage and the whole water mesh silently stopped drawing. |
| Core maths | `npm run test:core` — all checks pass (whale metrics, spray census, water/sky geometry, camera/whale clearance ≥ 2.67 m) |
| Framing | `npm run framing` — per-beat screen-space report (whale in/out of frame, crest height, sun behind the wave) |
| Goldens | `npm run core:golden` regenerates the Rust fixture from the TS core |
| Rust | **not compiled, not run** — no toolchain here |
| WebGPU ocean | WGSL compiles clean (`compileLog()` empty), pipeline runs on a SwiftShader adapter, probes converge (crest 12.51 m vs 12.5 target at 4.5 s, 9.62 m vs 9.2 m at 0.8 s; back face 12.4 m, far field −0.11 m), foam field nonzero and advecting, read-back lands, both paths render |
| Beach scene | renders, WGSL clean, swell shoals and breaks (see above); the look is a **first pass** — see the gaps |
| Rendering | checked in headless Chromium (SwiftShader, ~1 fps): no shader errors, 347 k triangles, the boots, the transport and the gallery all work. Look is **still off** the reference: see below. |

### Known gaps (honest list)

* The water reads **flatter and more opaque** than the reference. The original's wave face gets its depth from a 170 M-particle FLIP solve with internal caustics; here it is an analytic surface plus a cheap transmission model, and at the current tuning the face is fairly uniform in tone.
* The underwater ending (8.1–9.8 s) is the weakest beat: the dive reads as a teal fog and the eye macro does not yet resolve into a clear eye-and-pupil composition.
* The whale's lit side is brighter and more "clay" than the graded film; the skin is a vertex-colour field, not the original's textured 74 k-vertex mesh.
* No path-traced look: no true caustics, no volumetric spray, no motion blur.
* The beach page (added for the “can we do a shore break?” question) is not a
  matched shot. The breaking crest is a white shelf rather than a curling lip;
  because the field is single-valued, the foam that the kernel puts on the
  surface has no thickness to shade, so at 20–40 m it flattens into a sheet.
  The wet sand reads as a pale ramp, not as glossy dark sand. Reaching the
  reference frame needs a real fluid renderer (particles or a depth/thickness
  pair with the van der Laan screen-space filter, as WebGPU-Ocean does) — a
  second WebGPU pipeline, not a shader tweak.
* Nothing here was tuned by eye on a real GPU — only through SwiftShader at 1 fps and through numeric probes.

### Look-dev tooling (kept in the repo on purpose)

* `window.__sea` exposes the live stage (`debug.water/sky/whale/...`, `debug.render()`), used by the headless probes.
* `water.material.uniforms.uDbg` — 1…13 render individual shading terms (body, sky reflection, fresnel, alpha, height, transmission, foam, specular, …) flat, for isolating what is actually driving a pixel.
* `grade.pass.uniforms.uDbgRaw` — writes the linear HDR value straight out (×0.5) so a screenshot can be read back as numbers without the tone curve in the way.

---

## Repository map

```
index.html                release page shell (stage, HUD, transport, gallery, notes)
src/main.ts               bootstrap, gallery bake, HUD, transport, keys, audio wiring
src/core/                 ocean, whale, spray, audio, rng  (the simulation core)
src/film/                 timeline.ts (the 9.8 s clock), curve.ts (PCHIP)
src/scene/                water, sky, whale, fish, particles, post (grade), stage
src/audio/score.ts        the music/effects score and mixer
scripts/                  check-glsl, selftest, framing, golden generation, wasm build
src/sim/                  the WebGPU ocean field (WGSL + driver)
crates/seareel-core/      the Rust mirror + golden tests
docs/                     captured stills
```

## Credits

The original film, its look, its camera and its clock are by **JimGHTB12** (`sea-reel`). This is an independent real-time reinterpretation of that work: the shot list, timing, palette targets and audio recipe are taken from the original's published notes and code, and the implementation here is new.
