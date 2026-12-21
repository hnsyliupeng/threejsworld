M507.define({
  number: 232,
  title: "Lifted pawl and toothed wheel",
  lede: "A long handle rocks up and down. Lifting it first raises a small hook, called a pawl, out of the teeth. Lowering it drops the hook into a gap and pulls the wheel round. So rocking the handle turns the wheel in steps.",
  alt: "A large toothed wheel with square teeth. A tall flat plate stands upright above the wheel's middle. A long level handle reaches out to the right from the plate. A thin rod rises from the handle to a curved hook at the top right of the wheel. The point of the hook sits between two teeth.",
  parts: [
    { key: "wheel", color: "#C8873A", name: "Ratchet wheel", note: "A wheel with square teeth, called a ratchet wheel. It only moves when the hook pushes a tooth. The dark stripe shows how far it has turned." },
    { key: "arm", color: "#5E7387", name: "Handle", note: "The long handle that you rock. It is joined to the plate by a pin and can tilt a little before it moves the plate." },
    { key: "plate", color: "#D9B13B", name: "Plate and rod", note: "The tall plate turns on the wheel's own shaft. The rod joins the handle to the hook, so tilting the handle lifts or drops the hook." },
    { key: "pawl", color: "#C2503F", name: "Pawl", note: "The curved hook, hinged at the top of the plate. Watch the tooth on its end: it lifts out of a gap, rides over the teeth, drops into a gap and pulls." }
  ],
  controls: [{ type: "range", id: "swing", label: "Swing of the handle", min: 10, max: 60, step: 2, value: 30, unit: "°",
    presets: [[20, "Too short"], [30, "Just right"], [50, "Wide"]] }],
  speed: { min: 2, max: 30, value: 10, label: "Swings", unit: " a min" },
  readouts: [{ id: "arm", label: "Handle" }, { id: "wheel", label: "Wheel" }],
  views: { "3d": [368, 208, 935], front: [70, 25, 1150], side: [1100, 40, 0] },
  target: [70, 25, 0],
  how: [
    "Rock the handle up and down. It is pinned to a tall plate that turns on the same shaft as the wheel. At the top of the plate a curved hook, the pawl, rests with its point between two teeth.",
    "When you lift the handle, it first tilts a little on its pin. The rod then raises the point out of the gap. Lifting further swings the whole plate back, and the hook rides over the teeth. When you lower the handle, it first tilts back and the point drops into a gap. Lowering further drags the plate and the wheel forward.",
    "Try a short swing. The handle tilts and the hook lifts, but the plate never swings far enough to reach the next gap, so the wheel does not move. Try the middle swing, then a wide one, and watch the wheel gain more teeth on each swing."
  ],
  note: "This model is rebuilt from Brown's drawing. The pins, the stops that limit how far the handle tilts, the board, the base, the sizes and the number of teeth were made up. The square tooth on the end of the hook was made up too. They were chosen so the tooth really lifts clear of the teeth, travels back and drops into a gap. The drawing shows two rods. Here there is one. The wheel is held still between pushes, as a little rubbing would do in a real machine.",

  // Kinematics, all flat (seen from the front). The wheel turns about the origin by th. The plate turns about the
  // origin by al. The handle is pinned to the plate at Q and is set by the hand to the angle phi; it may tilt on the
  // plate by d = phi - al, between 0 (hook down) and dm (hook lifted). The rod from the handle sets the hook's angle.
  init: function () {
    var TAU = 2 * Math.PI, DEG = Math.PI / 180, i, j;
    var K = this.K = { N: 20, RT: 215, RR: 185, fl: .12, ft: .36, Hx: 3, Hy: 240, Qx: 73, LBx: 130, Ux: 30, Uy: 25, dm: .14, GAP: .5 };
    K.pit = TAU / K.N;
    // The hook's band ends just outside the teeth, at radius 225 and 40 degrees; its tooth hangs from there towards the centre
    var ea = 40 * DEG, E = [225 * Math.cos(ea), 225 * Math.sin(ea)];
    K.TL = Math.hypot(E[0] - K.Hx, E[1] - K.Hy); K.c0 = Math.atan2(E[1] - K.Hy, E[0] - K.Hx);
    var n = [-Math.cos(ea), -Math.sin(ea)], t = [-Math.sin(ea), Math.cos(ea)], cc = Math.cos(-K.c0), sc = Math.sin(-K.c0);
    // tooth outline (s inwards from the band's end, w along the rim), then put in the hook's own frame
    K.tooth = [[-6, -9], [30, -7], [34, -4], [34, 4], [30, 7], [-6, 9]].map(function (q) {
      var x = E[0] + n[0] * q[0] + t[0] * q[1] - K.Hx, y = E[1] + n[1] * q[0] + t[1] * q[1] - K.Hy;
      return [cc * x - sc * y, sc * x + cc * y];
    });
    // wheel outline, the same points as the mesh
    var W = K.W = [];
    for (i = 0; i < K.N; i++) {
      var a0 = i * K.pit, fl = K.fl, ft = K.ft;
      W.push([K.RR, a0], [K.RT, a0 + fl * K.pit]);
      for (j = 1; j <= 3; j++) W.push([K.RT, a0 + (fl + ft * j / 3) * K.pit]);
      W.push([K.RR, a0 + (2 * fl + ft) * K.pit]);
      for (j = 1; j <= 3; j++) W.push([K.RR, a0 + (2 * fl + ft + (1 - 2 * fl - ft) * j / 4) * K.pit]);
    }
    K.Wp = W.map(function (q) { return [q[0] * Math.cos(q[1]), q[0] * Math.sin(q[1])]; });
    var u0 = this.rot(K.Ux, K.Uy, K.c0);
    K.LL = Math.hypot(K.Hx + u0[0] - K.LBx, K.Hy + u0[1]);                  // rod length, from the closed position
    this.o = { th: 40 * DEG - .8 * K.pit, al: 0, phi: 0, psi: 0 };        // a gap's middle under the hook's tooth
    while (this.clr(0, K.c0, this.o.th + .0005) >= K.GAP) this.o.th += .0005;   // turn the wheel back until the tooth just touches the face it pushes
    for (i = 0; i < 5; i++) this.move(0);
    this.o.th0 = this.o.th;
  },
  rot: function (x, y, a) { return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; },
  lb: function (d) { var K = this.K, r = this.rot(K.LBx - K.Qx, 0, d); return [K.Qx + r[0], r[1]]; },   // lower end of the rod, plate frame
  // angle of the hook (plate frame) for a tilt d of the handle, with the rod length fixed
  hook: function (d) {
    var K = this, k = this.K, lb = this.lb(d), a = k.c0 - .1, b = k.c0 + .7, m, i;
    function f(g) { var u = K.rot(k.Ux, k.Uy, g); return Math.hypot(k.Hx + u[0] - lb[0], k.Hy + u[1] - lb[1]) - k.LL; }
    var fa = f(a);
    for (i = 0; i < 40; i++) { m = (a + b) / 2; if ((f(m) > 0) === (fa > 0)) { a = m; fa = f(a); } else b = m; }
    return (a + b) / 2;
  },
  // nearest distance from the hook's tooth to the wheel's teeth (0 if they cross)
  clr: function (al, g, th) {
    var K = this.K, P = [], lo = 1e9, hi = -1e9, i, j, self = this;
    K.tooth.forEach(function (q) {
      var h = self.rot(q[0], q[1], g), w = self.rot(K.Hx + h[0], K.Hy + h[1], al - th), an = Math.atan2(w[1], w[0]);
      P.push(w); lo = Math.min(lo, an); hi = Math.max(hi, an);
    });
    var m = 1e9, NW = K.Wp.length, per = NW / K.N, i0 = Math.floor(lo / K.pit) - 1, i1 = Math.ceil(hi / K.pit) + 1;
    for (j = i0 * per; j < i1 * per; j++) {
      var w0 = K.Wp[((j % NW) + NW) % NW], w1 = K.Wp[(((j + 1) % NW) + NW) % NW];
      for (i = 0; i < P.length; i++) m = Math.min(m, this.sd(P[i], P[(i + 1) % P.length], w0, w1));
    }
    return m;
  },
  sd: function (a, b, c, d) {                                                // distance between two segments
    function cr(p, q, r) { return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); }
    function ps(p, q, r) { var dx = r[0] - q[0], dy = r[1] - q[1], k = ((p[0] - q[0]) * dx + (p[1] - q[1]) * dy) / (dx * dx + dy * dy || 1); k = Math.max(0, Math.min(1, k)); return Math.hypot(q[0] + k * dx - p[0], q[1] + k * dy - p[1]); }
    if ((cr(a, b, c) > 0) !== (cr(a, b, d) > 0) && (cr(c, d, a) > 0) !== (cr(c, d, b) > 0)) return 0;
    return Math.min(ps(a, c, d), ps(b, c, d), ps(c, a, b), ps(d, a, b));
  },
  // One small step of the hand. The plate stays where it is until a stop on the handle's tilt drags it. If the hook's
  // tooth would touch the wheel, the plate first gives a little (the tooth slides along a tooth top or down a slope).
  // If that is not enough, the handle is going down and the hook is fully down, so the tooth pushes the wheel forward.
  move: function (phi) {
    var K = this.K, o = this.o, self = this, lo = phi - K.dm, hi = phi, al = Math.min(Math.max(o.al, lo), hi), i, sg, a2, ok = null;
    function f(a, th) { return self.clr(a, self.hook(phi - a), th) >= K.GAP; }
    o.pushing = false;
    if (!f(al, o.th)) {
      for (i = 1; i <= 24 && ok === null; i++) for (sg = -1; sg <= 1; sg += 2) {
        a2 = al + sg * i * .0005; if (a2 < lo - 1e-12 || a2 > hi + 1e-12) continue;
        if (f(a2, o.th)) { ok = a2; break; }
      }
      if (ok !== null) al = ok;
      else {                                                                 // the tooth pushes the wheel round, only forwards
        var t1 = null, t0 = o.th, tb;
        for (i = 1; i <= 400; i++) if (f(al, o.th - i * .0005)) { t1 = o.th - i * .0005; break; }
        if (t1 === null) { o.stuck = (o.stuck || 0) + 1; o.phi = phi; return; }
        tb = t1 + .0005;
        for (i = 0; i < 12; i++) { var mid = (t1 + tb) / 2; if (f(al, mid)) t1 = mid; else tb = mid; }
        o.th = t1; o.pushing = true;
      }
    }
    o.al = al; o.phi = phi;
  },

  build: function (c) {
    var T = c.THREE, P = c.P, scene = c.scene, TAU = 2 * Math.PI, i, j;
    this.init();
    var K = this.K, o = this.o, N = K.N, PIT = K.pit, RT = K.RT, RR = K.RR;
    // ---- wheel: disc z -8..8, collar behind z -26..-8 (on the board), collar in front z 8..12
    var sh = new T.Shape(), pts = [];
    function pt(r, a) { pts.push([r * Math.cos(a), r * Math.sin(a)]); }
    for (i = 0; i < N; i++) {
      var a0 = i * PIT, fl = .12, ft = .36;
      pt(RR, a0); pt(RT, a0 + fl * PIT);
      for (j = 1; j <= 3; j++) pt(RT, a0 + (fl + ft * j / 3) * PIT);
      pt(RR, a0 + (2 * fl + ft) * PIT);
      for (j = 1; j <= 3; j++) pt(RR, a0 + (2 * fl + ft + (1 - 2 * fl - ft) * j / 4) * PIT);
    }
    pts.forEach(function (p, k) { if (k) sh.lineTo(p[0], p[1]); else sh.moveTo(p[0], p[1]); });
    var wg = new T.ExtrudeGeometry(sh, { depth: 16, bevelEnabled: false, curveSegments: 1 }); wg.translate(0, 0, -8);
    o.wheel = new T.Group(); scene.add(o.wheel);
    o.wheel.add(new T.Mesh(wg, c.mat("wheel")));
    P.at(P.cylZ(14, 18, c.mat("wheel")), 0, 0, -17, o.wheel);                // collar z -26..-8, on the board face at z -26
    P.at(P.cylZ(14, 4, c.mat("wheel")), 0, 0, 10, o.wheel);                  // collar z 8..12, under the plate
    P.at(P.box(130, 8, 1, c.mat("wheel", "dark")), 105, 0, 9, o.wheel);       // dark stripe x 40..170, z 8.5..9.5, lifted off the face
    P.at(P.cylZ(7, 44.5, c.mat("wheel", "dark")), 0, 0, -3.25, o.wheel);     // axle z -25.5..19, from inside the back collar into the plate's hole (front face z 20)
    // ---- plate: z 12..20, long upright piece from the axle to the hinge of the hook
    o.plate = new T.Group(); scene.add(o.plate);
    var L = Math.hypot(K.Hx, K.Hy), td = Math.atan2(K.Hy, K.Hx), ph = Math.acos((44 - 22) / L), hs = new T.Shape();
    hs.moveTo(44 * Math.cos(td + ph), 44 * Math.sin(td + ph));
    hs.absarc(0, 0, 44, td + ph, td + TAU - ph, false);
    hs.lineTo(K.Hx + 22 * Math.cos(td - ph), K.Hy + 22 * Math.sin(td - ph));
    hs.absarc(K.Hx, K.Hy, 22, td - ph, td + ph, false);
    hs.closePath();
    var hole = new T.Path(); hole.absarc(0, 0, 7.5, 0, TAU, true); hs.holes.push(hole);   // the plate turns on the axle
    var hg = new T.ExtrudeGeometry(hs, { depth: 8, bevelEnabled: false, curveSegments: 24 }); hg.translate(0, 0, 12);
    o.plate.add(new T.Mesh(hg, c.mat("plate")));                              // z 12..20, on the wheel's front collar
    P.at(P.cylZ(5, 16.5, c.mat("arm", "dark")), K.Qx, 0, 20.75, o.plate);     // handle pin z 12.5..29, starts inside the plate (back face z 12)
    P.at(P.cylZ(5, 16.5, c.mat("arm", "dark")), K.Hx, K.Hy, 20.75, o.plate);  // hook hinge z 12.5..29
    // ---- handle: z 20..28, hinged on the plate at the pin; local origin at the pin, x along the handle
    o.arm = new T.Group(); scene.add(o.arm);
    P.at(P.box(350, 18, 8, c.mat("arm")), 102, 0, 24, o.arm);                 // x -73..277 (0..350 from the axle), y -9..9, z 20..28
    P.at(P.cylZ(20, 8, c.mat("arm")), -73, 0, 24, o.arm);                     // round end over the axle z 20..28
    P.at(P.cylZ(5, 16, c.mat("arm", "dark")), K.LBx - K.Qx, 0, 29, o.arm);    // rod pin z 21..37
    // ---- rod z 28..36 (strip z 28.5..35.5, round ends z 28..36), from the handle up to the hook
    o.rod = new T.Group(); scene.add(o.rod);
    P.at(P.box(K.LL, 14, 7, c.mat("plate")), K.LL / 2, 0, 32, o.rod);
    P.at(P.cylZ(9, 8, c.mat("plate")), 0, 0, 32, o.rod);
    P.at(P.cylZ(9, 8, c.mat("plate")), K.LL, 0, 32, o.rod);
    // ---- hook: z 20..28, hinged at the top of the plate, band curved outside the rim, tooth reaches back into the wheel's layer
    o.pawl = new T.Group(); scene.add(o.pawl);
    var ps = [], bu = 18, s, w, ps2 = new T.Shape();
    for (i = 0; i <= 24; i++) { s = i / 24; w = 8 - 3 * s; ps.push([s * K.TL, bu * Math.sin(Math.PI * s) + w]); }
    for (i = 24; i >= 0; i--) { s = i / 24; w = 8 - 3 * s; ps.push([s * K.TL, bu * Math.sin(Math.PI * s) - w]); }
    ps.forEach(function (p, k) { if (k) ps2.lineTo(p[0], p[1]); else ps2.moveTo(p[0], p[1]); });
    var pg = new T.ExtrudeGeometry(ps2, { depth: 7, bevelEnabled: false, curveSegments: 1 }); pg.translate(0, 0, 20.5);
    o.pawl.add(new T.Mesh(pg, c.mat("pawl")));                                // z 20.5..27.5
    P.at(P.cylZ(11, 8, c.mat("pawl")), 0, 0, 24, o.pawl);                     // boss z 20..28
    P.at(P.box(K.Ux, 12, 7, c.mat("pawl")), K.Ux / 2, K.Uy / 2, 24, o.pawl).rotation.z = Math.atan2(K.Uy, K.Ux);   // short arm to the rod pin
    P.at(P.cylZ(9, 8, c.mat("pawl")), K.Ux, K.Uy, 24, o.pawl);                // rod pin boss z 20..28
    var ts = new T.Shape(); K.tooth.forEach(function (q, k) { if (k) ts.lineTo(q[0], q[1]); else ts.moveTo(q[0], q[1]); });
    var tg = new T.ExtrudeGeometry(ts, { depth: 34, bevelEnabled: false }); tg.translate(0, 0, -6);
    o.pawl.add(new T.Mesh(tg, c.mat("pawl", "mark")));                        // tooth z -6..28, in the gap and up to the band (the same outline as the contact test)
    P.at(P.cylZ(4, 9, c.mat("arm", "dark")), K.Ux, K.Uy, 33.5, o.pawl);       // rod pin z 29..38 ... at the rod's top end
    // ---- supports: board and base
    P.at(P.box(690, 495, 8, c.fixed), 95, 22.5, -30, scene);                 // board x -250..440, y -225..270, z -34..-26
    P.at(P.box(730, 12, 100, c.fixed), 95, -231, -40, scene);                // base x -270..460, y -237..-225, z -90..10; board stands on y -225
    this.place(0);
  },

  place: function (phi) {
    var K = this.K, o = this.o, al = o.al, d = phi - al, g = this.hook(d), lbp = this.lb(d), self = this;
    function w(p) { return self.rot(p[0], p[1], al); }
    var q = w([K.Qx, 0]), lb = w(lbp), u = this.rot(K.Ux, K.Uy, g), uw = w([K.Hx + u[0], K.Hy + u[1]]), hw = w([K.Hx, K.Hy]);
    o.wheel.rotation.z = o.th;
    o.plate.rotation.z = al;
    o.arm.position.set(q[0], q[1], 0); o.arm.rotation.z = phi;
    o.rod.position.set(lb[0], lb[1], 0); o.rod.rotation.z = Math.atan2(uw[1] - lb[1], uw[0] - lb[0]);
    o.pawl.position.set(hw[0], hw[1], 0); o.pawl.rotation.z = al + g;
  },

  step: function (c, dt, S) {
    var o = this.o, K = this.K, A = S.controls.swing * Math.PI / 180, d = S.w * dt, n = Math.max(1, Math.ceil(Math.abs(d) / .004)), i, phi = o.phi;
    for (i = 0; i < n; i++) { o.psi += d / n; phi = A * (1 - Math.cos(o.psi)) / 2; this.move(phi); }   // the handle rises from level and comes back
    this.place(phi);
    var deg = Math.round(phi * 180 / Math.PI), tt = Math.max(0, Math.round((o.th0 - o.th) / K.pit));
    S.set("arm", (deg > 0 ? "+" : "") + deg + "°");
    S.set("wheel", tt + (tt === 1 ? " tooth" : " teeth"));
  }
});
