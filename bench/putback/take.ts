// Decision 0050, option t2: take.peras written in TypeScript, `take` as
// `get` then `delete`.
export function run(n: number): string {
  const lists = new Map<number, number[]>();
  const names = new Map<string, string>();
  const take = <K, V>(m: Map<K, V>, k: K): V | undefined => {
    const v = m.get(k);
    m.delete(k);
    return v;
  };
  for (let i = 0; i < n; i++) {
    const l = take(lists, i % 4) ?? [];
    l.push(i);
    lists.set(i % 4, l);
    const key = `k${i % 3}`;
    let t = take(names, key) ?? "";
    t += `${i}`;
    if (i % 5 !== 4) {
      names.set(key, t);
    }
  }
  let out = "";
  for (const e of lists) {
    out += `${e[0]}:${e[1].length};`;
  }
  for (const e of names) {
    out += `${e[0]}=${e[1]};`;
  }
  return out + `${take(lists, 9) === undefined}`;
}
