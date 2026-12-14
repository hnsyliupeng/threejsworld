/**
 * The film — a browser-scale remake of `sea-reel`'s 9.80 s single take.
 *
 * Structure is ported from the original director rig (`render/cam.py`,
 * `render/clock.py`):
 *   - a 9.8 s film clock that maps onto a slower sea clock (slow motion over
 *     the flight),      sim = pchip(TT -> tt)
 *   - exposure that opens up by several stops when the sea closes over the lens
 *   - a white-balance dive under water (`uw`)
 *   - a camera that flies at the wall, meets the whale as it comes through,
 *     backs away while being chased, is knocked under at 7.46 s, drifts to the
 *     eye, and the eye turns to the lens at 9.36-9.66 s
 */

import { pchip, pchip3, ramp } from './curve'

export const FILM_DURATION = 9.8
export const FPS = 30
export const FRAMES = 294
/** the lip slams shut here — the film's hinge */
export const LIP_DOWN = 7.46

// ------------------------------------------------------------------- clock --
const clockCurve = pchip(
  [0, 1.3, 2.2, 3.2, 4.5, 5.8, 6.8, 7.4, 7.9, 8.7, 9.8, 10.4],
  [0.35, 1.5, 2.12, 2.6, 3.1, 3.65, 4.25, 4.72, 5.15, 5.65, 6.25, 6.5],
)
export const simTime = (T: number): number => clockCurve(T)

const exposureCurve = pchip(
  [0, 7.38, 7.48, 7.7, 8.1, 8.6, 9.1, 9.5, 10.4],
  [0, 0, 2.1, 3.5, 4.4, 4.75, 4.85, 4.9, 4.85],
)
/**
 * Stops.  The film opens up by 4.9 stops when the lens goes under; a web canvas
 * is already display-referred, so the same curve is scaled by 0.30 (≈1.5 stops)
 * to land on the same screen values without clipping.
 */
export const exposure = (T: number): number => exposureCurve(T) * 0.30

const uwCurve = pchip([0, 7.4, 8.1, 8.7, 9.2, 10.4], [0, 0, 1, 1, 0.15, 0])
/** 0 above the surface .. 1 fully under it */
export const underwater = (T: number): number => uwCurve(T)

const clarityCurve = pchip([0, 7.5, 8.6, 10.5], [0, 0, 1, 1])
/** below the broken surface the water clears */
export const clarity = (T: number): number => clarityCurve(T)

const blastCurve = pchip([7.3, 7.42, 7.52, 7.62, 7.75, 7.92, 8.1, 8.3, 10.5], [0, 1, 0.97, 0.82, 0.6, 0.37, 0.14, 0, 0])
/** the air the lip drives down around the lens */
export const blast = (T: number): number => blastCurve(T)

export const gaze = pchip([0, 9.36, 9.43, 9.63, 9.66, 10.5], [0, 0, 1, 1, 0.35, 0.35])
/** 0 = eye looks past us, 1 = eye locks onto the lens */

// ------------------------------------------------------------- hero wave ----
export const wallAmp = pchip(
  [0, 1.3, 2.5, 4.5, 6.5, 7.2, 7.46, 7.8, 8.6, 9.8],
  [8.5, 10.0, 11.5, 12.5, 12.0, 13.0, 13.8, 5.0, 2.0, 1.4],
)
export const wallLip = pchip([0, 3, 6, 7.3, 7.46, 7.7, 8.6, 9.8], [0, 0.18, 0.34, 0.58, 1.0, 0.55, 0.1, 0.05])
/** the sea settles after the wave lands */
export const seaCalm = pchip([0, 7.46, 8.4, 9.8], [1, 1, 0.55, 0.4])

// ---------------------------------------------------------------- camera ----
const camEyeKeys = pchip3(
  [0, 0.9, 2.0, 2.6, 3.4, 4.5, 5.5, 6.5, 7.2, 7.5, 8.1, 8.9, 9.35, 9.8],
  [
    [-40, 3.4, 9.5],
    [-38.5, 2.7, 8.6],
    [-33.5, 1.3, 6.6],
    [-29.5, 0.6, 5.2],
    [-26.5, 0.0, 4.2],
    [-24.0, -0.4, 3.1],
    [-24.5, -0.6, 2.3],
    [-25.0, -0.9, 1.5],
    [-25.5, -1.3, 1.9],
    [-26.0, -2.7, 1.6],
    [-29.9, -4.1, -2.3],
    [-32.0, -6.9, -2.1],
    [-34.0, -7.6, -2.7],
    [-34.8, -7.8, -2.9],
  ],
)

