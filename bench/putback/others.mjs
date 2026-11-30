// Decision 0050: A3's other versions, which t1 makes larger, timed under t0 and t1 (M038).
// Run from the repository: node bench/putback/others.mjs, after cargo build --release -p perasc.
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
const root = process.cwd(),
  out = join(root, "target", "bench-putback", "others");
const build = (src, opt, as) => {
  const r = spawnSync(
    join(root, "target/release/perasc"),
    ["build", src, "--allocator", "tlsf", "--out", join(out, as), "--color", "never"],
    { encoding: "utf8", env: { ...process.env, PERAS_PROTO_PUTBACK: opt } },
  );
  if (r.status) throw new Error(r.stderr);
  return join(out, as, src.split("/").pop().replace(".peras", ".js"));
};
const med = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
for (const src of [
  "bench/frame/particles-f1.peras",
  "bench/frame/particles-f2.peras",
  "bench/next/particles.peras",
]) {
  const tag = src.replace(/\W/g, "-");
  const m = {
    t0: await import(pathToFileURL(build(src, "t0", tag + "-t0")).href),
    "t0 again": await import(pathToFileURL(build(src, "t0", tag + "-t0b")).href),
    t1: await import(pathToFileURL(build(src, "t1", tag + "-t1")).href),
  };
  const want = m.t0.run(300);
  for (const k in m) if (m[k].run(300) !== want) throw new Error(`${src} ${k}: other result`);
  const names = Object.keys(m),
    t = Object.fromEntries(names.map((k) => [k, []]));
  for (let r = 0; r < 21; r++)
    for (const k of r % 2 ? [...names].reverse() : names) {
      const a = performance.now();
      m[k].run(300);
      t[k].push(performance.now() - a);
    }
  const ratio = (k) => {
    const rs = t[k].map((x, i) => x / t.t0[i]);
    return `${med(rs).toFixed(3)} (${Math.min(...rs).toFixed(3)} to ${Math.max(...rs).toFixed(3)})`;
  };
  console.log(`| ${src} | ${ratio("t0 again")} | ${ratio("t1")} |`);
}
