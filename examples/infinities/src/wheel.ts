import type { Stop } from "./journey.apeiron";

// The ring: the whole journey in one circle that has no end. The thumb turns
// it, what is under the mark is what is seen. It is held far below the screen
// so that a phone shows an arc its thumb can reach; the small circle beside it
// shows the whole, and the thread that ties a small thing to its time.

const TURN = 2 * Math.PI;

export interface Wheel {
  draw(at: number, light: string, tie: number | null, held: number): void;
  /** Whether a finger holds it. */
  readonly held: boolean;
  /** What a push still owes, in turns a second. */
  step(dt: number): number;
  stop(): void;
}

export function wheel(
  canvas: HTMLCanvasElement,
  stops: Stop[],
  colours: string[],
  moved: (by: number) => void,
  chosen: (at: number) => void,
): Wheel {
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("2d");
  const g = context;
  let [w, h, scale] = [0, 0, 1];
  let at = 0;
  const radius = (): number => Math.max(540, Math.min(760, w * 0.62));
  const top = 34;

  let finger: number | null = null;
  let [x0, travelled, speed, when] = [0, 0, 0, 0];
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    finger = e.pointerId;
    [x0, travelled, speed, when] = [e.clientX, 0, 0, e.timeStamp];
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerId !== finger) return;
    const dx = e.clientX - x0;
    x0 = e.clientX;
    travelled += Math.abs(dx);
    const by = -dx / radius() / TURN;
    const dt = Math.max(1, e.timeStamp - when) / 1000;
    when = e.timeStamp;
    speed = speed * 0.6 + (by / dt) * 0.4;
    moved(by);
  });
  const up = (e: PointerEvent): void => {
    if (e.pointerId !== finger) return;
    finger = null;
    if (e.timeStamp - when > 90) speed = 0;
    if (travelled < 6) {
      speed = 0;
      const box = canvas.getBoundingClientRect();
      const r = radius();
      const angle = Math.atan2(e.clientX - box.left - w / 2, top + r - (e.clientY - box.top));
      chosen((((at + angle / TURN) % 1) + 1) % 1);
    }
  };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);

  function sized(): void {
    const box = canvas.getBoundingClientRect();
    const s = Math.min(3, devicePixelRatio);
    if (box.width === w && box.height === h && s === scale) return;
    [w, h, scale] = [box.width, box.height, s];
    canvas.width = Math.round(w * s);
    canvas.height = Math.round(h * s);
  }

  return {
    get held() {
      return finger !== null;
    },
    stop() {
      speed = 0;
    },
    step(dt) {
      if (finger !== null) return 0;
      const by = speed * dt;
      speed *= Math.exp(-dt * 3.2);
      if (Math.abs(speed) < 0.0008) speed = 0;
      return by;
    },
    draw(now, light, tie, held) {
      at = now;
      sized();
      const r = radius();
      const [cx, cy] = [w / 2, top + r];
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.clearRect(0, 0, w, h);
      const seen = Math.asin(Math.min(1, w / 2 / r)) + 0.12;
      // The scales of the ring, one line each: closer where things are small.
      g.lineCap = "round";
      const near = (u: number): number => {
        const d = (((u - now) % 1) + 1.5) % 1;
        return (d - 0.5) * TURN;
      };
      for (let i = 0; i < 240; i++) {
        const u = i / 240;
        const d = near(u);
        if (Math.abs(d) > seen) continue;
        const stop = stops.findIndex((s) => (u >= 0.95 ? u - 1 : u) < s.to);
        const strong = i % 12 === 0 ? 15 : 8;
        const fade = Math.max(0, 1 - Math.abs(d) / seen) ** 0.7;
        g.globalAlpha = 0.25 + 0.75 * fade;
        g.strokeStyle = colours[stop] ?? "#fff";
        g.lineWidth = 1.5;
        const t = d - Math.PI / 2;
        g.beginPath();
        g.moveTo(cx + Math.cos(t) * r, cy + Math.sin(t) * r);
        g.lineTo(cx + Math.cos(t) * (r - strong), cy + Math.sin(t) * (r - strong));
        g.stroke();
      }
      g.textAlign = "center";
      g.textBaseline = "middle";
      // Where the whole ring is drawn small, if there is room.
      const small = 30;
      const [mx, my] = [w - small - 20, h - small - 14];
      // The name under the mark first: another gives way where it would touch.
      const taken: [number, number][] = [];
      const here = stops.findIndex((s) => (now >= 0.95 ? now - 1 : now) < s.to);
      const order = stops
        .map((s, i) => ({ s, i, off: Math.abs(near((s.from + s.to) / 2)) }))
        .sort((a, b) => Number(b.i === here) - Number(a.i === here) || a.off - b.off);
      for (const { s, i } of order) {
        const middle = near((s.from + s.to) / 2);
        const [a, b] = [near(s.from), near(s.to)];
        if (Math.max(Math.abs(a), Math.abs(b)) > seen + 0.5) continue;
        const inside =
          (now >= 0.95 ? now - 1 : now) >= s.from && (now >= 0.95 ? now - 1 : now) < s.to;
        g.globalAlpha = inside ? 1 : 0.55;
        g.strokeStyle = colours[i] ?? "#fff";
        g.lineWidth = inside ? 5 : 3;
        g.beginPath();
        g.arc(cx, cy, r + 7, a - Math.PI / 2 + 0.006, b - Math.PI / 2 - 0.006);
        g.stroke();
        if (Math.abs(middle) > seen) continue;
        const [x, y] = [cx + Math.sin(middle) * (r - 34), cy - Math.cos(middle) * (r - 34)];
        g.save();
        g.translate(x, y);
        g.rotate(middle);
        g.fillStyle = inside ? "#fff" : "#d6d0c6";
        g.font = `${inside ? "600 16px" : "400 15px"} Commissioner, system-ui, sans-serif`;
        const long = g.measureText(s.short).width / 2;
        const half = long / (r - 34) + 0.012;
        // Whole or not there: it goes before the edge, and before the small ring.
        const [ex, ey] = [Math.cos(middle) * long, Math.sin(middle) * long];
        let free = Math.min(x, w - x) - Math.abs(ex);
        if (w > 330) {
          const along = ((mx - x) * ex + (my - y) * ey) / (long * long);
          const t = Math.max(-1, Math.min(1, along));
          free = Math.min(free, Math.hypot(x + ex * t - mx, y + ey * t - my) - small - 20);
        }
        g.globalAlpha *= Math.max(0, Math.min(1, free / 18));
        if (taken.every(([a, b]) => middle + half < a || middle - half > b)) {
          taken.push([middle - half, middle + half]);
          g.fillText(s.short, 0, 0);
        }
        g.restore();
      }
      // The mark, which does not move: a drop of the moment's light.
      g.globalAlpha = 1;
      g.fillStyle = light;
      g.shadowColor = light;
      g.shadowBlur = 14 + 10 * held;
      g.beginPath();
      g.moveTo(cx, top + 4);
      g.lineTo(cx - 8, top - 14);
      g.arc(cx, top - 16, 8.2, Math.PI * 0.92, Math.PI * 0.08);
      g.closePath();
      g.fill();
      g.shadowBlur = 0;

      // The whole ring, small: the smallest and the first meet at its foot.
      if (w > 330) {
        g.fillStyle = "rgb(0 0 0 / 0.55)";
        g.beginPath();
        g.arc(mx, my, small + 9, 0, TURN);
        g.fill();
        g.lineCap = "butt";
        for (const [i, s] of stops.entries()) {
          g.strokeStyle = colours[i] ?? "#fff";
          g.lineWidth = 5;
          g.beginPath();
          g.arc(
            mx,
            my,
            small,
            s.from * TURN + Math.PI / 2 + 0.03,
            s.to * TURN + Math.PI / 2 - 0.03,
          );
          g.stroke();
        }
        const spot = (u: number): [number, number] => {
          const t = u * TURN + Math.PI / 2;
          return [mx + Math.cos(t) * small, my + Math.sin(t) * small];
        };
        const [px, py] = spot(now);
        if (tie !== null) {
          const [qx, qy] = spot(tie);
          g.strokeStyle = light;
          g.lineWidth = 1.5;
          g.beginPath();
          g.moveTo(px, py);
          g.quadraticCurveTo(mx, my, qx, qy);
          g.stroke();
        }
        g.fillStyle = "#fff";
        g.beginPath();
        g.arc(px, py, 5, 0, TURN);
        g.fill();
      }
    },
  };
}
