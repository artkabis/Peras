// Decision 0062: tries the packages as a stranger meets them, before any is
// published. A registry on 127.0.0.1 gives the archives npm would give, and
// sends every other name to the public registry. In an empty folder outside
// the repository, where nothing of it can hide a missing dependency, with npm
// then with pnpm: `create peras`, install, the tests, the build, the types,
// the dev server and a module changed under it, the libraries, and the code of
// the packages' own READMEs. What must fail is seen to fail: a wrong test, an
// error in a source, a page whose Content Security Policy leaves out
// WebAssembly. Nothing is published, nothing is left behind.
//
// Usage: node scripts/npm-trial.mjs --binary target/release/perasc [options]
//          stages and packs the packages first (scripts/npm-stage.mjs), this
//          system's perasc real, the others' a stand-in that is not installed
//        node scripts/npm-trial.mjs --tarballs DIR [options]
//          the archives of DIR, the very ones to publish
//        node scripts/npm-trial.mjs --registry https://registry.npmjs.org [options]
//          once they are published: the packages as that registry gives them
//   --managers npm,pnpm      which package managers (default: both)
//   --with vite@7,vitest@4   other versions in the project, to know the range
//                            of versions the plugins work with
//   --browser                opens the page built, in PERAS_CHROMIUM or the
//                            Chromium of Playwright
//   --keep                   leaves the folder, and says where
import { Buffer } from "node:buffer";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { basename, extname, join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { folders, pack, stageAll, version as current } from "./npm-stage.mjs";

/** @type {Record<string, string>} */
const given = {};
const argv = process.argv.slice(2);
while (argv.length > 0) {
  const name = argv.shift() ?? "";
  const alone = name === "--browser" || name === "--keep";
  const value = alone ? "yes" : argv.shift();
  if (!/^--(binary|tarballs|registry|managers|with|browser|keep)$/.test(name) || !value) {
    throw new Error(
      `${name}? usage: --binary PATH, --tarballs DIR or --registry URL, then the options above`,
    );
  }
  given[name.slice(2)] = value;
}
const managers = (given.managers ?? "npm,pnpm").split(",");
const windows = process.platform === "win32";
// Its real path: macOS's is behind a link, and a runner of Windows shortens it.
const work = realpathSync.native(mkdtempSync(join(tmpdir(), "peras-trial-")));

/** @type {{ step: string, seconds: number }[]} */
const steps = [];
/** Runs a step, says it passed and in how long. @template T @param {string} step @param {() => Promise<T>} act */
async function step(step, act) {
  const from = performance.now();
  const result = await act();
  const seconds = (performance.now() - from) / 1000;
  steps.push({ step, seconds });
  console.log(`ok  ${step} (${seconds.toFixed(1)} s)`);
  return result;
}

// --- The registry -----------------------------------------------------------

/** The text of one file of an archive npm packed. @param {Buffer} tgz @param {string} path */
function inArchive(tgz, path) {
  const tar = gunzipSync(tgz);
  /** @param {number} from @param {number} length */
  const field = (from, length) =>
    tar.toString("utf8", from, from + length).replace(/\0[\s\S]*$/, "");
  for (let at = 0; at + 512 <= tar.length && tar[at] !== 0;) {
    const prefix = field(at + 345, 155);
    const name = prefix === "" ? field(at, 100) : `${prefix}/${field(at, 100)}`;
    const size = Number.parseInt(field(at + 124, 12), 8);
    if (name === `package/${path}`) return tar.toString("utf8", at + 512, at + 512 + size);
    at += 512 + Math.ceil(size / 512) * 512;
  }
  throw new Error(`no ${path} in this archive`);
}

/** The archives a registry gives of this checkout's version. @param {string} url */
async function archivesOf(url) {
  /** @param {string} from */
  const fetched = async (from) => {
    const response = await globalThis.fetch(from);
    if (!response.ok) throw new Error(`${from} answered ${String(response.status)}`);
    return response;
  };
  return Promise.all(
    folders.map(async (folder) => {
      const answer = await fetched(new URL(`${basename(folder)}/${current}`, url).href);
      const parsed = /** @type {unknown} */ (await answer.json());
      const { dist } = /** @type {{ dist: { tarball: string } }} */ (parsed);
      return Buffer.from(await (await fetched(dist.tarball)).arrayBuffer());
    }),
  );
}

/** @type {Buffer[]} */
let archives;
if (given.registry !== undefined) {
  const url = given.registry;
  archives = await step(`the archives of ${url}`, () => archivesOf(url));
} else if (given.tarballs !== undefined) {
  const from = resolve(given.tarballs);
  archives = readdirSync(from, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".tgz"))
    .map((f) => readFileSync(join(from, f)));
} else if (given.binary !== undefined) {
  const binary = resolve(given.binary);
  archives = await step("stage and pack the packages", () =>
    Promise.resolve(
      stageAll(join(work, "staged"), { [`${process.platform}-${process.arch}`]: binary }).map(
        (folder) => readFileSync(pack(folder, join(work, "tarballs"))),
      ),
    ),
  );
} else {
  throw new Error("--binary PATH, --tarballs DIR or --registry URL is needed");
}

