// Decision 0074's W2, a table: rows of three cells read from 64 words, padded
// to widths 8, 12 and 20, the second with the fill "·", as a developer writes
// them in TypeScript. The width counts UTF-16 units here; the owned versions
// count bytes, so the "·" column differs from theirs by design (the
// decision's reference cases). `w` gives a checksum; `text` the rows.

function words(): string[] {
  const all = "abcdefghijklmnop";
  const out: string[] = [];
  for (let k = 0; k < 64; k++) out.push(`${all.slice(0, 1 + ((k * 7) % 13))}${k}`);
  return out;
}

function row(ws: string[], i: number): string {
  const a = ws[i % 64] ?? "";
  const b = ws[(i * 7) % 64] ?? "";
  const c = ws[(i * 13) % 64] ?? "";
  return `${a.padStart(8, " ")}|${b.padStart(12, "·")}|${c.padStart(20, " ")}\n`;
}

export function w(n: number): number {
  const ws = words();
  let total = 0;
  let out = "";
  for (let i = 0; i < n; i++) {
    out += row(ws, i);
    if (i % 100 === 99) {
      total = (total + out.length) % 1000003;
      out = "";
    }
  }
  return (total + out.length) % 1000003;
}

export function text(n: number): string {
  const ws = words();
  let out = "";
  for (let i = 0; i < n; i++) out += row(ws, i);
  return out;
}
