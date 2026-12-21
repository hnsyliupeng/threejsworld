M507.define({
  number: 225,
  title: "Ratchet wheel and swinging pawl",
  lede: "A tall post rocks to and fro on a pin at its foot. A long bar hangs from its top and rests on a toothed wheel. Each time the post rocks back, the bar drags the wheel round a little, so the rocking becomes turning in one direction only.",
  alt: "A toothed wheel with sloping teeth on the left. On the right an upright post stands on a pin in a small block on the ground. A long, slightly curved bar is hinged to the top of the post and reaches left over the wheel. Its pointed end rests in a gap between two teeth at the top of the wheel.",
  parts: [
    { key: "wheel", color: "#C8873A", name: "Ratchet wheel", note: "A wheel with sloping teeth, called a ratchet. It is dragged round one step at a time. Watch the red mark on its face." },
    { key: "post", color: "#5E7387", name: "Rocking post", note: "An upright arm that turns on a pin at its foot. It rocks to and fro and carries the bar at its top." },
    { key: "pawl", color: "#C2503F", name: "Pawl", note: "The long bar hinged to the top of the post, called a pawl. Its pointed end hooks a tooth and drags it. Watch the point." }
  ],
  controls: [{ type: "range", id: "swing", label: "Rock of the post", min: 2, max: 14, step: 1, value: 8, unit: "°",
    presets: [[3, "Small"], [8, "Medium"], [13, "Large"]] }],
  speed: { min: 5, max: 60, value: 20, label: "Rocks", unit: " a min" },
  readouts: [{ id: "post", label: "Post" }, { id: "wheel", label: "Wheel" }, { id: "teeth", label: "Moved on" }],
  views: { "3d": [370, 175, 735], front: [20, 0, 820], side: [880, 30, 20] },
  target: [20, 0, 0],
  how: [
    "The post turns on a pin at its foot and rocks to and fro. The long bar, called a pawl, is hinged to its top. Its own weight keeps its pointed end down on the teeth of the wheel.",
    "When the post rocks towards the wheel, the point slides up the long slope of a tooth. It goes over the top and drops into the next gap. When the post rocks back, the point hooks the steep side of that tooth and drags the wheel round with it. So the wheel turns one way only, in steps.",
    "Try Small. The point slides up the slope and back into the same gap, and the wheel does not move. Then try Medium, and then Large, and count the teeth the wheel moves on each rock."
  ],
  note: "This model is rebuilt from Brown's drawing. Brown does not show what rocks the post, so here it just rocks by itself. The stand behind the wheel, the ground, the sizes and the number of teeth were made up. A real wheel would need a second pawl or a little rub on its shaft so it could not slip back. Here it simply stays where the pawl leaves it.",

  init: function () {
    var K = this.K = { N: 20, R: 110, D: 16, FX: 153, FY: -148, LP: 311, T: 13, GAP: .4, AF: 100 * Math.PI / 180, BOW: 6 };
    K.st = 2 * Math.PI / K.N; K.root = K.R - K.D;
    var pin = this.top(0), aF = K.AF, e = 2.5 / K.root, i;
    function pol(r, a) { return [r * Math.cos(a), r * Math.sin(a)]; }
    // The pawl drawn at rest, in world coordinates: a point just left of a steep tooth face, a face that looks back
    // towards the pin, a bar that bows up over the tooth tips to the pin, and a steep back from the bar down to the point.
    var N = pol(K.root + 2, aF + e), F = pol(K.R + 4, aF + e + .02);
    var cx = pin[0] - F[0], cy = pin[1] - F[1], cl = Math.hypot(cx, cy), nx = -cy / cl, ny = cx / cl;   // normal to the chord, pointing up
    if (ny < 0) { nx = -nx; ny = -ny; }
    var pb = [pin[0] - nx * K.T / 2 - cx / cl * 6, pin[1] - ny * K.T / 2 - cy / cl * 6], inner = [], outer = [];   // the bar ends inside the boss, 6 short of the pin
    for (i = 0; i <= 12; i++) {
      var s = i / 12, b = K.BOW * Math.sin(Math.PI * s);
      inner.push([F[0] + (pb[0] - F[0]) * s + nx * b, F[1] + (pb[1] - F[1]) * s + ny * b]);
      outer.push([inner[i][0] + nx * K.T, inner[i][1] + ny * K.T]);
    }
    var pts = [N].concat(inner, outer.reverse());
    var th0 = K.th0 = Math.atan2(N[1] - pin[1], N[0] - pin[0]);
    K.Q = pts.map(function (p) {                                              // outline in the pawl's own frame: pin at the origin, x towards the point
      var x = p[0] - pin[0], y = p[1] - pin[1];
      return [x * Math.cos(th0) + y * Math.sin(th0), -x * Math.sin(th0) + y * Math.cos(th0)];
    });
    var o = this.o = { t: 0, g: 0, px: pin[0], py: pin[1], phi: aF - 5 * K.st, th: th0 - .05 };
    o.phi0 = o.phi;
    this.settle();
  },
  top: function (g) { var K = this.K; return [K.FX - K.LP * Math.sin(g), K.FY + K.LP * Math.cos(g)]; },   // post top pin; g > 0 leans towards the wheel

  // nearest distance from the pawl's whole outline to the wheel's teeth (0 if they cross)
  clr: function () {
    var K = this.K, o = this.o, Q = K.Q, c = Math.cos(o.th), s = Math.sin(o.th), cp = Math.cos(-o.phi), sp = Math.sin(-o.phi);
    var P = [], lo = 1e9, hi = -1e9, i, j;
    for (i = 0; i < Q.length; i++) {
      var wx = o.px + c * Q[i][0] - s * Q[i][1], wy = o.py + s * Q[i][0] + c * Q[i][1], lx = cp * wx - sp * wy, ly = sp * wx + cp * wy;
      P.push([lx, ly]);
      if (Math.hypot(lx, ly) < K.R + 30) { var an = Math.atan2(ly, lx); if (an < lo) lo = an; if (an > hi) hi = an; }
    }
    if (lo > hi) return 99;
    if (hi - lo > Math.PI) { lo = -Math.PI; hi = Math.PI; }
    var W = [];
    for (i = Math.floor(lo / K.st) - 1; i <= Math.ceil(hi / K.st) + 1; i++) {   // root at i * st, sloping up to the tip, steep face at (i + 1) * st
      W.push([K.root * Math.cos(i * K.st), K.root * Math.sin(i * K.st)]);
      W.push([K.R * Math.cos((i + 1) * K.st), K.R * Math.sin((i + 1) * K.st)]);
    }
    var m = 1e9;
    for (i = 0; i < P.length; i++) { var p0 = P[i], p1 = P[(i + 1) % P.length]; for (j = 0; j + 1 < W.length; j++) m = Math.min(m, this.sd(p0, p1, W[j], W[j + 1])); }
    return m;
  },
  sd: function (a, b, c, d) {                                                 // distance between two segments
    function cr(p, q, r) { return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); }
    function ps(p, q, r) { var dx = r[0] - q[0], dy = r[1] - q[1], k = ((p[0] - q[0]) * dx + (p[1] - q[1]) * dy) / (dx * dx + dy * dy || 1); k = Math.max(0, Math.min(1, k)); return Math.hypot(q[0] + k * dx - p[0], q[1] + k * dy - p[1]); }
    if ((cr(a, b, c) > 0) !== (cr(a, b, d) > 0) && (cr(c, d, a) > 0) !== (cr(c, d, b) > 0)) return 0;
    return Math.min(ps(a, c, d), ps(b, c, d), ps(c, a, b), ps(d, a, b));
  },
  // move o[key] by steps of dx until the pawl is clear, then close in on the edge; false if it never clears
  clear: function (key, dx, n) {
    var o = this.o, G = this.K.GAP, i, x0 = o[key];
    for (i = 1; i <= n; i++) { o[key] = x0 + i * dx; if (this.clr() >= G) break; }
    if (i > n) { o[key] = x0; return false; }
    var bad = x0 + (i - 1) * dx, ok = o[key];
    for (i = 0; i < 14; i++) { var mid = (bad + ok) / 2; o[key] = mid; if (this.clr() >= G) ok = mid; else bad = mid; }
    o[key] = ok; return true;
  },
  // the pawl falls (turning anticlockwise about its pin) until it rests on the teeth
  settle: function () {
    var o = this.o, G = this.K.GAP, i, ok = o.th;
    for (i = 0; i < 200; i++) { o.th = ok + .002; if (this.clr() < G) break; ok = o.th; }
    var bad = o.th; if (i === 200) { o.th = ok; return; }
    for (i = 0; i < 14; i++) { var mid = (bad + ok) / 2; o.th = mid; if (this.clr() >= G) ok = mid; else bad = mid; }
    o.th = ok;
  },
  // h: time step, w: input speed (rad/s), sw: full rock of the post (radians). Rocking towards the wheel, the point rides
  // up the sloping backs and is lifted. Rocking back, it hooks a steep face, so the wheel turns clockwise just enough to keep clear.
  phys: function (h, w, sw) {
    var o = this.o, G = this.K.GAP;
    o.t += w * h; o.g = sw / 2 * (1 - Math.cos(o.t));                          // from upright, over towards the wheel and back
    var p = this.top(o.g), dx = p[0] - o.px;
    o.px = p[0]; o.py = p[1];
    if (this.clr() < G) {
      if (dx > 0) { if (!this.clear("phi", -.0005, 400)) this.clear("th", -.002, 400); }
      else this.clear("th", -.002, 400);
    }
    this.settle();
  },

  build: function (c) {
    var T = c.THREE, P = c.P, scene = c.scene, K, o;
    this.init(); K = this.K; o = this.o;
    // Layers along z: wheel -6..6, hub 6..10; pawl -5..5 (boss -5.5..5.5); post 5.5..15.5; stand behind the wheel -18..-8.
    o.wheel = new T.Group(); scene.add(o.wheel);
    o.wheel.add(P.ratchet({ teeth: K.N, radius: K.R, depth: K.D, width: 12, material: c.mat("wheel") }));   // z -6..6
    P.at(P.cylZ(22, 4, c.mat("wheel")), 0, 0, 8, o.wheel);                   // hub z 6..10, on the wheel's front face
    P.at(P.cylZ(10, 27.5, c.mat("wheel")), 0, 0, -4.25, o.wheel);            // shaft z -18..9.5, from the stand's back face into the hub
    P.at(P.hoop(21, 1, c.mat("wheel", "dark")), 0, 0, 10.5, o.wheel);       // rings on the hub, lifted off its face (z 10)
    P.at(P.hoop(9, 1, c.mat("wheel", "dark")), 0, 0, 10.5, o.wheel);
    var mg = new T.Group(); mg.rotation.z = Math.PI / 2 - o.phi; o.wheel.add(mg);   // red mark starts straight up
    P.at(P.box(40, 6, 1, c.mat("wheel", "mark")), 56, 0, 7, mg);             // red mark r 36..76, z 6.5..7.5, lifted off the face (z 6)

    // rocking post, turning on its foot pin
    var mp = c.mat("post");
    o.post = new T.Group(); o.post.position.set(K.FX, K.FY, 0); scene.add(o.post);
    P.at(P.box(12, K.LP, 10, mp), 0, K.LP / 2, 10.5, o.post);                // post z 5.5..15.5, foot pin to top pin
    P.at(P.cylZ(8, 10, mp), 0, 0, 10.5, o.post);                             // round foot
    P.at(P.cylZ(8, 10, mp), 0, K.LP, 10.5, o.post);                          // round top
    P.at(P.cylZ(4, 20, c.mat("post", "dark")), 0, 0, 5.5, o.post);          // foot pin z -4.5..15.5, through the block's bore (-4.5..5)
    P.at(P.cylZ(6, 2, c.mat("post", "dark")), 0, 0, 16.5, o.post);          // pin head z 15.5..17.5
    P.at(P.cylZ(4, 20.5, c.mat("post", "dark")), 0, K.LP, 5.25, o.post);    // top pin z -5..15.5, from inside the pawl's boss
    P.at(P.cylZ(6, 2, c.mat("post", "dark")), 0, K.LP, 16.5, o.post);       // pin head z 15.5..17.5

    // pawl: the long bar hinged at the top of the post
    o.pawl = new T.Group(); scene.add(o.pawl);
    var sh = new T.Shape(); K.Q.forEach(function (q, i) { if (i) sh.lineTo(q[0], q[1]); else sh.moveTo(q[0], q[1]); });
    var pg = new T.ExtrudeGeometry(sh, { depth: 10, bevelEnabled: false }); pg.translate(0, 0, -5);
    o.pawl.add(new T.Mesh(pg, c.mat("pawl")));                                // bar z -5..5, inside the wheel's -6..6
    var bs = new T.Shape(), hole = new T.Path(); bs.absarc(0, 0, 9, 0, 2 * Math.PI, false); hole.absarc(0, 0, 4.3, 0, 2 * Math.PI, true); bs.holes.push(hole);
    var bg = new T.ExtrudeGeometry(bs, { depth: 11, bevelEnabled: false, curveSegments: 32 }); bg.translate(0, 0, -5.5);
    o.pawl.add(new T.Mesh(bg, c.mat("pawl")));                                // boss z -5.5..5.5, bored for the top pin; post's back face at 5.5

    // supports
    P.at(P.bearingBlock({ bore: 10.6, outer: 20, post: 30, width: 10, drop: 160, material: c.fixed }), 0, 0, -13, scene);   // stand z -18..-8, foot y -160
    P.at(P.bearingBlock({ bore: 4.6, outer: 14, post: 26, width: 9.5, drop: 12, material: c.fixed }), K.FX, K.FY, .25, scene);   // foot block z -4.5..5, foot y -160
    P.at(P.box(360, 12, 80, c.fixed), 30, -166, 0, scene);                   // ground x -150..210, y -172..-160, z -40..40
    this.place();
  },

  place: function () {
    var o = this.o;
    o.wheel.rotation.z = o.phi;
    o.post.rotation.z = o.g;
    o.pawl.position.set(o.px, o.py, 0); o.pawl.rotation.z = o.th;
  },

  step: function (c, dt, S) {
    var o = this.o, K = this.K, sw = (+S.controls.swing) * Math.PI / 180;
    var n = Math.max(1, Math.ceil(Math.abs(S.w * dt) * K.LP * sw / 2 / .4)), i;   // the pin moves no more than .4 per step
    for (i = 0; i < n; i++) this.phys(dt / n, S.w, sw);
    this.place();
    var turned = Math.round((o.phi0 - o.phi) * 180 / Math.PI), moved = Math.floor((o.phi0 - o.phi) / K.st + .5);
    S.set("post", Math.round(o.g * 180 / Math.PI) + "°");
    S.set("wheel", turned + "°");
    S.set("teeth", moved + (moved === 1 ? " tooth" : " teeth"));
  }
});
