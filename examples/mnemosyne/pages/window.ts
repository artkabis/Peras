// Versions C, D and E of L3: a window on the memory. Only the messages in
// view and a margin of one screen above and below are in the page; the rest
// is a height, estimated until the message has been in the page once. Where
// the HTML comes from is the only difference between C, D and E: C parses on
// the main thread when a message enters; D and E ask a worker, which parses
// the whole conversation in the background, the newest first, and the page
// shows a message as soon as its HTML has come back.
import {
  climb,
  historyPlaced,
  lastReadable,
  loadConversation,
  watchField,
  windowChanged,
} from "./probes.ts";

export interface Source {
  /** The HTML of message `i`, or undefined until it has come. */
  html(i: number): string | undefined;
  /** Called with `i` when the HTML of `i` comes. */
  onReady(listener: (i: number) => void): void;
}

const ESTIMATE = 160;

export async function start(
  version: "C" | "D" | "E",
  size: number,
  source: (texts: string[]) => Source,
): Promise<void> {
  const history = document.getElementById("history");
  const field = document.getElementById("field");
  if (!(history instanceof HTMLElement) || !(field instanceof HTMLTextAreaElement))
    throw new Error("the page has no history or no field");
  watchField(field);
  const texts = await loadConversation(size);
  const src = source(texts);
  const n = texts.length;
  const heights = new Float64Array(n).fill(ESTIMATE);
  const top = document.createElement("div");
  const body = document.createElement("div");
  const bottom = document.createElement("div");
  history.append(top, body, bottom);
  const shown = new Map<number, HTMLElement>();
  let first = -1;
  let last = -1;

  const offsetOf = (i: number): number => {
    let y = 0;
    for (let k = 0; k < i; k++) y += heights[k] ?? ESTIMATE;
    return y;
  };
  const total = (): number => offsetOf(n);

  const element = (i: number): HTMLElement => {
    const el = document.createElement("div");
    el.className = "msg";
    el.dataset.i = String(i);
    const html = src.html(i);
    if (html === undefined) el.style.height = `${String(heights[i] ?? ESTIMATE)}px`;
    else {
      el.innerHTML = html;
      if (i === n - 1) lastReadable();
    }
    return el;
  };

  const update = (): void => {
    const view = history.clientHeight;
    const from = history.scrollTop - view;
    const to = history.scrollTop + 2 * view;
    let y = 0;
    let a = 0;
    while (a < n - 1 && y + (heights[a] ?? ESTIMATE) < from) y += heights[a++] ?? ESTIMATE;
    let b = a;
    let yb = y;
    while (b < n - 1 && yb + (heights[b] ?? ESTIMATE) < to) yb += heights[b++] ?? ESTIMATE;
    if (a === first && b === last) return;
    for (const [i, el] of shown) {
      if (i < a || i > b) {
        el.remove();
        shown.delete(i);
      }
    }
    const fragment: HTMLElement[] = [];
    for (let i = a; i <= b; i++) {
      if (!shown.has(i)) {
        const el = element(i);
        shown.set(i, el);
        fragment.push(el);
      }
    }
    // In order: those before the first kept go first.
    const kept = body.firstElementChild;
    for (const el of fragment) {
      const i = Number(el.dataset.i);
      if (kept !== null && i < Number((kept as HTMLElement).dataset.i)) body.insertBefore(el, kept);
      else body.append(el);
    }
    for (const el of fragment) {
      const i = Number(el.dataset.i);
      if (src.html(i) !== undefined) heights[i] = el.getBoundingClientRect().height;
    }
    first = a;
    last = b;
    top.style.height = `${String(offsetOf(a))}px`;
    bottom.style.height = `${String(Math.max(0, total() - offsetOf(b + 1)))}px`;
    windowChanged(a, b);
  };

  src.onReady((i) => {
    const el = shown.get(i);
    const html = src.html(i);
    if (el !== undefined && html !== undefined) {
      el.style.height = "";
      el.innerHTML = html;
      heights[i] = el.getBoundingClientRect().height;
      if (i === n - 1) lastReadable();
    }
  });

  history.scrollTop = 0;
  top.style.height = `${String(total() - 3 * ESTIMATE)}px`;
  history.scrollTop = history.scrollHeight;
  update();
  history.scrollTop = history.scrollHeight;
  update();
  history.addEventListener("scroll", update, { passive: true });
  historyPlaced(version, size);
  (globalThis as unknown as { __mnClimb: (ms: number) => Promise<void> }).__mnClimb = (ms) =>
    climb(history, ms);
}
