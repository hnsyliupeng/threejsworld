M507.define({
  number: 323,
  title: "Rolling parallel ruler",
  lede: "A broad ruler carries a rod with a ridged wheel at each end. The wheels roll over the paper and always turn the same way, so the ruler can only roll straight ahead. A pencil along its edge draws lines that never meet.",
  alt: "A broad flat ruler on a sheet of paper. A rod runs along its middle, with a large ridged wheel at each end, each in a small frame. The ruler rolls up the page while a pencil draws lines along its edge.",
  parts: [
    { key: "ruler", color: "#E8E2D0", name: "Ruler", note: "A broad flat board. The rod is held in frames at its ends, and its long edge guides the pencil." },
    { key: "wheels", color: "#5E7387", name: "Ridged wheels", note: "They sit in slots in the ruler and stick out a little underneath. The ridges grip the paper, so the wheels cannot slip sideways." },
    { key: "axle", color: "#D9B13B", name: "Rod", note: "Joins the two wheels so they always turn together and at the same speed." },
    { key: "pencil", color: "#C2503F", name: "Pencil", note: "Draws along the back edge of the ruler, so the lines stay in view as it rolls on. Watch them pile up." }
  ],
  controls: [{ type: "range", id: "step", label: "Space between lines", min: 8, max: 24, step: 2, value: 16, unit: " mm", presets: [[8, "Close"], [16, "Medium"], [24, "Wide"]] }],
  speed: { min: 2, max: 16, value: 6, label: "Speed", unit: " cycles/min" },
  readouts: [{ id: "s", label: "Rolled" }, { id: "n", label: "Lines" }],
  views: { "3d": [240, -330, 560], front: [0, -35, 760], side: [820, -50, 300] },
  target: [0, -35, 0],
  distance: [300, 1600],
  how: [
    "The two wheels sit on one rod, so they turn together at the same speed. Both ends of the ruler move forward by the same amount. That is why the ruler cannot swing round.",
    "The ridges bite into the paper, so the wheels roll instead of sliding. The pencil runs along the same edge each time, and every line is parallel to the one before.",
    "Try Close spacing, then Wide. The ruler rolls farther for wider gaps, and the wheels turn more."
  ],
  note: "This model is rebuilt from Brown's drawing. The sheet of paper and the pencil were added to show the lines. The ridges on the wheels are drawn in simply, and all sizes are made up.",

  build: function (c) {
    var P = c.P, T = c.THREE, o = this.o = { N: 5, Y0: -100, YW: 61, R: 28.5, ph: 0, st: null, wheels: [] }, i, a;
    P.at(P.box(460, 280, 2, c.fixed), 0, -35, -1, c.scene);                                   // paper: x -230..230, y -175..105, z -2..0
    o.ruler = new T.Group(); c.scene.add(o.ruler);
    var mr = c.mat("ruler"), zc = 28.5;                                                          // board z 2..14; wheel centres z 28.5, ridge tips touch the paper
    P.at(P.box(270, 122, 12, mr), 0, 0, 8, o.ruler);                                           // middle of the board, x -135..135, y -61..61
    [-1, 1].forEach(function (s) {
      P.at(P.box(33, 122, 12, mr), s * 183.5, 0, 8, o.ruler);                                  // board end, x 167..200
      [-1, 1].forEach(function (t) { P.at(P.box(32, 35, 12, mr), s * 151, t * 43.5, 8, o.ruler); });   // beside the slot, x 135..167, y 26..61
      // frame round the slot: end walls x 131..135 and 167..171, side walls y 26..30, z 14..44
      [135, 167].forEach(function (x) { P.at(P.box(4, 60, 30, mr), s * (x + (x < 150 ? -2 : 2)), 0, 29, o.ruler); });
      [-1, 1].forEach(function (t) { P.at(P.box(32, 4, 30, mr), s * 151, t * 28, 29, o.ruler); });
      var w = new T.Group(); P.at(w, s * 151, 0, zc, o.ruler);                                  // wheel x 137..165
      P.at(P.cylX(25.5, 28, c.mat("wheels")), 0, 0, 0, w);
      for (i = 0; i < 18; i++) { a = i * Math.PI / 9; var r = P.box(28.4, 3.4, 3, c.mat("wheels", "light")); r.rotation.x = a; P.at(r, 0, 27 * Math.cos(a), 27 * Math.sin(a), w); }   // ridges, radius 25.5..28.5
      o.wheels.push(w);
      P.at(P.cylX(7, 6, c.mat("axle")), s * 174, 0, zc, o.ruler);                              // collar outside the frame, x 171..177
      P.at(P.cylX(11, 3, c.mat("axle")), s * 178.5, 0, zc, o.ruler);                           // washer, x 177..180
    });
    P.at(P.cylX(4, 370, c.mat("axle")), 0, 0, zc, o.ruler);                                    // rod along the middle, x -185..185
    P.at(P.sphere(7, c.mat("axle")), 0, 0, zc, o.ruler);                                       // the boss Brown draws halfway along
    o.lines = P.at(P.ruledLines(o.N, c.mat("pencil", "dark")), 0, 0, 0, c.scene);
    o.pen = P.at(P.pencil({ material: c.mat("pencil"), tip: c.mat("pencil", "dark") }), 0, 0, 9, c.scene);
  },

  step: function (c, dt, S) {
    var o = this.o, P = c.P, st = +S.controls.step;
    if (st !== o.st) { o.st = st; o.ph = 0; }
    o.ph += S.w * dt / (2 * Math.PI);
    var cy = P.ruleCycle(o.ph, o.N);
    function edge(pos) { return { x0: -170, x1: 170, y: o.Y0 + pos * st - o.YW }; }   // the back edge: the ruler rolls away from the lines, so they stay in view
    var d = cy.pos * st;
    o.ruler.position.y = o.Y0 + d;
    o.wheels.forEach(function (w) { w.rotation.x = -d / o.R; });
    P.ruleDraw({ n: o.N, cyc: cy, edge: edge, lines: o.lines, pen: o.pen, out: -1 });
    S.set("s", Math.round(d) + " mm");
    S.set("n", Math.min(o.N, cy.k < 0 ? cy.lines : cy.k + (cy.frac > .98 ? 1 : 0)) + " of " + o.N);
  }
});
