// Decision 0074's W1, dates: lines `yyyy-mm-dd` made from three integers
// drawn by decision 0046's generator, each padded twice, as a developer
// writes them in TypeScript. `w` gives a checksum, so that no string crosses
// in the loop; `text` gives the lines themselves, for the check.

function line(seed: number): [number, number, number] {
  const r = Math.floor(seed / 256);
  return [1990 + (r % 40), 1 + (r % 12), 1 + (Math.floor(r / 12) % 28)];
}

export function w(n: number): number {
  let seed = 17;
  let total = 0;
  let out = "";
  for (let i = 0; i < n; i++) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const [y, m, d] = line(seed);
    out += `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}\n`;
    if (i % 100 === 99) {
      total = (total + out.length) % 1000003;
      out = "";
    }
  }
  return (total + out.length) % 1000003;
}

export function text(n: number): string {
  let seed = 17;
  let out = "";
  for (let i = 0; i < n; i++) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const [y, m, d] = line(seed);
    out += `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}\n`;
  }
  return out;
}
