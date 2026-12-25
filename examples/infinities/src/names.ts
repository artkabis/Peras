import type { Vec3 } from "./space.ts";

// Names in the scene, beside what they name: the planets, a town, a part of
// the machine. Each stays with its place as the eye moves, and none is there
// but where it helps.

export interface Name {
  text: string;
  /** Before the eye. */
  at: Vec3;
  seen: number;
}
export interface Names {
  show(list: Name[], aside: [number, number], width: number, height: number, seen: number): void;
}

export function names(box: HTMLElement): Names {
  const spans: HTMLSpanElement[] = [];
  const said: string[] = [];
  /** How wide each is, read once: when its text is written. */
  const long: number[] = [];
  return {
    show(list, aside, width, height, seen) {
      const f = 1.5;
      const [fx, fy] = width < height ? [f, (f * width) / height] : [(f * height) / width, f];
      let used = 0;
      const taken: [number, number, number][] = [];
      for (const n of list) {
        const light = n.seen * seen;
        if (light < 0.02 || n.at[2] < 0.05) continue;
        const x = ((n.at[0] / n.at[2]) * fx + aside[0]) * 0.5 + 0.5;
        const y = 0.5 - ((n.at[1] / n.at[2]) * fy + aside[1]) * 0.5;
        if (x < 0.02 || x > 0.94 || y < 0.12 || y > 0.72) continue;
        let span = spans[used];
        if (span === undefined) {
          span = document.createElement("span");
          box.append(span);
          spans.push(span);
        }
        if (said[used] !== n.text) {
          span.textContent = n.text;
          // A letter is written on what it names, not beside it.
          span.className = n.text.length === 1 ? "letter" : "";
          said[used] = n.text;
          long[used] = span.offsetWidth;
        }
        // Whole at the edge of the screen, and never two on one another: the
        // first is kept.
        const w = long[used] ?? 0;
        const px = Math.max(2, Math.min(x * innerWidth, innerWidth - w - 22));
        const py = y * innerHeight;
        if (taken.some(([a, b, c]) => px < a + c + 12 && a < px + w + 12 && Math.abs(b - py) < 20))
          continue;
        taken.push([px, py, w]);
        span.style.opacity = light.toFixed(2);
        span.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
        used++;
      }
      for (const span of spans.slice(used))
        if (span.style.opacity !== "0") span.style.opacity = "0";
    },
  };
}
