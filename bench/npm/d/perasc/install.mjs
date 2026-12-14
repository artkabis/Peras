// Option D of decision 0062: at install, download the binary of this system
// named in release.json, check its SHA-256, and put it in place of bin/perasc.
import { createHash } from "node:crypto";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";

/** @type {{ binaries: Record<string, { url: string, sha256: string }> }} */
const release = JSON.parse(readFileSync(new URL("./release.json", import.meta.url), "utf8"));
const target = release.binaries[`${process.platform}-${process.arch}`];
if (target === undefined) {
  throw new Error(`perasc has no binary for ${process.platform} on ${process.arch}`);
}
const response = await fetch(target.url);
if (!response.ok) throw new Error(`${target.url}: ${String(response.status)}`);
const bytes = Buffer.from(await response.arrayBuffer());
const sum = createHash("sha256").update(bytes).digest("hex");
if (sum !== target.sha256) throw new Error(`perasc: checksum ${sum}, expected ${target.sha256}`);
const out = new URL("./bin/perasc", import.meta.url);
writeFileSync(out, bytes);
chmodSync(out, 0o755);
