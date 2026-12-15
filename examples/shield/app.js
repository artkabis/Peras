// The Shield of Achilles, the page: a viewport over the shield, its tiles
// computed by Peras into a fixed budget of slots (or by TypeScript into a Map
// with no limit), those ahead of the viewer fetched before they are seen,
// those behind given back. Idea I050 of the Peras repository.
import { tile as tilePeras, __perasHeap } from "./shield.js";
import { tile as tileTs } from "./shield-ts.js";

{
  const SIDE = 128;
  const BASE = 2.2 / 512; // world units a pixel at level 0
  const SLOTS = 96; // Peras's budget: 96 tiles of 128 × 128, 6 MiB
  const COLS = 12;
  const MAX_LEVEL = 16;
  const view = document.getElementById("view");
  const ctx = view.getContext("2d");
  const gauge = document.getElementById("gauge");
  const g = gauge.getContext("2d");
  const $ = (id) => document.getElementById(id);

  // Peras: one array in the module's memory, a slot a tile; an atlas canvas
  // shows them, one region a slot. Nothing grows past the budget.
  const pixels = __perasHeap.array("i32", SLOTS * SIDE * SIDE);
  const atlas = document.createElement("canvas");
  atlas.width = COLS * SIDE;
  atlas.height = Math.ceil(SLOTS / COLS) * SIDE;
  const actx = atlas.getContext("2d");
  /** @type {{key: string|null, L: number, tx: number, ty: number, used: number, flash: number, kind: string}[]} */
  const slots = Array.from({ length: SLOTS }, () => ({
    key: null,
    L: 0,
    tx: 0,
    ty: 0,
    used: 0,
    flash: 0,
    kind: "",
  }));
  const where = new Map(); // key -> slot index
  // TypeScript as usually written: a Map of tiles, never emptied.
  const kept = new Map(); // key -> the tile's pixels
  // Past this, the TypeScript stops computing rather than take the tab down.
  const STOP = 3000;
  const scratch = document.createElement("canvas");
  scratch.width = SIDE;
  scratch.height = SIDE;
  const sctx = scratch.getContext("2d");

  let mode = "peras";
  let cx = 0,
    cy = 0,
    scale = 1; // world units a CSS pixel
  let vx = 0,
    vy = 0,
    vz = 0; // smoothed velocity, and zoom's rate (log2 per second)
  let made = 0,
    ahead = 0,
    gone = 0,
    msSum = 0,
    msCount = 0;
  const frames = []; // whether each recent frame lacked a visible tile
  let flight = null;

  const fit = () => {
    const r = view.getBoundingClientRect();
    scale = 2.3 / Math.min(r.width, r.height);
    cx = 0;
    cy = 0;
  };
  const resize = () => {
    const r = view.getBoundingClientRect();
    const d = Math.min(window.devicePixelRatio || 1, 2);
    view.width = Math.round(r.width * d);
    view.height = Math.round(r.height * d);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(view);

  const key = (L, tx, ty) => `${L}/${tx}/${ty}`;
  const levelOf = (s) => Math.max(0, Math.min(MAX_LEVEL, Math.round(Math.log2(BASE / s))));
  const sizeOf = (L) => (SIDE * BASE) / 2 ** L;

  // The tiles of a window centred on (x, y) at a scale, nearest first.
  function tilesFor(x, y, s, L) {
    const r = view.getBoundingClientRect();
    const size = sizeOf(L);
    const hw = (r.width / 2) * s,
      hh = (r.height / 2) * s;
    const out = [];
    // A window of more tiles than a screen can hold is no window: none.
    const across = (2 * hw) / size + 2,
      down = (2 * hh) / size + 2;
    if (!(across * down < 400)) return out;
    for (let ty = Math.floor((y - hh) / size); ty <= Math.floor((y + hh) / size); ty++) {
      for (let tx = Math.floor((x - hw) / size); tx <= Math.floor((x + hw) / size); tx++) {
        const dx = (tx + 0.5) * size - x,
          dy = (ty + 0.5) * size - y;
        out.push({ L, tx, ty, d: dx * dx + dy * dy });
      }
    }
    return out.sort((a, b) => a.d - b.d);
  }

  const has = (k) => (mode === "peras" ? where.has(k) : kept.has(k));

  // Peras: a free slot, or the one furthest behind the viewer.
  function freeSlot(visible, px, py, L) {
    let best = -1,
      worst = -Infinity;
    for (let i = 0; i < SLOTS; i++) {
      const s = slots[i];
      if (s.key === null) return i;
      if (visible.has(s.key)) continue;
      const size = sizeOf(s.L);
      const dx = (s.tx + 0.5) * size - px,
        dy = (s.ty + 0.5) * size - py;
      const score = Math.hypot(dx, dy) / sizeOf(L) + Math.abs(s.L - L) * 6 - s.used * 1e-6;
      if (score > worst) {
        worst = score;
        best = i;
      }
    }
    if (best >= 0) {
      where.delete(slots[best].key);
      slots[best].key = null;
      gone++;
    }
    return best;
  }

  function compute(t, visible, px, py, L, isAhead) {
    const k = key(t.L, t.tx, t.ty);
    const size = sizeOf(t.L),
      step = size / SIDE;
    const start = performance.now();
    if (mode === "peras") {
      const i = freeSlot(visible, px, py, L);
      if (i < 0) return false;
      tilePeras(pixels, i, SIDE, t.tx * size, t.ty * size, step, t.L);
      const v = pixels.view();
      const bytes = new Uint8ClampedArray(
        v.buffer,
        v.byteOffset + i * SIDE * SIDE * 4,
        SIDE * SIDE * 4,
      );
      actx.putImageData(
        new ImageData(bytes, SIDE, SIDE),
        (i % COLS) * SIDE,
        Math.floor(i / COLS) * SIDE,
      );
      Object.assign(slots[i], {
        key: k,
        L: t.L,
        tx: t.tx,
        ty: t.ty,
        used: performance.now(),
        flash: 1,
        kind: isAhead ? "ahead" : "seen",
      });
      where.set(k, i);
    } else {
      if (kept.size >= STOP) return false;
      kept.set(k, tileTs(SIDE, t.tx * size, t.ty * size, step, t.L));
    }
    msSum += performance.now() - start;
    msCount++;
    made++;
    if (isAhead) ahead++;
    return true;
  }

  // Draws a tile, or the nearest ancestor held, stretched over its place.
  function drawTile(t, s, d, r) {
    for (let up = 0; up <= Math.min(t.L, 4); up++) {
      const L = t.L - up,
        f = 2 ** up;
      const tx = Math.floor(t.tx / f),
        ty = Math.floor(t.ty / f);
      const k = key(L, tx, ty);
      if (!has(k)) continue;
      const sub = SIDE / f,
        ox = (t.tx - tx * f) * sub,
        oy = (t.ty - ty * f) * sub;
      const size = sizeOf(t.L);
      // Snapped to whole pixels, each tile meeting the next with no gap.
      const at = (v, c, half) => Math.round(((v - c) / s + half) * d);
      const x = at(t.tx * size, cx, r.width / 2),
        x1 = at((t.tx + 1) * size, cx, r.width / 2);
      const y = at(t.ty * size, cy, r.height / 2),
        y1 = at((t.ty + 1) * size, cy, r.height / 2);
      if (mode === "peras") {
        const i = where.get(k);
        slots[i].used = performance.now();
        // Half a pixel in from each side: no colour of the next slot bleeds in.
        ctx.drawImage(
          atlas,
          (i % COLS) * SIDE + ox + 0.5,
          Math.floor(i / COLS) * SIDE + oy + 0.5,
          sub - 1,
          sub - 1,
          x,
          y,
          x1 - x,
          y1 - y,
        );
      } else {
        sctx.putImageData(
          new ImageData(new Uint8ClampedArray(kept.get(k).buffer), SIDE, SIDE),
          0,
          0,
        );
        ctx.drawImage(scratch, ox + 0.5, oy + 0.5, sub - 1, sub - 1, x, y, x1 - x, y1 - y);
      }
      return up === 0;
    }
    return false;
  }

  function drawGauge() {
    const W = gauge.width,
      c = W / 2,
      R = W * 0.42;
    g.clearRect(0, 0, W, W);
    if (mode === "peras") {
      for (let i = 0; i < SLOTS; i++) {
        const a = (i / SLOTS) * Math.PI * 2 - Math.PI / 2,
          s = slots[i];
        let col = "#2a2018";
        if (s.key !== null)
          col = s.flash > 0.05 ? (s.kind === "ahead" ? "#ffd56a" : "#5fd0dc") : "#b8863a";
        g.strokeStyle = col;
        g.lineWidth = W * 0.045;
        g.beginPath();
        g.arc(c, c, R, a + 0.012, a + (Math.PI * 2) / SLOTS - 0.012);
        g.stroke();
        s.flash *= 0.94;
      }
      const held = where.size;
      g.fillStyle = "#efe6d6";
      g.font = `600 ${W * 0.16}px Hanken Grotesk, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(`${held}/${SLOTS}`, c, c - W * 0.04);
      g.fillStyle = "#a89b86";
      g.font = `${W * 0.075}px Hanken Grotesk, sans-serif`;
      g.fillText("emplacements", c, c + W * 0.1);
      $("gaugeText").textContent = "Or : chargée devant. Bleu : vue. Bronze : tenue.";
    } else {
      const n = kept.size,
        full = Math.min(1, n / (SLOTS * 4));
      g.strokeStyle = "#2a2018";
      g.lineWidth = W * 0.045;
      g.beginPath();
      g.arc(c, c, R, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = "#e0603a";
      g.beginPath();
      g.arc(c, c, R, -Math.PI / 2, -Math.PI / 2 + full * Math.PI * 2);
      g.stroke();
      g.fillStyle = "#efe6d6";
      g.font = `600 ${W * 0.16}px Hanken Grotesk, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(String(n), c, c - W * 0.04);
      g.fillStyle = "#a89b86";
      g.font = `${W * 0.075}px Hanken Grotesk, sans-serif`;
      g.fillText("tuiles, sans limite", c, c + W * 0.1);
      $("gaugeText").textContent =
        n >= STOP
          ? `Arrêtée à ${STOP} tuiles (${Math.round((STOP * SIDE * SIDE * 4) / 1048576)} Mio) pour ne pas faire tomber l’onglet : rien n’est jamais rendu.`
          : `L’anneau est plein à ${SLOTS * 4} tuiles, et rien n’est rendu.`;
    }
  }

  function stats(L) {
    const held = mode === "peras" ? where.size : kept.size;
    const bytes = (mode === "peras" ? SLOTS : kept.size) * SIDE * SIDE * 4;
    $("sHeld").textContent = mode === "peras" ? `${held} / ${SLOTS}` : `${held}`;
    $("sMem").textContent = `${(bytes / 1048576).toFixed(1)} Mio`;
    $("sMade").textContent = String(made);
    $("sAhead").textContent = made ? `${ahead} (${Math.round((100 * ahead) / made)} %)` : "0";
    $("sGone").textContent = String(gone);
    $("sMs").textContent = msCount ? `${(msSum / msCount).toFixed(1)} ms` : "–";
    const miss = frames.filter(Boolean).length;
    $("sMiss").textContent = frames.length ? `${Math.round((100 * miss) / frames.length)} %` : "–";
    $("sLevel").textContent = String(L);
  }

  // The voyage: the same journey every time, out from the Earth to the
  // apeiron's edge, along the river Ocean, and back.
  const stops = [
    [0, 0, 1],
    [0.0, 0.0, 6],
    [0.25, -0.12, 3],
    [0.62, -0.38, 24],
    [0.72, -0.55, 160],
    [0.95, -0.22, 90],
    [0.88, 0.42, 120],
    [0.2, 0.7, 12],
    [0, 0, 1],
  ];
  const ease = (t) => t * t * (3 - 2 * t);

  let last = performance.now(),
    px0 = cx,
    py0 = cy,
    s0 = scale;
  function frame(now) {
    const dt = Math.max(1, now - last) / 1000;
    last = now;
    const r = view.getBoundingClientRect();
    const d = view.width / Math.max(1, r.width);
    if (flight) {
      // The frame's clock can read a time before the click: never below 0.
      const u = Math.max(0, now - flight.start) / 8000,
        i = Math.floor(u);
      if (i >= stops.length - 1) flight = null;
      else {
        const [ax, ay, az] = stops[i],
          [bx, by, bz] = stops[i + 1],
          t = ease(u - i);
        const fitS = 2.3 / Math.min(r.width, r.height);
        cx = ax + (bx - ax) * t;
        cy = ay + (by - ay) * t;
        scale = fitS / 2 ** (Math.log2(az) + (Math.log2(bz) - Math.log2(az)) * t);
        // Its first frame jumps to the start: from rest there.
        if (flight.fresh) {
          px0 = cx;
          py0 = cy;
          s0 = scale;
          flight.fresh = false;
        }
      }
    }
    // The viewer's motion, smoothed: where they will be in 0.7 s.
    const k = Math.min(1, dt * 6);
    vx += ((cx - px0) / dt - vx) * k;
    vy += ((cy - py0) / dt - vy) * k;
    vz += (Math.log2(s0 / scale) / dt - vz) * k;
    px0 = cx;
    py0 = cy;
    s0 = scale;
    const L = levelOf(scale);
    const visible = tilesFor(cx, cy, scale, L);
    const visibleKeys = new Set(visible.map((t) => key(t.L, t.tx, t.ty)));
    // Where the viewer will be, within a factor of 4 of the scale and the
    // scale's own bounds: a jump is not a motion.
    const fx = cx + vx * 0.7,
      fy = cy + vy * 0.7;
    const fs = Math.min(0.02, Math.max(scale / 4, Math.min(scale * 4, scale / 2 ** (vz * 0.7))));
    const fL = levelOf(fs);
    const later = tilesFor(fx, fy, fs, fL).filter((t) => !visibleKeys.has(key(t.L, t.tx, t.ty)));
    // Up to 14 ms of tiles a frame: what is seen first, then what is ahead.
    const startWork = performance.now();
    for (const t of visible) {
      if (performance.now() - startWork > 14) break;
      if (!has(key(t.L, t.tx, t.ty))) compute(t, visibleKeys, cx, cy, L, false);
    }
    const moving = Math.hypot(vx, vy) / scale > 30 || Math.abs(vz) > 0.2;
    if (moving) {
      for (const t of later) {
        if (performance.now() - startWork > 14) break;
        if (!has(key(t.L, t.tx, t.ty))) compute(t, visibleKeys, fx, fy, fL, true);
      }
    }
    ctx.fillStyle = "#0f0b08";
    ctx.fillRect(0, 0, view.width, view.height);
    let complete = true;
    for (const t of visible) complete = drawTile(t, scale, d, r) && complete;
    frames.push(!complete);
    if (frames.length > 120) frames.shift();
    drawGauge();
    stats(L);
    requestAnimationFrame(frame);
  }

  // Moving and zooming: a drag, a wheel, two fingers.
  const pointers = new Map();
  let pinch = 0;
  view.addEventListener("pointerdown", (e) => {
    view.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    view.classList.add("drag");
    flight = null;
  });
  view.addEventListener("pointermove", (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    if (pointers.size === 1) {
      cx -= (e.clientX - p.x) * scale;
      cy -= (e.clientY - p.y) * scale;
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) scale *= pinch / Math.max(1, dist);
      pinch = dist;
    }
    p.x = e.clientX;
    p.y = e.clientY;
  });
  const up = (e) => {
    pointers.delete(e.pointerId);
    pinch = 0;
    if (pointers.size === 0) view.classList.remove("drag");
  };
  view.addEventListener("pointerup", up);
  view.addEventListener("pointercancel", up);
  view.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      flight = null;
      const r = view.getBoundingClientRect();
      const mx = (e.clientX - r.left - r.width / 2) * scale + cx;
      const my = (e.clientY - r.top - r.height / 2) * scale + cy;
      const f = Math.exp(e.deltaY * 0.0015);
      const ns = Math.max(BASE / 2 ** (MAX_LEVEL + 0.4), Math.min(0.02, scale * f));
      cx = mx - (mx - cx) * (ns / scale);
      cy = my - (my - cy) * (ns / scale);
      scale = ns;
    },
    { passive: false },
  );
  view.addEventListener("dblclick", (e) => {
    const r = view.getBoundingClientRect();
    cx += (e.clientX - r.left - r.width / 2) * scale;
    cy += (e.clientY - r.top - r.height / 2) * scale;
    scale /= 2;
  });

  // The two engines start each from nothing, so that the same journey compares.
  // A jump of the view is not a motion: the velocity starts again from rest.
  const still = () => {
    vx = 0;
    vy = 0;
    vz = 0;
    px0 = cx;
    py0 = cy;
    s0 = scale;
  };
  function setMode(m) {
    mode = m;
    still();
    $("peras").setAttribute("aria-pressed", String(m === "peras"));
    $("ts").setAttribute("aria-pressed", String(m === "ts"));
    for (const s of slots) s.key = null;
    where.clear();
    kept.clear();
    made = 0;
    ahead = 0;
    gone = 0;
    msSum = 0;
    msCount = 0;
    frames.length = 0;
  }
  $("peras").addEventListener("click", () => setMode("peras"));
  $("ts").addEventListener("click", () => setMode("ts"));
  $("voyage").addEventListener("click", () => {
    flight = { start: performance.now(), fresh: true };
    still();
  });
  $("home").addEventListener("click", () => {
    flight = null;
    fit();
    still();
  });

  resize();
  fit();
  px0 = cx;
  py0 = cy;
  s0 = scale;
  requestAnimationFrame(frame);
}