const camAtKeys = pchip3(
  [0, 0.9, 2.0, 2.6, 3.4, 4.5, 5.5, 6.5, 7.2, 7.5, 8.1, 8.9, 9.35, 9.8],
  [
    [0, 11.5, -2.5],
    [0.5, 10.2, -1.2],
    [2.5, 6.2, 0.4],
    [-1.0, 4.6, 1.0],
    [-5.0, 7.8, 0.7],
    [-7.0, 10.0, 0.2],
    [-13.0, 5.4, -1.9],
    [-19.5, 0.6, -2.9],
    [-14.0, 4.6, -1.2],
    [-17.0, 1.0, -1.8],
    [-27.0, -4.6, -0.8],
    [-31.0, -7.2, 2.8],
    [-35.0, -7.9, 3.4],
    [-37.0, -8.2, 3.9],
  ],
)

const fovCurve = pchip(
  [0, 0.9, 2.0, 2.6, 3.4, 4.5, 5.5, 6.5, 7.2, 7.6, 8.1, 8.9, 9.35, 9.8],
  [36, 37, 42, 50, 58, 64, 68, 72, 74, 72, 60, 42, 33, 30],
)

const hitCurve = pchip([0, 6.5, 6.95, 7.3, 7.8, 8.4, 9.2, 10.5], [0, 0, 0.15, 1, 0.75, 0.2, 0.05, 0.03])

// camera shake: five sine partials at fixed phases, like cam.py's wob()
const wobPhase = [0.73, 3.11, 5.02, 1.37, 4.41, 2.68]
const wobFreq = [0.23, 0.41, 0.77, 1.3, 2.1, 0.61]
const wobAmp = [1.0, 0.7, 0.4, 0.18, 0.08, 0.3]
function wob(i: number, T: number): number {
  let s = 0
  for (let k = 0; k < 5; k++) s += wobAmp[k] * Math.sin(6.283 * wobFreq[k] * T + wobPhase[(i + k) % 6])
  return s
}

export interface CameraPose {
  eye: [number, number, number]
  at: [number, number, number]
  fov: number
}

export function cameraPose(T: number): CameraPose {
  const eye = camEyeKeys(T)
  const at = camAtKeys(T)
  const dist = Math.hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2])
  const k = 0.0032 * dist
  const s = 0.010 * dist * hitCurve(T)
  return {
    eye: [eye[0] + 0.10 * wob(0, T), eye[1] + 0.07 * wob(1, T), eye[2] + 0.05 * wob(2, T)],
    at: [
      at[0] + 0.30 * k * wob(2, T) + s * wob(4, T * 2.6),
      at[1] + k * wob(3, T) + 0.10 * wob(0, T) + s * wob(4, T * 2.6),
      at[2] + k * wob(1, T) + s * wob(5, T * 2.6),
    ],
    fov: fovCurve(T),
  }
}

// ----------------------------------------------------------------- whale ----
export const whalePos = pchip3(
  [-2, 0, 1.3, 2.5, 3.4, 4.5, 5.5, 6.5, 7.4, 8.6, 9.3, 10.2],
  [
    [26, -13, 8],
    [20, -9.5, 6.0],
    [12, -4.0, 3.5],
    [3.5, 0.8, 0.8],
    [-2.0, 6.4, 0.4],
    [-7.0, 10.6, 1.7],
    [-13.0, 5.8, 1.6],
    [-19.5, 0.4, -2.4],
    [-25.5, -4.4, -3.8],
    [-31.5, -7.6, 1.6],
    [-35.5, -8.4, 2.8],
    [-39.0, -8.9, 3.6],
  ],
)

