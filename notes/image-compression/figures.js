/*
  Interactive figures of the note "Linear algebra and image compression".

  Each figure is a <div class="geo-fig" data-fig="NAME"></div> in index.qmd; FIG[NAME] below builds it,
  with JSXGraph (https://jsxgraph.org) for the pictures in the plane and with plain HTML for the
  pictures of the logos (images/, computed once in Python with the method of the last section of the note).
  Figures are built only when they scroll into view. With data-mode="solution" a figure draws the
  worked solution of an exercise, whose steps advance with the button "Next step".
  The helpers (Ctx, board, slider, ...) are those of notes/basic-geometry/geometry-plane.js, in English.
*/
(function () {
  "use strict";

  const C = {
    ink: "#1c1f26", line: "#334155", aux: "#94a3b8", pt: "#1d4ed8",
    a: "#ea580c", b: "#0284c7", c: "#7c3aed", d: "#be123c", ok: "#15803d", gold: "#ca8a04",
    x: "#db2777", proj: "#16a34a", area: "#93c5fd", hl: "#fde68a",
  };
  const D2R = Math.PI / 180;
  const FIG = {};

  // ------------------------------------------------------------------ small helpers
  const fmt = (x, d = 2) => (Math.abs(x) < 5e-13 ? 0 : x).toFixed(d);
  const xy = (P) => (Array.isArray(P) ? P : [P.X(), P.Y()]);
  const dot2 = (p, q) => p[0] * q[0] + p[1] * q[1];
  const norm2 = (p) => Math.hypot(p[0], p[1]);

  // The SVD of a 2 x 2 matrix [[a, b], [c, d]]: sigma1 >= sigma2 >= 0, v1, v2 (right), u1, u2 (left).
  function svd2(a, b, c, d) {
    const p = a * a + c * c, q = a * b + c * d, r = b * b + d * d;      // A^t A = [[p, q], [q, r]]
    const tr = p + r, det = p * r - q * q, disc = Math.sqrt(Math.max(0, tr * tr / 4 - det));
    const l1 = tr / 2 + disc, l2 = Math.max(0, tr / 2 - disc);
    let v1;
    if (Math.abs(q) > 1e-12) v1 = [q, l1 - p];
    else v1 = p >= r ? [1, 0] : [0, 1];
    const n1 = norm2(v1); v1 = [v1[0] / n1, v1[1] / n1];
    const v2 = [-v1[1], v1[0]];
    const s1 = Math.sqrt(l1), s2 = Math.sqrt(l2);
    const Av1 = [a * v1[0] + b * v1[1], c * v1[0] + d * v1[1]], Av2 = [a * v2[0] + b * v2[1], c * v2[0] + d * v2[1]];
    const u1 = s1 > 1e-12 ? [Av1[0] / s1, Av1[1] / s1] : [1, 0];
    let u2 = s2 > 1e-12 ? [Av2[0] / s2, Av2[1] / s2] : [-u1[1], u1[0]];
    return { s1, s2, v1, v2, u1, u2, l1, l2 };
  }

  // ------------------------------------------------------------------ the figure "context"
  function Ctx(el) {
    this.el = el;
    this.boards = [];
    this.readers = [];
    this.draggable = false;
    el.innerHTML = "";
    this.grid = document.createElement("div");
    this.grid.className = "geo-boards";
    this.controls = document.createElement("div");
    this.controls.className = "geo-controls";
    this.out = document.createElement("div");
    this.out.className = "geo-readout";
    this.hint = document.createElement("div");
    this.hint.className = "geo-hint";
    el.append(this.grid, this.controls, this.out, this.hint);
  }

  Ctx.prototype.board = function (bb, opt = {}) {
    const wrap = document.createElement("div");
    if (opt.title) {
      const t = document.createElement("div");
      t.className = "geo-board-title";
      t.innerHTML = opt.title;
      wrap.appendChild(t);
    }
    const div = document.createElement("div");
    div.className = "geo-board";
    div.id = "geo-" + Math.random().toString(36).slice(2, 10);
    const aspect = (bb[2] - bb[0]) / (bb[1] - bb[3]);
    div.style.aspectRatio = String(aspect);
    wrap.style.maxWidth = Math.round((opt.maxH || 420) * aspect) + "px";
    wrap.style.justifySelf = "center";
    wrap.style.width = "100%";
    wrap.appendChild(div);
    this.grid.appendChild(wrap);
    this.grid.classList.toggle("cols-2", this.grid.children.length === 2 || opt.cols === 2);
    const b = JXG.JSXGraph.initBoard(div.id, {
      boundingbox: bb, keepaspectratio: true, axis: false, grid: false,
      showCopyright: false, showNavigation: true, showFullscreen: false, showScreenshot: false,
      showClearTraces: false, showReload: false,
      zoom: { wheel: true, needShift: true, pinch: true, min: 0.4, max: 10, factorX: 1.2, factorY: 1.2 },
      pan: { enabled: true, needShift: true, needTwoFingers: true },
      resize: { enabled: false },
    });
    let lastW = div.clientWidth;
    if ("ResizeObserver" in window) {
      new ResizeObserver(() => {
        const w = div.clientWidth, h = div.clientHeight;
        if (!w || !h || Math.abs(w - lastW) < 2) return;
        lastW = w;
        b.resizeContainer(w, h, true, true);
        b.setBoundingBox(bb, true);
        b.fullUpdate();
      }).observe(div);
    }
    b.on("update", () => this.refresh());
    this.boards.push(b);
    return b;
  };

  Ctx.prototype.refresh = function () {
    if (this._busy) return;
    this._busy = true;
    try { this.out.innerHTML = this.readers.map((f) => f()).filter(Boolean).join("<br>"); }
    finally { this._busy = false; }
  };
  Ctx.prototype.readout = function (f) { this.readers.push(f); };
  Ctx.prototype.updateAll = function () { this.boards.forEach((b) => b.update()); this.refresh(); };

  Ctx.prototype.slider = function (label, min, max, step, value, show, onInput) {
    const lab = document.createElement("label");
    const inp = document.createElement("input");
    Object.assign(inp, { type: "range", min, max, step, value });
    const out = document.createElement("output");
    const s = { get value() { return parseFloat(inp.value); }, set value(v) { inp.value = v; out.textContent = show(+inp.value); } };
    out.textContent = show(value);
    inp.addEventListener("input", () => { out.textContent = show(+inp.value); if (onInput) onInput(+inp.value); this.updateAll(); });
    lab.append(label + " ", inp, out);
    this.controls.appendChild(lab);
    s.el = lab;
    s.input = inp;
    return s;
  };

  Ctx.prototype.button = function (label, fn, toggle = false) {
    const btn = document.createElement("button");
    btn.className = "geo-btn";
    btn.type = "button";
    btn.innerHTML = label;
    btn.addEventListener("click", () => {
      if (toggle) btn.classList.toggle("active");
      fn(btn.classList.contains("active"), btn);
      this.updateAll();
    });
    this.controls.appendChild(btn);
    return btn;
  };

  Ctx.prototype.finish = function (rebuild, hint) {
    const parts = [];
    if (hint) parts.push(hint);
    else {
      if (this.draggable) parts.push("Drag the blue points.");
      if (this.boards.length) parts.push("Zoom with the ＋/－ buttons, a pinch, or Shift + scroll; Shift + drag moves the figure.");
    }
    this.hint.innerHTML = "<span>" + parts.join(" ") + "</span>";
    const reset = document.createElement("button");
    reset.className = "geo-btn";
    reset.type = "button";
    reset.textContent = "Reset";
    reset.addEventListener("click", rebuild);
    this.hint.appendChild(reset);
    this.updateAll();
  };

  // ---- elements
  const LBL = { offset: [8, 10], fontSize: 16, color: C.ink };
  Ctx.prototype.free = function (b, x, y, name, o = {}) {
    this.draggable = true;
    return b.create("point", [x, y], Object.assign({ name, size: 4, color: C.pt, showInfobox: false, label: LBL }, o));
  };
  Ctx.prototype.glider = function (b, x, y, on, name, o = {}) {
    this.draggable = true;
    return b.create("glider", [x, y, on], Object.assign({ name, size: 4, color: C.pt, showInfobox: false, label: LBL }, o));
  };
  Ctx.prototype.fixed = function (b, x, y, name, o = {}) {
    return b.create("point", [x, y], Object.assign({ name, size: 2.5, fixed: true, color: C.ink, showInfobox: false, label: LBL }, o));
  };
  Ctx.prototype.dep = function (b, fx, fy, name = "", o = {}) {
    return b.create("point", [fx, fy], Object.assign({ name, size: 2.5, color: C.ink, showInfobox: false,
      withLabel: !!name, label: LBL }, o));
  };
  Ctx.prototype.at = function (b, f) {
    return b.create("point", [() => f()[0], () => f()[1]], { visible: false, withLabel: false });
  };
  Ctx.prototype.seg = function (b, P, Q, o = {}) {
    return b.create("segment", [P, Q], Object.assign({ strokeColor: C.line, strokeWidth: 2, highlight: false }, o));
  };
  Ctx.prototype.line = function (b, P, Q, o = {}) {
    return b.create("line", [P, Q], Object.assign({ strokeColor: C.line, strokeWidth: 1.6, highlight: false }, o));
  };
  Ctx.prototype.vec = function (b, P, Q, color, o = {}) {      // an arrow from P to Q
    return b.create("arrow", [P, Q], Object.assign({ strokeColor: color, strokeWidth: 2.6, highlight: false,
      lastArrow: { type: 2, size: 5 } }, o));
  };
  Ctx.prototype.curve = function (b, f, o = {}) {   // f() returns [xs, ys]
    const cv = b.create("curve", [[0], [0]], Object.assign({ strokeColor: C.line, strokeWidth: 2, highlight: false }, o));
    cv.updateDataArray = function () { const [X, Y] = f(); this.dataX = X; this.dataY = Y; };
    return cv;
  };
  Ctx.prototype.text = function (b, x, y, s, o = {}) {
    return b.create("text", [x, y, s], Object.assign({ fontSize: 16, fixed: true, color: C.ink, highlight: false,
      anchorX: "middle", anchorY: "middle", parse: false, useMathJax: false }, o));
  };
  // A label near the tip Q of the arrow P -> Q, pushed sideways (to the left of P -> Q when side = 1).
  Ctx.prototype.tipText = function (b, P, Q, s, o = {}) {
    const off = o.off ?? 0.32, along = o.along ?? 0.12, side = o.side ?? 1;
    const pos = () => {
      const [px, py] = xy(typeof P === "function" ? P() : P), [qx, qy] = xy(typeof Q === "function" ? Q() : Q);
      const L = Math.hypot(qx - px, qy - py) || 1, ux = (qx - px) / L, uy = (qy - py) / L;
      return [qx + along * ux - side * off * uy, qy + along * uy + side * off * ux];
    };
    return this.text(b, () => pos()[0], () => pos()[1], s, o);
  };
  Ctx.prototype.rightMark = function (b, Pf, Of, Qf, size = 0.22, o = {}) {   // the right angle POQ
    return this.curve(b, () => {
      const [px, py] = Pf(), [ox, oy] = Of(), [qx, qy] = Qf();
      const u = [px - ox, py - oy], v = [qx - ox, qy - oy], lu = norm2(u) || 1, lv = norm2(v) || 1;
      if (lu < 1e-6 || lv < 1e-6) return [[NaN], [NaN]];
      const p = [ox + size * u[0] / lu, oy + size * u[1] / lu], q = [ox + size * v[0] / lv, oy + size * v[1] / lv];
      return [[p[0], p[0] + q[0] - ox, q[0]], [p[1], p[1] + q[1] - oy, q[1]]];
    }, Object.assign({ strokeColor: C.ink, strokeWidth: 1.3 }, o));
  };

  // A row of buttons that steps through a worked solution: steps = [[text, [elements to show]], ...]
  Ctx.prototype.stepper = function (steps, onStep) {
    let k = 0;
    steps.forEach((s, i) => s[1].forEach((m) => m.setAttribute({ visible: i === 0 })));
    this.button("Next step", () => {
      k = Math.min(k + 1, steps.length - 1);
      steps[k][1].forEach((m) => m.setAttribute({ visible: true }));
      if (onStep) onStep(k);
    });
    this.readout(() => steps.slice(0, k + 1).map((s, i) => (i ? `${i}) ` : "") + s[0]).join("<br>"));
  };

  // ---- build on demand
  function build(el) {
    const name = el.dataset.fig;
    if (!FIG[name]) { el.innerHTML = "<p class='geo-nojs'>Unknown figure: " + name + "</p>"; return; }
    const rebuild = () => {
      const old = el._ctx;
      if (old) old.boards.forEach((b) => JXG.JSXGraph.freeBoard(b));
      const ctx = new Ctx(el);
      el._ctx = ctx;
      const hint = FIG[name](ctx, el.dataset.mode || "");
      ctx.finish(rebuild, typeof hint === "string" ? hint : undefined);
    };
    rebuild();
  }
  function start() {
    if (!window.JXG) return;
    JXG.Options.text.fontSize = 16;
    JXG.Options.text.cssDefaultStyle = "font-family: 'Source Serif 4', Georgia, serif;";
    JXG.Options.label.cssDefaultStyle = "font-family: 'Source Serif 4', Georgia, serif; font-style: italic;";
    const figs = document.querySelectorAll(".geo-fig[data-fig]");
    const io = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); build(e.target); } });
    }, { rootMargin: "300px" }) : null;
    figs.forEach((el) => { if (io) io.observe(el); else build(el); });
  }
  window.ICFigs = { FIG, start, svd2 };

  // =================================================================================
  //                                   THE FIGURES
  // =================================================================================
  const IMG = "images/";

  // 1. An image is a matrix: click on the logo to read a 6 x 6 block of pixels.
  FIG["pixels"] = (g) => {
    const S = 6;
    const wrap = document.createElement("div");
    wrap.className = "ic-pixels";
    const cv = document.createElement("canvas");
    cv.className = "ic-logo";
    const zoom = document.createElement("canvas");
    zoom.className = "ic-zoom";
    zoom.width = zoom.height = 6 * 32;
    const mats = document.createElement("div");
    mats.className = "ic-mats";
    wrap.append(cv, zoom, mats);
    g.grid.appendChild(wrap);
    let data = null, W = 0, H = 0, i0 = 534, j0 = 390;
    const img = new Image();
    img.onload = () => {
      W = img.naturalWidth; H = img.naturalHeight;
      cv.width = W; cv.height = H;
      const cx = cv.getContext("2d");
      cx.fillStyle = "#ffffff"; cx.fillRect(0, 0, W, H);
      cx.drawImage(img, 0, 0);
      data = cx.getImageData(0, 0, W, H).data;
      draw();
    };
    img.src = IMG + "us-original.png";
    function px(i, j) { const k = 4 * (i * W + j); return [data[k], data[k + 1], data[k + 2]]; }
    function draw() {
      const cx = cv.getContext("2d");
      cx.fillStyle = "#ffffff"; cx.fillRect(0, 0, W, H);
      cx.drawImage(img, 0, 0);
      cx.strokeStyle = "#ca8a04"; cx.lineWidth = 5;
      cx.beginPath(); cx.arc(j0 + S / 2, i0 + S / 2, 16, 0, 2 * Math.PI); cx.stroke();
      const zx = zoom.getContext("2d");
      const rows = [[], [], []];
      for (let i = 0; i < S; i++) {
        const r = [[], [], []];
        for (let j = 0; j < S; j++) {
          const p = px(i0 + i, j0 + j);
          zx.fillStyle = `rgb(${p[0]},${p[1]},${p[2]})`;
          zx.fillRect(j * 32, i * 32, 32, 32);
          for (let c = 0; c < 3; c++) r[c].push(p[c]);
        }
        for (let c = 0; c < 3; c++) rows[c].push(r[c]);
      }
      const names = ["red", "green", "blue"], cls = ["r", "g", "bl"];
      mats.innerHTML = rows.map((m, c) => `<table class="ic-mat ${cls[c]}"><caption>${names[c]}</caption>` +
        m.map((r) => "<tr>" + r.map((v) => `<td>${v}</td>`).join("") + "</tr>").join("") + "</table>").join("");
      g.refresh();
    }
    cv.addEventListener("click", (e) => {
      if (!data) return;
      const rc = cv.getBoundingClientRect();
      const j = Math.floor((e.clientX - rc.left) / rc.width * W), i = Math.floor((e.clientY - rc.top) / rc.height * H);
      i0 = Math.max(0, Math.min(H - S, i - 2)); j0 = Math.max(0, Math.min(W - S, j - 2));
      draw();
    });
    g.readout(() => data ? `Rows ${i0 + 1} to ${i0 + S}, columns ${j0 + 1} to ${j0 + S} of the ${H} × ${W} matrices ` +
      `(${H} rows, ${W} columns: <i>m</i> = ${H}, <i>n</i> = ${W}).` : "");
    return "Click on the logo to choose another block of 6 × 6 pixels.";
  };

  // 2. Coordinates in an orthonormal basis of the plane.
  FIG["coords"] = (g) => {
    const b = g.board([-4.2, 3.6, 4.2, -3.6], { maxH: 400 });
    const O = g.fixed(b, 0, 0, "", { visible: false });
    const circ = b.create("circle", [O, 1], { strokeColor: C.aux, strokeWidth: 1, dash: 2, highlight: false, fixed: true });
    const E = g.glider(b, Math.cos(25 * D2R), Math.sin(25 * D2R), circ, "", { size: 3.5 });
    const u1 = () => { const L = norm2(xy(E)); return [E.X() / L, E.Y() / L]; };
    const u2 = () => [-u1()[1], u1()[0]];
    const X = g.free(b, 2.4, 1.9, "x", { label: { offset: [8, 8], fontSize: 17, color: C.x }, color: C.x });
    const c1 = () => dot2(xy(X), u1()), c2 = () => dot2(xy(X), u2());
    b.create("line", [O, () => u1()], { strokeColor: C.a, strokeWidth: 1, dash: 1, highlight: false, fixed: true, strokeOpacity: 0.5 });
    b.create("line", [O, () => u2()], { strokeColor: C.b, strokeWidth: 1, dash: 1, highlight: false, fixed: true, strokeOpacity: 0.5 });
    const P1 = g.at(b, () => [c1() * u1()[0], c1() * u1()[1]]);
    const P2 = g.at(b, () => [c2() * u2()[0], c2() * u2()[1]]);
    g.seg(b, X, P1, { dash: 2, strokeColor: C.aux, strokeWidth: 1.4 });
    g.seg(b, X, P2, { dash: 2, strokeColor: C.aux, strokeWidth: 1.4 });
    g.vec(b, O, P1, C.a, { strokeWidth: 2, strokeOpacity: 0.55 });
    g.vec(b, O, P2, C.b, { strokeWidth: 2, strokeOpacity: 0.55 });
    g.vec(b, O, X, C.x);
    const U1 = g.at(b, u1), U2 = g.at(b, u2);
    g.vec(b, O, U1, C.a, { strokeWidth: 3.2 });
    g.vec(b, O, U2, C.b, { strokeWidth: 3.2 });
    g.tipText(b, O, U1, "u₁", { color: C.a, side: -1, along: 0.3, off: 0.3 });
    g.tipText(b, O, U2, "u₂", { color: C.b, side: 1, along: 0.3, off: 0.3 });
    g.readout(() => {
      const a = c1(), d = c2();
      return `<span class="a">c₁ = ⟨x, u₁⟩ = ${fmt(a)}</span>, &nbsp; <span class="b">c₂ = ⟨x, u₂⟩ = ${fmt(d)}</span>` +
        ` &nbsp; and &nbsp; c₁u₁ + c₂u₂ = (${fmt(a * u1()[0] + d * u2()[0])}, ${fmt(a * u1()[1] + d * u2()[1])}) = x` +
        `<br>‖x‖² = ${fmt(X.X() ** 2 + X.Y() ** 2)} = c₁² + c₂²`;
    });
    return "Drag x, and turn the basis with the blue point on the circle.";
  };

  // 3. Projection on a line H: the closest point, and Pythagoras for any other point y of H.
  FIG["projection"] = (g) => {
    const b = g.board([-4.2, 3.6, 4.2, -3.6], { maxH: 400 });
    const O = g.fixed(b, 0, 0, "", { visible: false });
    const circ = b.create("circle", [O, 1], { strokeColor: C.aux, strokeWidth: 1, dash: 2, highlight: false, fixed: true });
    const E = g.glider(b, Math.cos(18 * D2R), Math.sin(18 * D2R), circ, "", { size: 3.5 });
    const u = () => { const L = norm2(xy(E)); return [E.X() / L, E.Y() / L]; };
    const H = b.create("line", [O, () => u()], { strokeColor: C.line, strokeWidth: 1.8, highlight: false, fixed: true });
    g.text(b, () => 3.7 * u()[0] - 0.3 * u()[1], () => 3.7 * u()[1] + 0.3 * u()[0], "H", { fontSize: 17, color: C.line });
    const X = g.free(b, 1.2, 2.5, "x", { color: C.x, label: { offset: [8, 8], fontSize: 17, color: C.x } });
    const xh = () => { const t = dot2(xy(X), u()); return [t * u()[0], t * u()[1]]; };
    const XH = g.dep(b, () => xh()[0], () => xh()[1], "x̂", { color: C.proj, label: { offset: [6, -16], fontSize: 17, color: C.proj } });
    const Y = g.glider(b, -2.0 * Math.cos(18 * D2R), -2.0 * Math.sin(18 * D2R), H, "y", { label: { offset: [-4, -18], fontSize: 17 } });
    g.seg(b, X, XH, { strokeColor: C.proj, strokeWidth: 2, dash: 2 });
    g.seg(b, X, Y, { strokeColor: C.aux, strokeWidth: 1.6 });
    g.rightMark(b, () => xy(X), () => xh(), () => [xh()[0] + u()[0], xh()[1] + u()[1]]);
    const U = g.at(b, u);
    g.vec(b, O, U, C.a, { strokeWidth: 3 });
    g.tipText(b, O, U, "u", { color: C.a, side: -1, along: 0.3, off: 0.3 });
    g.readout(() => {
      const d1 = Math.hypot(X.X() - xh()[0], X.Y() - xh()[1]), d2 = Math.hypot(X.X() - Y.X(), X.Y() - Y.Y());
      const d3 = Math.hypot(xh()[0] - Y.X(), xh()[1] - Y.Y());
      return `x̂ = ⟨x, u⟩u. &nbsp; <span class="ok">‖x − x̂‖ = ${fmt(d1)}</span> &nbsp; ≤ &nbsp; ‖x − y‖ = ${fmt(d2)}` +
        `<br>‖x − y‖² = ${fmt(d2 * d2)} = ‖x − x̂‖² + ‖x̂ − y‖² = ${fmt(d1 * d1)} + ${fmt(d3 * d3)}`;
    });
    return "Drag x and y (y moves on H), and turn H with the blue point on the circle.";
  };

  // 4. The SVD of a 2 x 2 matrix: the unit circle and its image, an ellipse.
  FIG["svd2"] = (g, mode) => {
    const ex = mode === "solution";
    let A = ex ? [3, 0, 4, 5] : [1.4, 0.6, 0.4, 1.2];
    const R = ex ? 8.2 : 2.8;
    const bL = g.board([-1.7, 1.7, 1.7, -1.7], { maxH: 300, title: "the unit circle and <i>v</i>₁, <i>v</i>₂" });
    const bR = g.board([-R, R, R, -R], { maxH: 300, title: "its image: the ellipse, with <i>σ</i>₁<i>u</i>₁ and <i>σ</i>₂<i>u</i>₂" });
    const S = () => svd2(...A);
    const OL = g.fixed(bL, 0, 0, "", { visible: false }), OR = g.fixed(bR, 0, 0, "", { visible: false });
    const cL = bL.create("circle", [OL, 1], { strokeColor: C.line, strokeWidth: 1.6, fillColor: C.area, fillOpacity: 0.18, highlight: false, fixed: true });
    g.curve(bR, () => {
      const X = [], Y = [];
      for (let k = 0; k <= 160; k++) {
        const t = 2 * Math.PI * k / 160, c = Math.cos(t), s = Math.sin(t);
        X.push(A[0] * c + A[1] * s); Y.push(A[2] * c + A[3] * s);
      }
      return [X, Y];
    }, { strokeColor: C.line, strokeWidth: 1.6, fillColor: C.area, fillOpacity: 0.18 });
    const V1 = g.at(bL, () => S().v1), V2 = g.at(bL, () => S().v2);
    const W1 = g.at(bR, () => [S().s1 * S().u1[0], S().s1 * S().u1[1]]), W2 = g.at(bR, () => [S().s2 * S().u2[0], S().s2 * S().u2[1]]);
    const els = [];
    els.push(g.vec(bL, OL, V1, C.a), g.vec(bL, OL, V2, C.b));
    els.push(g.tipText(bL, OL, V1, "v₁", { color: C.a, side: -1, off: 0, along: 0.26 }), g.tipText(bL, OL, V2, "v₂", { color: C.b, off: 0, along: 0.26 }));
    const a1 = g.vec(bR, OR, W1, C.a), a2 = g.vec(bR, OR, W2, C.b);
    const t1 = g.tipText(bR, OR, W1, "σ₁u₁", { color: C.a, off: 0, along: 0.13 * R }),
      t2 = g.tipText(bR, OR, W2, "σ₂u₂", { color: C.b, off: 0, along: 0.13 * R });
    if (!ex) {
      const P = g.glider(bL, Math.cos(3.7), Math.sin(3.7), cL, "p", { label: { offset: [-14, -14], fontSize: 16 } });
      const AP = g.dep(bR, () => A[0] * P.X() + A[1] * P.Y(), () => A[2] * P.X() + A[3] * P.Y(), "Ap",
        { color: C.x, label: { offset: [6, 8], fontSize: 16, color: C.x } });
      const names = ["a", "b", "c", "d"];
      names.forEach((nm, i) => g.slider(nm, -2, 2, 0.1, A[i], (v) => fmt(v, 1), (v) => { A[i] = v; }));
      g.readout(() => {
        const s = S();
        return `A = [[${fmt(A[0], 1)}, ${fmt(A[1], 1)}], [${fmt(A[2], 1)}, ${fmt(A[3], 1)}]]: &nbsp; ` +
          `<span class="a">σ₁ = ${fmt(s.s1, 3)}</span>, <span class="b">σ₂ = ${fmt(s.s2, 3)}</span>, &nbsp; ` +
          `σ₁σ₂ = ${fmt(s.s1 * s.s2, 3)} = |det A|`;
      });
      return "Move the sliders (A = [[a, b], [c, d]]) and drag p on the circle.";
    }
    // the worked exercise: A = [[3, 0], [4, 5]]
    const steps = [
      ["Find the SVD of A = [[3, 0], [4, 5]].", []],
      ["AᵗA = [[25, 20], [20, 25]]; its characteristic polynomial is λ² − 50λ + 225 = (λ − 45)(λ − 5).", []],
      ["λ₁ = 45 with v₁ = (1, 1)/√2, and λ₂ = 5 with v₂ = (−1, 1)/√2 (orthonormal).", [els[0], els[1], els[2], els[3]]],
      ["σ₁ = √45 = 3√5 and σ₂ = √5; u₁ = Av₁/σ₁ = (1, 3)/√10, u₂ = Av₂/σ₂ = (−3, 1)/√10.", [a1, a2, t1, t2]],
      ["<b>A = UΣVᵗ</b> with U = [u₁ u₂], Σ = diag(3√5, √5), V = [v₁ v₂]: A takes the circle onto the ellipse with semi-axes σ₁u₁ and σ₂u₂.", []],
    ];
    g.stepper(steps);
  };

  // 5. The image as a sum of rank-one images (the logo of the Universidad de Sevilla).
  FIG["layers"] = (g) => {
    const wrap = document.createElement("div");
    wrap.className = "ic-two";
    const L = document.createElement("figure"), Rr = document.createElement("figure");
    L.innerHTML = `<img alt="the term number i"><figcaption></figcaption>`;
    Rr.innerHTML = `<img alt="the sum of the first i terms"><figcaption></figcaption>`;
    wrap.append(L, Rr);
    g.grid.appendChild(wrap);
    let i = 1;
    const set = () => {
      L.querySelector("img").src = i ? `${IMG}us-layer${i}.webp` : `${IMG}us-sum0.webp`;
      L.querySelector("figcaption").innerHTML = i ? `the term <i>σ</i><sub>${i}</sub><i>u</i><sub>${i}</sub><i>v</i><sub>${i}</sub><sup>t</sup> of each colour (grey = 0)` : "the row means";
      Rr.querySelector("img").src = `${IMG}us-sum${i}.webp`;
      Rr.querySelector("figcaption").innerHTML = i ? `the row means + the first ${i} term${i > 1 ? "s" : ""}` : "the row means alone";
    };
    g.slider("i", 0, 8, 1, 1, (v) => String(v), (v) => { i = v; set(); });
    set();
    g.readout(() => "Each term is a column times a row, for each of the three colours; the sum of all of them gives back the logo.");
  };

  // 6–7. Six points, their covariance matrix, and the best line through their mean.
  FIG["cloud"] = (g, mode) => {
    const ex = mode === "solution";
    const b = g.board([-5.4, 3.6, 5.4, -3.6], { maxH: 380 });
    const P0 = [[1, 2], [2, -1], [4, 2], [-1, -2], [-2, 1], [-4, -2]];
    const pts = P0.map((p, i) => ex ? g.fixed(b, p[0], p[1], `x${"₁₂₃₄₅₆"[i]}`, { color: C.x, size: 3, label: { offset: [6, 8], fontSize: 15, color: C.x } })
      : g.free(b, p[0], p[1], `x${"₁₂₃₄₅₆"[i]}`, { color: C.x, size: 3.5, label: { offset: [6, 8], fontSize: 15, color: C.x } }));
    let th = ex ? 105 * D2R : 70 * D2R;
    const n = pts.length;
    const mean = () => { let sx = 0, sy = 0; pts.forEach((p) => { sx += p.X(); sy += p.Y(); }); return [sx / n, sy / n]; };
    const cov = () => {
      const [mx, my] = mean(); let a = 0, c = 0, d = 0;
      pts.forEach((p) => { const x = p.X() - mx, y = p.Y() - my; a += x * x; c += x * y; d += y * y; });
      return [a / (n - 1), c / (n - 1), d / (n - 1)];
    };
    const u = () => [Math.cos(th), Math.sin(th)];
    const M = g.dep(b, () => mean()[0], () => mean()[1], "", { size: 2, color: C.ink, face: "x" });
    const line = b.create("line", [() => mean(), () => [mean()[0] + u()[0], mean()[1] + u()[1]]],
      { strokeColor: C.a, strokeWidth: 2.4, highlight: false, fixed: true });
    const feet = pts.map((p) => g.dep(b, () => { const [mx, my] = mean(), t = (p.X() - mx) * u()[0] + (p.Y() - my) * u()[1]; return mx + t * u()[0]; },
      () => { const [mx, my] = mean(), t = (p.X() - mx) * u()[0] + (p.Y() - my) * u()[1]; return my + t * u()[1]; }, "", { color: C.proj, size: 2 }));
    pts.forEach((p, i) => g.seg(b, p, feet[i], { strokeColor: C.aux, dash: 2, strokeWidth: 1.4 }));
    const eig = () => {      // eigenvalues and the first eigenvector of the 2 x 2 covariance matrix
      const [a, c, d] = cov(), tr = a + d, det = a * d - c * c, disc = Math.sqrt(Math.max(0, tr * tr / 4 - det));
      const g1 = tr / 2 + disc, g2 = tr / 2 - disc;
      let v = Math.abs(c) > 1e-12 ? [c, g1 - a] : (a >= d ? [1, 0] : [0, 1]);
      const L = norm2(v); v = [v[0] / L, v[1] / L];
      return { g1, g2, v };
    };
    const S2 = () => { const [a, c, d] = cov(), [x, y] = u(); return a * x * x + 2 * c * x * y + d * y * y; };
    const tot = () => { const [a, , d] = cov(); return a + d; };
    if (!ex) {
      const sl = g.slider("direction of u", 0, 180, 1, Math.round(th / D2R), (v) => v + "°", (v) => { th = v * D2R; });
      g.button("best u", () => { const v = eig().v; let a = Math.atan2(v[1], v[0]) / D2R; if (a < 0) a += 180; if (a >= 180) a -= 180; th = a * D2R; sl.value = Math.round(a); });
      g.readout(() => {
        const [a, c, d] = cov(), e = eig();
        return `C = [[${fmt(a)}, ${fmt(c)}], [${fmt(c)}, ${fmt(d)}]]: &nbsp; γ₁ = ${fmt(e.g1)}, γ₂ = ${fmt(e.g2)}` +
          `<br><span class="a">S²ᵤ = uᵗCu = ${fmt(S2())}</span> &nbsp; + &nbsp; error ${fmt(tot() - S2())} &nbsp; = &nbsp; ${fmt(tot())} = γ₁ + γ₂` +
          (Math.abs(S2() - e.g1) < 0.005 ? " &nbsp; <span class='ok'>(the best line: S²ᵤ = γ₁)</span>" : "");
      });
      return "Drag the points, turn the line with the slider, or press “best u”. The line passes through the mean ×; the data are the points minus their mean.";
    }
    // the worked exercise: the six points of the note
    const lineBest = b.create("line", [[0, 0], [2, 1]], { strokeColor: C.ok, strokeWidth: 2.4, dash: 2, highlight: false, fixed: true, visible: false });
    const steps = [
      ["The six points of the note: C = (1/5)[[42, 16], [16, 18]]. Find the best line and its error.", []],
      ["For u = (cos θ, sin θ): S²ᵤ = uᵗCu = (42cos²θ + 32 sin θ cos θ + 18 sin²θ)/5 = 6 + (12/5)cos 2θ + (16/5)sin 2θ.", []],
      ["With cos φ = 3/5 and sin φ = 4/5: S²ᵤ = 6 + 4 cos(2θ − φ), between 2 and 10.", []],
      ["The maximum 10 = γ₁ is at 2θ = φ, i.e. tan 2θ = 4/3, so tan θ = 1/2: u = (2, 1)/√5.", [lineBest]],
      ["The error is (1/5)Σ‖xⱼ − x̂ⱼ‖² = tr C − S²ᵤ = 12 − 10 = <b>2 = γ₂</b>.", []],
    ];
    g.stepper(steps, (k) => { if (k === 3) { th = Math.atan2(1, 2); g.updateAll(); } });
  };

  // 8. The two logos with the first k eigenvectors of each colour.
  FIG["logos"] = (g) => {
    const ks = [1, 2, 3, 5, 10, 20, 30, 50, 100, 200];
    const dims = { us: [582, 669], unesp: [538, 600] };
    const wrap = document.createElement("div");
    wrap.className = "ic-two";
    const figs = ["us", "unesp"].map((tag) => {
      const f = document.createElement("figure");
      f.innerHTML = `<img alt="the logo with k eigenvectors"><figcaption></figcaption>`;
      wrap.appendChild(f);
      return [tag, f];
    });
    g.grid.appendChild(wrap);
    let idx = 4;
    const set = () => {
      figs.forEach(([tag, f]) => {
        const [m, n] = dims[tag];
        const full = idx === ks.length;
        f.querySelector("img").src = full ? `${IMG}${tag}-original.webp` : `${IMG}${tag}-k${String(ks[idx]).padStart(3, "0")}.webp`;
        f.querySelector("figcaption").innerHTML = full ? `original, ${m} × ${n}` :
          `<i>k</i> = ${ks[idx]}: stored ${fmt(100 * (ks[idx] * (m + n) + m) / (m * n), 1)}% of <i>mn</i> per colour`;
      });
    };
    g.slider("k", 0, ks.length, 1, idx, (v) => (v === ks.length ? "original" : String(ks[v])), (v) => { idx = v; set(); });
    set();
    g.readout(() => "Stored per colour: <i>M</i> (<i>m</i> × <i>k</i>), the coordinates <i>M</i><sup>t</sup><i>x</i> of the <i>n</i> columns (<i>k</i> × <i>n</i>) and the <i>m</i> row means: <i>k</i>(<i>m</i> + <i>n</i>) + <i>m</i> numbers.");
  };

  // Exercise 7: the blotches of 8-bit wrap-around.
  FIG["wrap"] = (g) => {
    const wrap = document.createElement("div");
    wrap.className = "ic-two";
    const figs = ["us", "unesp"].map((tag) => {
      const f = document.createElement("figure");
      f.innerHTML = `<img alt="k = 30"><figcaption></figcaption>`;
      wrap.appendChild(f);
      return [tag, f];
    });
    g.grid.appendChild(wrap);
    let wrapOn = true;
    const set = () => figs.forEach(([tag, f]) => {
      f.querySelector("img").src = `${IMG}${tag}-k030${wrapOn ? "-wrap" : ""}.webp`;
      f.querySelector("figcaption").innerHTML = wrapOn ? "<i>k</i> = 30, values taken mod 256" : "<i>k</i> = 30, values cut to [0, 255]";
    });
    g.button("cut to [0, 255]", (on) => { wrapOn = !on; set(); }, true);
    set();
  };

  // Exercise: coordinates in the basis u1 = (1, 1)/√2, u2 = (−1, 1)/√2.
  FIG["ex-coords"] = (g) => {
    const b = g.board([-1.6, 3.4, 4.2, -2.2], { maxH: 340 });
    const O = g.fixed(b, 0, 0, "", { visible: false });
    const s = Math.SQRT1_2;
    const U1 = g.at(b, () => [s, s]), U2 = g.at(b, () => [-s, s]);
    const X = g.fixed(b, 3, 1, "x", { color: C.x, size: 3, label: { offset: [8, 6], fontSize: 17, color: C.x } });
    g.vec(b, O, X, C.x);
    const e1 = [g.vec(b, O, U1, C.a, { strokeWidth: 3.2 }), g.vec(b, O, U2, C.b, { strokeWidth: 3.2 }),
      g.tipText(b, O, U1, "u₁", { color: C.a, side: -1, off: 0.25 }), g.tipText(b, O, U2, "u₂", { color: C.b, off: 0.25 })];
    const P1 = g.at(b, () => [2, 2]), P2 = g.at(b, () => [1, -1]);
    const e2 = [g.vec(b, O, P1, C.a, { strokeOpacity: 0.6 }), g.text(b, 1.65, 2.25, "2√2 u₁", { color: C.a })];
    const e3 = [g.vec(b, O, P2, C.b, { strokeOpacity: 0.6 }), g.text(b, 1.05, -1.35, "−√2 u₂", { color: C.b })];
    const e4 = [g.seg(b, P1, X, { dash: 2, strokeColor: C.aux }), g.seg(b, P2, X, { dash: 2, strokeColor: C.aux })];
    g.stepper([
      ["u₁ = (1, 1)/√2 and u₂ = (−1, 1)/√2 are orthonormal. Find the coordinates of x = (3, 1).", e1],
      ["c₁ = ⟨x, u₁⟩ = (3 + 1)/√2 = 2√2.", e2],
      ["c₂ = ⟨x, u₂⟩ = (−3 + 1)/√2 = −√2.", e3],
      ["<b>c = (2√2, −√2)</b>, and Uc = 2√2u₁ − √2u₂ = (2, 2) + (1, −1) = (3, 1) = x.", e4],
    ]);
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
