// The licences of the code in the native `perasc` that Peras did not write:
// the crates it is built with and the Rust standard library. MIT, Zlib,
// Unicode-3.0 and Apache-2.0 all ask that their notice travel with the binary,
// so `scripts/npm-stage.mjs` puts this text beside it (decision 0062).
// Every crate reached by a normal dependency is named, a macro's among them;
// each text is given once, with the crates that carry it. Fails on a crate
// whose licence it cannot give rather than leave it out.
//
// Usage: node scripts/third-party.mjs [--target x86_64-unknown-linux-gnu]
//        prints the text; without --target, this system's.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const root = join(import.meta.dirname, "..");

/**
 * @typedef {{ id: string, name: string, version: string, license: string | null,
 *   authors: string[], repository: string | null, source: string | null, manifest_path: string }} Crate
 * @typedef {{ id: string, deps: { pkg: string, dep_kinds: { kind: string | null }[] }[] }} Node
 * @typedef {{ packages: Crate[], resolve: { nodes: Node[] } }} Metadata
 */

/** @param {string} program @param {string[]} args */
function output(program, args) {
  const r = spawnSync(program, args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${program} ${args.join(" ")} failed:\n${r.stderr}`);
  return r.stdout;
}

/** The crates `perasc` is built with for `target`, from cargo itself. @param {string} target */
function crates(target) {
  const parsed = /** @type {unknown} */ (
    JSON.parse(
      output("cargo", [
        ...["metadata", "--locked", "--format-version", "1"],
        ...["--filter-platform", target],
      ]),
    )
  );
  const metadata = /** @type {Metadata} */ (parsed);
  const byId = new Map(metadata.packages.map((p) => [p.id, p]));
  const nodes = new Map(metadata.resolve.nodes.map((n) => [n.id, n]));
  const perasc = metadata.packages.find((p) => p.name === "perasc" && p.source === null);
  if (perasc === undefined) throw new Error("no package perasc in this workspace");
  /** @type {Set<string>} */
  const seen = new Set();
  const queue = [perasc.id];
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    if (seen.has(id)) continue;
    seen.add(id);
    for (const dep of nodes.get(id)?.deps ?? []) {
      // `null` is a normal dependency; "build" and "dev" are not in the binary.
      if (dep.dep_kinds.some((k) => k.kind === null)) queue.push(dep.pkg);
    }
  }
  return [...seen]
    .flatMap((id) => byId.get(id) ?? [])
    .filter((p) => p.source !== null)
    .sort((a, b) => a.name.localeCompare(b.name, "en") || a.version.localeCompare(b.version, "en"));
}

const licenceFile = /^(licen[cs]e|copying|notice|copyright)/i;

/**
 * The licence files a crate ships that its use in `perasc` rests on: MIT's
 * where the crate offers it, else every one but the GPL's, which no crate
 * here offers alone (`deny.toml`).
 * @param {Crate} crate
 */
function textsOf(crate) {
  const folder = dirname(crate.manifest_path);
  const files = readdirSync(folder).filter((f) => licenceFile.test(f));
  const mit = /\bMIT\b/.test(crate.license ?? "") ? files.filter((f) => /mit/i.test(f)) : [];
  const kept = mit.length > 0 ? mit : files.filter((f) => !/gpl/i.test(f));
  return kept.map((f) => readFileSync(join(folder, f), "utf8"));
}

/** @param {string} text */
const tidy = (text) =>
  text
    .replaceAll("\r", "")
    .replace(/[ \t]+$/gm, "")
    .replace(/^\n+/, "")
    .trimEnd();

/** @param {string} html */
const decoded = (html) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");

/** The crates the standard library puts in a program, listed by its toolchain's file. */
const listedInStd = ["cfg-if", "gimli", "hashbrown", "libc", "memchr", "rustc-demangle"];
/** Those that file leaves out: the notice each gives in its own MIT licence. */
const missingInStd = {
  addr2line: "Copyright (c) 2016-2018 The gimli Developers",
  adler2: "By Jonas Schievink and oyvindln",
  miniz_oxide:
    "Copyright 2013-2014 RAD Game Tools and Valve Software\n" +
    "Copyright 2010-2014 Rich Geldreich and Tenacious Software LLC\n" +
    "Copyright (c) 2017 Frommi\nCopyright (c) 2017-2024 oyvindln",
  object: "Copyright (c) 2015 The Gimli Developers",
};

/**
 * The notices of the standard library's own dependencies, from the file its
 * toolchain ships and, for those it leaves out, from the crates.
 * @param {string} grant MIT's terms
 * @returns {{ version: string, texts: { by: string, text: string }[] }}
 */
function standardLibrary(grant) {
  const version = output("rustc", ["--version"]).trim();
  const file = join(
    output("rustc", ["--print", "sysroot"]).trim(),
    "share/doc/rust/COPYRIGHT-library.html",
  );
  if (!existsSync(file)) throw new Error(`${file} is missing from the toolchain`);
  const sections = readFileSync(file, "utf8").split("<h3>📦 ").slice(1);
  for (const name of Object.keys(missingInStd)) {
    if (sections.some((s) => new RegExp(`^${name}-\\d`).test(s))) {
      throw new Error(`${file} lists ${name} now: take its notice from there`);
    }
  }
  const texts = listedInStd.flatMap((name) => {
    const found = sections.filter((s) => new RegExp(`^${name}-\\d`).test(s));
    if (found.length === 0) throw new Error(`${name} is not in ${file}: has it changed?`);
    return found.flatMap((section) => {
      const by = `${section.slice(0, section.indexOf("</h3>"))} (standard library)`;
      const files = [
        ...section.matchAll(/<summary><code>([^<]*)<\/code><\/summary>\s*<pre>([\s\S]*?)<\/pre>/g),
      ];
      const kept = files.filter(([, title]) => /mit/i.test(title ?? ""));
      if (kept.length === 0) throw new Error(`${by}: no MIT notice in ${file}`);
      return kept.map(([, , text]) => ({ by, text: decoded(text ?? "") }));
    });
  });
  for (const [name, notice] of Object.entries(missingInStd)) {
    texts.push({ by: `${name} (standard library)`, text: `${notice}\n\n${grant}` });
  }
  return { version, texts };
}

/**
 * The whole text for the binary of `target`.
 * @param {string} target a Rust target, `x86_64-unknown-linux-gnu`
 */
export function thirdParty(target) {
  /** @type {Map<string, { text: string, by: Set<string> }>} */
  const texts = new Map();
  /** @param {string} by @param {string} text */
  const add = (by, text) => {
    const key = text.replace(/\s+/g, " ").trim();
    const entry = texts.get(key) ?? { text: tidy(text), by: new Set() };
    entry.by.add(by);
    texts.set(key, entry);
  };
  const mit = readFileSync(join(root, "LICENSE-MIT"), "utf8");
  const grant = tidy(mit.slice(mit.indexOf("Permission is hereby granted")));
  const used = crates(target);
  if (used.length === 0) throw new Error("no crate found: has cargo's metadata changed?");
  for (const crate of used) {
    const own = textsOf(crate);
    for (const text of own) add(`${crate.name} ${crate.version}`, text);
    if (own.length > 0) continue;
    // Two crates under MIT ship no file: their authors, and MIT's terms.
    if (!/\bMIT\b/.test(crate.license ?? "") || crate.authors.length === 0) {
      throw new Error(`${crate.name} ${crate.version} ships no licence file`);
    }
    const authors = crate.authors.map((a) => a.replace(/\s*<[^>]*>/, "")).join(", ");
    add(`${crate.name} ${crate.version}`, `The MIT License, by ${authors}\n\n${grant}`);
  }
  const std = standardLibrary(grant);
  add(
    "The Rust standard library",
    `The MIT License, by the Rust Project's contributors (https://thanks.rust-lang.org)\n\n${grant}`,
  );
  for (const { by, text } of std.texts) add(by, text);

  const rule = "-".repeat(78);
  const list = used.map(
    (c) =>
      `${c.name} ${c.version}  ${c.license ?? "no licence given"}  ` +
      (c.repository ?? `https://crates.io/crates/${c.name}`),
  );
  return [
    "Third-party software in perasc, the Peras compiler",
    "",
    `perasc is under MIT OR Apache-2.0. Its binary for ${target} also holds the`,
    `Rust standard library (${std.version}, MIT OR Apache-2.0)`,
    `and code from the ${String(used.length)} crates below. Where one offers a choice of`,
    "licences, it is used under MIT, or under Apache-2.0 if MIT is not offered.",
    "",
    ...list,
    "",
    ...[...texts.values()].flatMap(({ text, by }) => [
      rule,
      `Used by: ${[...by].join(", ")}`,
      "",
      text,
      "",
    ]),
  ].join("\n");
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === import.meta.filename) {
  const args = process.argv.slice(2);
  if (args.length > 0 && !(args.length === 2 && args[0] === "--target")) {
    throw new Error("usage: node scripts/third-party.mjs [--target TARGET]");
  }
  const host = /^host: (.+)$/m.exec(output("rustc", ["-vV"]))?.[1];
  const target = args[1] ?? host;
  if (target === undefined) throw new Error("rustc gives no host; pass --target");
  process.stdout.write(thirdParty(target));
}
