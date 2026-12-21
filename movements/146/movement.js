M507.define({
  number: 146,
  title: "Crank pin in a grooved yoke",
  lede: "A disc turns steadily and a pin on its back runs in a groove cut in a yoke behind it. The yoke can only slide up and down, so it rises and falls once each turn. If the groove is shaped the right way, the yoke moves at an even speed nearly all the way up and down.",
  alt: "A round disc with a red pin near its top edge and a hub in the middle. Behind it is a yoke shaped like an upside-down horseshoe, wider than the disc. A rod rises from the top of the yoke and another hangs below the disc.",
  parts: [
    { key: "disc", color: "#5E7387", name: "Crank disc", note: "A disc on a shaft that comes out towards you. It turns at a steady speed and carries the pin round." },
    { key: "pin", color: "#C2503F", name: "Crank pin", note: "The red pin goes right through the disc and sticks out at the back into the groove. Watch it run round the groove." },
    { key: "yoke", color: "#C8873A", name: "Grooved yoke", note: "A plate shaped like an upside-down horseshoe, with a groove cut in its face behind the disc. The pin pushes on the sides of the groove." },
    { key: "rod", color: "#4FA58A", name: "Yoke rod", note: "Fixed to the yoke above and below. It slides in a guide at the top and through a hole in the base, so the yoke can only go straight up and down." }
  ],
  controls: [{ id: "g", label: "Groove", value: "shaped", options: [["straight", "Straight"], ["shaped", "Shaped"]] }],
  readouts: [{ id: "v", label: "Yoke speed" }, { id: "y", label: "Yoke height" }],
  views: { "3d": [270, 130, 600], front: [0, 0, 640], side: [700, 0, 0] },
  target: [0, 0, 0],
  how: [
    "The disc turns at a steady speed and the red pin goes round in a circle. Behind the disc, the pin sits in a groove in the yoke. The yoke can only slide up and down, so the pin carries it up and down with it.",
    "With a straight groove, the pin slides from side to side along it. The yoke is fastest when the pin passes the middle height of the disc. It slows to a stop at the top and the bottom. The shaped groove is a closed loop, nearly flat along the top and bottom and rounded at each end. The pin runs along the top of the loop one way and back along the bottom. The curve evens out the speed, so the yoke only slows down close to the ends of its stroke. Its stroke is shorter, though.",
    "Watch the speed reading while the disc turns. Try Straight, then Shaped, and compare how long the speed stays the same."
  ],
  note: "This model is rebuilt from Brown's drawing. Brown draws the groove dotted, hidden behind the disc, and does not give its exact shape. Here the loop was worked out so that the yoke moves at an even speed except close to the ends of its stroke. The island of yoke inside the loop is held by the bottom of the groove. The yoke sits right behind the middle of the disc, so the shaft cannot go back through it. Here it comes out of the front of the disc instead, into a bearing on an arm. That arm, its post, the guide at the top, the plate behind and the base were all made up, as were all the sizes.",

  build: function (c) {
    var T = c.THREE, P = c.P, scene = c.scene;
    var R = 70, r = 55, A = 31, K = .98, AK = Math.asin(K), W = 6;
    var o = this.o = { a: Math.PI / 2, r: r, A: A, K: K, AK: AK };
    o.Y = function (a) { return A * Math.asin(K * Math.sin(a)) / AK; };               // shaped groove: yoke height, close to a straight-line zigzag in the angle
    o.dY = function (a) { return A * K * Math.cos(a) / Math.sqrt(1 - Math.pow(K * Math.sin(a), 2)) / AK; };
    function cv(a) { return [r * Math.cos(a), r * Math.sin(a) - o.Y(a)]; }            // pin centre in the yoke's own frame: the groove centre line, a closed loop
    function off(a, s) { var p = cv(a), q = cv(a + 1e-4), dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy); return [p[0] + s * W * dy / d, p[1] - s * W * dx / d]; }
    function loop(s) { var L = [], k, n = 360; for (k = 0; k < n; k++) L.push(off(2 * Math.PI * k / n, s)); return L; }
    function path(L, closeShape) { var p = closeShape ? new T.Shape() : new T.Path(); L.forEach(function (q, k) { if (k) p.lineTo(q[0], q[1]); else p.moveTo(q[0], q[1]); }); p.closePath(); return p; }
    function ext(sh, z0, depth, m) { var g = new T.ExtrudeGeometry(sh, { depth: depth, bevelEnabled: false, curveSegments: 24 }); g.translate(0, 0, z0); return P.mesh(g, m); }

    // disc in front: disc z 12..24, hub z 24..29, shaft z 24..60 ending at the bearing's front face; pin z 1..25.5 (1 clear of the groove floor at z 0, 1.5 proud of the disc face)
    o.rot = new T.Group(); scene.add(o.rot);
    P.at(P.cylZ(R, 12, c.mat("disc")), 0, 0, 18, o.rot);                                // disc z 12..24
    P.at(P.cylZ(25, 5, c.mat("disc")), 0, 0, 26.5, o.rot);                              // hub z 24..29
    P.at(P.cylZ(12, 36, c.mat("disc")), 0, 0, 42, o.rot);                               // shaft z 24..60
    P.at(P.cylZ(5.5, 24.5, c.mat("pin", "mark")), r, 0, 13.25, o.rot);                 // pin z 1..25.5

    // yoke, in its own frame (y = 0 is the groove's middle height). Horseshoe frame z -4..9: outer x +-96, top 54, arm tips y -48;
    // inner opening x +-73, top 36. Inside the opening: dark floor z -4..0 and a face plate z 0..6 with the groove cut through it.
    o.yoke = new T.Group(); scene.add(o.yoke);
    var XO = 96, XI = 73, YT = 54, YI = 36, YB = -48, qo = 40, qi = 16, qb = 20;
    var hs = new T.Shape();
    hs.moveTo(-XO + qb, YB); hs.absarc(-XO + qb, YB + qb, qb, -Math.PI / 2, -Math.PI, true);
    hs.lineTo(-XO, YT - qo); hs.absarc(-XO + qo, YT - qo, qo, Math.PI, Math.PI / 2, true);
    hs.lineTo(XO - qo, YT); hs.absarc(XO - qo, YT - qo, qo, Math.PI / 2, 0, true);
    hs.lineTo(XO, YB + qb); hs.absarc(XO - qb, YB + qb, qb, 0, -Math.PI / 2, true);
    hs.lineTo(XI, YB); hs.lineTo(XI, YI - qi); hs.absarc(XI - qi, YI - qi, qi, 0, Math.PI / 2, false);
    hs.lineTo(-XI + qi, YI); hs.absarc(-XI + qi, YI - qi, qi, Math.PI / 2, Math.PI, false); hs.lineTo(-XI, YB); hs.closePath();
    o.yoke.add(ext(hs, -4, 13, c.mat("yoke")));                                          // z -4..9
    function opening() {                                                                // the inside of the horseshoe: x -73..73, y -48..36
      var s = new T.Shape(); s.moveTo(-XI, YB); s.lineTo(-XI, YI - qi); s.absarc(-XI + qi, YI - qi, qi, Math.PI, Math.PI / 2, true);
      s.lineTo(XI - qi, YI); s.absarc(XI - qi, YI - qi, qi, Math.PI / 2, 0, true); s.lineTo(XI, YB); s.closePath(); return s;
    }
    o.yoke.add(ext(opening(), -4, 4, c.mat("yoke", "dark")));                           // groove floor z -4..0
    var slot = [], k;                                                                   // straight groove: x -r..r at y 0, round ends
    for (k = 0; k <= 12; k++) slot.push([r + W * Math.cos(-Math.PI / 2 + k * Math.PI / 12), W * Math.sin(-Math.PI / 2 + k * Math.PI / 12)]);
    for (k = 0; k <= 12; k++) slot.push([-r + W * Math.cos(Math.PI / 2 + k * Math.PI / 12), W * Math.sin(Math.PI / 2 + k * Math.PI / 12)]);
    o.gs = new T.Group(); o.gc = new T.Group(); o.yoke.add(o.gs); o.yoke.add(o.gc);
    var fs = opening(); fs.holes.push(path(slot)); o.gs.add(ext(fs, 0, 6, c.mat("yoke")));   // face z 0..6
    var fc = opening(); fc.holes.push(path(loop(1))); o.gc.add(ext(fc, 0, 6, c.mat("yoke")));
    o.gc.add(ext(path(loop(-1), true), 0, 6, c.mat("yoke")));                          // the island inside the loop, z 0..6, standing on the floor
    P.at(P.cylY(7, 139, c.mat("rod")), 0, YT + 69.5, 2.5, o.yoke);                      // upper rod y 54..193, z -4.5..9.5
    P.at(P.cylY(7, 130, c.mat("rod")), 0, YB - 65, 2.5, o.yoke);                        // lower rod y -178..-48

    // supports. The yoke moves +-55 (straight) or +-31: its top reaches 109 and its bottom -103.
    P.at(P.guideBlock({ w: 24, h: 18, d: 24, hole: 7.5, material: c.fixed }), 0, 124, 2.5, scene);   // top guide x -12..12, y 115..133, z -9.5..14.5
    P.at(P.box(24, 18, 20.5, c.fixed), 0, 124, -19.75, scene);                           // its arm z -30..-9.5
    P.at(P.box(60, 239, 10, c.fixed), 0, 13.5, -35, scene);                              // back plate x -30..30, y -106..133, z -40..-30
    P.at(P.guideBlock({ w: 236, h: 14, d: 100, hole: 7.5, hx: -8, hz: -7.5, material: c.fixed }), 8, -113, 10, scene);   // base x -110..126, y -120..-106, z -40..60, hole at x 0, z 2.5
    P.at(P.box(16, 112, 16, c.fixed), 118, -50, 52, scene);                              // post x 110..126, y -106..6, z 44..60
    P.at(P.box(91.5, 12, 16, c.fixed), 64.25, 0, 52, scene);                             // arm x 18.5..110, y -6..6, z 44..60 (its end sinks 1.5 into the bearing ring)
    scene.add(P.annulus({ rIn: 12.5, rOut: 20, depth: 16, z0: 44, material: c.fixed })); // bearing ring z 44..60 round the shaft
  },

  step: function (c, dt, S) {
    var o = this.o, shaped = (S.controls.g || "shaped") === "shaped", y, v;
    o.gs.visible = !shaped; o.gc.visible = shaped;
    o.a += S.w * dt;
    o.rot.rotation.z = o.a;
    if (shaped) { y = o.Y(o.a); v = o.dY(o.a); }                                       // the pin sits on the loop's centre line
    else { y = o.r * Math.sin(o.a); v = o.r * Math.cos(o.a); }
    o.yoke.position.y = y;
    v = Math.round(v * S.w); y = Math.round(y);
    S.set("v", (v < 0 ? "−" : v > 0 ? "+" : "") + Math.abs(v) + " mm/s");
    S.set("y", (y < 0 ? "−" : y > 0 ? "+" : "") + Math.abs(y) + " mm");
  }
});
