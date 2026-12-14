/**
 * Monotone cubic interpolation (Fritsch–Carlson), the same construction as
 * `scipy.interpolate.PchipInterpolator` that the original film's camera rig and
 * film-clock (`render/cam.py`, `render/clock.py`) were authored with.
 *
 * It never overshoots, which matters for a camera path: an overshooting spline
 * puts the lens inside the whale.
 */

export type Curve = (x: number) => number

function endpointsSlope(h0: number, h1: number, d0: number, d1: number): number {
  let d = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1)
  if (d * d0 <= 0) d = 0
  else if (d0 * d1 < 0 && Math.abs(d) > Math.abs(3 * d0)) d = 3 * d0
  return d
}

export function pchip(xs: number[], ys: number[]): Curve {
  const n = Math.min(xs.length, ys.length)
  if (n === 0) return () => 0
  if (n === 1) return () => ys[0]

  const h: number[] = []
  const delta: number[] = []
  for (let i = 0; i < n - 1; i++) {
    const dx = xs[i + 1] - xs[i]
    h.push(dx)
    delta.push((ys[i + 1] - ys[i]) / dx)
  }

  const d: number[] = new Array(n).fill(0)
  d[0] = endpointsSlope(h[0], h[1], delta[0], delta[1])
  d[n - 1] = endpointsSlope(h[n - 2], h[n - 3], delta[n - 2], delta[n - 3])
  for (let i = 1; i < n - 1; i++) {
    if (delta[i - 1] * delta[i] <= 0) {
      d[i] = 0
    } else {
      const w1 = 2 * h[i] + h[i - 1]
      const w2 = h[i] + 2 * h[i - 1]
      d[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i])
    }
  }

  return (x: number): number => {
    if (x <= xs[0]) return ys[0]
    if (x >= xs[n - 1]) return ys[n - 1]
    let i = 0
    while (i < n - 2 && x > xs[i + 1]) i++
    const t = (x - xs[i]) / h[i]
    const t2 = t * t
    const t3 = t2 * t
    const h00 = 2 * t3 - 3 * t2 + 1
    const h10 = t3 - 2 * t2 + t
    const h01 = -2 * t3 + 3 * t2
    const h11 = t3 - t2
    return h00 * ys[i] + h10 * h[i] * d[i] + h01 * ys[i + 1] + h11 * h[i] * d[i + 1]
  }
}

/** vector helper: [ [x, y, z], ... ] keyframes -> three curves */
export function pchip3(xs: number[], rows: [number, number, number][]): (x: number) => [number, number, number] {
  const cx = pchip(xs, rows.map((r) => r[0]))
  const cy = pchip(xs, rows.map((r) => r[1]))
  const cz = pchip(xs, rows.map((r) => r[2]))
  return (x: number) => [cx(x), cy(x), cz(x)]
}

/** smooth 0..1 ramp used all over the grade / transition code */
export function ramp(t: number, a: number, b: number): number {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a || 1e-9)))
  return u * u * (3 - 2 * u)
}
