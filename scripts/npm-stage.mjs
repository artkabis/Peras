// Decision 0062: stages the package of one system's native `perasc`,
// `@peras/perasc-<system>`, from a binary built for it, ready for
// `npm publish`. Its version is the one of `npm/perasc`, which depends on it.
// Usage: node scripts/npm-stage.mjs --system linux-x64 --binary PATH --out DIR
import { chmodSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const args = process.argv.slice(2);
/** @param {string} name */
const flag = (name) => {
  const at = args.indexOf(name);
  const value = at >= 0 ? args[at + 1] : undefined;
  if (value === undefined) {
    throw new Error(`${name} is missing; usage: --system SYSTEM --binary PATH --out DIR`);
  }
  return value;
};
for (let i = 0; i < args.length; i += 2) {
  if (!["--system", "--binary", "--out"].includes(args[i] ?? "")) {
    throw new Error(
      `unknown argument ${String(args[i])}; usage: --system SYSTEM --binary PATH --out DIR`,
    );
  }
}
const system = flag("--system");
const binary = flag("--binary");
const out = flag("--out");

/** @type {unknown} */
const manifestOfPerasc = JSON.parse(
  readFileSync(join(root, "npm", "perasc", "package.json"), "utf8"),
);
const perasc = /** @type {{ version: string, license: string, repository: { url: string } }} */ (
  manifestOfPerasc
);
const systems = ["linux-x64", "linux-arm64", "darwin-x64", "darwin-arm64", "win32-x64"];
if (!systems.includes(system)) {
  throw new Error(`no package for ${system}; the systems are ${systems.join(", ")}`);
}
const [os, cpu] = system.split("-");
const file = os === "win32" ? "perasc.exe" : "perasc";
mkdirSync(out, { recursive: true });
copyFileSync(binary, join(out, file));
chmodSync(join(out, file), 0o755);
const manifest = {
  name: `@peras/perasc-${system}`,
  version: perasc.version,
  description: `The native Peras compiler for ${system}, installed by the package perasc (decision 0062).`,
  license: perasc.license,
  os: [os],
  cpu: [cpu],
  files: [file],
  publishConfig: { access: "public" },
  repository: { type: "git", url: perasc.repository.url, directory: "npm/perasc" },
};
writeFileSync(join(out, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`staged ${manifest.name}@${manifest.version} in ${out}`);
