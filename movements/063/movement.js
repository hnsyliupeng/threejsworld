M507.define({
  number: 63,
  title: "Jumping counter wheel",
  lede: "A disc turns slowly and steadily, but the star wheel beside it stands still, then jumps. Each jump moves it on by exactly one point. That makes turns easy to count, which is why meters and turn counters use it.",
  alt: "A long lever, the drop, is held at its left end by a flat spring. A big screw on the drop carries a pawl whose point sits in a gap of a twelve-pointed star wheel. The drop's pointed foot rests on a pin of a disc at the right.",
  parts: [
    { key: "disc", color: "#5E7387", name: "Disc with pins", note: "Turns steadily. Each pin lifts the foot of the drop, then slips out from under it." },
    { key: "star", color: "#C8873A", name: "Star wheel", note: "The counting wheel. It only moves when the pawl pushes it. Watch the red mark to count the jumps." },
    { key: "pawl", color: "#C2503F", name: "Pawl", note: "A finger that pushes the star, called a pawl. It hangs from the screw on the drop. Its round belly hangs over the disc, so the pins lift it too." },
    { key: "drop", color: "#D9B13B", name: "Drop", note: "A lever held by the flat spring at its left end. The pins lift its pointed foot. It carries the screw the pawl hangs from, and a small pin that comes down on the pawl's arm." },
    { key: "spring", color: "#4FA58A", name: "Spring", note: "A flat strip of springy steel. It bends as the drop is lifted, then throws the drop down again." }
  ],
  controls: [{ id: "pins", label: "Pins on the disc", value: "3", options: [["1", "1 pin"], ["2", "2 pins"], ["3", "3 pins"]] }],
  speed: { min: 1, max: 12, value: 6, label: "Disc speed", unit: " rpm" },
  readouts: [{ id: "disc", label: "Disc" }, { id: "star", label: "Star wheel" }],
  views: { "3d": [300, 170, 700], front: [-20, 5, 800], side: [800, 20, -15] },
  target: [-20, 5, -15],
  how: [
    "The disc turns all the time. A pin comes up under the yellow drop and the round belly of the red pawl and lifts them both slowly. The flat spring at the left bends. The point of the pawl rises up out of its gap.",
    "The pin slips out from under the pawl's belly first. The pawl falls, and its point drops into the next gap of the star. A moment later the pin slips out from under the drop's foot. The spring throws the drop down very fast. The pawl's point is caught in its gap, so it pushes the star round by one point. The small pin on the drop comes down on the pawl's arm and holds the point deep in the gap. The star then waits, still, until the next pin arrives.",
    "However slowly the disc turns, each jump is just as quick, so the count is easy to read. Try 1 pin, then 3. Count how many points the star moves for each turn of the disc."
  ],
  note: "This model is rebuilt from Brown's drawing. Brown says the drop and pawl are carried by a spring at the left, so here the whole drop swings on that spring. The big screw rides on the drop and is the pawl's hinge. If the screw were fixed to the plate, the pawl could never reach the next gap. Brown draws the pawl flat beside the star. Here it sits just in front of the star, and only its point reaches back into the gaps. That way its belly can pass over the star's points when the pawl falls. The plate, the block that holds the spring and all the sizes were made up.",

  build: function (c) {
    var T = c.THREE, P = c.P, scene = c.scene, K = this.geom(), o = this.o, i;
    o.pins = [];
    // Layers along z, back to front: plate face -36; disc -34..-26 with pins reaching to 13; drop -20..-12; star -8..2;
    // pawl 4..12 in front of the star (clear of its face at 2 and its mark at 3.5), with only its point reaching back to -8, into the star's gaps.
    var sp = [];
    for (i = 0; i < K.N; i++) { sp.push([K.RT * Math.cos(i * K.st), K.RT * Math.sin(i * K.st)], [K.RR * Math.cos(i * K.st + K.h), K.RR * Math.sin(i * K.st + K.h)]); }
    o.star = new T.Group(); o.star.position.set(K.SX, K.SY, 0); scene.add(o.star);
    o.star.add(P.outlinePlate({ points: sp, depth: 10, z0: -8, material: c.mat("star") }));     // star z -8..2
    P.at(P.cylZ(6, 28, c.mat("star")), 0, 0, -22, o.star);                                     // shaft z -36..-8, plate face to the star's back
    P.at(P.cylZ(13, 3, c.mat("star")), 0, 0, 3.5, o.star);                                    // hub z 2..5, on the star's front face
    P.at(P.cylZ(6, 1, c.mat("star", "mark")), K.RT - 16, 0, 3, o.star);                       // red mark on one point, z 2.5..3.5, lifted off the face

    // drop: swings about the middle of the flat spring. It carries the screw (the pawl's hinge) and the small pin
    o.drop = new T.Group(); o.drop.position.set(K.OX, K.OY, 0); scene.add(o.drop);
    o.drop.add(P.outlinePlate({ points: K.drop, depth: 8, z0: -20, material: c.mat("drop") }));  // drop z -20..-12
    P.at(P.cylZ(6, 24, c.mat("drop", "dark")), K.hx, K.hy, 0, o.drop);                        // screw shank z -12..12, from the drop's front face through the pawl's eye
    P.at(P.cylZ(15, 4, c.mat("drop", "dark")), K.hx, K.hy, 14, o.drop);                       // screw head z 12..16, on the pawl's front face
    var slot = P.at(P.box(24, 3, 1, c.mat("drop", "light")), K.hx, K.hy, 17, o.drop);         // slot z 16.5..17.5, lifted off the head
    slot.rotation.z = .9;
    P.at(P.cylZ(4, 25, c.mat("drop", "dark")), K.stud[0], K.stud[1], .5, o.drop);             // small pin z -12..13, from the drop's front face, above the pawl's arm

    // pawl: hangs from the screw, in the star's layer
    var eye = []; for (i = 0; i < 16; i++) eye.push([6.5 * Math.cos(i * Math.PI / 8), 6.5 * Math.sin(i * Math.PI / 8)]);
    o.pawl = new T.Group(); scene.add(o.pawl);
    o.pawl.add(P.outlinePlate({ points: K.pawl, depth: 8, z0: 4, holes: [eye], material: c.mat("pawl") }));     // pawl z 4..12
    o.pawl.add(P.outlinePlate({ points: K.beak, depth: 12, z0: -8, material: c.mat("pawl") }));                 // its point z -8..4, meeting the back face

    // flat spring: one end in a fixed block, the other fixed to the front of the drop's tail
    o.blade = P.flatStrip({ points: this.blade(0), thick: 3, width: 8, material: c.mat("spring") });
    o.blade.userData.live = true; P.at(o.blade, 0, 0, -8, scene);                              // z -12..-4, lying on the drop's front face
    P.at(P.box(20, 28, 32, c.fixed), K.OX - 42, K.OY, -20, scene);                            // block x -258..-238, z -36..-4; the spring starts at its right face
    P.at(P.cylZ(5, 24, c.fixed), -162, 52.9, -24, scene);                                      // stop pin z -36..-12, top at y 57.9 under the tail's lower edge

    // disc with pins, turning clockwise as seen from the front
    o.disc = new T.Group(); o.disc.position.set(K.DX, K.DY, 0); scene.add(o.disc);
    P.at(P.cylZ(104, 8, c.mat("disc")), 0, 0, -30, o.disc);                                   // disc z -34..-26
    P.at(P.cylZ(5, 2, c.mat("disc")), 0, 0, -35, o.disc);                                     // shaft z -36..-34, plate face to disc back
    P.at(P.cylZ(14, 4, c.mat("disc")), 0, 0, -24, o.disc);                                    // hub z -26..-22
    P.at(P.box(60, 5, 1, c.mat("disc", "dark")), 46, 0, -25, o.disc);                         // dark stripe z -25.5..-24.5, lifted off the face, from the hub outwards
    for (i = 0; i < 3; i++) {                                                                  // pins z -26..13, from the disc's face past the pawl's front
      var pin = P.at(new T.Group(), 0, 0, 0, o.disc); o.pins.push(pin);
      P.at(P.cylZ(K.rp, 39, c.mat("disc", "dark")), 0, 0, -6.5, pin);
    }

    // supports
    P.at(P.box(530, 410, 10, c.fixed), -17.5, 15, -41, scene);                                // plate x -282.5..247.5, y -190..220, z -46..-36
    P.at(P.box(570, 12, 120, c.fixed), -17.5, -196, -40, scene);                              // base y -202..-190; the plate stands on y -190

    this.settle();
  },

  // points along the flat spring: straight out of the block, bent about its middle, then straight along the drop's tail
  blade: function (th) {
    var K = this.K, c = Math.cos(th), s = Math.sin(th), p = [], i;
    for (i = 0; i <= 6; i++) { var t = i / 6, u = 1 - t; p.push([K.OX - 32 * u * u + 32 * c * t * t, K.OY + 32 * s * t * t]); }
    p.push([K.OX + 58 * c, K.OY + 58 * s]);
    return p;
  },
  // run two pins past, so the model opens exactly as it rests between jumps
  settle: function () {
    var o = this.o; o.th = 0; o.w = 0; o.ps = this.K.gs; o.pv = 0; o.da = 0; o.phi = 47 * Math.PI / 180;
    while (this.pawlStar(0, o.ps, o.phi)) o.phi -= .005;                     // start with the pawl's point in a gap
    while (o.da < 4 * Math.PI / 3) this.phys(.004, .63, 3);
    o.da = 0; o.phi0 = o.phi;
  },

  // Shapes and sizes. No drawing here, so the same numbers serve the picture and the contact tests.
  geom: function () {
    var K = this.K = { SX: -46, SY: -66, RT: 92, RR: 68, N: 12, DX: 126, DY: -10, RPIN: 80, rp: 6, OX: -206, OY: 64, HX: -68.8, HY: 143.9,
      tip: [51, -156.9], g0: 220 * Math.PI / 180, gs: 6.5 * Math.PI / 180, G: 80, ks: 60, pre: .3, cd: 3 };
    K.st = 2 * Math.PI / K.N; K.h = K.st / 2;
    function arc(cx, cy, r, a0, a1, n) { var p = [], i, a; for (i = 0; i <= n; i++) { a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return p; }
    // pawl, drawn at rest about its hinge (the screw), as Brown draws it: a ring round the screw, a thin arm, and a teardrop
    // with its point at the lower left. The point sits in the star's gap. The round belly hangs over the disc, where the pins lift it:
    // at rest the belly's lowest curve (centre 97.5, -140.8, radius 22) is world (44, 15), just above the pin where it first lifts the foot.
    // The pin slides out from under the belly long before it leaves the foot.
    var cg = Math.cos(K.gs), sg = Math.sin(K.gs), bx = 44 - K.HX, by = 15 - K.HY, B = [cg * bx + sg * by, -sg * bx + cg * by];
    var T = K.tip, body = [[66, -21], [94, -19], [118, -24], [136, -36], [146, -54], [148, -76], [141, -100], [129, -120]].concat(
      arc(B[0], B[1], 22, -10, -130, 8), [T, [53, -135], [56, -110], [59, -85], [62, -60], [62, -45]]);
    K.B = B;
    K.pawl = arc(0, 0, 22, -75, -365, 20).concat([[50, -10]], body, [[44, -28], [24, -22]]);   // arm top passes y -7.1 at x 40, under the small pin
    K.body = K.pawl;
    // the point: the only part in the star's layer, inside the teardrop's outline
    K.beak = [T, [54, -130], [57, -100], [66, -104], [70, -130], [68, -155.8]];
    K.probe = [];                                                            // points about 3 apart round the point
    for (var i = 0; i < K.beak.length; i++) {
      var a = K.beak[i], b = K.beak[(i + 1) % K.beak.length], m = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3), j;
      for (j = 0; j < m; j++) K.probe.push([a[0] + (b[0] - a[0]) * j / m, a[1] + (b[1] - a[1]) * j / m]);
    }
    // drop, drawn at rest in world coordinates, then moved so its origin is the spring's bending point
    var foot = [[54, 100], [67, 86], [66, 62], [54, 30], [56, -20], [34, 20], [14, 56]];   // the pointed foot; its tip rides on a pin
    // As Brown draws it, a broad triangle: tail at the left, the screw's boss at the top, the pointed foot at the right, and an arch over the star
    var dw = [[-182, 72], [-150, 74], [-124, 98]].concat(arc(K.HX, K.HY, 34, 200, 30, 14), [[-22, 152], [0, 138], [28, 120]], foot.slice(0, 6),
      arc(K.SX, K.SY, 106, 48, 138, 12), [[-140, 60], [-182, 56]]);
    function loc(p) { return [p[0] - K.OX, p[1] - K.OY]; }
    K.drop = dw.map(loc); K.foot = foot.map(loc);
    K.hx = K.HX - K.OX; K.hy = K.HY - K.OY;
    // the pawl rests turned gs from how it is drawn; the small pin sits on top of its arm in that pose (arm top y -7.1 at x 40, stud radius 4)
    K.stud = [K.HX + 40 * cg + 3.1 * sg - K.OX, K.HY + 40 * sg - 3.1 * cg - K.OY];
    this.o = { th: 0, w: 0, ps: 0, pv: 0, phi: 47 * Math.PI / 180, da: 0 };
    return K;
  },

  // star outline radius at a star-local angle (points on multiples of the step)
  rim: function (u) {
    var K = this.K; u = ((u % K.st) + K.st) % K.st; var a = u > K.h ? K.st - u : u;
    var px = K.RR * Math.cos(K.h), py = K.RR * Math.sin(K.h);
    return K.RT * py / (Math.cos(a) * py - Math.sin(a) * (px - K.RT));
  },
  pip: function (P, x, y) { var inn = false, a, b; for (a = 0, b = P.length - 1; a < P.length; b = a++) if ((P[a][1] > y) !== (P[b][1] > y) && x < (P[b][0] - P[a][0]) * (y - P[a][1]) / (P[b][1] - P[a][1]) + P[a][0]) inn = !inn; return inn; },
  // does a pin (centre x, y in the outline's own coordinates) touch or sit inside an outline?
  pinIn: function (P, x, y) {
    var r = this.K.rp, a, b;
    for (a = 0, b = P.length - 1; a < P.length; b = a++) {
      var ex = P[b][0] - P[a][0], ey = P[b][1] - P[a][1], t = Math.max(0, Math.min(1, ((x - P[a][0]) * ex + (y - P[a][1]) * ey) / (ex * ex + ey * ey)));
      if (Math.hypot(P[a][0] + t * ex - x, P[a][1] + t * ey - y) < r) return true;
    }
    return this.pip(P, x, y);
  },
  hinge: function (th) { var K = this.K, c = Math.cos(th), s = Math.sin(th); return [K.OX + c * K.hx - s * K.hy, K.OY + s * K.hx + c * K.hy]; },
  pinAt: function (i, n) { var K = this.K, g = K.g0 - this.o.da + i * 2 * Math.PI / n; return [K.DX + K.RPIN * Math.cos(g), K.DY + K.RPIN * Math.sin(g)]; },
  footHit: function (th, n) {
    var K = this.K, c = Math.cos(th), s = Math.sin(th), i;
    for (i = 0; i < n; i++) { var p = this.pinAt(i, n), x = p[0] - K.OX, y = p[1] - K.OY, lx = c * x + s * y, ly = -s * x + c * y; if (lx > 200 && this.pinIn(K.foot, lx, ly)) return true; }
    return false;
  },
  // does a pin touch the pawl's teardrop?
  pawlPin: function (th, ps, n) {
    var K = this.K, H = this.hinge(th), c = Math.cos(ps), s = Math.sin(ps), i;
    for (i = 0; i < n; i++) { var p = this.pinAt(i, n), x = p[0] - H[0], y = p[1] - H[1]; if (this.pinIn(K.body, c * x + s * y, -s * x + c * y)) return true; }
    return false;
  },
  pawlStar: function (th, ps, phi) {
    var K = this.K, H = this.hinge(th), c = Math.cos(ps), s = Math.sin(ps), i, q = K.probe;
    for (i = 0; i < q.length; i++) {                                         // a point of the pawl inside the star
      var dx = H[0] + c * q[i][0] - s * q[i][1] - K.SX, dy = H[1] + s * q[i][0] + c * q[i][1] - K.SY, r = Math.hypot(dx, dy);
      if (r < K.RT && r < this.rim(Math.atan2(dy, dx) - phi) - .05) return true;
    }
    for (i = 0; i < K.N; i++) {                                              // a point of the star inside the pawl
      var a = phi + i * K.st, x = K.SX + K.RT * Math.cos(a) - H[0], y = K.SY + K.RT * Math.sin(a) - H[1], lx = c * x + s * y, ly = -s * x + c * y;
      if (this.pip(K.beak, lx, ly)) return true;
    }
    return false;
  },
  // first angle from `from` towards `from + span` at which test() is false, or null
  seek: function (test, from, span) {
    var d = span > 0 ? .002 : -.002, k, m = Math.floor(Math.abs(span) / .002), a = from;
    for (k = 1; k <= m; k++) { a = from + k * d; if (!test(a)) { var lo = a - d, hi = a; for (var j = 0; j < 7; j++) { var mid = (lo + hi) / 2; if (test(mid)) lo = mid; else hi = mid; } return hi; } }
    return null;
  },

  phys: function (h, wd, n) {
    var K = this.K, o = this.o, self = this;
    o.da += wd * h;
    // drop: the spring throws it down onto its stop. A pin holds it up, either under its foot
    // or under the pawl's tail while the pawl's arm presses up on the small pin.
    o.w += (-K.ks * (o.th + K.pre) - K.cd * o.w) * h;
    var th = o.th + o.w * h;
    if (th < 0) { th = 0; o.w = 0; }
    function lift(a) { return self.footHit(a, n) || self.pawlPin(a, a + K.gs, n); }
    if (lift(th)) { var t2 = this.seek(lift, th, .3); if (t2 !== null) th = t2; o.w = Math.max(0, (th - o.th) / h); }
    // pawl: hangs from the screw and falls by its weight. The small pin on the drop stops it swinging up past its arm.
    var top = th + K.gs, phi = o.phi, ps;
    o.pv -= K.G * h;
    ps = o.ps + o.pv * h;
    if (ps >= top) { ps = top; o.pv = 0; }                                   // the small pin carries the pawl, or strikes it as the drop falls
    function hit(a) { return self.pawlStar(th, a, phi) || self.pawlPin(th, a, n); }
    if (hit(ps)) {
      o.pv = 0;
      var fall = th < o.th, lim = fall ? .03 : 1, up = Math.min(lim, top - ps), a = this.seek(hit, ps, up);   // swing up just clear: resting on the star, or lifted by a pin
      if (a === null && up < lim && !hit(top)) a = top;
      if (a !== null) ps = a;
      else if (fall) {                                                       // the point is wedged in its gap as the drop falls: it drives the star
        var d, f = null, b;
        for (d = .002; d < .2 && f === null; d += .002) {
          b = this.pawlStar(th, ps, phi - d) ? this.seek(function (x) { return self.pawlStar(th, x, phi - d); }, ps, Math.min(.012, top - ps)) : ps;
          if (b !== null && !self.pawlPin(th, b, n)) { f = d; ps = b; }
        }
        if (f !== null) o.phi = phi - f;
        else { th = o.th; ps = o.ps; o.w = 0; }
      } else { th = o.th; ps = o.ps; o.w = 0; }                              // nothing gives: the drop waits
    }
    o.th = th; o.ps = ps;
  },

  step: function (c, dt, S) {
    var K = this.K, o = this.o, i, n = Math.ceil(dt / .004), np = +S.controls.pins;
    if (o.np && o.np !== np) this.settle();                                  // a new number of pins starts again from rest
    o.np = np;
    for (i = 0; i < n; i++) this.phys(dt / n, S.w, np);
    var H = this.hinge(o.th);
    o.drop.rotation.z = o.th;
    o.pawl.position.set(H[0], H[1], 0); o.pawl.rotation.z = o.ps;
    o.star.rotation.z = o.phi;
    o.disc.rotation.z = -o.da;
    o.pins.forEach(function (pin, j) {
      var g = K.g0 + j * 2 * Math.PI / np;
      pin.visible = j < np; pin.position.x = K.RPIN * Math.cos(g); pin.position.y = K.RPIN * Math.sin(g);
    });
    o.blade.setPoints(this.blade(o.th));
    S.set("disc", (o.da / (2 * Math.PI)).toFixed(1) + " turns");
    var pts = Math.round((o.phi0 - o.phi) / K.st - .3);
    S.set("star", pts + (pts === 1 ? " point" : " points"));
  }
});
