// The game's Manhattan (idea I064): Midtown, from the East River to the
// Hudson and from 22nd to 68th Street, at true scale, from New York City's
// open data (data.cityofnewyork.us): the outline, the height of the roof and
// the year of each building ("Building Footprints", 5zhs-2jue, Office of
// Technology and Innovation) and the centrelines of the streets
// ("Centerline", inkn-q76z). The city is turned by 28.93 degrees so that the
// avenues run along z, north up, and the streets along x, west up; a unit is
// a metre. Outlines are simplified to 0.8 m and kept as quarters of a metre.
//
// Usage: node scripts/game-manhattan.mjs [--from <folder>]
//        --from: read raw-buildings.json and raw-streets.json there instead
//        of asking the city's servers.
// Writes examples/game/public/data/midtown.js, a script the page loads
// before its own: `window.MIDTOWN`, the axes and the buildings (base64).
import { Buffer } from "node:buffer";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { URLSearchParams } from "node:url";

const argv = process.argv.slice(2);
const from = argv[0] === "--from" ? (argv[1] ?? ".") : null;
if (argv.length && !from) {
  console.error("usage: node scripts/game-manhattan.mjs [--from <folder>]");
  process.exit(2);
}
// The game's own rectangle, turned back to degrees, with 40 m around it.
const AREA =
  "intersects(the_geom,'POLYGON((-73.9768 40.7346,-74.0113 40.7490,-73.9895 40.7790,-73.9550 40.7645,-73.9768 40.7346))')";
const HOST = "https://data.cityofnewyork.us/resource/";

/** @typedef {[number, number]} P */
/** @typedef {{ the_geom?: { coordinates: P[][][] }, name?: string, height_roof?: string, construction_year?: string, feature_code?: string }} Building */
/** @typedef {{ the_geom: { coordinates: P[][] }, stname_label?: string, streetwidth?: string }} Street */

/**
 * The rows of a dataset.
 * @param {string} file
 * @param {string} id
 * @param {Record<string, string>} query
 * @returns {Promise<unknown>}
 */
async function rows(file, id, query) {
  if (from) {
    /** @type {unknown} */
    const raw = JSON.parse(readFileSync(join(from, file), "utf8"));
    return raw;
  }
  const res = await globalThis.fetch(`${HOST}${id}.json?${new URLSearchParams(query).toString()}`);
  if (!res.ok) throw new Error(`${id}: ${String(res.status)}`);
  return /** @type {unknown} */ (await res.json());
}
const buildings = /** @type {Building[]} */ (
  await rows("raw-buildings.json", "5zhs-2jue", {
    $select: "the_geom,name,bin,height_roof,ground_elevation,construction_year,feature_code",
    $where: AREA,
    $limit: "20000",
  })
);
const streets = /** @type {Street[]} */ (
  await rows("raw-streets.json", "inkn-q76z", {
    $where: `boroughcode='1' and ${AREA}`,
    $limit: "9000",
  })
);

// Metres from Times Square, then turned; the game's origin is the corner of
// the East River and 22nd Street.
const LAT = 40.758,
  LON = -73.9855,
  MY = 111049,
  MX = 111320 * Math.cos((LAT * Math.PI) / 180),
  TURN = (28.93 * Math.PI) / 180,
  X0 = -1860,
  Z0 = -1885,
  WIDE = 3240,
  DEEP = 3720;
/** @param {P} p @returns {P} */
const place = ([lon, lat]) => {
  const e = (lon - LON) * MX,
    n = (lat - LAT) * MY;
  return [
    -(e * Math.cos(TURN) - n * Math.sin(TURN)) - X0,
    e * Math.sin(TURN) + n * Math.cos(TURN) - Z0,
  ];
};

/** The outline without the points nearer than `eps` to it (Douglas-Peucker). @param {P[]} pts @param {number} eps @returns {P[]} */
function simple(pts, eps) {
  const a = pts[0],
    b = pts.at(-1);
  if (!a || !b || pts.length < 3) return pts;
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    l = Math.hypot(dx, dz);
  let far = 0,
    at = 0;
  pts.forEach((p, i) => {
    const d =
      l < 1e-6
        ? Math.hypot(p[0] - a[0], p[1] - a[1])
        : Math.abs((p[0] - a[0]) * dz - (p[1] - a[1]) * dx) / l;
    if (d > far) {
      far = d;
      at = i;
    }
  });
  return far <= eps
    ? [a, b]
    : [...simple(pts.slice(0, at + 1), eps).slice(0, -1), ...simple(pts.slice(at), eps)];
}
/** Twice the signed area. @param {P[]} p */
const area2 = (p) =>
  p.reduce((s, a, i) => {
    const b = p[(i + 1) % p.length] ?? a;
    return s + a[0] * b[1] - b[0] * a[1];
  }, 0);