export const whaleYaw = pchip(
  [-2, 0, 2.5, 4.5, 6.0, 7.4, 9.3, 10.2],
  [Math.PI - 0.12, Math.PI - 0.05, Math.PI + 0.30, Math.PI + 0.55, Math.PI + 0.16, Math.PI - 0.12, Math.PI - 0.34, Math.PI - 0.4],
)
export const whalePitch = pchip(
  [-2, 0, 1.6, 2.5, 4.5, 6.0, 7.4, 9.3, 10.2],
  [0.55, 0.42, 0.5, 0.62, -0.12, -0.42, -0.78, -0.12, -0.1],
)
export const whaleRoll = pchip([-2, 2.5, 4.5, 7.4, 9.3, 10.2], [0.12, 0.16, -0.34, 0.15, 0.3, 0.32])

/** whitewater emission telemetry for this instant (particles per second) */
export function sprayRate(T: number, breakFactor: number): { crest: number; wake: number; aeration: number } {
  const pre = ramp(T, 0.2, 2.6)
  const collapse = ramp(T, LIP_DOWN - 0.05, LIP_DOWN + 0.10) * (1 - ramp(T, 7.9, 8.9))
  const alive = 1 - 0.85 * ramp(T, 8.2, 9.4)
  return {
    crest: (120 + 5200 * pre * breakFactor) * alive,
    wake: 900 * ramp(T, 2.3, 2.9) * (1 - ramp(T, 7.4, 8.0)),
    aeration: 2600 * collapse,
  }
}

// ------------------------------------------------------------------ shots ---
export interface Shot {
  id: string
  t: number
  title: string
  titleZh: string
  caption: string
  captionZh: string
}

export const SHOTS: Shot[] = [
  {
    id: 'wave-sun',
    t: 0.8,
    title: 'wave · sun',
    titleZh: '浪 · 逆光',
    caption: 'Backlit translucent wave face with the school of fish suspended inside it.',
    captionZh: '逆光半透明的浪面，浪里悬着鱼群。',
  },
  {
    id: 'whale-inside',
    t: 2.5,
    title: 'whale inside',
    titleZh: '浪中之鲸',
    caption: 'The humpback breaks through the emerald face of the wave.',
    captionZh: '座头鲸穿过翡翠色的浪壁。',
  },
  {
    id: 'breach',
    t: 4.5,
    title: 'breach',
    titleZh: '跃身击浪',
    caption: 'Full breach: whitewater and golden spindrift in the low sun.',
    captionZh: '整条鲸跃出水面：白水与金色的飞沫。',
  },
  {
    id: 'close',
    t: 6.5,
    title: 'close',
    titleZh: '贴身',
    caption: 'Close on the body, water droplets refracting past the lens.',
    captionZh: '贴着身体，水珠在镜头前折射掠过。',
  },
  {
    id: 'lip-down',
    t: 7.6,
    title: 'lip down',
    titleZh: '浪唇落下',
    caption: 'The lip slams down into submerged, aerated turbulence.',
    captionZh: '浪唇砸进水面以下翻涌的充气湍流。',
  },
  {
    id: 'eye',
    t: 9.3,
    title: 'eye',
    titleZh: '眼',
    caption: 'Underwater macro: the sculpted eye turns to the lens.',
    captionZh: '水下微距：雕出来的眼睛转向镜头。',
  },
]

export function shotAt(T: number): Shot {
  let best = SHOTS[0]
  for (const s of SHOTS) if (T + 0.001 >= s.t) best = s
  return best
}

/** events surfaced in the HUD ticker */
export const BEATS: { t: number; label: string; labelZh: string }[] = [
  { t: 0.0, label: 'sun eclipsed by the wall', labelZh: '浪壁遮日' },
  { t: 1.3, label: 'light through the water', labelZh: '光透水而出' },
  { t: 2.5, label: 'whale enters the air', labelZh: '鲸入空中' },
  { t: 4.5, label: 'apex of the breach', labelZh: '跃起最高点' },
  { t: 6.5, label: 'closest pass', labelZh: '最近掠过' },
  { t: LIP_DOWN, label: 'lip down · lens goes under', labelZh: '浪唇落下 · 镜头入水' },
  { t: 8.45, label: 'call under water', labelZh: '水下鲸歌' },
  { t: 9.36, label: 'the eye turns to the lens', labelZh: '眼睛转向镜头' },
]
