//! Cross-language checks: the Rust core must agree with the TypeScript mirror
//! that the web app actually runs.  Regenerate the vectors with
//! `npm run core:golden` (see scripts/gen-golden.mjs).

use seareel_core::audio;
use seareel_core::ocean::Ocean;
use seareel_core::timeline;
use seareel_core::whale::Whale;

include!("golden_data.rs");

fn close(actual: f64, expected: f64, tol: f64) -> bool {
    (actual - expected).abs() <= tol * (1.0 + expected.abs())
}

#[test]
fn wave_spectrum_matches_typescript() {
    let ocean = Ocean::new(0x5ea);
    let pack = ocean.pack();
    assert_eq!(pack.len(), GOLDEN_WAVES.len());
    for (i, expected) in GOLDEN_WAVES.iter().enumerate() {
        assert!(
            close(pack[i], *expected, 1e-12),
            "wave[{i}] {} != {expected}",
            pack[i]
        );
    }
}

#[test]
fn ocean_heights_match_typescript() {
    let mut ocean = Ocean::new(0x5ea);
    ocean.wall_amp = 4.0;
    for (i, expected) in GOLDEN_HEIGHTS.iter().enumerate() {
        let x = GOLDEN_HEIGHT_ARGS[i * 3];
        let z = GOLDEN_HEIGHT_ARGS[i * 3 + 1];
        let t = GOLDEN_HEIGHT_ARGS[i * 3 + 2];
        let h = ocean.height(x, z, t);
        assert!(close(h, *expected, 1e-11), "height[{i}] at ({x},{z},{t}) {h} != {expected}");
    }
}

#[test]
fn whale_profile_matches_typescript() {
    let whale = Whale::new();
    let ss = [0.1, 0.25, 0.4, 0.5, 0.65, 0.8, 0.925, 0.99];
    for (i, s) in ss.iter().enumerate() {
        let r = whale.radius_at(*s);
        let ay = whale.aspect_y_at(*s);
        let az = whale.aspect_z_at(*s);
        let arch = whale.arch(*s);
        assert!(close(r, GOLDEN_PROFILE[i * 4], 1e-11), "radius({s})");
        assert!(close(ay, GOLDEN_PROFILE[i * 4 + 1], 1e-11), "aspect y({s})");
        assert!(close(az, GOLDEN_PROFILE[i * 4 + 2], 1e-11), "aspect z({s})");
        assert!(close(arch, GOLDEN_PROFILE[i * 4 + 3], 1e-11), "arch({s})");
    }
    let volume = whale.volume();
    assert!(
        close(volume, GOLDEN_WHALE_VOLUME, 1e-6),
        "volume {volume} != {GOLDEN_WHALE_VOLUME}"
    );
}

#[test]
fn whale_sections_match_typescript() {
    let whale = Whale::new();
    for i in 0..(GOLDEN_RING.len() / 4) {
        let s = GOLDEN_RING[i * 4];
        let th = GOLDEN_RING[i * 4 + 1];
        let p = whale.body_ring(s, th);
        assert!(close(p.y, GOLDEN_RING[i * 4 + 2], 1e-10), "ring y[{i}] {}", p.y);
        assert!(close(p.z, GOLDEN_RING[i * 4 + 3], 1e-10), "ring z[{i}] {}", p.z);
    }
}

#[test]
fn film_clock_matches_typescript() {
    for i in 0..GOLDEN_CLOCK.len() {
        let t = GOLDEN_CLOCK_ARGS[i];
        let s = timeline::sim_time(t);
        assert!(close(s, GOLDEN_CLOCK[i], 1e-11), "sim_time({t}) {s} != {}", GOLDEN_CLOCK[i]);
    }
    for (i, expected) in GOLDEN_UNDERWATER.iter().enumerate() {
        let t = [7.3, 7.6, 8.1, 8.7, 9.2][i];
        assert!(close(timeline::underwater(t), *expected, 1e-11));
    }
    for (i, expected) in GOLDEN_BLAST.iter().enumerate() {
        let t = [7.3, 7.42, 8.1][i];
        assert!(close(timeline::blast(t), *expected, 1e-11));
    }
    for (i, expected) in GOLDEN_EXPOSURE.iter().enumerate() {
        let t = [7.0, 7.6, 8.6, 9.5][i];
        assert!(close(timeline::exposure(t), *expected, 1e-11));
    }
    for (i, expected) in GOLDEN_WALL.iter().enumerate() {
        let t = [0.0, 4.5, 7.46, 8.6][i];
        assert!(close(timeline::wall_amp(t), *expected, 1e-11));
    }
}

#[test]
fn pchip_matches_typescript() {
    let c = timeline::pchip(&[0.0, 1.0, 2.0], &[0.0, 1.0, 0.0]);
    for (i, expected) in GOLDEN_PCHIP.iter().enumerate() {
        let x = i as f64 * 0.25;
        assert!(close(c(x), *expected, 1e-12), "pchip({x}) {} != {expected}", c(x));
    }
}

#[test]
fn audio_matches_typescript() {
    for (i, expected) in GOLDEN_MINNAERT.iter().enumerate() {
        let r = [0.0015, 0.01, 0.05][i];
        assert!(close(audio::minnaert_hz(r), *expected, 1e-12));
    }
    let bubble = audio::bubble_sample(0.01, 8000.0);
    assert!(bubble.len() >= GOLDEN_BUBBLE.len());
    for (i, expected) in GOLDEN_BUBBLE.iter().enumerate() {
        assert!(close(bubble[i], *expected, 1e-6), "bubble[{i}] {} != {expected}", bubble[i]);
    }
    let call = audio::whale_call_sample(16000.0);
    for (i, expected) in GOLDEN_CALL.iter().enumerate() {
        let idx = i * 1500;
        assert!(idx < call.len());
        assert!(close(call[idx], *expected, 1e-6), "call[{idx}] {} != {expected}", call[idx]);
    }
}