/** @type {number[]} */
const out = [];
/** @type {{ name: string, x: number, z: number, h: number, a: number, i: number }[]} */
const named = [];
let kept = 0;
for (const b of buildings) {
  const h = Number(b.height_roof ?? 0) * 0.3048;
  if (h < 4 || !b.the_geom) continue;
  for (const [outline] of b.the_geom.coordinates) {
    const ring = (outline ?? []).map(place);
    const half = Math.floor(ring.length / 2);
    let p = [
      ...simple(ring.slice(0, half + 1), 0.8).slice(0, -1),
      ...simple(ring.slice(half), 0.8).slice(0, -1),
    ];
    if (p.length < 3) continue;
    const a = Math.abs(area2(p)) / 2;
    if (a < 45) continue;
    const mx = p.reduce((s, q) => s + q[0], 0) / p.length,
      mz = p.reduce((s, q) => s + q[1], 0) / p.length;
    if (mx < 0 || mx > WIDE || mz < 0 || mz > DEEP) continue;
    if (area2(p) < 0) p = p.reverse();
    if (p.length > 60) p = p.filter((_, i) => i % 2 === 0);
    if (b.name)
      named.push({
        name: b.name,
        x: Math.round(mx),
        z: Math.round(mz),
        h: Math.round(h),
        a: Math.round(a),
        i: kept,
      });
    out.push(p.length, Math.round(h * 4), Number(b.construction_year ?? 1925) - 1700);
    for (const [x, z] of p) out.push(Math.round(x * 4), Math.round(z * 4));
    kept++;
  }
}

// The avenues and the streets: the mean of their centreline, their width.
/** @type {Map<string, { l: number, c: number, w: number }>} */
const axes = new Map();
/** @type {P[][]} */
const broadway = [];
for (const s of streets) {
  const name = s.stname_label ?? "";
  if (name === "BROADWAY") broadway.push(...s.the_geom.coordinates.map((l) => l.map(place)));
  const ave = /^(\d+ AVE|LEXINGTON AVE|PARK AVE|MADISON AVE|AVE OF THE AMERICAS)$/.test(name),
    st = /^[EW] (\d+) ST$/.exec(name);
  if (!ave && !st) continue;
  const id = st ? `${st[1] ?? ""} ST` : name;
  for (const line of s.the_geom.coordinates)
    for (let i = 1; i < line.length; i++) {
      const a = place(/** @type {P} */ (line[i - 1])),
        b = place(/** @type {P} */ (line[i]));
      const k = st ? 1 : 0,
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 1 || Math.abs(b[k] - a[k]) / l > 0.12) continue;
      const g = axes.get(id) ?? { l: 0, c: 0, w: 0 };
      g.l += l;
      g.c += (l * (a[k] + b[k])) / 2;
      g.w += l * Number(s.streetwidth ?? 34) * 0.3048;
      axes.set(id, g);
    }
}
/** @param {RegExp} re */
const axis = (re) =>
  [...axes]
    .filter(([n, g]) => re.test(n) && g.l > 300 && g.c / g.l < DEEP)
    .map(([n, g]) => ({
      n,
      c: Math.round((g.c / g.l) * 10) / 10,
      w: Math.round((g.w / g.l) * 10) / 10,
    }))
    .sort((a, b) => a.c - b.c);
const bw = broadway
  .map((l) => l[0] ?? /** @type {P} */ ([0, 0]))
  .sort((a, b) => a[1] - b[1])
  .filter((_, i) => i % 5 === 0)
  .map((p) => p.map(Math.round));

const bytes = Buffer.from(Int16Array.from(out).buffer);
const data = { source: "NYC Open Data", avenues: axis(/AVE/), streets: axis(/ST$/), broadway: bw };
writeFileSync(
  join(process.cwd(), "examples", "game", "public", "data", "midtown.js"),
  `// Midtown Manhattan, from New York City's open data (scripts/game-manhattan.mjs).\nwindow.MIDTOWN = ${JSON.stringify(data).slice(0, -1)},"buildings":"${bytes.toString("base64")}"};\n`,
);
console.log(`${String(kept)} buildings, ${String(bytes.length)} bytes`);
console.log(JSON.stringify(data));
console.log(
  named
    .filter((n) => n.h > 150)
    .sort((a, b) => b.h - a.h)
    .map((n) => `${n.name}@${String(n.x)},${String(n.z)}:${String(n.h)}/${String(n.a)}`)
    .join(" | "),
);
