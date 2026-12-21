M507.define({
  number: 241,
  title: "One-tooth wheel driving",
  lede: "A small wheel with one hooked tooth turns all the time. Once each turn, its tooth catches the big wheel and pushes it on by one tooth. A curved spring arm then stops the big wheel from slipping back.",
  alt: "A big wheel with sloping saw teeth turns on a shaft in the middle. At its lower left, a small round wheel turns behind it, with one red hooked tooth reaching into a gap between the teeth. At the upper left, a curved green arm on a pin rests its point in another gap.",
  parts: [
    { key: "drive", color: "#5E7387", name: "One-tooth wheel", note: "A small round wheel that turns all the time. It carries a single hooked tooth. Watch the red tooth go into a gap of the big wheel once each turn." },
    { key: "driven", color: "#C8873A", name: "Big wheel", note: "A wheel with sloping saw teeth. It moves on by one tooth for each push, then stands still. The dark stripe shows how far it has turned." },
    { key: "spring", color: "#4FA58A", name: "Spring arm", note: "A curved arm on a pin, pressed onto the teeth. Its point slides up each sloping tooth and drops into the next gap. It stops the big wheel from turning back." }
  ],
  controls: [{ id: "n", label: "Teeth on the small wheel", value: "1", options: [["1", "1"], ["2", "2"], ["3", "3"]] }],
  readouts: [{ id: "in", label: "Small wheel" }, { id: "out", label: "Big wheel" }],
  views: { "3d": [330, 230, 760], front: [-50, 10, 860], top: [-50, 860, 10], side: [860, 10, 0] },
  target: [-50, 10, 0],
  how: [
    "The small wheel turns all the time. Once each turn, its hooked tooth swings into a gap between two teeth of the big wheel. It presses on the steep side of a tooth and pushes the big wheel round. Then it swings out of the gap again.",
    "For the rest of the turn nothing pushes the big wheel, so it stands still. The spring arm holds it there. While the wheel moves, the arm's point slides up a sloping tooth and drops into the next gap. Now the steep side of a tooth sits in front of the point, so the wheel cannot go back.",
    "Each tooth on the small wheel moves the big wheel on by one tooth. Try 1 tooth and count the steps in one turn of the small wheel. Then try 3 and count again."
  ],
  note: "This model is rebuilt from Brown's drawing. The plate and base behind the wheels, the pins and the thickness of the parts were made up. The sizes, the number of teeth and the shapes of the hooked tooth and the spring arm were traced from the drawing. Brown does not say what turns the small wheel, so here it just turns. The spring arm is drawn as a stiff arm that swings on its pin and rests on the teeth. A real spring would bend instead. The choice of 2 or 3 teeth on the small wheel was added to compare.",

  // Big wheel at the origin, turning clockwise (its angle t goes down). Small wheel at C, turning anticlockwise.
  // Spring arm on a fixed pin at the upper left. All sizes traced from the engraving (one unit = one pixel of the scan).
  init: function () {
    var DEG = Math.PI / 180;
    var K = this.K = { N: 18, RT: 186, RV: 160, E: 2 * DEG, GAP: .6, DISC: 72 };
    var AC = 201.4 * DEG, AP = 3.5 * DEG, ca = Math.cos(AP), sa = Math.sin(AP);   // small wheel turned 4° down and spring arm 3.5° up from the
    K.CX = 242 * Math.cos(AC); K.CY = 242 * Math.sin(AC);                     // traced places, so the arm's point rests beside a steep face
    function rot(p) { return [ca * p[0] - sa * p[1], sa * p[0] + ca * p[1]]; }
    K.st = 2 * Math.PI / K.N;
    // wheel outline, anticlockwise: tip at k*st, steep face down to the root at k*st + E, then a long slope up to the next tip
    K.W = function (k) { var a = k * K.st; return [[K.RT * Math.cos(a), K.RT * Math.sin(a)], [K.RV * Math.cos(a + K.E), K.RV * Math.sin(a + K.E)]]; };
    // hooked tooth in the small wheel's frame: its centre line bends forward (anticlockwise) towards the point
    var up = [], lo = [], i;
    for (i = 0; i <= 24; i++) {
      var s = i / 24, cx = 75 * s, cy = 26 * s * s * s, tx = 75, ty = 78 * s * s, tl = Math.hypot(tx, ty), w = 13 * (1 - s * s);
      up.push([cx - ty / tl * w, cy + tx / tl * w]); lo.push([cx + ty / tl * w, cy - tx / tl * w]);
    }
    K.F = up.concat(lo.reverse().slice(1));                                   // point shared once
    // spring arm in world coordinates, traced: pin, an arched top edge and a lower edge that meet at the point
    var PIN = [-225, 107], TIP = [-39, 162];
    function bez(a, c, b, n) { var r = [], j; for (j = 0; j <= n; j++) { var u = j / n, v = 1 - u; r.push([v * v * a[0] + 2 * u * v * c[0] + u * u * b[0], v * v * a[1] + 2 * u * v * c[1] + u * u * b[1]]); } return r; }
    var lower = bez([-205, 97], [-110, 195], TIP, 24), upper = bez(TIP, [-120, 235], [-238, 128], 24).slice(1);
    K.PIN = rot(PIN);
    K.Q = lower.concat(upper).map(function (p) { return rot([p[0] - PIN[0], p[1] - PIN[1]]); });   // in the arm's frame: pin at the origin
    this.o = { b: 0, t: 0, th: 0, n: 1, moved: true };
  },

  // ---- clearance between an outline (world points) and the big wheel's teeth: 0 if they touch or cross ----
  rimR: function (x, y) {                                                    // radius of the wheel's edge along the ray through x, y (wheel frame)
    var K = this.K, g = Math.atan2(y, x), k = Math.floor(g / K.st), q = g - k * K.st, A, B;
    var a0 = [K.RT, 0], a1 = [K.RV * Math.cos(K.E), K.RV * Math.sin(K.E)], a2 = [K.RT * Math.cos(K.st), K.RT * Math.sin(K.st)];
    if (q < K.E) { A = a0; B = a1; } else { A = a1; B = a2; }
    var ux = Math.cos(q), uy = Math.sin(q), dx = B[0] - A[0], dy = B[1] - A[1];
    return (A[0] * B[1] - A[1] * B[0]) / (ux * dy - uy * dx);
  },
  sd: function (a, b, c, d) {                                                 // distance between two segments
    function cr(p, q, r) { return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); }
    function ps(p, q, r) { var dx = r[0] - q[0], dy = r[1] - q[1], k = ((p[0] - q[0]) * dx + (p[1] - q[1]) * dy) / (dx * dx + dy * dy || 1); k = Math.max(0, Math.min(1, k)); return Math.hypot(q[0] + k * dx - p[0], q[1] + k * dy - p[1]); }
    if ((cr(a, b, c) > 0) !== (cr(a, b, d) > 0) && (cr(c, d, a) > 0) !== (cr(c, d, b) > 0)) return 0;
    return Math.min(ps(a, c, d), ps(b, c, d), ps(c, a, b), ps(d, a, b));
  },
  clr: function (P) {
    var K = this.K, ct = Math.cos(-this.o.t), st = Math.sin(-this.o.t), L = [], lo = 1e9, hi = -1e9, ref = null, i, j;
    for (i = 0; i < P.length; i++) {
      var x = ct * P[i][0] - st * P[i][1], y = st * P[i][0] + ct * P[i][1], r = Math.hypot(x, y);
      L.push([x, y]);
      if (r < K.RT + 20) {
        if (r < this.rimR(x, y)) return 0;                                    // a corner inside the wheel
        var a = Math.atan2(y, x); if (ref === null) ref = a;
        a = ref + Math.atan2(Math.sin(a - ref), Math.cos(a - ref));
        if (a < lo) lo = a; if (a > hi) hi = a;
      }
    }
    if (ref === null) return 99;
    var W = [];
    for (i = Math.floor(lo / K.st) - 1; i <= Math.ceil(hi / K.st) + 1; i++) W.push.apply(W, K.W(i));
    var m = 99;
    for (i = 0; i < L.length; i++) {
      var p0 = L[i], p1 = L[(i + 1) % L.length];
      if (Math.hypot(p0[0], p0[1]) > K.RT + 20 && Math.hypot(p1[0], p1[1]) > K.RT + 20) continue;
      for (j = 0; j + 1 < W.length; j++) m = Math.min(m, this.sd(p0, p1, W[j], W[j + 1]));
    }
    return m;
  },
  teeth: function () {                                                       // the hooked teeth now in use, in world coordinates
    var K = this.K, o = this.o, out = [], k;
    for (k = 0; k < o.n; k++) {
      var a = o.b + k * 2 * Math.PI / o.n, c = Math.cos(a), s = Math.sin(a);
      out.push(K.F.map(function (p) { return [K.CX + c * p[0] - s * p[1], K.CY + s * p[0] + c * p[1]]; }));
    }
    return out;
  },
  driveClr: function () {
    var T = this.teeth(), m = 99, i;
    for (i = 0; i < T.length; i++) m = Math.min(m, this.clr(T[i]));
    return m;
  },
  armClr: function () {
    var K = this.K, c = Math.cos(this.o.th), s = Math.sin(this.o.th);
    return this.clr(K.Q.map(function (p) { return [K.PIN[0] + c * p[0] - s * p[1], K.PIN[1] + s * p[0] + c * p[1]]; }));
  },
  // the teeth push the big wheel on (clockwise) just far enough to stay clear; it never turns back
  push: function () {
    var o = this.o, G = this.K.GAP, i, t0 = o.t;
    if (this.driveClr() >= G) return;
    for (i = 1; i <= 2000; i++) { o.t = t0 - i * .001; if (this.driveClr() >= G) break; }
    var bad = t0 - (i - 1) * .001, ok = o.t;
    for (i = 0; i < 16; i++) { var mid = (bad + ok) / 2; o.t = mid; if (this.driveClr() >= G) ok = mid; else bad = mid; }
    o.t = ok; o.moved = true;
  },
  // the spring arm: lift it clear if the teeth reach it, then let it fall (clockwise) until it rests on the teeth
  settle: function () {
    var o = this.o, G = this.K.GAP, i, ok, bad, mid;
    if (this.armClr() < G) {
      bad = o.th;
      for (i = 0; i < 400; i++) { o.th += .002; if (this.armClr() >= G) break; }
      ok = o.th;
      for (i = 0; i < 16; i++) { mid = (bad + ok) / 2; o.th = mid; if (this.armClr() >= G) ok = mid; else bad = mid; }
      o.th = ok;
    }
    ok = o.th;
    for (i = 0; i < 400; i++) { o.th = ok - .002; if (this.armClr() < G) break; ok = o.th; }
    bad = o.th; if (i === 400) { o.th = ok; return; }
    for (i = 0; i < 16; i++) { mid = (bad + ok) / 2; o.th = mid; if (this.armClr() >= G) ok = mid; else bad = mid; }
    o.th = ok;
  },
  advance: function (db) {
    var o = this.o, n = Math.max(1, Math.ceil(Math.abs(db) / .01)), i;  // the point of a tooth moves under 1 unit per step
    for (i = 0; i < n; i++) { o.b += db / n; this.push(); }
    if (o.moved) { this.settle(); o.moved = false; }
  },

  build: function (c) {
    var T = c.THREE, P = c.P, scene = c.scene, K, o, i;
    this.init(); K = this.K; o = this.o;
    // start at rest where the last push left the wheel, then turn on until the tooth is in a gap, as Brown draws it
    o.b = -12 * Math.PI / 180; o.t = o.t0 = -14.061 * Math.PI / 180; this.settle(); this.advance(16 * Math.PI / 180); o.b0 = o.b;
    function slab(pts, z0, z1, mat, hole) {
      var sh = new T.Shape(); pts.forEach(function (p, j) { if (j) sh.lineTo(p[0], p[1]); else sh.moveTo(p[0], p[1]); });
      if (hole) { var h = new T.Path(); h.absarc(0, 0, hole, 0, 2 * Math.PI, true); sh.holes.push(h); }
      var g = new T.ExtrudeGeometry(sh, { depth: z1 - z0, bevelEnabled: false, curveSegments: 32 }); g.translate(0, 0, z0);
      return new T.Mesh(g, mat);
    }
    // Layers along z: plate -50..-40; small wheel disc -26..-14 behind the big wheel; big wheel -8..8; hooked teeth -14..7;
    // spring arm -6..6.
    o.g2 = new T.Group(); scene.add(o.g2);
    var W = []; for (i = 0; i < K.N; i++) W.push.apply(W, K.W(i));
    o.g2.add(slab(W, -8, 8, c.mat("driven")));                               // big wheel z -8..8
    P.at(P.cylZ(8, 32, c.mat("driven")), 0, 0, -24, o.g2);                    // shaft z -40..-8, from the plate face to the wheel
    P.at(P.cylZ(35, 6, c.mat("driven")), 0, 0, 11, o.g2);                     // hub z 8..14
    P.at(P.cylZ(10, 1, c.mat("driven", "dark")), 0, 0, 15, o.g2);            // shaft end z 14.5..15.5, lifted off the hub
    P.at(P.hoop(33, 1, c.mat("driven", "dark")), 0, 0, 14.5, o.g2);         // ring round the hub's edge, lifted off its face (z 14)
    P.at(P.box(95, 6, 1, c.mat("driven", "dark")), 92, 0, 9, o.g2);           // stripe r 44.5..139.5, z 8.5..9.5, lifted off the face

    o.g1 = new T.Group(); o.g1.position.set(K.CX, K.CY, 0); scene.add(o.g1);
    o.g1.add(slab([[K.DISC, 0]].concat(Array.apply(null, Array(64)).map(function (_, j) { var a = (j + 1) / 64 * 2 * Math.PI; return [K.DISC * Math.cos(a), K.DISC * Math.sin(a)]; })), -26, -14, c.mat("drive")));   // disc z -26..-14
    P.at(P.cylZ(8, 14, c.mat("drive")), 0, 0, -33, o.g1);                     // shaft z -40..-26, from the plate face to the disc
    o.teeth = [];
    for (i = 0; i < 3; i++) {
      var tg = new T.Group(); o.g1.add(tg);
      tg.add(slab(K.F, -14, 7, c.mat("drive", "mark")));                     // hooked tooth z -14..7, on the disc face
      o.teeth.push(tg);
    }
    P.at(P.cylZ(17, 23, c.mat("drive")), 0, 0, -2.5, o.g1);                   // boss z -14..9, round the roots of the teeth
    P.at(P.cylZ(6, 1, c.mat("drive", "dark")), 0, 0, 10, o.g1);              // shaft end z 9.5..10.5, lifted off the boss

    o.arm = new T.Group(); o.arm.position.set(K.PIN[0], K.PIN[1], 0); scene.add(o.arm);
    o.arm.add(slab(K.Q, -6, 6, c.mat("spring")));                            // arm z -6..6
    o.arm.add(slab(Array.apply(null, Array(64)).map(function (_, j) { var a = j / 64 * 2 * Math.PI; return [27 * Math.cos(a), 27 * Math.sin(a)]; }), -7, 7, c.mat("spring"), 9.3));   // boss z -7..7, bored for the pin
    P.at(P.cylZ(9, 49, c.mat("spring", "dark")), K.PIN[0], K.PIN[1], -15.5, scene);   // pin z -40..9, from the plate face through the boss

    // supports
    P.at(P.box(510, 415, 10, c.fixed), -50, 7.5, -45, scene);                // plate x -305..205, y -200..215, z -50..-40
    P.at(P.box(550, 12, 100, c.fixed), -50, -206, -30, scene);               // base x -325..225, y -212..-200, z -80..20; plate stands on y -200
    this.place();
  },
  place: function () {
    var o = this.o, i;
    o.g1.rotation.z = o.b; o.g2.rotation.z = o.t; o.arm.rotation.z = o.th;
    for (i = 0; i < 3; i++) { o.teeth[i].visible = i < o.n; o.teeth[i].rotation.z = i * 2 * Math.PI / o.n; }
  },

  step: function (c, dt, S) {
    var o = this.o, K = this.K, n = +S.controls.n;
    if (n !== o.n) { o.n = n; this.push(); if (o.moved) { this.settle(); o.moved = false; } }
    this.advance(S.w * dt);                                                  // anticlockwise, as Brown's arrow shows
    this.place();
    var turns = (o.b - o.b0) / (2 * Math.PI), nt = Math.floor((o.t0 - o.t) / K.st + .02);
    S.set("in", Math.max(0, turns).toFixed(1) + " turns");
    S.set("out", nt + (nt === 1 ? " tooth" : " teeth"));
  }
});
