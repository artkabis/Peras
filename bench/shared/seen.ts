// Decision 0095's workloads W2 to W5 in TypeScript, as one would write them:
// plain objects held by several, changed by making a new one. W1's is
// bench/lanterns/pond.ts. scripts/bench-shared-seen.mjs checks that each gives
// what the Peras program gives.

interface Leaf {
  readonly value: number;
  readonly left: Leaf | undefined;
  readonly right: Leaf | undefined;
}

function grown(lo: number, hi: number): Leaf | undefined {
  if (lo > hi) return undefined;
  const mid = lo + Math.trunc((hi - lo) / 2);
  return { value: mid, left: grown(lo, mid - 1), right: grown(mid + 1, hi) };
}

function leaves(node: Leaf | undefined): number {
  if (node === undefined) return 0;
  return node.value + leaves(node.left) + leaves(node.right);
}

/** W2: a tree of `n` nodes, built then summed. */
export function tree(n: number): number {
  return leaves(grown(1, n));
}

export const keptTree = (n: number): unknown => grown(1, n);

/** W3: `n` writes through one of two holders. */
export function writes(n: number): number {
  const b = { value: 0, items: [1, 2, 3] };
  const a = { ...b, items: [...b.items] };
  for (let i = 0; i < n; i++) a.value += i;
  return a.value + b.value + b.items.length;
}

interface Mesh {
  tris: number[];
}

interface Lantern {
  mesh: Mesh;
  at: number;
}

function made(turn: number): Lantern[] {
  const mesh = { tris: Array.from({ length: 3000 }, (_, i) => i + turn) };
  const lanterns = Array.from({ length: 1000 }, (_, i): Lantern => ({ mesh, at: i }));
  for (let i = 0; i < 1000; i += 10) {
    const lantern = lanterns[i];
    if (lantern === undefined) continue;
    const tris = [...lantern.mesh.tris];
    tris[i] = 0.5;
    tris[i + 1] = 0.25;
    lantern.mesh = { tris };
  }
  return lanterns;
}

/** W4: a fleet that holds one mesh, a tenth of it writing into its own. */
export function fleet(turns: number): number {
  let total = 0;
  for (let turn = 0; turn < turns; turn++)
    made(turn).forEach((lantern, i) => {
      total += (lantern.mesh.tris[i] ?? 0) + lantern.at;
    });
  return total;
}

export const keptFleet = (turn: number): unknown => made(turn);

interface Entry {
  readonly key: number;
  readonly value: number;
  readonly left: Entry | undefined;
  readonly right: Entry | undefined;
}

function entries(lo: number, hi: number): Entry | undefined {
  if (lo > hi) return undefined;
  const mid = lo + Math.trunc((hi - lo) / 2);
  return { key: mid, value: mid, left: entries(lo, mid - 1), right: entries(mid + 1, hi) };
}

function set(node: Entry | undefined, key: number, value: number): Entry | undefined {
  if (node === undefined) return undefined;
  if (key === node.key) return { ...node, value };
  if (key < node.key) return { ...node, left: set(node.left, key, value) };
  return { ...node, right: set(node.right, key, value) };
}

function total(node: Entry | undefined): number {
  if (node === undefined) return 0;
  return node.value + total(node.left) + total(node.right);
}

/** W5: `changes` versions of a tree, each sharing what it did not change. */
export function versions(changes: number): number {
  let now = entries(1, 4095);
  let before = now;
  for (let i = 0; i < changes; i++) {
    before = now;
    now = set(now, 1 + ((i * 1237) % 4095), i);
  }
  return total(now) * 2 - total(before);
}