/** @type {Map<string, Buffer>} */
const files = new Map();
/** @type {Map<string, { version: string, json: (base: string) => string, readme: string }>} */
const packages = new Map();
// Older than the day a project's `minimumReleaseAge` asks for: the trial is of
// the packages, not of the first day they are online.
const published = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();
for (const tgz of archives) {
  const parsed = /** @type {unknown} */ (JSON.parse(inArchive(tgz, "package.json")));
  const manifest = /** @type {{ name: string, version: string }} */ (parsed);
  const { name, version } = manifest;
  const file = `${name}/-/${name.replace(/^@[^/]*\//, "")}-${version}.tgz`;
  files.set(file, tgz);
  packages.set(name, {
    version,
    readme: inArchive(tgz, "README.md"),
    json: (base) =>
      JSON.stringify({
        name,
        "dist-tags": { latest: version },
        versions: {
          [version]: {
            ...manifest,
            dist: {
              tarball: base + file,
              integrity: `sha512-${createHash("sha512").update(tgz).digest("base64")}`,
              shasum: createHash("sha1").update(tgz).digest("hex"),
            },
          },
        },
        time: { created: published, modified: published, [version]: published },
      }),
  });
}
/** @param {string} name */
const packageOf = (name) => {
  const found = packages.get(name);
  if (found === undefined) throw new Error(`no archive of ${name}`);
  return found;
};
const { version } = packageOf("perasc");
const registry = createServer((request, response) => {
  const url = request.url ?? "/";
  const name = decodeURIComponent(url.slice(1).split("?", 1)[0] ?? "");
  const file = files.get(name);
  if (file !== undefined) {
    response.writeHead(200, { "content-type": "application/octet-stream" }).end(file);
  } else if (packages.has(name)) {
    response
      .writeHead(200, { "content-type": "application/json" })
      .end(packageOf(name).json(`http://${request.headers.host ?? ""}/`));
  } else {
    response.writeHead(302, { location: `https://registry.npmjs.org${url}` }).end();
  }
});
/** @param {import("node:http").Server} server @returns {Promise<string>} */
const listening = (server) =>
  new Promise((done) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address === null || typeof address === "string") throw new Error("no port");
      done(`http://127.0.0.1:${String(address.port)}/`);
    });
  });
const own = await listening(registry);
const base = given.registry === undefined ? own : new URL(given.registry).href;

// --- What a stranger types --------------------------------------------------

/**
 * This machine's settings and caches left out: no PERASC, nothing of the
 * package manager that may have started this script.
 */
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([k]) => !/^(PERASC|NODE_OPTIONS|INIT_CWD|npm_.*|pnpm_.*)$/i.test(k),
  ),
);
writeFileSync(join(work, "npmrc"), `registry=${base}\n`);
Object.assign(env, {
  CI: "true",
  NO_COLOR: "1",
  npm_config_userconfig: join(work, "npmrc"),
  npm_config_registry: base,
  npm_config_cache: join(work, "npm-cache"),
  npm_config_fund: "false",
  npm_config_audit: "false",
  npm_config_update_notifier: "false",
  pnpm_config_registry: base,
  XDG_CACHE_HOME: join(work, "cache"),
  XDG_DATA_HOME: join(work, "data"),
  XDG_STATE_HOME: join(work, "state"),
  XDG_CONFIG_HOME: join(work, "config"),
  // A folder of its own, to see that nothing is left in it.
  TMPDIR: join(work, "tmp"),
  TEMP: join(work, "tmp"),
  TMP: join(work, "tmp"),
});
mkdirSync(join(work, "tmp"));

