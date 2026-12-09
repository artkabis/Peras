// Decision 0067's workloads, W1 to W4, written once for both engines:
// scripts/bench-json-grid.mjs imports it in Node, and serves it to Chromium
// (--browser), whose page imports it beside the modules. Nothing here reads
// Node. Each version is an adapter over its modules, which gives every
// workload the same four calls; TypeScript's is written here, as decision
// 0038 wrote its references: `JSON.parse`, then each field checked by hand.

/**
 * The four calls a version answers.
 * @typedef {{ w1(text: string): string, w2(n: number): string,
 *   w3(text: string): string, w4(text: string, n: number): string }} Version
 * @typedef {Record<string, ((...args: unknown[]) => unknown) | undefined>} Loaded
 * @typedef {{ p1: Loaded, p2: Loaded, w2: Loaded, a4: Loaded }} Modules
 */

/** @param {unknown} v */
const int = (v) =>
  typeof v === "number" && Number.isInteger(v) && v >= -2147483648 && v <= 2147483647;
/** @param {unknown} v @returns {v is Record<string, unknown>} */
const object = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

/** P1 by hand. @param {string} text */
export function describeRef(text) {
  /** @type {unknown} */
  let s;
  try {
    s = JSON.parse(text);
  } catch (e) {
    return `invalid: ${String(e)}`;
  }
  if (!object(s)) return "invalid: the value";
  if (typeof s.title !== "string") return "invalid: title";
  if (!int(s.retries)) return "invalid: retries";
  if (s.theme !== "Light" && s.theme !== "Dark") return "invalid: theme";
  if (!Array.isArray(s.servers)) return "invalid: servers";
  for (const sv of /** @type {unknown[]} */ (s.servers))
    if (!object(sv) || typeof sv.host !== "string" || !int(sv.port)) return "invalid: servers";
  if (s.proxy !== null && s.proxy !== undefined && typeof s.proxy !== "string")
    return "invalid: proxy";
  return `${s.title}: ${String(s.servers.length)} servers, ${String(s.retries)} retries`;
}

/** P2 by hand: the prices summed, -1 for a text not as `Records` says. @param {string} text */
function totalRef(text) {
  const doc = /** @type {unknown} */ (JSON.parse(text));
  if (!object(doc) || !Array.isArray(doc.items)) return -1;
  let sum = 0;
  for (const item of /** @type {unknown[]} */ (doc.items)) {
    if (
      !object(item) ||
      !int(item.id) ||
      typeof item.name !== "string" ||
      typeof item.price !== "number" ||
      !Array.isArray(item.tags) ||
      !item.tags.every((t) => typeof t === "string")
    )
      return -1;
    sum += item.price;
  }
  return sum;
}

/** The records of W2, made and written by hand. @param {number} n */
function writeRef(n) {
  const out = [];
  for (let i = 0; i < n; i++)
    out.push({ id: i, name: `item ${String(i)}`, price: i * 0.25, tags: ["a", "b"] });
  return JSON.stringify(out);
}

/** A binary heap of [minutes, stop], the smallest first: bench/next/routes.ts's. */
class Queue {
  /** @type {[number, number][]} */
  items = [];
  /** @param {number} minutes @param {number} stop */
  push(minutes, stop) {
    const items = this.items;
    items.push([minutes, stop]);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      const a = /** @type {[number, number]} */ (items[parent]);
      const b = /** @type {[number, number]} */ (items[i]);
      if (a[0] <= b[0]) break;
      items[parent] = b;
      items[i] = a;
      i = parent;
    }
  }
  /** @returns {[number, number] | undefined} */
  pop() {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (top === undefined || last === undefined) return undefined;
    if (items.length > 0) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        /** @param {number} k */
        const at = (k) => /** @type {[number, number]} */ (items[k])[0];
        if (l < items.length && at(l) < at(m)) m = l;
        if (r < items.length && at(r) < at(m)) m = r;
        if (m === i) break;
        const swap = /** @type {[number, number]} */ (items[m]);
        items[m] = /** @type {[number, number]} */ (items[i]);
        items[i] = swap;
        i = m;
      }
    }
    return top;
  }
}

/**
 * bench/next/routes.ts's route, the same steps.
 * @param {{ stops: string[], links: { from: string, to: string, minutes: number }[] }} network
 * @param {string} from @param {string} to
 */
function route(network, from, to) {
  const index = new Map(network.stops.map((s, i) => [s, i]));
  const start = index.get(from);
  if (start === undefined) return `missing ${from}`;
  const end = index.get(to);
  if (end === undefined) return `missing ${to}`;
  /** @type {{ to: number, minutes: number }[][]} */
  const edges = network.stops.map(() => []);
  for (const l of network.links) {
    const a = index.get(l.from);
    const b = index.get(l.to);
    if (a === undefined || b === undefined) continue;
    edges[a]?.push({ to: b, minutes: l.minutes });
    edges[b]?.push({ to: a, minutes: l.minutes });
  }
  const best = network.stops.map(() => Infinity);
  /** @type {(number | undefined)[]} */
  const previous = network.stops.map(() => undefined);
  const queue = new Queue();
  best[start] = 0;
  queue.push(0, start);
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    const [minutes, stop] = next;
    if (minutes > (best[stop] ?? Infinity)) continue;
    if (stop === end) break;
    for (const e of edges[stop] ?? []) {
      const m = minutes + e.minutes;
      if (m < (best[e.to] ?? Infinity)) {
        best[e.to] = m;
        previous[e.to] = stop;
        queue.push(m, e.to);
      }
    }
  }
  if (best[end] === Infinity) return "none";
  let count = 0;
  for (let at = /** @type {number | undefined} */ (end); at !== undefined; at = previous[at])
    count++;
  return `${String(best[end])}:${String(count)}`;
}

