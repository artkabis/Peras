// The same cut, as a TypeScript developer writes it first: a grid of rows, a
// point an object, a triangle three points, lists that grow, a map of the
// corners already named.

const SIDE = 1024;
const STEP = 2;
const UNIT = 0.25;
const SEA = 405;
const f = Math.fround;

interface Point {
  x: number;
  y: number;
}
interface Corner {
  east: number;
  north: number;
  ground: number;
  above: number;
}
export interface Cut {
  corners: Corner[];
  faces: [number, number, number][];
}

const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export function ground(
  picture: Uint8Array,
  east: number,
  north: number,
  toEast: number,
  toNorth: number,
): Cut {
  const at = (x: number, y: number): number => picture[y * SIDE + x] ?? 0;
  const over = (x: number, y: number): number =>
    UNIT * at(Math.min(x, SIDE - 1), Math.min(y, SIDE - 1));
  const under = (x: number, y: number): number => {
    const [i, j] = [Math.min(Math.floor(x / 4), 254), Math.min(Math.floor(y / 4), 254)];
    const [u, v] = [Math.min((x - 4 * i) / 4, 1), Math.min((y - 4 * j) / 4, 1)];
    const top = at(i, SIDE + j) * (1 - u) + at(i + 1, SIDE + j) * u;
    const low = at(i, SIDE + j + 1) * (1 - u) + at(i + 1, SIDE + j + 1) * u;
    return SEA + UNIT * (top * (1 - v) + low * v);
  };
  const high = Array.from({ length: SIDE + 1 }, (_, y) =>
    Array.from({ length: SIDE + 1 }, (_, x) => f(under(x, y) + over(x, y))),
  );
  const off = high.map((row) => row.map(() => 0));
  const eye: Point = {
    x: SIDE / 2 + Math.trunc((toEast - east) / STEP),
    y: SIDE / 2 - Math.trunc((toNorth - north) / STEP),
  };
  const care = ({ x, y }: Point): number => {
    const [dx, dy] = [f(x - eye.x), f(y - eye.y)];
    return f(1 / f(0.5 + f(f(0.0075) * f(Math.sqrt(f(f(dx * dx) + f(dy * dy)))))));
  };
  const heightAt = ({ x, y }: Point): number => high[y]?.[x] ?? 0;
  const offAt = ({ x, y }: Point): number => off[y]?.[x] ?? 0;
  /** How far the ground is, at the middle of a side, from where the side has it. */
  const judge = (m: Point, a: Point, b: Point, inner: Point[]): void => {
    const own = f(f(Math.abs(f(f(f(heightAt(a) + heightAt(b)) * 0.5) - heightAt(m)))) * care(m));
    const row = off[m.y];
    if (row !== undefined) row[m.x] = Math.max(own, ...inner.map(offAt));
  };
  for (let s = 1; s < SIDE; s *= 2) {
    const half = s / 2;
    for (let y = 0; y <= SIDE; y += s) {
      const level = (y / s) % 2 === 0;
      for (let x = level ? s : 0; x <= SIDE; x += 2 * s) {
        const [dx, dy] = level ? [s, 0] : [0, s];
        // Smaller triangles have theirs in the middles of the four squares around.
        const inner =
          s === 1
            ? []
            : [
                { x: x - half, y: y - half },
                { x: x + half, y: y - half },
                { x: x - half, y: y + half },
                { x: x + half, y: y + half },
              ];
        judge({ x, y }, { x: x - dx, y: y - dy }, { x: x + dx, y: y + dy }, inner);
      }
    }
    for (let y = s; y < SIDE; y += 2 * s)
      for (let x = s; x < SIDE; x += 2 * s) {
        const across = ((x - s) / (2 * s)) % 2 === ((y - s) / (2 * s)) % 2;
        const dy = across ? s : -s;
        judge({ x, y }, { x: x - s, y: y - dy }, { x: x + s, y: y + dy }, [
          { x: x - s, y },
          { x: x + s, y },
          { x, y: y - s },
          { x, y: y + s },
        ]);
      }
  }
  const corners: Corner[] = [];
  const faces: [number, number, number][] = [];
  const names = new Map<number, number>();
  const named = ({ x, y }: Point): number => {
    const key = y * (SIDE + 1) + x;
    const known = names.get(key);
    if (known !== undefined) return known;
    const name = corners.length;
    names.set(key, name);
    corners.push({
      east: f(east + STEP * (x - SIDE / 2)),
      north: f(north - STEP * (y - SIDE / 2)),
      ground: f(under(x, y)),
      above: f(over(x, y)),
    });
    return name;
  };
  const cut = (a: Point, b: Point, c: Point): void => {
    const m = middle(a, b);
    if (Math.abs(a.x - c.x) + Math.abs(a.y - c.y) > 1 && offAt(m) > 1) {
      cut(c, a, m);
      cut(b, c, m);
    } else faces.push([named(a), named(b), named(c)]);
  };
  const [nw, ne, se, sw] = [
    { x: 0, y: 0 },
    { x: SIDE, y: 0 },
    { x: SIDE, y: SIDE },
    { x: 0, y: SIDE },
  ];
  cut(nw, se, ne);
  cut(se, nw, sw);
  return { corners, faces };
}
