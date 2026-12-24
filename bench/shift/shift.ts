// Decision 0079: the TypeScript the ports are written from, as the
// repository writes it: the game's mulberry32 (examples/game/index.html),
// Mnemosyne's lowbias32 (examples/mnemosyne/src/conversation.ts) and the
// game's noise from a seed's high bits.

export function mulberry32(seed: number): number {
  const a = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function lowbias32(x: number): number {
  let h = x >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

export function noise(seed: number): number {
  return ((seed >>> 8) / 16777216) * 2 - 1;
}
