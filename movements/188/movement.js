M507.define({
  number: 188,
  title: "Unhooking the eccentric rod, third form",
  lede: "A rod pushed to and fro by the engine ends in a hooked piece, called a gab, that sits on a pin. The pin is on an arm that rocks a shaft. A big looped handle tips the gab up off the pin, so the rod no longer moves the shaft.",
  alt: "A long level rod runs along the bottom. At its right end a hump-shaped hooked piece sits on a round pin. A big looped handle rises up and to the left from a hinge near the hump, and a curved strap from its foot runs over the hump. A springy leg from the loop comes down to a small plate on the rod.",
  parts: [
      {
          "key": "rod",
          "color": "#D9B13B",
          "name": "Eccentric rod and gab",
          "note": "The long rod that the engine pushes to and fro. Its end is a hump-shaped hook, called a gab, on a hinge. The gab sits on the pin and pulls it along."
      },
      {
          "key": "arm",
          "color": "#C8873A",
          "name": "Rocking shaft and arm",
          "note": "A short arm stands up from the pin to the rocking shaft. It hides behind the gab. When the pin moves, the arm swings and turns the shaft."
      },
      {
          "key": "pin",
          "color": "#C2503F",
          "name": "Pin",
          "note": "The pin on the end of the arm. Watch it. It moves only while the gab sits on it."
      },
      {
          "key": "handle",
          "color": "#4FA58A",
          "name": "Looped handle and spring",
          "note": "A big looped handle fixed to the gab, with a strap over the hump. A springy leg from the loop rests on a plate on the rod and keeps the gab pressed down."
      }
  ],
  controls: [{ id: "h", label: "Gab", value: "on", options: [["on", "Hooked on"], ["off", "Lifted off"]] }],
  readouts: [{ id: "a", label: "Rocking shaft" }, { id: "r", label: "Gab" }],
  views: { "3d": [150, 200, 560], front: [-120, 90, 560], top: [-120, 600, 1], side: [700, 70, -20] },
  target: [-120, 80, -20],
  how: [
      "The rod slides to and fro. The gab at its end sits over the red pin, so the pin goes to and fro too. The pin swings the arm, and the arm rocks the shaft.",
      "Push the looped handle down and to the left. The gab tips up on its hinge and leaves the pin. The rod keeps sliding, but the pin, the arm and the shaft stay still. The springy leg bends while you hold it.",
      "Press Lifted off and watch the pin stop. Then press Hooked on. The gab rides on top of the pin until its notch comes round, then drops on."
  ],
  note: "This model is rebuilt from Brown's drawing. The arm and the shaft are hidden behind the gab in the drawing, so their size and the stand behind them were made up. The leg from the loop down to the plate is taken to be a flat spring. The strap over the hump may reach further down behind the gab in the drawing; here it ends on top of the hump. The engine's eccentric is off the picture, so the rod simply slides to and fro.",

  // Model units: 0.8 per pixel of the engraving, origin at the pin's centre with the rod in mid stroke.
  // R arm length (pin to shaft), E rod stroke each way, PR pin radius, HX/HY hinge, LIFT gab angle when lifted, RATE lift speed
  K: { R: 34, E: 12, PR: 14, HX: -96, HY: 32, LIFT: 0.5, RATE: 1.4 },

  // outline of the gab, in model coordinates (hinge at HX, HY); the same points draw it and test it against the pin
  gabPts: function () {
    var K = this.K, p = [[-114, -12]], i, a;
    for (i = 0; i <= 7; i++) { a = Math.PI - i * (Math.PI - 0.7) / 7; p.push([K.HX + 18 * Math.cos(a), K.HY + 18 * Math.sin(a)]); }   // round lobe round the hinge
    p.push([-70, 33], [-58, 29], [-46, 33], [-34, 42], [-22, 50], [-8, 54], [6, 54], [20, 51], [32, 44], [42, 33], [52, 20], [62, 10], [76, 5], [100, 3], [111, 1], [116, -4], [113, -12]);
    p.push([19, -12], [16, -9]);
    for (i = 0; i <= 12; i++) { a = i * Math.PI / 12; p.push([16 * Math.cos(a), 1 + 16 * Math.sin(a)]); }   // notch over the pin, 2 wider than the pin
    p.push([-16, -9], [-19, -12]);
    return p;
  },

  // pin centre inside the outline, or nearer than r to its edge
  hits: function (pts, x, y, r) {
    var inside = false, i, j, d = 1e9;
    for (i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var a = pts[i], b = pts[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
      var ex = b[0] - a[0], ey = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey || 1)));
      d = Math.min(d, Math.hypot(a[0] + ex * t - x, a[1] + ey * t - y));
    }
    return inside || d < r;
  },

  // smallest gab angle, from phi0 up, at which the gab sits on the pin without cutting into it (u: rod position)
  rest: function (phi0, u, px, py) {
    var K = this.K, pts = this.pts, phi = phi0;
    for (; phi < phi0 + 1.2; phi += 0.002) {
      var dx = px - (K.HX + u), dy = py - K.HY, cs = Math.cos(phi), sn = Math.sin(phi);
      if (!this.hits(pts, K.HX + dx * cs + dy * sn, K.HY - dx * sn + dy * cs, K.PR + 0.3)) break;
    }
    return phi;
  },

  build: function (c) {
    var T = c.THREE, P = c.P, scene = c.scene, K = this.K, R = K.R;
    var o = this.o = { th: 0, cmd: 0, phi: 0, px: 0 };
    this.pts = this.gabPts();
    function smooth(pts, n) { return new T.SplineCurve(pts.map(function (q) { return new T.Vector2(q[0], q[1]); })).getPoints(n).map(function (v) { return [v.x, v.y]; }); }

    // rocking shaft and arm: group at the shaft, the arm hangs down to the pin; turned in step()
    o.rock = new T.Group(); o.rock.position.set(0, R, 0); scene.add(o.rock);
    var sh = P.cylZ(8, 52, c.mat("arm")); P.at(sh, 0, 0, -52, o.rock);                   // shaft z -78..-26, through the bearing hole
    P.at(P.cylZ(12, 8, c.mat("arm")), 0, 0, -74, o.rock);                                  // collar z -78..-70, on the bearing's back face
    P.at(P.cylZ(11, 10, c.mat("arm")), 0, 0, -31, o.rock);                                 // boss z -36..-26
    var as = new T.Shape(); as.moveTo(-9, 0); as.lineTo(9, 0); as.lineTo(14, -R); as.lineTo(-14, -R);
    var ag = new T.ExtrudeGeometry(as, { depth: 8, bevelEnabled: false }); ag.translate(0, 0, -35);
    o.rock.add(P.mesh(ag, c.mat("arm")));                                                  // arm z -35..-27
    P.at(P.cylZ(18, 10, c.mat("arm")), 0, -R, -31, o.rock);                                // boss round the pin z -36..-26
    P.at(P.cylZ(K.PR, 51, c.mat("pin")), 0, -R, -0.5, o.rock);                             // pin z -26..25, 4 past the gab's face
    P.at(P.cylZ(7, 1, c.mat("pin", "dark")), 0, -R, 25.5, o.rock);                         // centre mark z 25..26

    // rod: slides; ends behind the gab at x -56, with a lug for the hinge
    o.rodg = new T.Group(); scene.add(o.rodg);
    P.at(P.box(324, 36, 14, c.mat("rod")), -218, 6, 0, o.rodg);                            // bar x -380..-56, y -12..24, z -7..7
    P.at(P.cylZ(12, 14, c.mat("rod")), K.HX, K.HY, 0, o.rodg);                             // hinge lug z -7..7, hidden by the gab's lobe
    P.at(P.cylZ(5, 30, c.mat("rod", "dark")), K.HX, K.HY, 8, o.rodg);                      // hinge pin z -7..23
    P.at(P.cylZ(7.5, 2, c.mat("rod", "dark")), K.HX, K.HY, 22, o.rodg);                    // its head z 21..23
    P.at(P.box(34, 12, 24, c.mat("rod")), -245, 30, 5, o.rodg);                            // stop plate x -262..-228, y 24..36 (on the rod top), z -7..17
    P.at(P.box(4, 4, 1, c.mat("rod", "dark")), -254, 30, 17.5, o.rodg);                    // screw head z 17..18
    o.spring = P.flatStrip({ points: [[0, 0], [1, 0], [2, 0]].concat([[3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [8, 0], [9, 0], [10, 0], [11, 0], [12, 0], [13, 0], [14, 0], [15, 0], [16, 0], [17, 0], [18, 0], [19, 0], [20, 0], [21, 0], [22, 0], [23, 0], [24, 0]]), thick: 5, width: 10, material: c.mat("handle") });
    o.spring.position.z = 12; o.spring.userData.live = true; scene.add(o.spring);         // flat spring z 7..17, from the plate's end face to the handle

    // gab and handle: one piece turning on the hinge; group at the hinge, children in model coordinates
    o.gab = new T.Group(); scene.add(o.gab);
    var gi = new T.Group(); gi.position.set(-K.HX, -K.HY, 0); o.gab.add(gi);
    gi.add(P.outlinePlate({ points: this.pts, depth: 14, z0: 7, material: c.mat("rod") }));                       // gab z 7..21, in front of the rod's end
    var hp = smooth([[-105, 36], [-136, 54], [-168, 72], [-200, 98], [-232, 126], [-264, 146], [-300, 158], [-324, 170], [-336, 190], [-328, 210], [-304, 220], [-264, 219], [-224, 211], [-188, 198], [-164, 178], [-151, 150]], 90);
    gi.add(P.outlinePlate({ points: P.strokeOutline(hp, 12), depth: 10, z0: 21, material: c.mat("handle") }));   // looped handle z 21..31, on the gab's face
    var sp = smooth([[-86, 38], [-66, 56], [-48, 72], [-32, 82], [-16, 84], [-6, 76], [-2, 64], [0, 50]], 40);
    gi.add(P.outlinePlate({ points: P.strokeOutline(sp, 11), depth: 8, z0: 21, material: c.mat("handle") }));    // strap over the hump z 21..29
    P.at(P.cylZ(5, 4, c.mat("handle", "dark")), -151, 150, 19, gi);                     // rivet joining the spring, z 17..21
    o.J = hp[hp.length - 1]; o.Jd = [hp[hp.length - 1][0] - hp[hp.length - 4][0], hp[hp.length - 1][1] - hp[hp.length - 4][1]];

    // stand for the shaft: bearing plate with a real hole, on a base
    var hole = []; for (var i = 0; i < 32; i++) hole.push([8.5 * Math.cos(i * Math.PI / 16), R + 8.5 * Math.sin(i * Math.PI / 16)]);
    P.at(P.outlinePlate({ points: [[-22, -40], [22, -40], [22, R + 22], [-22, R + 22]], holes: [hole], depth: 18, z0: -70, material: c.fixed }), 0, 0, 0, scene);   // bearing x -22..22, y -40..56, z -70..-52
    P.at(P.box(90, 10, 60, c.fixed), 0, -45, -61, scene);                                  // base x -45..45, y -50..-40, z -91..-31; the plate stands on y -40
  },

  step: function (c, dt, S) {
    var o = this.o, K = this.K, R = K.R, want = S.controls.h === "off";
    o.th += (S.w || 0) * dt;
    var u = K.E * Math.sin(o.th);
    o.cmd = want ? Math.min(K.LIFT, o.cmd + K.RATE * dt) : Math.max(0, o.cmd - K.RATE * dt);
    // the notch drags the pin only while its sides reach below the pin's centre
    var cs = Math.cos(o.phi), sn = Math.sin(o.phi), lx = -K.HX, ly = -12 - K.HY;            // notch mouth, from the hinge
    var nx = K.HX + u + lx * cs - ly * sn, ny = K.HY + lx * sn + ly * cs;
    var py0 = R - Math.sqrt(R * R - o.px * o.px);
    if (ny < py0) o.px = Math.max(nx - 1.2, Math.min(nx + 1.2, o.px));
    o.px = Math.max(-0.8 * R, Math.min(0.8 * R, o.px));
    var a = Math.asin(o.px / R), py = R - R * Math.cos(a);
    o.phi = this.rest(o.cmd, u, o.px, py);
    o.rock.rotation.z = a;
    o.rodg.position.x = u;
    o.gab.position.set(K.HX + u, K.HY, 0); o.gab.rotation.z = o.phi;
    // flat spring: fixed square in the plate's end face, its top riveted to the handle
    cs = Math.cos(o.phi); sn = Math.sin(o.phi);
    var jx = o.J[0] - K.HX, jy = o.J[1] - K.HY, Jx = K.HX + u + jx * cs - jy * sn, Jy = K.HY + jx * sn + jy * cs;
    var dl = Math.hypot(o.Jd[0], o.Jd[1]), dx = (o.Jd[0] * cs - o.Jd[1] * sn) / dl, dy = (o.Jd[0] * sn + o.Jd[1] * cs) / dl;
    var b0 = [-228 + u, 30], b1 = [-180 + u, 30], b2 = [Jx + dx * 60, Jy + dy * 60], b3 = [Jx, Jy], q = [];
    for (var i = 0; i <= 24; i++) {
      var t = i / 24, s = 1 - t;
      q.push([s * s * s * b0[0] + 3 * s * s * t * b1[0] + 3 * s * t * t * b2[0] + t * t * t * b3[0], s * s * s * b0[1] + 3 * s * s * t * b1[1] + 3 * s * t * t * b2[1] + t * t * t * b3[1]]);
    }
    o.spring.setPoints(q);
    function sg(v) { return (v < 0 ? "−" : v > 0 ? "+" : "") + Math.abs(v).toFixed(0); }
    S.set("a", sg(a * 180 / Math.PI) + "°");
    S.set("r", o.phi < 0.03 ? "Hooked on" : o.phi > o.cmd + 0.003 ? "Riding on the pin" : want ? (o.cmd >= K.LIFT ? "Lifted off" : "Lifting") : "Lowering");
  }
});