/**
 * Runs a command; fails unless it ends as expected.
 * @param {string} cwd @param {string[]} command @param {"passes" | "fails"} [expected]
 * @returns {Promise<string>} all it printed
 */
function run(cwd, command, expected = "passes") {
  const [program = "", ...rest] = command;
  return new Promise((done, fail) => {
    // npm and pnpm are .cmd files on Windows, which only a shell starts.
    const shell = windows && program !== process.execPath;
    const child = spawn(program, rest, { cwd, env, shell, timeout: 600_000 });
    let out = "";
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding("utf8").on("data", (text) => {
        out += String(text);
      });
    }
    child.on("error", fail);
    child.on("close", (status) => {
      if ((status === 0) === (expected === "passes")) done(out);
      else fail(new Error(`${command.join(" ")} gave ${String(status)} in ${cwd}:\n${out}`));
    });
  });
}

/** @param {string} what @param {boolean} holds @param {string} [seen] */
function must(what, holds, seen = "") {
  if (!holds) throw new Error(`${what}${seen === "" ? "" : `; seen:\n${seen}`}`);
}

/** The first block of code of a README in a language. @param {string} name @param {string} language */
function example(name, language) {
  const block = new RegExp(`^\`\`\`${language}\\n([\\s\\S]*?)^\`\`\`$`, "m").exec(
    packageOf(name).readme,
  )?.[1];
  if (block === undefined) throw new Error(`the README of ${name} has no ${language} block`);
  return block;
}

/** Runs JavaScript in a new file, so that no module cache answers. */
let modules = 0;
/** @param {string} code @returns {Promise<Record<string, unknown>>} */
async function evaluated(code) {
  modules += 1;
  const file = join(work, `module-${String(modules)}.mjs`);
  writeFileSync(file, code);
  const loaded = /** @type {unknown} */ (await import(pathToFileURL(file).href));
  return /** @type {Record<string, unknown>} */ (loaded);
}

/** Node's WebAssembly, which the types of Node leave out. */
const wasmOfNode = /** @type {unknown} */ (Reflect.get(globalThis, "WebAssembly"));
/** @typedef {{ instance: { exports: Record<string, unknown> } }} Instantiated */
const webAssembly = /** @type {{ instantiate: (bytes: Uint8Array) => Promise<Instantiated> }} */ (
  wasmOfNode
);

/** `square(12)` of a module. @param {Record<string, unknown>} module */
const squared = (module) => /** @type {(n: number) => number} */ (module.square)(12);

/** Asks again until `holds`, ten seconds at most. @param {string} what @param {() => Promise<boolean>} holds */
async function until(what, holds) {
  const end = performance.now() + 10_000;
  while (!(await holds().catch(() => false))) {
    if (performance.now() > end) throw new Error(`${what}: not after ten seconds`);
    await wait(100);
  }
}

/**
 * The dev server: a module served, then served again as changed.
 * @param {string} app
 */
async function dev(app) {
  const probe = createServer();
  const port = new URL(await listening(probe)).port;
  await new Promise((done) => probe.close(done));
  const vite = join(app, "node_modules", "vite", "bin", "vite.js");
  const args = [vite, "--host", "127.0.0.1", "--port", port, "--strictPort"];
  const child = spawn(process.execPath, args, { cwd: app, env, stdio: "pipe" });
  let out = "";
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding("utf8").on("data", (text) => {
      out += String(text);
    });
  }
  const file = join(app, "src", "hello.peras");
  const source = readFileSync(file, "utf8");
  const served = async () => {
    const response = await globalThis.fetch(`http://127.0.0.1:${port}/src/hello.peras?import`);
    if (!response.ok) return 0;
    return squared(await evaluated(await response.text()));
  };
  try {
    await until("the dev server serves src/hello.peras", async () => (await served()) === 144);
    writeFileSync(file, source.replace("return n * n;", "return n * n + 1;"));
    await until("the module changed is served", async () => (await served()) === 145);
  } catch (error) {
    throw new Error(`the dev server printed:\n${out}`, { cause: error });
  } finally {
    writeFileSync(file, source);
    const closed = new Promise((done) => child.on("close", done));
    child.kill();
    await closed;
  }
}

