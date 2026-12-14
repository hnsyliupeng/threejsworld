//! The film clock and the director's curves, ported from `render/clock.py`.
//!
//! 9.80 s of film maps onto 6.5 s of sea: the flight is slowed down.  Exposure
//! opens up by several stops when the sea closes over the lens, the dive gets a
//! white balance, and the lip drives a blast of air around the camera.

/// Fritsch–Carlson monotone cubic interpolation — the same construction as
/// `scipy.interpolate.PchipInterpolator`, mirrored in `src/film/curve.ts`.
pub fn pchip(xs: &[f64], ys: &[f64]) -> impl Fn(f64) -> f64 {
    let n = xs.len().min(ys.len());
    let xs: Vec<f64> = xs[..n].to_vec();
    let ys: Vec<f64> = ys[..n].to_vec();

    let mut h = vec![0.0; n.saturating_sub(1)];
    let mut delta = vec![0.0; n.saturating_sub(1)];
    for i in 0..n.saturating_sub(1) {
        h[i] = xs[i + 1] - xs[i];
        delta[i] = (ys[i + 1] - ys[i]) / h[i];
    }

    let mut d = vec![0.0; n];
    if n >= 3 {
        d[0] = endpoint_slope(h[0], h[1], delta[0], delta[1]);
        d[n - 1] = endpoint_slope(h[n - 2], h[n - 3], delta[n - 2], delta[n - 3]);
        for i in 1..n - 1 {
            if delta[i - 1] * delta[i] <= 0.0 {
                d[i] = 0.0;
            } else {
                let w1 = 2.0 * h[i] + h[i - 1];
                let w2 = h[i] + 2.0 * h[i - 1];
                d[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
            }
        }
    }

    move |x: f64| {
        if n == 0 {
            return 0.0;
        }
        if n == 1 || x <= xs[0] {
            return ys[0];
        }
        if x >= xs[n - 1] {
            return ys[n - 1];
        }
        let mut i = 0;
        while i < n - 2 && x > xs[i + 1] {
            i += 1;
        }
        let t = (x - xs[i]) / h[i];
        let t2 = t * t;
        let t3 = t2 * t;
        let h00 = 2.0 * t3 - 3.0 * t2 + 1.0;
        let h10 = t3 - 2.0 * t2 + t;
        let h01 = -2.0 * t3 + 3.0 * t2;
        let h11 = t3 - t2;
        h00 * ys[i] + h10 * h[i] * d[i] + h01 * ys[i + 1] + h11 * h[i] * d[i + 1]
    }
}

fn endpoint_slope(h0: f64, h1: f64, d0: f64, d1: f64) -> f64 {
    let mut d = ((2.0 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
    if d * d0 <= 0.0 {
        d = 0.0;
    } else if d0 * d1 < 0.0 && d.abs() > (3.0 * d0).abs() {
        d = 3.0 * d0;
    }
    d
}

pub const FILM_DURATION: f64 = 9.8;
pub const FPS: f64 = 30.0;
pub const FRAMES: usize = 294;
pub const LIP_DOWN: f64 = 7.46;

/// film seconds -> simulation seconds
pub fn sim_time(t: f64) -> f64 {
    pchip(
        &[0.0, 1.3, 2.2, 3.2, 4.5, 5.8, 6.8, 7.4, 7.9, 8.7, 9.8, 10.4],
        &[0.35, 1.5, 2.12, 2.6, 3.1, 3.65, 4.25, 4.72, 5.15, 5.65, 6.25, 6.5],
    )(t)
}

/// exposure in stops (damped for a display-referred web canvas)
pub fn exposure(t: f64) -> f64 {
    pchip(
        &[0.0, 7.38, 7.48, 7.7, 8.1, 8.6, 9.1, 9.5, 10.4],
        &[0.0, 0.0, 2.1, 3.5, 4.4, 4.75, 4.85, 4.9, 4.85],
    )(t)
        * 0.62
}

/// 0 above the surface .. 1 fully under it
pub fn underwater(t: f64) -> f64 {
    pchip(
        &[0.0, 7.4, 8.1, 8.7, 9.2, 10.4],
        &[0.0, 0.0, 1.0, 1.0, 0.15, 0.0],
    )(t)
}

/// 0 .. 1 as the water under the broken surface clears
pub fn clarity(t: f64) -> f64 {
    pchip(&[0.0, 7.5, 8.6, 10.5], &[0.0, 0.0, 1.0, 1.0])(t)
}

/// the air the lip drives down around the lens
pub fn blast(t: f64) -> f64 {
    pchip(
        &[7.3, 7.42, 7.52, 7.62, 7.75, 7.92, 8.1, 8.3, 10.5],
        &[0.0, 1.0, 0.97, 0.82, 0.6, 0.37, 0.14, 0.0, 0.0],
    )(t)
}

/// the hero wave's amplitude over the film
pub fn wall_amp(t: f64) -> f64 {
    pchip(
        &[0.0, 1.3, 2.5, 4.5, 6.5, 7.2, 7.46, 7.8, 8.6, 9.8],
        &[2.0, 3.5, 4.7, 5.3, 5.1, 5.5, 6.1, 2.2, 0.9, 0.7],
    )(t)
}

/// how far the lip is thrown forward
pub fn wall_lip(t: f64) -> f64 {
    pchip(
        &[0.0, 3.0, 6.0, 7.3, 7.46, 7.7, 8.6, 9.8],
        &[0.0, 0.18, 0.34, 0.58, 1.0, 0.55, 0.1, 0.05],
    )(t)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clock_is_monotone_and_slower_at_the_end() {
        let mut last = -1.0;
        for i in 0..=98 {
            let t = i as f64 * 0.1;
            let s = sim_time(t);
            assert!(s > last, "not monotone at {t}");
            last = s;
        }
        assert!((sim_time(0.0) - 0.35).abs() < 1e-12);
        assert!((sim_time(9.8) - 6.25).abs() < 1e-12);
    }

    #[test]
    fn the_hinge_opens_the_sound_and_the_light() {
        assert!(underwater(7.3) < 1e-9);
        assert!(underwater(8.4) > 0.99);
        assert!(exposure(9.5) > exposure(7.0) + 2.5);
        assert!((blast(7.42) - 1.0).abs() < 1e-6);
        assert!(blast(8.5) < 1e-9);
    }

    #[test]
    fn wave_collapses_after_the_lip_lands() {
        assert!(wall_amp(7.0) > 5.0);
        assert!(wall_amp(8.4) < 2.5);
        assert!((clarity(9.0) - 1.0).abs() < 1e-9);
    }

    #[test]
    fn pchip_does_not_overshoot() {
        let c = pchip(&[0.0, 1.0, 2.0], &[0.0, 1.0, 0.0]);
        for i in 0..=40 {
            let v = c(i as f64 * 0.05);
            assert!((-1e-9..=1.0 + 1e-9).contains(&v), "overshoot {v}");
        }
    }
}
