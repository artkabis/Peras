// The probes of decision 0052's L3, the same in every version. They record,
// against the page's clock (navigation start at 0):
//   usable   the first frame after both the field has taken a key and the
//            history has been painted (probe 1);
//   readable the first frame after the newest message's HTML is in the page:
//            D and E place the window before their worker has sent it;
//   tasks    every long task, 50 ms or more (W3C Long Tasks API, probe 2);
//   frames   every frame's interval while the history is climbed (probe 4);
//   windows  each change of the messages in the page, first and last index;
//   workerParse  D's and E's time in the worker's `render`, the whole
//            conversation, the worker's own clock (H11).
// The busy time and the memory (probes 3 and 5) are read by the harness
// through the DevTools Protocol. Nothing here walks the page: a version tells
// the probes what it put there.

export interface Results {
  version: string;
  size: number;
  painted: number;
  firstKey: number;
  usable: number;
  readable: number;
  tasks: { start: number; duration: number }[];
  frames: number[];
  climbStart: number;
  windows: { at: number; first: number; last: number }[];
  workerMemory: number;
  workerParse: number;
}

const results: Results = {
  version: "",
  size: 0,
  painted: -1,
  firstKey: -1,
  usable: -1,
  readable: -1,
  tasks: [],
  frames: [],
  climbStart: -1,
  windows: [],
  workerMemory: 0,
  workerParse: -1,
};
(globalThis as unknown as { __mn: Results }).__mn = results;

new PerformanceObserver((list) => {
  for (const e of list.getEntries())
    results.tasks.push({ start: e.startTime, duration: e.duration });
}).observe({ type: "longtask", buffered: true });

const twoFrames = (then: (t: number) => void): void => {
  requestAnimationFrame(() => {
    requestAnimationFrame(then);
  });
};

function maybeUsable(): void {
  if (results.usable >= 0 || results.painted < 0 || results.firstKey < 0) return;
  twoFrames((t) => {
    if (results.usable < 0) results.usable = t;
  });
}

export function watchField(field: HTMLTextAreaElement): void {
  field.addEventListener("input", () => {
    if (results.firstKey < 0) results.firstKey = performance.now();
    maybeUsable();
  });
}

/** The version has put its first view of the history in the page. */
export function historyPlaced(version: string, size: number): void {
  results.version = version;
  results.size = size;
  twoFrames((t) => {
    results.painted = t;
    maybeUsable();
  });
}

let readablePending = false;
/** The newest message's HTML is in the page. */
export function lastReadable(): void {
  if (results.readable >= 0 || readablePending) return;
  readablePending = true;
  twoFrames((t) => {
    results.readable = t;
  });
}

export function windowChanged(first: number, last: number): void {
  results.windows.push({ at: performance.now(), first, last });
}

export function workerMemory(bytes: number): void {
  results.workerMemory = Math.max(results.workerMemory, bytes);
}

/** The worker's time in `render` over the whole conversation (H11), in ms. */
export function workerParse(ms: number): void {
  results.workerParse = ms;
}

/** Climb to the first message over `ms`, then back down over `ms`, a frame at a time. */
export function climb(history: HTMLElement, ms: number): Promise<void> {
  return new Promise((done) => {
    const bottom = history.scrollHeight - history.clientHeight;
    const t0 = performance.now();
    results.climbStart = t0;
    let last = t0;
    const step = (t: number): void => {
      results.frames.push(t - last);
      last = t;
      const x = (t - t0) / ms;
      if (x < 1) history.scrollTop = bottom * (1 - x);
      else if (x < 2) history.scrollTop = (history.scrollHeight - history.clientHeight) * (x - 1);
      else {
        done();
        return;
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

export async function loadConversation(size: number): Promise<string[]> {
  const response = await fetch(`./conv-${String(size)}.json`);
  return (await response.json()) as string[];
}