/** A4 by hand: the network read and checked, then the three routes. @param {string} text @param {number} n */
function routesRef(text, n) {
  const doc = /** @type {unknown} */ (JSON.parse(text));
  if (!object(doc) || !Array.isArray(doc.stops) || !Array.isArray(doc.links)) return "invalid";
  if (!doc.stops.every((s) => typeof s === "string")) return "invalid";
  for (const l of /** @type {unknown[]} */ (doc.links))
    if (!object(l) || typeof l.from !== "string" || typeof l.to !== "string" || !int(l.minutes))
      return "invalid";
  const network =
    /** @type {{ stops: string[], links: { from: string, to: string, minutes: number }[] }} */ (
      /** @type {unknown} */ (doc)
    );
  const last = String(n - 1);
  return [
    route(network, "s0-0", `s${last}-${last}`),
    route(network, `s${last}-0`, `s0-${last}`),
    route(network, "s0-0", "nowhere"),
  ].join("|");
}

/**
 * The adapter of a version: TypeScript's, written here; j0's, the text parsed
 * by `JSON.parse` and the object passed, or given back and written by
 * `JSON.stringify`; j1's, the text given and the text taken, j1w's modules
 * and managed j1's alike.
 * @param {"TypeScript" | "j0" | "j1"} kind @param {Modules | null} m
 * @returns {Version}
 */
export function adapt(kind, m) {
  if (kind === "TypeScript" || m === null)
    return {
      w1: (text) => String(totalRef(text)),
      w2: (n) => writeRef(n),
      w3: (text) => describeRef(text),
      w4: (text, n) => routesRef(text, n),
    };
  /** @param {Loaded} mod @param {string} fn @param {unknown[]} args */
  const call = (mod, fn, ...args) => {
    const f = mod[fn];
    if (f === undefined) throw new Error(`no ${fn}`);
    return f(...args);
  };
  if (kind === "j0")
    return {
      w1: (text) => String(call(m.p2, "total", JSON.parse(text))),
      w2: (n) => JSON.stringify(call(m.w2, "records", n)),
      w3: (text) => String(call(m.p1, "describe", JSON.parse(text))),
      w4: (text, n) => String(call(m.a4, "run", JSON.parse(text), n)),
    };
  return {
    w1: (text) => String(call(m.p2, "total", text)),
    w2: (n) => String(call(m.w2, "write", n)),
    w3: (text) => String(call(m.p1, "describe", text)),
    w4: (text, n) => String(call(m.a4, "run", text, n)),
  };
}

/**
 * The workloads at `scale` (1 the registered sizes): each one's parts, and
 * what a part runs on a version, giving a line to compare.
 * @param {{ scale: number }} o
 * @returns {Record<string, { label: string, blocks: number, make: (v: Version) => (part: number) => string }>}
 */
export function workloads({ scale }) {
  const n = Math.round(100_000 * scale);
  const records = JSON.stringify({
    items: Array.from({ length: n }, (_, i) => ({
      id: i,
      name: `item ${String(i)}`,
      price: (i % 1000) * 0.5,
      tags: ["a", "b", "c"].slice(0, (i % 3) + 1),
    })),
  });
  const settings = JSON.stringify({
    title: "Pond",
    retries: 3,
    theme: "Dark",
    servers: [
      { host: "a.example", port: 80 },
      { host: "b.example", port: 81 },
    ],
    proxy: null,
  });
  const reads = Math.round(100_000 * scale);
  const blocks3 = 10;
  const side = 60;
  /** @type {string[]} */
  const stops = [];
  /** @type {{ from: string, to: string, minutes: number }[]} */
  const links = [];
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      stops.push(`s${String(x)}-${String(y)}`);
      if (x > 0)
        links.push({
          from: `s${String(x - 1)}-${String(y)}`,
          to: `s${String(x)}-${String(y)}`,
          minutes: 1 + ((x * 7 + y * 3) % 9),
        });
      if (y > 0)
        links.push({
          from: `s${String(x)}-${String(y - 1)}`,
          to: `s${String(x)}-${String(y)}`,
          minutes: 1 + ((x * 5 + y * 11) % 9),
        });
    }
  const network = JSON.stringify({ stops, links });
  return {
    W1: {
      label: `W1, a text of ${String(n)} records (${String(Math.round(records.length / 1024))} KiB) read, one field summed`,
      blocks: 1,
      make: (v) => () => v.w1(records),
    },
    W2: {
      label: `W2, ${String(n)} records written as JSON`,
      blocks: 1,
      make: (v) => () => {
        const text = v.w2(n);
        return `${String(text.length)} ${text.slice(0, 40)} ${text.slice(-40)}`;
      },
    },
    W3: {
      label: `W3, P1's settings read ${String(reads)} times, in ${String(blocks3)} blocks`,
      blocks: blocks3,
      make: (v) => (part) => {
        let last = "";
        const from = Math.floor((reads * part) / blocks3);
        const to = Math.floor((reads * (part + 1)) / blocks3);
        for (let i = from; i < to; i++) last = v.w3(settings);
        return last;
      },
    },
    W4: {
      label: `W4, A4's network of ${String(side)} by ${String(side)} stops (${String(Math.round(network.length / 1024))} KiB) read, then its three routes`,
      blocks: 1,
      make: (v) => () => v.w4(network, side),
    },
  };
}
