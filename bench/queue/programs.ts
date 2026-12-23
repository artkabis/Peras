// Decision 0089, D1 to D5, as a TypeScript developer writes them.
export function search(n: number): number {
  const side = 1000;
  const far = new Array<number>(side * side).fill(-1);
  for (let i = 0; i < far.length; i++)
    if (Math.abs(Math.imul(i, 7919)) % 10 < 3 && i > 0) far[i] = -2;
  far[0] = 0;
  const queue = [0];
  let last = 0;
  while (queue.length > 0) {
    const cell = queue.shift() ?? 0;
    const step = (far[cell] ?? 0) + 1;
    last = step;
    const x = cell % side;
    if (x > 0 && far[cell - 1] === -1) {
      far[cell - 1] = step;
      queue.push(cell - 1);
    }
    if (x < side - 1 && far[cell + 1] === -1) {
      far[cell + 1] = step;
      queue.push(cell + 1);
    }
    if (cell >= side && far[cell - side] === -1) {
      far[cell - side] = step;
      queue.push(cell - side);
    }
    if (cell < side * (side - 1) && far[cell + side] === -1) {
      far[cell + side] = step;
      queue.push(cell + side);
    }
  }
  return last + n;
}

export function samples(n: number): number {
  const last: number[] = [];
  let sum = 0;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const x = ((i * 37) % 1001) / 4;
    last.push(x);
    sum += x;
    if (last.length > 120) sum -= last.shift() ?? 0;
    peak = Math.max(peak, sum / last.length);
  }
  return peak;
}

export function waiting(served: number): number {
  const queue: number[] = [];
  for (let i = 0; i < 100000; i++) queue.push(i);
  let sum = 0;
  for (let i = 0; i < served; i++) {
    queue.push(i);
    sum = (sum + (queue.shift() ?? 0)) % 65521;
  }
  return sum + queue.length;
}

export function words(n: number): number {
  const queue: string[] = [];
  for (let i = 0; i < 10000; i++) queue.push(`word ${String(i)}`);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    queue.push(`word ${String(i % 1000)}`);
    sum += (queue.shift() ?? "").length;
  }
  return sum + queue.length;
}

export function history(n: number): number {
  const entries: number[] = [];
  let sum = 0;
  for (let i = 0; i < n; i++) {
    entries.unshift(i % 1000);
    if (entries.length > 100) sum += entries.pop() ?? 0;
  }
  return sum + entries.length;
}
