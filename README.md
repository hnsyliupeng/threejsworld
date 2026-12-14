# sea-reel-web

An interactive, real-time reconstruction of **[JimGHTB12/sea-reel](https://github.com/JimGHTB12/sea-reel)** — a 9.8 s deep-sea film in which a huge wave stands up between the lens and a low sun, a humpback breaches through its face, the whitewater collapses, and the camera dives to a macro shot of the whale's eye.

The original is an offline HPC pipeline (CUDA FLIP/APIC solver + OptiX path tracer + Python grade, ~83 GB of simulation, 1024 spp per frame). This project rebuilds the *behaviour* and the *look* so it runs in a browser at interactive rates, and mirrors the non-rendering half of it in Rust.

| 0.8 s — the wall stands up | 4.5 s — apex of the breach |
|---|---|
| ![wave](docs/frame-0.8s.png) | ![breach](docs/frame-4.5s.png) |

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

---

## How the film is put together

Everything is driven by one clock, `src/film/timeline.ts`, which is a direct port of the original's `render/clock.py` + `render/cam.py`:

* **9.8 s, 30 fps** → the same beats: wall (0–2.5 s), whale inside the face (2.5 s), breach (4.5 s), close pass (6.5 s), lip down at **7.46 s** with the lens inside the wave, dive (8.1 s), eye macro (9.3 s).
* Camera keys are PCHIP-interpolated eye/target/FOV tracks with a shake envelope; from 8.6 s the camera is handed to the eye position with a gaze PCHIP, exactly as `cam.py` does.
* Exposure follows the original's curve (`0 → 2.1 @ 7.48 s → 4.9 @ 9.5 s`), scaled down for a real-time renderer.

### The sea (`src/scene/water.ts`, `src/core/ocean.ts`)

Seven Gerstner waves plus one authored *hero wall*: a skewed standing crest (`exp(-u²)` with a steeper front face and a long back) that grows to ~12.5 m, throws its lip forward at 7.46 s, and collapses. The same wave table is evaluated on the CPU (`OceanCore`) for spray collisions, camera clearance, framing reports and the Rust mirror, and in the vertex shader for the pixels, so probes and pixels agree by construction.

Fragment shading: fresnel sky reflection, a low sun with a broken glitter path, *optical* subsurface transmission (`exp(-σ · column)` above the point, so the crest glows and the deep face goes emerald then black), whitewater from the Jacobian fold + crest band + lip, an explicit aerial-perspective haze, and a separate branch for the view from *under* the surface.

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
| Rendering | checked in headless Chromium (SwiftShader, ~1 fps): no shader errors, 347 k triangles, the boots, the transport and the gallery all work. Look is **still off** the reference: see below. |

### Known gaps (honest list)

* The water reads **flatter and more opaque** than the reference. The original's wave face gets its depth from a 170 M-particle FLIP solve with internal caustics; here it is an analytic surface plus a cheap transmission model, and at the current tuning the face is fairly uniform in tone.
* The underwater ending (8.1–9.8 s) is the weakest beat: the dive reads as a teal fog and the eye macro does not yet resolve into a clear eye-and-pupil composition.
* The whale's lit side is brighter and more "clay" than the graded film; the skin is a vertex-colour field, not the original's textured 74 k-vertex mesh.
* No path-traced look: no true caustics, no volumetric spray, no motion blur.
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
crates/seareel-core/      the Rust mirror + golden tests
docs/                     captured stills
```

## Credits

The original film, its look, its camera and its clock are by **JimGHTB12** (`sea-reel`). This is an independent real-time reinterpretation of that work: the shot list, timing, palette targets and audio recipe are taken from the original's published notes and code, and the implementation here is new.
