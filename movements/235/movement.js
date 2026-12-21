M507.define({
  number: 235,
  title: "Tappet arm and ratchet wheel",
  lede: "A long arm swings up and down. A hinged hook on its end, called a tappet, catches a point of a star-shaped wheel and pushes it round as the arm rises. On the way down the hook folds out of the way. So the wheel only ever turns one way.",
  alt: "A star-shaped wheel with six sharp points. Below and to the right a long arm lies almost level, hinged at its right end. A pointed hook is hinged on the arm's left end and leans up towards the star. A small coil spring under the arm joins the hook's tail to the arm. A curved finger hangs from a pin above the star and rests between two points on its left side.",
  parts: [
    { key: "wheel", color: "#C8873A", name: "Star wheel", note: "A wheel with six sharp points, like a star. It is pushed round one point at a time. Watch the red mark on its face." },
    { key: "arm", color: "#5E7387", name: "Swinging arm", note: "A long bar hinged at its right end. It swings up and down and carries the tappet." },
    { key: "tappet", color: "#C2503F", name: "Tappet", note: "A pointed hook hinged on the arm. Going up, its point pushes the star round. Coming down, it folds and slides over the next point. Watch it." },
    { key: "click", color: "#4FA58A", name: "Holding finger", note: "A curved finger on a fixed pin, resting between two points of the star. It lets the star turn forward and stops it from turning back." },
    { key: "spring", color: "#8E7AA8", name: "Small spring", note: "A coil spring from the tail of the tappet to the arm. It holds the tappet against a stop pin, and stretches when the tappet folds." }
  ],
  controls: [{ type: "range", id: "swing", label: "Swing of the arm", min: 6, max: 40, step: 2, value: 26, unit: "°",
    presets: [[8, "Small"], [26, "Medium"], [40, "Wide"]] }],
  speed: { min: 5, max: 60, value: 20, label: "Swings", unit: " a min" },
  readouts: [{ id: "arm", label: "Arm" }, { id: "wheel", label: "Wheel" }, { id: "teeth", label: "Moved on" }],
  views: { "3d": [400, 120, 560], front: [120, -20, 680], side: [820, 0, 20] },
  target: [120, -20, 10],
  how: [
    "The long arm swings up, then down. A pointed hook called the tappet is hinged on its left end and leans up towards the star. A small spring under the arm holds the hook against a stop pin.",
    "Going up, the point of the hook meets the underside of a point of the star. The stop pin will not let the hook give way, so it pushes the star round. Coming down, the hook meets the top of the next point. Now it can give way. It folds outwards, slides round the point and the spring pulls it back. A curved finger on a fixed pin stops the star from turning back.",
    "Try the Small swing. The hook never reaches the star, so the star does not move. Then try Medium and Wide. The star moves on one point for each swing, because the hook lets go of a point once it has pushed it out of its path."
  ],
  note: "This model is rebuilt from Brown's drawing. Brown draws the tappet lying along the arm. Here it leans up from the arm's end, so that when it folds its point swings away from the star. Brown shows the spring as a thin curled wire. Here it is a coil. The stop pin for the tappet, the plate behind, the pins, the sizes and the exact shapes of the hook and the finger were made up. Brown does not say what the curved finger is. Here it is a holding finger that rests on the star by its own weight.",

  // Flat contact model, seen from the front, with the star's centre at the origin. The arm turns about its pin, the
  // tappet folds on the arm, the finger turns on its pin and the star turns about the origin. Every outline is checked
  // against the star's outline, so no part of a body can pass through a point. The star only moves when it is pushed.
  init: function () {
    var K = this.K = { N: 6, RT: 78, RR: 38, T0: 18 * Math.PI / 180, AP: [330, -117], C: [-5, 97], GAP: .5, G: 80, GC: 40,
      RA: 291.5, A0: 176 * Math.PI / 180, TL: 62, TA: 50 * Math.PI / 180 };
    K.st = 2 * Math.PI / K.N;
    var i, star = [];
    for (i = 0; i < K.N; i++) {
      var a = K.T0 + i * K.st;
      star.push([K.RT * Math.cos(a), K.RT * Math.sin(a)], [K.RR * Math.cos(a + K.st / 2), K.RR * Math.sin(a + K.st / 2)]);
    }
    K.star = star;
    // The tappet's point at rest lies on a circle round the arm's pin that passes 58 from the star's centre, a little
    // under the star. The hinge is below and to the right of the point, so when the tappet folds its point swings
    // outwards, away from the star, and can get round a point of the star.
    var T = [K.AP[0] + K.RA * Math.cos(K.A0), K.AP[1] + K.RA * Math.sin(K.A0)];
    K.H = [T[0] + K.TL * Math.cos(-K.TA), T[1] + K.TL * Math.sin(-K.TA)];
    var H = K.H, et = [-Math.cos(-K.TA), -Math.sin(-K.TA)], n = [et[1], -et[0]], ea = [K.AP[0] - H[0], K.AP[1] - H[1]], la = Math.hypot(ea[0], ea[1]);
    ea = [ea[0] / la, ea[1] / la]; var na = [-ea[1], ea[0]];
    function w(s, t, e, m) { return [s * e[0] + t * m[0], s * e[1] + t * m[1]]; }   // hinge frame, unturned
    function add(p, q) { return [p[0] + q[0], p[1] + q[1]]; }
    // tappet outline round its hinge: the beak up to the point, then a tail along the arm with a lug below for the spring
    K.tap = [w(K.TL, 0, et, n), w(K.TL - 14, 6, et, n), w(8, 8, et, n), w(10, 5, ea, na), w(42, 5, ea, na), w(42, -5, ea, na),
      w(38, -16, ea, na), w(28, -16, ea, na), w(24, -5, ea, na), w(0, -9, et, n), w(K.TL - 14, -6, et, n)];
    K.stop = w(20, 9, ea, na);                                              // stop pin on the arm, radius 3.5, just over the tail
    K.tail = w(33, -11, ea, na);                                            // spring pin on the lug
    K.stud = add(H, w(95, -10, ea, na));                                    // spring pin on the arm (rest position, world)
    K.AL = la; K.ea = ea;
    // holding finger, drawn at rest round its pin: a curved bar round the outside of the star, then a nose turned in to a gap
    var mid = [], d;
    for (i = 0; i <= 8; i++) { d = (93 + 75 * i / 8) * Math.PI / 180; mid.push([97 * Math.cos(d), 97 * Math.sin(d)]); }
    d = 170 * Math.PI / 180; mid.push([46 * Math.cos(d), 46 * Math.sin(d)]);
    K.finger = mid;
    this.o = { th: 0, rho: 0, beta: 0, bv: 0, phi: 0, cl: 0, cv: 0 };
  },
  // the finger's outline, made with the same helper as its picture
  fingerOutline: function (P) { var K = this.K; K.fing = P.strokeOutline(K.finger, 9).map(function (p) { return [p[0] - K.C[0], p[1] - K.C[1]]; }); },
  rot: function (p, a, c) { var s = Math.sin(a), k = Math.cos(a); return [c[0] + k * p[0] - s * p[1], c[1] + s * p[0] + k * p[1]]; },
  // world points of the tappet: the arm is turned clockwise by rho about its pin, the tappet clockwise by beta more on its hinge
  hinge: function (rho) { var K = this.K; return this.rot([K.H[0] - K.AP[0], K.H[1] - K.AP[1]], -rho, K.AP); },
  tapW: function (rho, beta) { var self = this, H = this.hinge(rho); return this.K.tap.map(function (p) { return self.rot(p, -rho - beta, H); }); },
  starW: function (phi) { var self = this; return this.K.star.map(function (p) { return self.rot(p, phi, [0, 0]); }); },
  fingW: function (cl) { var self = this, K = this.K; return K.fing.map(function (p) { return self.rot(p, cl, K.C); }); },
  // nearest distance between two closed outlines (0 if they cross or one holds a corner of the other)
  clr: function (A, B) {
    var m = 1e9, i, j, ba = this.box(A), bb = this.box(B);
    if (ba[0] > bb[2] + 5 || bb[0] > ba[2] + 5 || ba[1] > bb[3] + 5 || bb[1] > ba[3] + 5) return 5;
    if (this.pip(B, A[0]) || this.pip(A, B[0])) return 0;
    for (i = 0; i < A.length; i++) for (j = 0; j < B.length; j++) m = Math.min(m, this.sd(A[i], A[(i + 1) % A.length], B[j], B[(j + 1) % B.length]));
    return m;
  },
  box: function (P) { var b = [1e9, 1e9, -1e9, -1e9]; P.forEach(function (q) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }); return b; },
  pip: function (P, q) { var inn = false, a, b; for (a = 0, b = P.length - 1; a < P.length; b = a++) if ((P[a][1] > q[1]) !== (P[b][1] > q[1]) && q[0] < (P[b][0] - P[a][0]) * (q[1] - P[a][1]) / (P[b][1] - P[a][1]) + P[a][0]) inn = !inn; return inn; },
  sd: function (a, b, c, d) {                                                // distance between two segments
    function cr(p, q, r) { return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); }
    function ps(p, q, r) { var dx = r[0] - q[0], dy = r[1] - q[1], k = ((p[0] - q[0]) * dx + (p[1] - q[1]) * dy) / (dx * dx + dy * dy || 1); k = Math.max(0, Math.min(1, k)); return Math.hypot(q[0] + k * dx - p[0], q[1] + k * dy - p[1]); }
    if ((cr(a, b, c) > 0) !== (cr(a, b, d) > 0) && (cr(c, d, a) > 0) !== (cr(c, d, b) > 0)) return 0;
    return Math.min(ps(a, c, d), ps(b, c, d), ps(c, a, b), ps(d, a, b));
  },
  ct: function (rho, beta, phi) { return this.clr(this.tapW(rho, beta), this.starW(phi)); },
  cf: function (cl, phi) { return this.clr(this.fingW(cl), this.starW(phi)); },
  // first value from x0 going by dx (at most n steps) where ok() holds, closed in on the edge; null if none
  seek: function (ok, x0, dx, n) {
    var i, x;
    for (i = 1; i <= n; i++) { x = x0 + i * dx; if (ok(x)) break; }
    if (i > n) return null;
    var bad = x - dx, good = x;
    for (i = 0; i < 12; i++) { var mid = (bad + good) / 2; if (ok(mid)) good = mid; else bad = mid; }
    return good;
  },
  // let a part turn back towards its rest by a speed that grows (spring or weight), until it touches the star
  fall: function (key, vkey, acc, dir, lim, test, h) {
    var o = this.o, x1, i;
    o[vkey] += acc * h; x1 = o[key] + dir * o[vkey] * h;
    if (dir * (x1 - lim) > 0) { x1 = lim; o[vkey] = 0; }
    if (!test(x1)) {
      var lo = x1, hi = o[key];
      for (i = 0; i < 14; i++) { var mid = (lo + hi) / 2; if (test(mid)) hi = mid; else lo = mid; }
      x1 = hi; o[vkey] = 0;
    }
    o[key] = x1;
  },

  // h: time step, w: input speed (rad/s), sw: full swing of the arm (radians)
  phys: function (h, w, sw) {
    var K = this.K, o = this.o, self = this, r0 = o.rho, r, G = K.GAP;
    o.th += w * h;
    o.rho = sw * (1 - Math.cos(o.th)) / 2;                                 // arm angle, 0 at the bottom, turning up
    if (this.ct(o.rho, o.beta, o.phi) < G / 2) {
      if (o.rho > r0) {                                                    // rising: the stop holds the tappet, so the star is pushed round
        r = this.seek(function (p) { return self.ct(o.rho, o.beta, p) >= .8 * G; }, o.phi, .0003, Math.ceil(4 * (o.rho - r0) / .0003) + 40);
        if (r !== null) o.phi = r;
      } else {                                                             // falling: the point lifts the tappet, which folds
        r = this.seek(function (b) { return self.ct(o.rho, b, o.phi) >= .8 * G; }, o.beta, .0005, 3000);
        if (r !== null) { o.beta = r; o.bv = 0; }
      }
    }
    // the finger rides over the points as the star turns forward
    if (this.cf(o.cl, o.phi) < G / 2) {
      r = this.seek(function (c) { return self.cf(c, o.phi) >= .8 * G; }, o.cl, -.0005, 2000);
      if (r !== null) { o.cl = r; o.cv = 0; }
    }
    // the spring pulls the tappet back to its stop; the finger falls back onto the star
    this.fall("beta", "bv", K.G, -1, 0, function (b) { return self.ct(o.rho, b, o.phi) >= G; }, h);
    this.fall("cl", "cv", K.GC, 1, .4, function (c) { return self.cf(c, o.phi) >= G; }, h);
  },

  build: function (c) {
    var T = c.THREE, P = c.P, scene = c.scene, i;
    this.init(); this.fingerOutline(P);
    var K = this.K, o = this.o;
    // settle: the finger falls onto the star, then the star is turned back under it until a point meets its nose
    o.cl = -.2; this.fall("cl", "cv", 1e3, 1, .4, function (x) { return this.cf(x, o.phi) >= K.GAP; }.bind(this), 1);
    o.phi0 = o.phi;
    function eye(x, y, r) { var p = []; for (var k = 0; k < 16; k++) p.push([x + r * Math.cos(k * Math.PI / 8), y + r * Math.sin(k * Math.PI / 8)]); return p; }

    // Layers along z: plate face 0; arm 2..10; star, tappet and finger 10..22; spring 23..31 in front of the tappet.
    o.wheel = new T.Group(); scene.add(o.wheel);
    o.wheel.add(P.outlinePlate({ points: K.star, depth: 12, z0: 10, material: c.mat("wheel") }));   // star z 10..22
    P.at(P.cylZ(8, 10, c.mat("wheel")), 0, 0, 5, o.wheel);                  // shaft z 0..10, from the plate face
    P.at(P.cylZ(13, 4, c.mat("wheel")), 0, 0, 24, o.wheel);                 // hub z 22..26, on the star's face
    P.at(P.hoop(13, 1, c.mat("wheel", "dark")), 0, 0, 26.5, o.wheel);       // ring round the hub, lifted off its face
    var mg = new T.Group(); mg.rotation.z = K.T0; o.wheel.add(mg);           // red stripe along one point
    P.at(P.box(40, 5, 1, c.mat("wheel", "mark")), 40, 0, 22.5, mg);        // r 20..60, z 22..23, lifted off the face

    // arm: a bar from its pin to its left end, turning about the pin
    var ma = c.mat("arm"), ax = K.H[0] - K.AP[0], ay = K.H[1] - K.AP[1], al = K.AL, aa = Math.atan2(ay, ax);
    o.arm = new T.Group(); o.arm.position.set(K.AP[0], K.AP[1], 0); scene.add(o.arm);
    var bar = new T.Group(); bar.rotation.z = aa; o.arm.add(bar);
    P.at(P.box(al, 26, 8, ma), al / 2, 0, 6, bar);                            // arm z 2..10, from its pin to the tappet's hinge
    P.at(P.cylZ(13, 8, ma), 0, 0, 6, o.arm);                                  // round end at the pin
    P.at(P.cylZ(13, 8, ma), ax, ay, 6, o.arm);                                // round left end, under the hinge
    P.at(P.cylZ(5, 12, c.fixed), 0, 0, 6, o.arm);                             // arm pin z 0..12, from the plate face through the arm
    P.at(P.cylZ(7, 2, c.mat("arm", "dark")), 0, 0, 13, o.arm);               // pin head z 12..14
    var hx = K.H[0] - K.AP[0], hy = K.H[1] - K.AP[1], sx = hx + K.stop[0], sy = hy + K.stop[1];
    P.at(P.cylZ(4, 16, c.mat("arm", "dark")), hx, hy, 18, o.arm);            // tappet hinge pin z 10..26, from the arm's face through the tappet
    P.at(P.cylZ(6, 2, c.mat("arm", "dark")), hx, hy, 23, o.arm);             // its head z 22..24, on the tappet's face
    P.at(P.cylZ(3.5, 12, c.mat("arm", "dark")), sx, sy, 16, o.arm);          // stop pin z 10..22, over the tappet's tail
    o.stud = P.at(P.cylZ(2.5, 21, c.mat("arm", "dark")), K.stud[0] - K.AP[0], K.stud[1] - K.AP[1], 20.5, o.arm);   // spring pin z 10..31

    // tappet, hinged on the arm
    o.tap = new T.Group(); scene.add(o.tap);
    o.tap.add(P.outlinePlate({ points: K.tap, depth: 12, z0: 10, holes: [eye(0, 0, 4.5)], material: c.mat("tappet") }));   // z 10..22
    P.at(P.cylZ(2.5, 9, c.mat("tappet", "dark")), K.tail[0], K.tail[1], 26.5, o.tap);   // spring pin on the tail z 22..31
    o.spring = P.spring({ radius: 4, wire: 1.2, turns: 8, length: 60, material: c.mat("spring") }); scene.add(o.spring);
    o.spring.position.z = 27;                                                 // coil z 23..31, in front of the tappet

    // holding finger on a fixed pin
    o.finger = new T.Group(); o.finger.position.set(K.C[0], K.C[1], 0); scene.add(o.finger);
    o.finger.add(P.outlinePlate({ points: K.fing, depth: 12, z0: 10, holes: [eye(0, 0, 4.5)], material: c.mat("click") }));   // z 10..22
    P.at(P.cylZ(4, 24, c.fixed), K.C[0], K.C[1], 12, scene);                 // pin z 0..24, from the plate face through the finger
    P.at(P.cylZ(6, 2, c.mat("click", "dark")), K.C[0], K.C[1], 23, scene);   // pin head z 22..24, on the finger's face

    // supports
    P.at(P.box(470, 340, 8, c.fixed), 120, -15, -4, scene);                  // plate x -115..355, y -185..155, z -8..0
    P.at(P.box(470, 12, 60, c.fixed), 120, -191, 0, scene);                  // base y -197..-185, z -30..30; plate stands on y -185
    this.place();
  },

  place: function () {
    var K = this.K, o = this.o, H = this.hinge(o.rho), a = -o.rho - o.beta;
    o.wheel.rotation.z = o.phi;
    o.arm.rotation.z = -o.rho;
    o.tap.position.set(H[0], H[1], 0); o.tap.rotation.z = a;
    o.finger.rotation.z = o.cl;
    var p = this.rot(K.tail, a, H), q = this.rot([K.stud[0] - K.AP[0], K.stud[1] - K.AP[1]], -o.rho, K.AP);
    o.spring.position.set(p[0], p[1], 27); o.spring.rotation.z = Math.atan2(q[1] - p[1], q[0] - p[0]);
    o.spring.setLength(Math.hypot(q[0] - p[0], q[1] - p[1]));
  },

  step: function (c, dt, S) {
    var o = this.o, K = this.K, n = Math.max(1, Math.ceil(dt / .004)), i, sw = (+S.controls.swing) * Math.PI / 180;
    for (i = 0; i < n; i++) this.phys(dt / n, S.w, sw);
    this.place();
    var turned = Math.round((o.phi - o.phi0) * 180 / Math.PI), moved = Math.round((o.phi - o.phi0) / K.st);
    S.set("arm", Math.round(o.rho * 180 / Math.PI) + "°");
    S.set("wheel", turned + "°");
    S.set("teeth", moved + (moved === 1 ? " point" : " points"));
  }
});
