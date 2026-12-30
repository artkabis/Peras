// Draws the banner that opens each README and leads to the site: the logo as it
// is, turning, beside the name, what Peras is in one line, and a button. One in
// each language, docs/assets/banner.<lang>.svg.
//   node scripts/banner.mjs [--check]
// `--check` writes nothing, and fails when a banner is not what this draws or
// when a README does not open with its own.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://artkabis.github.io/Peras/";
const LANGS = {
  en: {
    readme: "README.md",
    site: SITE,
    lines: ["TypeScript’s syntax,", "Rust’s rigour."],
    open: "Open the site",
  },
  fr: {
    readme: "README.fr.md",
    site: `${SITE}fr/`,
    lines: ["La syntaxe de TypeScript,", "la rigueur de Rust."],
    open: "Ouvrir le site",
  },
};

const [WIDE, HIGH] = [820, 270];
const SERIF = `'Iowan Old Style','Palatino Linotype',Palatino,'Noto Serif',Georgia,'Times New Roman',serif`;
const SANS = `Inter,system-ui,-apple-system,'Segoe UI',Roboto,'Noto Sans',sans-serif`;

/** Grains of the site's night, the same at each drawing. */
function grains() {
  let seed = 20261230;
  const next = () => {
    // The step of Lehmer's generator, exact in the 2⁵³ of a number.
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: 150 }, () => {
    const [x, y, r, o] = [next() * WIDE, next() * HIGH, 0.35 + next() * 0.75, 0.12 + next() * 0.5];
    const fire = next() < 0.16;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}" opacity="${o.toFixed(2)}"${fire ? ` fill="#f6a27a"` : ""}/>`;
  }).join("");
}

/** @param {keyof typeof LANGS} lang */
function banner(lang) {
  const { lines, open } = LANGS[lang];
  const logo = readFileSync(join(root, "packages/vscode-peras/media/logo.svg"), "utf8")
    .replace(/<svg[^>]*>/, `<svg x="556" y="13" width="244" height="244" viewBox="0 0 200 200">`)
    .replace(/<!--[\s\S]*?-->\n?/g, "")
    .replace(/\s*<title>[^<]*<\/title>/, "")
    .trim();
  const said = `Peras. ${lines.join(" ")} ${open}.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${String(WIDE)}" height="${String(HIGH)}" viewBox="0 0 ${String(WIDE)} ${String(HIGH)}" role="img" aria-label="${said}">
<!-- Drawn by scripts/banner.mjs; do not edit by hand. -->
<defs><radialGradient id="night" cx="0.83" cy="0.5" r="0.62"><stop offset="0" stop-color="#38bdf8" stop-opacity="0.13"/><stop offset="1" stop-color="#38bdf8" stop-opacity="0"/></radialGradient><clipPath id="edge"><rect width="${String(WIDE)}" height="${String(HIGH)}" rx="18"/></clipPath></defs>
<g clip-path="url(#edge)"><rect width="${String(WIDE)}" height="${String(HIGH)}" fill="#0b0c10"/><rect width="${String(WIDE)}" height="${String(HIGH)}" fill="url(#night)"/><g fill="#eef3f7">${grains()}</g></g>
${logo}
<g fill="#eef3f7" font-family="${SERIF}"><text x="44" y="94" font-size="78" letter-spacing="-1">Peras</text>${lines
    .map((line, i) => `<text x="46" y="${String(137 + 34 * i)}" font-size="28">${line}</text>`)
    .join("")}</g>
<rect x="46" y="197" width="204" height="46" rx="23" fill="#eef3f7"/>
<text x="70" y="226.500" font-family="${SANS}" font-size="19" font-weight="600" fill="#0b0c10">${open}</text>
<path d="M211 220h17m-6.500-6.500 6.500 6.500-6.500 6.500" fill="none" stroke="#0b0c10" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>
<text x="268" y="226" font-family="${SANS}" font-size="16" fill="#aab4be">artkabis.github.io/Peras</text>
</svg>
`;
}

const check = process.argv.includes("--check");
const wrong = [];
for (const lang of /** @type {(keyof typeof LANGS)[]} */ (Object.keys(LANGS))) {
  const path = `docs/assets/banner.${lang}.svg`;
  const drawn = banner(lang);
  if (check) {
    let held = "";
    try {
      held = readFileSync(join(root, path), "utf8");
    } catch {
      // Told below: it is not there.
    }
    if (held !== drawn) wrong.push(`${path} is not what scripts/banner.mjs draws`);
  } else writeFileSync(join(root, path), drawn);
  const { readme, site } = LANGS[lang];
  const opening = readFileSync(join(root, readme), "utf8").slice(0, 400);
  if (!opening.startsWith(`<p align="center"><a href="${site}"><img src="${path}"`))
    wrong.push(`${readme} does not open with its banner, a link to ${site}`);
}
if (wrong.length > 0) {
  console.error(wrong.join("\n"));
  if (check) process.exit(1);
} else console.log("banners: one opens each README, and leads to the site.");
