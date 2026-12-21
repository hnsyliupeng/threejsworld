M507.define({
  number: 155,
  title: "Pawl on a bell crank",
  lede: "A rod moves up and down, and a ratchet wheel turns in small steps. A lever bent at a corner, called a bell crank, rocks to and fro and carries a pawl that pushes the teeth round. Set the pawl on the other side and the wheel turns the other way.",
  alt: "A big ratchet wheel with square teeth. A bell crank turns on the wheel's centre. A rod comes down from above to the end of its right arm. A pawl hangs from the top arm and rests in a gap between two teeth.",
  parts: [
    { key: "rod", color: "#5E7387", name: "Crank and connecting rod", note: "A small crank at the top moves the rod up and down. The rod rocks the bell crank." },
    { key: "lever", color: "#D9B13B", name: "Bell crank", note: "A lever bent at a corner, turning loose on the wheel's shaft. The rod pulls one arm and the other arm carries the pawl." },
    { key: "cog", color: "#C8873A", name: "Ratchet wheel", note: "The wheel that is turned. Its teeth are the same on both sides. Watch the red mark to see which way it goes." },
    { key: "click", color: "#C2503F", name: "Pawl", note: "A small arm hung from the lever, called a pawl. It pushes a tooth on one swing and slips over the teeth on the other." }
  ],
  controls: [{ id: "dir", label: "Pawl on", value: "fwd", options: [["fwd", "Right side"], ["back", "Left side"]] }],
  speed: { min: 2, max: 40, value: 15, label: "Crank speed", unit: " rpm" },
  readouts: [{ id: "rod", label: "Rod" }, { id: "cog", label: "Wheel" }],
  views: { "3d": [560, 230, 1000], front: [0, 60, 1100], side: [1100, 40, -20] },
  target: [0, 60, -10],
  how: [
    "The crank at the top moves the rod up and down. The rod pulls the end of the bell crank, so the lever rocks a short way one side and then back. The pawl hangs from the other arm of the lever and rocks with it.",
    "On one swing the pawl catches the side of a tooth and pushes the wheel round. On the other swing it slides up the other side of the tooth and drops into the next gap. The wheel stands still while that happens, so it moves in steps.",
    "To turn the wheel the other way, set the pawl on the other side. It then catches the other side of the teeth. Try Right side, then Left side, and watch the red mark. Planing machines use this to feed the work a little at a time."
  ],
  note: "This model is rebuilt from Brown's drawing. Brown shows the rod cut off at the top, so a small crank was added to move it. The plate, the base, the pins, the sizes and the number of teeth were made up. The shape of the pawl was made up too: a short bar with a finger that points at the wheel's centre. The side of the finger that faces the pin slopes, so it can slide over the teeth. When the pawl is moved to the other side, the machine waits.",

  // Kinematics are solved in the "right side" frame. For the pawl on the left side, mirror x: the lever angle, the wheel
  // angle and the pawl angle all change sign (the pawl angle becomes pi minus it), and the same rule applies.
  init: function () {
    var K = this.K = { N: 28, R: 130, D: 18, TIP: .36, FL: .07, RV: 165, A0: Math.PI / 2, RP: 150, AP: -12 * Math.PI / 180, ROD: 250, rho: 20, GAP: .4 };
    K.st = 2 * Math.PI / K.N;
    K.px0 = K.RP * Math.cos(K.AP); K.py0 = K.RP * Math.sin(K.AP);
    K.cx = K.px0; K.cy = K.py0 + K.ROD;                                       // crank centre straight above the pin at rest
    // The pawl, drawn with the lever at rest: a bar from the pin out to the right, then a finger pointing at the wheel's centre.
    // Its square face looks away from the pin and pushes a tooth; the face towards the pin slopes, so it rides over the teeth.
    var al = 62 * Math.PI / 180, u = [Math.cos(al), Math.sin(al)], t = [Math.sin(al), -Math.cos(al)], V = [0, K.RV];
    function w(r, s) { return [u[0] * r + t[0] * s, u[1] * r + t[1] * s]; }
    var tip = w(115, 0), th0 = K.th0 = Math.atan2(tip[1] - V[1], tip[0] - V[0]);
    var pts = [[0, K.RV - 7], w(146, -9), w(116, -3.2), w(114, 3.2), w(168, 3.2), w(176, -4), [45, 178], [0, K.RV + 7]];
    K.Q = pts.map(function (p) {                                             // pawl outline in its own frame: pin at the origin, x towards the finger
      var x = p[0] - V[0], y = p[1] - V[1];
      return [x * Math.cos(th0) + y * Math.sin(th0), -x * Math.sin(th0) + y * Math.cos(th0)];
    });
    var o = this.o = { g: 0, psi: 0, phi: 0, m: 1, th: 0, flip: -1, from: 0, to: 0 };
    this.crank(0);
    o.pc = o.psi; o.fc = al - 14.5 * K.st; o.tc = th0 + o.pc + .3;                   // wheel set with a gap under the finger; pawl lifted, then let fall
    this.settle();
    o.phi = o.fc; o.phi0 = o.phi; o.th = o.tc;
  },
  // nearest distance from the pawl to the wheel's teeth (0 if they cross), all in the right-side frame
  clr: function (psi, phi, th) {
    var K = this.K, Q = K.Q, a = K.A0 + psi, vx = K.RV * Math.cos(a), vy = K.RV * Math.sin(a), c = Math.cos(th), s = Math.sin(th);
    var cp = Math.cos(-phi), sp = Math.sin(-phi), P = [], lo = 1e9, hi = -1e9, i, j;
    for (i = 0; i < Q.length; i++) {
      var wx = vx + c * Q[i][0] - s * Q[i][1], wy = vy + s * Q[i][0] + c * Q[i][1], lx = cp * wx - sp * wy, ly = sp * wx + cp * wy, an = Math.atan2(ly, lx);
      P.push([lx, ly]); if (an < lo) lo = an; if (an > hi) hi = an;
    }
    var W = [], h = K.TIP / 2, f = K.FL, R = K.R, r = K.R - K.D;
    function pt(rr, ang) { W.push([rr * Math.cos(ang), rr * Math.sin(ang)]); }
    for (i = Math.floor(lo / K.st) - 1; i <= Math.ceil(hi / K.st) + 1; i++) { var cc = i * K.st; pt(R, cc - h * K.st); pt(R, cc + h * K.st); pt(r, cc + (h + f) * K.st); pt(r, cc + (1 - h - f) * K.st); }
    var m = 1e9;
    for (i = 0; i < P.length; i++) { var p0 = P[i], p1 = P[(i + 1) % P.length]; for (j = 0; j + 1 < W.length; j++) m = Math.min(m, this.sd(p0, p1, W[j], W[j + 1])); }
    return m;
  },
  sd: function (a, b, c, d) {                                                // distance between two segments
    function cr(p, q, r) { return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); }
    function ps(p, q, r) { var dx = r[0] - q[0], dy = r[1] - q[1], k = ((p[0] - q[0]) * dx + (p[1] - q[1]) * dy) / (dx * dx + dy * dy || 1); k = Math.max(0, Math.min(1, k)); return Math.hypot(q[0] + k * dx - p[0], q[1] + k * dy - p[1]); }
    if ((cr(a, b, c) > 0) !== (cr(a, b, d) > 0) && (cr(c, d, a) > 0) !== (cr(c, d, b) > 0)) return 0;
    return Math.min(ps(a, c, d), ps(b, c, d), ps(c, a, b), ps(d, a, b));
  },
  // move x (a field of o) by steps of dx until the pawl is clear, then close in on the edge; false if it never clears
  clear: function (key, dx, n) {
    var o = this.o, K = this, i, x0 = o[key];
    for (i = 1; i <= n; i++) { o[key] = x0 + i * dx; if (K.clr(o.pc, o.fc, o.tc) >= K.K.GAP) break; }
    if (i > n) { o[key] = x0; return false; }
    var bad = x0 + (i - 1) * dx, ok = o[key];
    for (i = 0; i < 14; i++) { var mid = (bad + ok) / 2; o[key] = mid; if (K.clr(o.pc, o.fc, o.tc) >= K.K.GAP) ok = mid; else bad = mid; }
    o[key] = ok; return true;
  },
  // the pawl falls towards the wheel until it rests on it
  settle: function () {
    var o = this.o, K = this, i, ok = o.tc;
    for (i = 0; i < 120; i++) { o.tc = ok - .004; if (K.clr(o.pc, o.fc, o.tc) < K.K.GAP) break; ok = o.tc; }
    var bad = o.tc; if (i === 120) { o.tc = ok; return; }
    for (i = 0; i < 14; i++) { var mid = (bad + ok) / 2; o.tc = mid; if (K.clr(o.pc, o.fc, o.tc) >= K.K.GAP) ok = mid; else bad = mid; }
    o.tc = ok;
  },
  crank: function (dg) {                                                     // turn the crank by dg and find the lever angle
    var K = this.K, s = this.o, i;
    s.g += dg;
    var kx = K.cx + K.rho * Math.cos(s.g), ky = K.cy + K.rho * Math.sin(s.g);
    for (i = 0; i < 8; i++) {
      var a = K.AP + s.psi, px = K.RP * Math.cos(a), py = K.RP * Math.sin(a), dx = px - kx, dy = py - ky;
      var f = dx * dx + dy * dy - K.ROD * K.ROD, df = 2 * (dx * -py + dy * px);
      s.psi -= f / df;
    }
    s.kx = kx; s.ky = ky;
  },
  // advance the crank by dg. The pawl rides with the lever. Swinging away from its pin, it pushes the tooth in front and
  // the wheel turns; swinging back, the sloped face lifts it over the teeth and the wheel stays put. Then it falls to rest.
  phys: function (dg) {
    var o = this.o, m = o.m;
    this.crank(dg);
    var pc = m * o.psi, d = pc - o.pc;
    o.pc = pc; o.tc += d;
    if (this.clr(o.pc, o.fc, o.tc) < this.K.GAP) {
      if (d < 0) { if (!this.clear("tc", .002, 4) && !this.clear("fc", -.001, 200)) this.clear("tc", .003, 300); }
      else this.clear("tc", .003, 300);
    }
    this.settle();
    o.phi = m * o.fc; o.th = m > 0 ? o.tc : Math.PI - o.tc;
  },

  build: function (c) {
    var T = c.THREE, P = c.P, scene = c.scene;
    this.init();
    var K = this.K, o = this.o;
    // Layers along z: plate face -30; cog and pawl -18..-2 (pawl boss -18..-2); lever -2..6; rod eyes 6..12; crank disc -4..4.
    o.wheel = new T.Group(); o.wheel.position.z = -10; scene.add(o.wheel);
    o.cog = P.cogWheel({ teeth: K.N, radius: K.R, depth: K.D, tip: K.TIP, flank: K.FL, width: 16, material: c.mat("cog") });
    o.wheel.add(o.cog);                                                      // z -18..-2
    P.at(P.cylZ(10, 39, c.mat("cog")), 0, 0, -.5, o.wheel);                  // shaft z -30..9, from the plate face to inside the collar
    P.at(P.cylZ(15, 4, c.mat("cog", "dark")), 0, 0, 18, o.wheel);           // collar z 6..10, on the lever's front face
    var mg = new T.Group(); mg.rotation.z = Math.PI + .5 * K.st; o.wheel.add(mg);
    P.at(P.box(22, 5, 1, c.mat("cog", "mark")), K.R - K.D - 12, 0, 8.5, mg);   // red mark r 100..122, z -2..-1 lifted off the cog's front face at -2

    // elbow lever, loose on the shaft
    o.disc = new T.Group(); scene.add(o.disc);
    var sh = new T.Shape(), px0 = K.px0, py0 = K.py0, RV = K.RV;
    sh.moveTo(-46, 0); sh.lineTo(-26, RV); sh.absarc(0, RV, 26, Math.PI, 0, true); sh.lineTo(40, 70);
    sh.quadraticCurveTo(44, 40, 80, 34); sh.lineTo(px0, py0 + 28);
    sh.absarc(px0, py0, 28, Math.PI / 2, -Math.PI / 2, true); sh.lineTo(10, -46); sh.absarc(0, 0, 46, -Math.PI / 2, -Math.PI, true);
    var lg = new T.ExtrudeGeometry(sh, { depth: 8, bevelEnabled: false, curveSegments: 16 }); lg.translate(0, 0, -4);
    var lv = new T.Mesh(lg, c.mat("lever")); lv.position.z = 2; o.disc.add(lv);   // lever z -2..6
    P.at(P.box(30, 5, 1, c.mat("lever", "dark")), 0, RV - 40, 6.5, o.disc);    // dark stripe z 6..7 on the lever's front face
    P.at(P.cylZ(4, 23, c.mat("lever")), RV * Math.cos(K.A0), RV * Math.sin(K.A0), -5.5, o.disc);   // pawl pin z -17..6, from inside the boss to the lever front
    P.at(P.cylZ(6, 2, c.mat("lever", "dark")), RV * Math.cos(K.A0), RV * Math.sin(K.A0), 7, o.disc);   // pin head z 6..8
    P.at(P.cylZ(4, 11, c.mat("lever")), K.px0, K.py0, 10.5, o.disc);       // rod pin z 5..16, through the eye (6..12)
    P.at(P.cylZ(6, 2, c.mat("lever", "dark")), K.px0, K.py0, 14, o.disc);   // pin head z 13..15

    // pawl
    o.cg = new T.Group(); scene.add(o.cg);
    var ps = new T.Shape(); K.Q.forEach(function (q, i) { if (i) ps.lineTo(q[0], q[1]); else ps.moveTo(q[0], q[1]); });
    var pg = new T.ExtrudeGeometry(ps, { depth: 12, bevelEnabled: false }); pg.translate(0, 0, -6);
    o.pawl = new T.Group(); o.pawl.add(new T.Mesh(pg, c.mat("click"))); o.pawl.add(P.cylZ(7, 16, c.mat("click")));
    o.cg.add(o.pawl);                                                        // body z -16..-4, boss -18..-2
    o.cg.position.z = -10;

    // crank and rod
    o.crank = new T.Group(); o.crank.position.set(K.cx, K.cy, 0); scene.add(o.crank);
    var mr = c.mat("rod");
    P.at(P.cylZ(46, 8, mr), 0, 0, 0, o.crank);                              // disc z -4..4
    P.at(P.cylZ(6, 26, mr), 0, 0, -17, o.crank);                             // shaft z -30..-4, plate face to disc back
    P.at(P.box(24, 4, 1, c.mat("rod", "dark")), -26, 0, 5, o.crank);        // dark stripe z 4.5..5.5, opposite the pin
    P.at(P.cylZ(4, 10, mr), K.rho, 0, 9, o.crank);                           // crank pin z 4..14, through the eye (6..12)
    P.at(P.cylZ(6, 2, c.mat("rod", "dark")), K.rho, 0, 14, o.crank);        // pin head z 13..15
    o.rod = P.rod(3, mr); scene.add(o.rod);                                   // rod z 4..10
    o.eyeTop = P.at(P.cylZ(8, 6, mr), 0, 0, 9, scene);
    o.eyeBot = P.at(P.cylZ(8, 6, mr), 0, 0, 9, scene);

    // supports
    P.at(P.box(520, 480, 10, c.fixed), 0, 90, -35, scene);                   // plate x -260..260, y -150..330, z -40..-30
    P.at(P.box(560, 12, 130, c.fixed), 0, -156, -35, scene);                 // base x -280..280, y -162..-150, z -100..30; plate stands on y -150
    this.place();
  },

  place: function () {
    var K = this.K, o = this.o;
    o.wheel.rotation.z = o.phi;
    o.disc.rotation.z = o.psi;
    var a = K.A0 + o.psi, px = K.RV * Math.cos(a), py = K.RV * Math.sin(a);
    o.cg.position.set(px, py, -10);
    var th, fl;
    if (o.flip < 0) { th = o.th; fl = o.m > 0 ? 0 : Math.PI; }
    else {                                                                   // thrown over: swing up and round the outside while turning over
      var e = o.flip * o.flip * (3 - 2 * o.flip); th = o.from + (o.to - o.from) * e; fl = o.fromFlip + (o.toFlip - o.fromFlip) * e;
    }
    o.cg.rotation.z = th; o.pawl.rotation.x = fl;
    o.crank.rotation.z = o.g;
    var ax = K.RP * Math.cos(K.AP + o.psi), ay = K.RP * Math.sin(K.AP + o.psi);
    o.rod.span(o.kx, o.ky, 9, ax, ay, 9);
    o.eyeTop.position.set(o.kx, o.ky, 9); o.eyeBot.position.set(ax, ay, 9);
  },

  step: function (c, dt, S) {
    var o = this.o, K = this.K, want = S.controls.dir === "back" ? -1 : 1, i;
    if (o.flip < 0 && want !== o.m) {                                        // start throwing the click over
      var th0 = o.th;
      o.m = want; o.pc = want * o.psi; o.fc = want * o.phi; o.tc = K.th0 + o.pc + .35;
      if (this.clr(o.pc, o.fc, o.tc) < K.GAP) this.clear("tc", .01, 300);
      this.settle();
      o.th = want > 0 ? o.tc : Math.PI - o.tc;
      var th1 = o.th;
      o.from = th0; o.fromFlip = want < 0 ? 0 : Math.PI; o.toFlip = want < 0 ? Math.PI : 0;
      o.to = want < 0 ? th1 + (th0 > th1 ? 2 * Math.PI : 0) : th1 - (th0 < th1 ? 2 * Math.PI : 0);
      if (want < 0 && o.to < th0) o.to += 2 * Math.PI;
      if (want > 0 && o.to > th0) o.to -= 2 * Math.PI;
      o.flip = 0;
    }
    if (o.flip >= 0) {
      o.flip += dt / 1.1;
      if (o.flip >= 1) o.flip = -1;
    } else {
      var n = Math.max(1, Math.ceil(Math.abs(S.w * dt) / .01));
      for (i = 0; i < n; i++) this.phys(S.w * dt / n);
    }
    this.place();
    var dy = o.ky - K.cy, tt = Math.round((o.phi - o.phi0) / K.st);
    S.set("rod", (dy >= 0 ? "+" : "−") + Math.abs(Math.round(dy)) + " mm");
    S.set("cog", (tt > 0 ? "+" : tt < 0 ? "−" : "") + Math.abs(tt) + (Math.abs(tt) === 1 ? " tooth" : " teeth"));
  }
});
