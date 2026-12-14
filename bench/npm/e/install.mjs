// Option E of decision 0062: perasc without npm. Reads the index of the
// release, checks its Ed25519 signature against the key pinned below, takes
// the archive of this system, checks its signature and its SHA-256 against
// the index, and writes the binary into the folder given (default ~/.peras/bin).
// Node alone: no package, nothing piped to a shell.
// Usage: node install.mjs [--dir DIR]
import { createHash, createPublicKey, verify } from "node:crypto";
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

const INDEX = "@INDEX_URL@";
const KEY = createPublicKey({
  key: Buffer.from("@PUBLIC_KEY@", "base64"),
  format: "der",
  type: "spki",
});

/** The bytes at `url`. @param {string} url */
async function get(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${String(response.status)}`);
  return Buffer.from(await response.arrayBuffer());
}

/** Fails unless `sig` signs `bytes` with the pinned key. @param {Buffer} bytes @param {Buffer} sig @param {string} what */
function signed(bytes, sig, what) {
  if (!verify(null, bytes, KEY, sig)) throw new Error(`${what}: its signature does not hold`);
}

const args = process.argv.slice(2);
const at = args.indexOf("--dir");
const dir = at >= 0 ? (args[at + 1] ?? "") : join(homedir(), ".peras", "bin");
const index = await get(INDEX);
signed(index, await get(`${INDEX}.sig`), "the index");
/** @type {{ version: string, archives: Record<string, { url: string, sha256: string }> }} */
const parsed = JSON.parse(index.toString("utf8"));
const entry = parsed.archives[`${process.platform}-${process.arch}`];
if (entry === undefined) throw new Error(`no perasc for ${process.platform} on ${process.arch}`);
const archive = await get(entry.url);
signed(archive, await get(`${entry.url}.sig`), entry.url);
const sum = createHash("sha256").update(archive).digest("hex");
if (sum !== entry.sha256)
  throw new Error(`${entry.url}: checksum ${sum}, expected ${entry.sha256}`);
mkdirSync(dir, { recursive: true });
const file = join(dir, process.platform === "win32" ? "perasc.exe" : "perasc");
writeFileSync(file, gunzipSync(archive));
chmodSync(file, 0o755);
console.log(
  `perasc ${parsed.version} written to ${file}; put ${dir} on the PATH, or set PERASC=${file}`,
);
