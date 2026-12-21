M507.define({
  number: 237,
  title: "Crown ratchet and pawl",
  lede: "A wheel on an upright shaft has sloping teeth standing up round its rim, like a crown. An arm above it swings to and fro and carries a pawl that hangs onto the teeth. Each swing one way pushes the wheel round a few teeth, and the swing back lets the pawl slide over them.",
  alt: "A wide round drum on an upright shaft, seen from above and in front. Sloping teeth stand up round its rim. A thin arm lies across the top, turning on the shaft's upper end. Near the rim a small plate hangs from the arm and rests between two teeth.",
  parts: [
    { key: "wheel", color: "#C8873A", name: "Crown wheel", note: "A drum with sloping teeth standing up round its rim. It turns on its upright shaft. Watch the red stripe on its top." },
    { key: "arm", color: "#5E7387", name: "Swinging arm", note: "A thin rod that turns on the top of the shaft. It swings to and fro and carries the pawl." },
    { key: "pawl", color: "#C2503F", name: "Pawl", note: "A small plate that hangs from the arm. It pushes a tooth one way and lifts over the teeth the other way. Watch it." },
    { key: "shaft", color: "#4FA58A", name: "Shaft", note: "The upright shaft the wheel is fixed to. It stands in a fixed bearing at the bottom." }
  ],
  controls: [{ type: "range", id: "swing", label: "Swing of the arm", min: 5, max: 50, step: 5, value: 30, unit: "°",
    presets: [[10, "Tiny"], [30, "Medium"], [50, "Wide"]] }],
  speed: { min: 5, max: 60, value: 20, label: "Swings", unit: " a min" },
  readouts: [{ id: "arm", label: "Arm" }, { id: "wheel", label: "Wheel" }, { id: "teeth", label: "Moved on" }],
  views: { "3d": [330, 230, 520], front: [0, -20, 700], side: [700, 0, 40] },
  target: [0, -50, 0],
  how: [
    "The arm lies across the top of the wheel and swings to and fro round the shaft. A small plate called a pawl hangs from it and rests in the gap between two teeth.",
    "When the arm swings one way, the pawl pushes on the steep side of a tooth and carries the wheel round. When it swings back, the pawl meets the slope of the next tooth. It rides up, slides over the top and drops into the next gap. The wheel stays where it is. So the wheel only ever turns one way.",
    "Try the Tiny swing. The pawl rises and falls in the same gap and the wheel does not move. Then try Medium and Wide, and count how many teeth the wheel moves on each swing."
  ],
  note: "This model is rebuilt from Brown's drawing. Brown shows the pawl as a curved plate fixed to the arm. Here it is a flat plate hinged to the arm, so that it can lift over the teeth. Its own weight keeps it down. The drum, the bearing, the base, the sizes and the number of teeth were made up. A little rubbing in the bearing stops the wheel slipping back.",

  // Everything is worked out in the arm's own frame: x along the rod, y round the wheel (anticlockwise seen from above), z up.
  // The pawl is a flat plate across the rod, so it is checked in thin upright slices across its width: in each slice its
  // outline must stay clear of the line of the teeth below it. The wheel only moves when the pawl pushes it.
  init: function () {
    var K = this.K = { N: 20, R: 112, RI: 90, D: 20, BASE: 2, HZ: 52, L: 75, RH: 86, W: 10, TH: 8, A0: 25 * Math.PI / 180, GAP: .5, G: 60 };
    K.st = 2 * Math.PI / K.N;
    // the pawl's outline, drawn at rest round its hinge (y, z): a bar leading clockwise, its nose cut upright to meet a steep face
    var Zn = K.BASE + .6 - K.HZ, Yn = -Math.sqrt(K.L * K.L - Zn * Zn), e = [Yn / K.L, Zn / K.L], n = [-e[1], e[0]];
    if (n[1] < 0) n = [-n[0], -n[1]];                                       // n points up, away from the teeth
    var sT = (Yn - K.TH * n[0]) / e[0];
    K.Q = [[6 * e[0], 6 * e[1]], [Yn, Zn], [sT * e[0] + K.TH * n[0], sT * e[1] + K.TH * n[1]], [6 * e[0] + K.TH * n[0], 6 * e[1] + K.TH * n[1]]];
    K.YN = Yn;
    var o = this.o = { th: 0, a: K.A0, b: .3, pv: 0, phi: 0 };              // the pawl held up, then let fall
    o.phi = Math.atan2(Yn, K.RH) + K.A0 - .15;                              // a gap under the nose, its steep face ahead
    for (var i = 0; i < 600; i++) {                                         // turn the wheel back under the resting pawl until a steep face meets the nose
      this.drop(1);
      if (this.clr(o.a, o.b, o.phi + .0005) < K.GAP) break;
      o.phi += .0005;
    }
    o.phi0 = o.phi;
  },
  // height of the teeth at the angle u round the wheel: rises along the slope, drops at the steep face on each multiple of the pitch
  hAt: function (u) { var K = this.K, f = u / K.st + 1e-9; f -= Math.floor(f); return K.BASE + K.D * f; },
  // top of the wheel at (x, y) in the arm's frame
  surf: function (x, y, a, phi) {
    var K = this.K, r = Math.hypot(x, y);
    if (r > K.R) return -60;
    if (r < K.RI) return 0;
    return this.hAt(Math.atan2(y, x) + a - phi);
  },
  // nearest distance from the pawl to the wheel (0 if they cross), smallest over slices across the pawl's width
  clr: function (a, b, phi) {                                               // b > 0 lifts the nose
    var K = this.K, cb = Math.cos(b), sb = Math.sin(b), P = [], y0 = 1e9, y1 = -1e9, zmin = 1e9, i, j, k, m = 1e9, self = this;
    K.Q.forEach(function (q) { var y = cb * q[0] + sb * q[1], z = K.HZ - sb * q[0] + cb * q[1]; P.push([y, z]); y0 = Math.min(y0, y); y1 = Math.max(y1, y); zmin = Math.min(zmin, z); });
    if (zmin > K.BASE + K.D + 5) return 5;
    y0 -= 2; y1 += 2;
    for (k = -2; k <= 2; k++) {
      var x = K.RH + k * K.W / 4, br = [], L = [], Y;
      [K.RI, K.R].forEach(function (r) { if (r > x) { var w = Math.sqrt(r * r - x * x); br.push(w, -w); } });
      for (j = Math.ceil((Math.atan2(y0, x) + a - phi) / K.st); j * K.st <= Math.atan2(y1, x) + a - phi; j++) br.push(x * Math.tan(j * K.st - a + phi));
      for (Y = y0; Y < y1; Y += 2) br.push(Y);
      br.push(y1);
      br = br.filter(function (v) { return v >= y0 && v <= y1; }).sort(function (p, q) { return p - q; });
      br.forEach(function (v) { L.push([v, self.surf(x, v - 1e-6, a, phi)], [v, self.surf(x, v + 1e-6, a, phi)]); });
      for (i = 0; i < P.length; i++) {
        var p0 = P[i], p1 = P[(i + 1) % P.length];
        for (j = 0; j + 1 < L.length; j++) {
          var w0 = L[j], w1 = L[j + 1];
          if (Math.max(w0[1], w1[1]) < Math.min(p0[1], p1[1]) - m) continue;
          m = Math.min(m, this.sd(p0, p1, w0, w1));
        }
      }
      for (i = 0; i < P.length; i++) if (P[i][1] < this.surf(x, P[i][0], a, phi)) return 0;   // a corner below the teeth
    }
    return m;
  },
  sd: function (a, b, c, d) {                                                // distance between two segments
    function cr(p, q, r) { return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); }
    function ps(p, q, r) { var dx = r[0] - q[0], dy = r[1] - q[1], k = ((p[0] - q[0]) * dx + (p[1] - q[1]) * dy) / (dx * dx + dy * dy || 1); k = Math.max(0, Math.min(1, k)); return Math.hypot(q[0] + k * dx - p[0], q[1] + k * dy - p[1]); }
    if ((cr(a, b, c) > 0) !== (cr(a, b, d) > 0) && (cr(c, d, a) > 0) !== (cr(c, d, b) > 0)) return 0;
    return Math.min(ps(a, c, d), ps(b, c, d), ps(c, a, b), ps(d, a, b));
  },
  // first value from x0 going by dx (at most n steps) where ok() holds, closed in on the edge; null if none
  seek: function (ok, x0, dx, n) {
    var i, x;
    for (i = 1; i <= n; i++) { x = x0 + i * dx; if (ok(x)) break; }
    if (i > n) return null;
    var bad = x - dx, good = x;
    for (i = 0; i < 12; i++) { var mid = (bad + good) / 2; if (ok(mid)) good = mid; else bad = mid; }
    return good;
  },
  // the pawl falls by its weight for a time h, until it rests on the teeth
  drop: function (h) {
    var K = this.K, o = this.o, self = this, b1;
    o.pv += K.G * h; b1 = Math.max(-.6, o.b - o.pv * h);
    if (this.clr(o.a, b1, o.phi) < K.GAP) {
      var lo = b1, hi = o.b, i;
      for (i = 0; i < 14; i++) { var mid = (lo + hi) / 2; if (self.clr(o.a, mid, o.phi) < K.GAP) lo = mid; else hi = mid; }
      b1 = hi; o.pv = 0;
    }
    o.b = b1;
  },

  // h: time step, w: input speed (rad/s), sw: full swing of the arm (radians)
  phys: function (h, w, sw) {
    var K = this.K, o = this.o, self = this, a0 = o.a, r;
    o.th += w * h;
    o.a = K.A0 + sw * (1 - Math.cos(o.th)) / 2;                             // arm angle: back anticlockwise first, then clockwise to push
    if (this.clr(o.a, o.b, o.phi) < K.GAP / 2) {                        // touching: less than half the usual gap
      if (o.a < a0) {                                                        // swinging clockwise: the nose pushes a steep face, so the wheel turns
        var ok = function (p) { return self.clr(o.a, o.b, p) >= .8 * K.GAP; };
        r = this.seek(ok, o.phi, -.0003, Math.ceil((a0 - o.a) / .0003) + 20);
        if (r !== null) o.phi = r;
      } else {                                                               // swinging back: a slope lifts the nose
        r = this.seek(function (b) { return self.clr(o.a, b, o.phi) >= .8 * K.GAP; }, o.b, .0005, 1600);
        if (r !== null) { o.b = r; o.pv = 0; }
      }
    }
    this.drop(h);
  },

  build: function (c) {
    var T = c.THREE, P = c.P, scene = c.scene, i;
    this.init();
    var K = this.K, o = this.o;

    // Everything lives in G: local x, y are the floor, local z is up (world up). Drum top face z = 0.
    var G = this.G = new T.Group(); G.rotation.x = -Math.PI / 2; scene.add(G);
    var mw = c.mat("wheel");
    o.wheel = new T.Group(); G.add(o.wheel);
    P.at(P.cylZ(K.R, 36, mw), 0, 0, -18, o.wheel);                            // drum z -36..0
    P.at(P.faceRatchet({ teeth: K.N, rIn: K.RI, rOut: K.R, depth: K.D, base: K.BASE, material: mw }), 0, 0, 0, o.wheel);   // teeth z 0..22, on the drum's top face
    P.at(P.cylZ(11, 94, c.mat("shaft")), 0, 0, -83, o.wheel);                 // shaft z -130..-36, from the bearing's top face to the drum's underside
    P.at(P.cylZ(11, 66, c.mat("shaft")), 0, 0, 33, o.wheel);                  // shaft z 0..66, from the drum's top through the arm's collar
    P.at(P.box(64, 5, 1, c.mat("wheel", "mark")), 50, 0, 1, o.wheel);         // red stripe r 18..82, z 0.5..1.5, lifted off the drum's top
    P.at(P.cylZ(14, 2, c.mat("shaft", "dark")), 0, 0, 1, o.wheel);           // dark ring round the shaft, z 0..2

    // swinging arm, turning on the top of the shaft
    o.arm = new T.Group(); G.add(o.arm);
    var ma = c.mat("arm");
    function ring(ro, ri, d) {                                                // a flat ring of thickness d, z 0..d
      var sh = new T.Shape(); sh.absarc(0, 0, ro, 0, 2 * Math.PI, false);
      var hl = new T.Path(); hl.absarc(0, 0, ri, 0, 2 * Math.PI, true); sh.holes.push(hl);
      return new T.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 32 });
    }
    P.at(new T.Mesh(ring(16, 11, 16), ma), 0, 0, K.HZ - 8, o.arm);           // collar z 44..60, round the shaft
    P.at(P.cylX(4, 202, ma), 115, 0, K.HZ, o.arm);                            // rod x 14..216, z 48..56, from inside the collar's wall
    P.at(P.sphere(5, ma), 216, 0, K.HZ, o.arm);                               // rounded end

    // pawl: its outline is drawn in (y, z) round the hinge and made as thick as K.W along the rod
    o.pawl = new T.Group(); o.pawl.position.set(K.RH, 0, K.HZ); o.arm.add(o.pawl);
    o.pawl.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(0, 1, 0), new T.Vector3(0, 0, 1), new T.Vector3(1, 0, 0)));
    o.turn = new T.Group(); o.pawl.add(o.turn);
    var ps = new T.Shape(); K.Q.forEach(function (q, k) { if (k) ps.lineTo(q[0], q[1]); else ps.moveTo(q[0], q[1]); });
    var pg = new T.ExtrudeGeometry(ps, { depth: K.W, bevelEnabled: false }); pg.translate(0, 0, -K.W / 2);
    o.turn.add(new T.Mesh(pg, c.mat("pawl")));                                // plate, x 81..91 along the rod
    var eg = ring(9, 4, K.W + 2); eg.translate(0, 0, -K.W / 2 - 1);
    o.turn.add(new T.Mesh(eg, c.mat("pawl")));                                // eye round the rod, x 80..92

    // supports
    P.at(P.box(70, 70, 30, c.fixed), 0, 0, -145, G);                           // bearing x,y -35..35, z -160..-130; the shaft stands on its top face
    P.at(P.box(280, 280, 12, c.fixed), 0, 0, -166, G);                         // base x,y -140..140, z -172..-160; bearing stands on z -160
    this.place();
  },

  place: function () {
    var o = this.o;
    o.wheel.rotation.z = o.phi;
    o.arm.rotation.z = o.a;
    o.turn.rotation.z = -o.b;
  },

  step: function (c, dt, S) {
    var o = this.o, K = this.K, n = Math.max(1, Math.ceil(dt / .004)), i, sw = (+S.controls.swing) * Math.PI / 180;
    for (i = 0; i < n; i++) this.phys(dt / n, S.w, sw);
    this.place();
    var turned = Math.round((o.phi0 - o.phi) * 180 / Math.PI), moved = Math.round((o.phi0 - o.phi) / K.st);
    S.set("arm", Math.round((o.a - K.A0) * 180 / Math.PI) + "°");
    S.set("wheel", turned + "°");
    S.set("teeth", moved + (moved === 1 ? " tooth" : " teeth"));
  }
});