/** Opens the page built, under two policies. @param {string} dist */
async function browser(dist) {
  const { chromium } = await import("playwright");
  let policy = "";
  /** @type {Record<string, string>} */
  const types = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm" };
  const pages = createServer((request, response) => {
    const path = join(
      dist,
      new URL(request.url ?? "/", base).pathname.replace(/\/$/, "/index.html"),
    );
    if (!path.startsWith(dist) || !existsSync(path)) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      "content-type": types[extname(path)] ?? "application/octet-stream",
      "content-security-policy": policy,
    });
    response.end(readFileSync(path));
  });
  const site = await listening(pages);
  const executablePath = process.env.PERAS_CHROMIUM;
  const chrome = await chromium.launch(executablePath === undefined ? {} : { executablePath });
  /** What the page shows under a policy. @param {string} script */
  const shown = async (script) => {
    policy = `default-src 'self'; style-src 'self' 'unsafe-inline'; img-src data:; script-src ${script}`;
    const page = await chrome.newPage();
    await page.goto(site, { waitUntil: "networkidle" });
    const text = await page.locator("#result").textContent();
    await page.close();
    return text;
  };
  try {
    const allowed = await shown("'self' 'wasm-unsafe-eval'");
    must("the page shows square(12) = 144", allowed === "square(12) = 144", String(allowed));
    const refused = await shown("'self'");
    must("a policy without WebAssembly stops it", refused !== "square(12) = 144", String(refused));
  } finally {
    await chrome.close();
    pages.close();
  }
}

