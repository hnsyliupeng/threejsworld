M507.define({
  number: 189,
  title: "Unhooking the eccentric rod, fourth form",
  lede: "A rod pushed to and fro by the engine has a hooked hump, called a gab, that sits on a pin. The pin is on an arm that rocks a shaft. A lever and a hanging link lift the end of the rod, so the gab leaves the pin and the shaft stops.",
  alt: "A long level rod with a hump near its right end sits on a round pin. Above the hump a big round shaft has an arm hanging down behind the rod to the pin. To the right a short link hangs from a bent lever with a tall upright handle, down to an eye on the tail of the rod.",
  parts: [
      {
          "key": "rod",
          "color": "#D9B13B",
          "name": "Eccentric rod",
          "note": "The long rod that the engine pushes to and fro. It is hooked under the hump, called a gab, and sits on the pin. Its far end can tip up and down."
      },
      {
          "key": "arm",
          "color": "#C8873A",
          "name": "Rocking shaft and arm",
          "note": "The arm hangs from the rocking shaft behind the rod. When the pin moves, the arm swings and turns the shaft. The pale stripe on the shaft's end shows the turning."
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
          "name": "Lever and link",
          "note": "A lever bent at a right angle, called a bell crank, with a tall upright handle. A link hangs from its short arm to the tail of the rod. Pulling the handle over lifts the tail."
      }
  ],
  controls: [{ id: "h", label: "Gab", value: "on", options: [["on", "Hooked on"], ["off", "Lifted off"]] }],
  readouts: [{ id: "a", label: "Rocking shaft" }, { id: "r", label: "Gab" }],
  views: { "3d": [290, 250, 700], front: [-50, 120, 760], top: [-50, 850, 1], side: [820, 120, -20] },
  target: [-50, 120, -20],
  how: [
      "The rod slides to and fro. The gab under its hump sits over the red pin, so the pin goes to and fro too. The pin swings the arm, and the arm rocks the shaft above.",
      "Pull the tall handle over to the left. The bell crank turns, its link pulls up the tail of the rod, and the gab rises off the pin. The rod keeps sliding, but the pin, the arm and the shaft stay still.",
      "Press Lifted off and watch the pin stop. Then press Hooked on. The gab rides on top of the pin until its notch comes round, then drops on."
  ],
  note: "This model is rebuilt from Brown's drawing. The stand, the bearing behind the shaft and the stud the bell crank turns on were made up. The drawing does not show which eye of the bell crank is fixed; here it is the one at the foot of the handle. The engine's eccentric is off the picture, so the left end of the rod simply slides to and fro.",

  // Model units: 0.8 per pixel of the engraving, origin at the pin's centre with the rod in mid stroke.
  // R arm length, E rod stroke each way, PR pin radius, HX/HY the rod's far end (it tips about it), LIFT rod angle when lifted,
  // C bell crank pivot, LC its short arm, TX/TY eye on the rod's tail, UP handle length
  K: { R: 116, E: 18, PR: 12, HX: -250, HY: 3, LIFT: 0.16, RATE: 0.4, CX: 54, CY: 152, LC: 64, TX: 118, TY: 2, UP: 120 },

  // outline of the rod, in model coordinates; the same points draw it and test it against the pin
  gabPts: function () {
    var K = this.K, p = [[-262, -14], [-262, 20], [-64, 20], [-52, 21], [-42, 25], [-32, 32], [-20, 40], [-8, 44], [4, 44], [14, 41], [22, 36], [28, 30], [33, 22], [38, 12], [43, 5], [50, 2], [104, 2]], i, a;
    for (i = 1; i < 12; i++) { a = Math.PI - i * Math.PI / 12; p.push([K.TX + 14 * Math.cos(a), K.TY + 14 * Math.sin(a)]); }   // round lug round the eye
    p.push([132, 2], [150, 1], [158, -2], [161, -8], [156, -14], [17, -14], [14, -11]);
    for (i = 0; i <= 12; i++) { a = i * Math.PI / 12; p.push([14 * Math.cos(a), 1 + 14 * Math.sin(a)]); }   // notch over the pin, 2 wider than the pin
    p.push([-14, -11], [-17, -14]);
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

  // smallest rod angle, from phi0 up, at which the rod sits on the pin without cutting into it (u: rod position)
  rest: function (phi0, u, px, py) {
    var K = this.K, pts = this.pts, phi = phi0;
    for (; phi < phi0 + 0.5; phi += 0.0005) {
      var dx = px - (K.HX + u), dy = py - K.HY, cs = Math.cos(phi), sn = Math.sin(phi);
      if (!this.hits(pts, K.HX + dx * cs + dy * sn, K.HY - dx * sn + dy * cs, K.PR + 0.3)) break;
    }
    return phi;
  },

  build: function (c) {
    var T = c.THREE, P = c.P, scene = c.scene, K = this.K, R = K.R;
    var o = this.o = { th: 0, cmd: 0, phi: 0, px: 0 };
    this.pts = this.gabPts();
    K.LL = Math.hypot(K.CX + K.LC - K.TX, K.CY - K.TY);                                   // link length, with the crank arm level when hooked on

    // rocking shaft and arm: group at the shaft, the arm hangs down to the pin; turned in step()
    o.rock = new T.Group(); o.rock.position.set(0, R, 0); scene.add(o.rock);
    P.at(P.cylZ(21, 52, c.mat("arm")), 0, 0, -52, o.rock);                                 // shaft z -78..-26, through the bearing hole
    P.at(P.cylZ(26, 8, c.mat("arm")), 0, 0, -74, o.rock);                                  // collar z -78..-70, on the bearing's back face
    P.at(P.cylZ(32, 10, c.mat("arm")), 0, 0, -31, o.rock);                                 // boss z -36..-26
    P.at(P.cylZ(21, 1, c.mat("arm", "dark")), 0, 0, -25.5, o.rock);                        // shaft end z -26..-25
    P.at(P.box(34, 5, 1, c.mat("arm", "light")), 0, 0, -24.5, o.rock);                     // stripe z -25..-24
    var as = new T.Shape(); as.moveTo(-20, 0); as.lineTo(20, 0); as.lineTo(14, -R); as.lineTo(-14, -R);
    var ag = new T.ExtrudeGeometry(as, { depth: 8, bevelEnabled: false }); ag.translate(0, 0, -35);
    o.rock.add(P.mesh(ag, c.mat("arm")));                                                  // arm z -35..-27
    P.at(P.cylZ(28, 10, c.mat("arm")), 0, -R, -31, o.rock);                                // disc round the pin z -36..-26
    P.at(P.cylZ(K.PR, 36, c.mat("pin")), 0, -R, -8, o.rock);                               // pin z -26..10, 3 past the rod's face
    P.at(P.cylZ(6, 1, c.mat("pin", "dark")), 0, -R, 10.5, o.rock);                         // centre mark z 10..11

    // rod: one piece, tips about its far end; group at that end, children in model coordinates
    o.rod = new T.Group(); scene.add(o.rod);
    var ri = new T.Group(); ri.position.set(-K.HX, -K.HY, 0); o.rod.add(ri);
    ri.add(P.outlinePlate({ points: this.pts, depth: 14, z0: -7, material: c.mat("rod") }));                                // rod z -7..7
    ri.add(P.outlinePlate({ points: P.strokeOutline([[-262, 4], [-186, 4]], 7), depth: 1, z0: 7.5, material: c.mat("rod", "dark") }));   // slot of the strap end, lifted 0.5
    P.at(P.cylZ(3.5, 1, c.mat("rod", "dark")), -186, 4, 8, ri);                              // its round end z 7.5..8.5
    P.at(P.cylZ(5, 10, c.mat("rod", "dark")), K.TX, K.TY, 12, ri);                         // pin in the eye z 7..17

    // bell crank: short arm level to the right, handle straight up; group at its pivot
    o.crank = new T.Group(); o.crank.position.set(K.CX, K.CY, 0); scene.add(o.crank);
    P.at(P.cylZ(16, 6, c.mat("handle")), 0, 0, 20, o.crank);                                // boss z 17..23
    P.at(P.cylZ(6, 1, c.mat("handle", "dark")), 0, 0, 23.5, o.crank);                      // pivot head z 23..24
    var cs = new T.Shape(); cs.moveTo(0, 10); cs.lineTo(K.LC, 7); cs.lineTo(K.LC, -7); cs.lineTo(0, -10);
    var cg = new T.ExtrudeGeometry(cs, { depth: 6, bevelEnabled: false }); cg.translate(0, 0, 17);
    o.crank.add(P.mesh(cg, c.mat("handle")));                                              // short arm z 17..23
    P.at(P.cylZ(12, 6, c.mat("handle")), K.LC, 0, 20, o.crank);                           // eye z 17..23
    P.at(P.cylZ(5, 14, c.mat("handle", "dark")), K.LC, 0, 16, o.crank);                    // pin for the link z 9..23
    P.at(P.box(8, K.UP - 14, 6, c.mat("handle")), 0, 14 + (K.UP - 14) / 2, 20, o.crank);  // upright handle y 14..UP, z 17..23
    o.link = new T.Group(); scene.add(o.link);                                             // link z 9..15, between the rod's face and the crank
    var lk = [], h0 = [], h1 = [], k;
    for (k = 0; k <= 16; k++) lk.push([K.LL + 9 * Math.cos(-Math.PI / 2 + k * Math.PI / 16), 9 * Math.sin(-Math.PI / 2 + k * Math.PI / 16)]);
    for (k = 0; k <= 16; k++) lk.push([9 * Math.cos(Math.PI / 2 + k * Math.PI / 16), 9 * Math.sin(Math.PI / 2 + k * Math.PI / 16)]);
    for (k = 0; k < 24; k++) { h0.push([5.4 * Math.cos(k * Math.PI / 12), 5.4 * Math.sin(k * Math.PI / 12)]); h1.push([K.LL + 5.4 * Math.cos(k * Math.PI / 12), 5.4 * Math.sin(k * Math.PI / 12)]); }
    o.link.add(P.outlinePlate({ points: lk, holes: [h0, h1], depth: 6, z0: 9, material: c.mat("handle") }));   // round-ended bar with an eye at each end

    // stand: one plate carries the shaft (through a real hole) and the stud of the bell crank
    var hole = []; for (var i = 0; i < 40; i++) hole.push([21.5 * Math.cos(i * Math.PI / 20), R + 21.5 * Math.sin(i * Math.PI / 20)]);
    P.at(P.outlinePlate({ points: [[-40, -40], [40, -40], [40, 124], [72, 140], [72, 168], [38, 168], [-40, 150]], holes: [hole], depth: 18, z0: -70, material: c.fixed }), 0, 0, 0, scene);   // z -70..-52
    P.at(P.cylZ(6, 69, c.fixed), K.CX, K.CY, -17.5, scene);                                // stud z -52..17, from the plate's face to the crank's back
    P.at(P.box(140, 10, 60, c.fixed), 10, -45, -61, scene);                                // base x -60..80, y -50..-40, z -91..-31; the plate stands on y -40
  },

  step: function (c, dt, S) {
    var o = this.o, K = this.K, R = K.R, want = S.controls.h === "off";
    o.th += (S.w || 0) * dt;
    var u = K.E * Math.sin(o.th);
    o.cmd = want ? Math.min(K.LIFT, o.cmd + K.RATE * dt) : Math.max(0, o.cmd - K.RATE * dt);
    // the notch drags the pin only while its sides reach below the pin's centre
    var cs = Math.cos(o.phi), sn = Math.sin(o.phi), lx = -K.HX, ly = -14 - K.HY;            // notch mouth, from the rod's far end
    var nx = K.HX + u + lx * cs - ly * sn, ny = K.HY + lx * sn + ly * cs;
    var py0 = R - Math.sqrt(R * R - o.px * o.px);
    if (ny < py0) o.px = Math.max(nx - 1.2, Math.min(nx + 1.2, o.px));
    o.px = Math.max(-0.5 * R, Math.min(0.5 * R, o.px));
    var a = Math.asin(o.px / R), py = R - R * Math.cos(a);
    o.phi = this.rest(o.cmd, u, o.px, py);
    o.rock.rotation.z = a;
    o.rod.position.set(K.HX + u, K.HY, 0); o.rod.rotation.z = o.phi;
    // bell crank turned so that the link, of fixed length, reaches the eye on the rod's tail
    cs = Math.cos(o.phi); sn = Math.sin(o.phi);
    var tx = K.HX + u + (K.TX - K.HX) * cs - (K.TY - K.HY) * sn, ty = K.HY + (K.TX - K.HX) * sn + (K.TY - K.HY) * cs;
    var dx = tx - K.CX, dy = ty - K.CY, d = Math.hypot(dx, dy);
    var be = Math.atan2(dy, dx) + Math.acos(Math.max(-1, Math.min(1, (K.LC * K.LC + d * d - K.LL * K.LL) / (2 * K.LC * d))));
    o.crank.rotation.z = be;
    var ex = K.CX + K.LC * Math.cos(be), ey = K.CY + K.LC * Math.sin(be);
    o.link.position.set(tx, ty, 0); o.link.rotation.z = Math.atan2(ey - ty, ex - tx);
    function sg(v) { return (v < 0 ? "−" : v > 0 ? "+" : "") + Math.abs(v).toFixed(0); }
    S.set("a", sg(a * 180 / Math.PI) + "°");
    S.set("r", o.phi < 0.005 ? "Hooked on" : o.phi > o.cmd + 0.001 ? "Riding on the pin" : want ? (o.cmd >= K.LIFT ? "Lifted off" : "Lifting") : "Lowering");
  }
});