/** Everything a stranger does with one package manager. @param {string} manager */
async function trial(manager) {
  const npm = manager === "npm";
  const here = join(work, manager);
  mkdirSync(here);
  const app = join(here, "my-app");
  /** A script of the project's package.json. @param {string} name @param {"passes" | "fails"} [expected] */
  const script = (name, expected) => run(app, [manager, "run", name], expected);
  /** A command of a package installed. @param {string[]} command */
  const command = (command) => run(app, npm ? ["npx", ...command] : ["pnpm", "exec", ...command]);
  const hello = join(app, "src", "hello.peras");

  await step(`${manager}: create peras my-app`, async () => {
    const out = await run(here, [
      ...(npm ? ["npm", "create", "--yes"] : ["pnpm", "create"]),
      ...["peras", "my-app"],
    ]);
    must(`it says what to type with ${manager}`, out.includes(`${manager} install`), out);
  });
  if (given.with !== undefined) {
    const file = join(app, "package.json");
    const parsed = /** @type {unknown} */ (JSON.parse(readFileSync(file, "utf8")));
    const pkg = /** @type {{ devDependencies: Record<string, string> }} */ (parsed);
    for (const spec of given.with.split(",")) {
      const [name = "", range = ""] = spec.split("@");
      must(`${name} is in the project`, name in pkg.devDependencies);
      pkg.devDependencies[name] = range;
    }
    writeFileSync(file, `${JSON.stringify(pkg, null, 2)}\n`);
  }
  await step(`${manager}: install`, () => run(app, [manager, "install"]));
  await step(`${manager}: perasc --version`, async () => {
    const out = await command(["perasc", "--version"]);
    must(`it is ${version}`, out.includes(`perasc ${version}`), out);
  });
  await step(`${manager}: the starter as it is, \`${manager} run check\` first`, () =>
    script("check"),
  );
  // Then the configurations a README shows, in place of the starter's.
  writeFileSync(join(app, "vite.config.ts"), example("vite-plugin-peras", "ts"));
  writeFileSync(join(app, "vitest.config.ts"), example("vitest-peras", "ts"));
  await step(`${manager}: the tests pass, and a wrong one fails`, async () => {
    const out = await script("test");
    must("one test passes", out.includes("1 passed"), out);
    const source = readFileSync(hello, "utf8");
    writeFileSync(hello, source.replace("toBe(144)", "toBe(143)"));
    const failed = await script("test", "fails");
    must("it says what it expected", failed.includes("expected 143, got 144"), failed);
    writeFileSync(hello, source);
  });
  await step(`${manager}: the build works, and an error stops it`, async () => {
    await script("build");
    const assets = join(app, "dist", "assets");
    const wasm = readdirSync(assets).filter((f) => f.endsWith(".wasm"));
    must("one .wasm is written", wasm.length === 1, readdirSync(assets).join("\n"));
    const { instance } = await webAssembly.instantiate(readFileSync(join(assets, wasm[0] ?? "")));
    must("its square(12) is 144", squared(instance.exports) === 144);
    const source = readFileSync(hello, "utf8");
    writeFileSync(hello, source.replace("return n * n;", "return n * m;"));
    const failed = await script("build", "fails");
    must("it names the error", /E\d{4}/.test(failed) && failed.includes("hello.peras"), failed);
    writeFileSync(hello, source);
  });
  await step(`${manager}: tsc reads the types`, () => command(["tsc", "--noEmit"]));
  await step(`${manager}: the dev server, and a module changed under it`, () => dev(app));
  await step(`${manager}: the README of perasc`, async () => {
    writeFileSync(join(app, "hello.peras"), example("perasc", "peras"));
    await command(["perasc", "build", "hello.peras", "--out", "dist"]);
    writeFileSync(join(app, "use.mjs"), example("perasc", "js"));
    const out = await run(app, [process.execPath, "use.mjs"]);
    must("it prints 144", out.trim() === "144", out);
  });
  await step(`${manager}: the libraries, by their READMEs`, async () => {
    const libraries = ["dates-peras", "framebuffer-peras", "random-peras"];
    await run(app, [manager, npm ? "install" : "add", ...libraries]);
    for (const name of libraries) {
      writeFileSync(join(app, `${name}.peras`), example(name, "peras"));
      await command(["perasc", "build", `${name}.peras`, "--out", name]);
      must(`${name}.wasm is written`, existsSync(join(app, name, `${name}.wasm`)));
    }
  });
  await step(`${manager}: peras alone, by its README`, async () => {
    const alone = join(here, "alone");
    mkdirSync(alone);
    writeFileSync(
      join(alone, "package.json"),
      '{ "name": "alone", "private": true, "type": "module" }\n',
    );
    writeFileSync(join(alone, "mean.peras"), example("peras", "peras"));
    writeFileSync(
      join(alone, "use.mjs"),
      'import { mean } from "./dist/mean.js";\nconsole.log(mean([1, 2, 6]));\n',
    );
    await run(alone, [manager, npm ? "install" : "add", "peras"]);
    await run(alone, [...(npm ? ["npx"] : ["pnpm", "exec"]), "perasc", "build", "mean.peras"]);
    const out = await run(alone, [process.execPath, "use.mjs"]);
    must("the mean of 1, 2 and 6 is 3", out.trim() === "3", out);
  });
  if (given.browser !== undefined) {
    await step(`${manager}: the page, in a browser`, async () => {
      await script("build");
      await browser(join(app, "dist"));
    });
  }
}

try {
  console.log(
    `perasc ${version} on ${process.platform}-${process.arch}, Node ${process.versions.node}, ` +
      `${String(packages.size)} packages${given.with === undefined ? "" : `, ${given.with}`}`,
  );
  // Together, each in its own folder; a failure waits for the other's end.
  const results = await Promise.allSettled(managers.map(trial));
  for (const result of results) if (result.status === "rejected") throw result.reason;
  await step("nothing of Peras is left in the temporary folder", () => {
    const left = readdirSync(join(work, "tmp")).filter((f) => f.includes("peras"));
    must("it is empty", left.length === 0, left.join("\n"));
    return Promise.resolve();
  });
  console.log(`all ${String(steps.length)} steps pass`);
} finally {
  registry.close();
  registry.closeAllConnections();
  if (given.keep !== undefined) console.log(`kept: ${work}`);
  else {
    try {
      rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
    } catch (error) {
      // Windows keeps a file that a program ending still holds: said, not failed.
      console.log(`left behind: ${work} (${error instanceof Error ? error.message : "?"})`);
    }
  }
}
