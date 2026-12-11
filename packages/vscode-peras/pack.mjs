// Packs the extension into a .vsix with Node alone (decision 0061): a zip of
// the manifest VS Code reads and the extension's files, nothing else. The
// bench runner, the sources and the configuration stay out.
//
// Usage: node pack.mjs [--grammar-only] [--out file.vsix]
//        --grammar-only: option C of decision 0061, highlighting alone.
import { Buffer } from "node:buffer";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateRawSync } from "node:zlib";

const here = import.meta.dirname;
const grammarOnly = process.argv.includes("--grammar-only");
const at = process.argv.indexOf("--out");
/** @typedef {{ name: string, displayName: string, version: string, publisher: string, description: string, engines: { vscode: string }, license: string, main?: string, contributes: Record<string, unknown>, activationEvents?: string[], devDependencies?: unknown, scripts?: unknown }} Manifest */
/** @type {unknown} */
const parsed = JSON.parse(readFileSync(join(here, "package.json"), "utf8"));
const manifest = /** @type {Manifest} */ (parsed);
const out =
  at > 0
    ? (process.argv[at + 1] ?? "")
    : join(here, "dist", `${manifest.name}-${manifest.version}.vsix`);

const shipped = grammarOnly
  ? [
      "language-configuration.json",
      "dist/peras.tmLanguage.json",
      "media/icon.png",
      "media/logo.svg",
      "README.md",
      "LICENSE-MIT",
      "LICENSE-APACHE",
    ]
  : [
      "language-configuration.json",
      "dist/peras.tmLanguage.json",
      // The extension and the chunks it requires; the bench runner stays out.
      ...readdirSync(join(here, "dist"))
        .filter((f) => f.endsWith(".cjs") && f !== "bench.cjs")
        .map((f) => `dist/${f}`),
      "media/icon.png",
      "README.md",
      "LICENSE-MIT",
      "LICENSE-APACHE",
    ];

/** The manifest as shipped: no development fields; option C without code. */
const packed = { ...manifest };
delete packed.devDependencies;
delete packed.scripts;
if (grammarOnly) {
  delete packed.main;
  delete packed.activationEvents;
  packed.contributes = {
    languages: manifest.contributes.languages,
    grammars: manifest.contributes.grammars,
  };
}

/** @param {string} path */
const source = (path) =>
  path.startsWith("LICENSE")
    ? readFileSync(join(here, "../..", path))
    : readFileSync(join(here, path));

/** @type {[string, Uint8Array][]} */
const files = [
  [
    "extension.vsixmanifest",
    Buffer.from(`<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
  <Metadata>
    <Identity Language="en-US" Id="${manifest.name}" Version="${manifest.version}" Publisher="${manifest.publisher}"/>
    <DisplayName>${manifest.displayName}</DisplayName>
    <Description xml:space="preserve">${manifest.description.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</Description>
    <Categories>Programming Languages</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="${manifest.engines.vscode}"/>
      <Property Id="Microsoft.VisualStudio.Services.Branding.Color" Value="#04070d"/>
      <Property Id="Microsoft.VisualStudio.Services.Branding.Theme" Value="dark"/>
    </Properties>
    <License>extension/LICENSE-MIT</License>
    <Icon>extension/media/icon.png</Icon>
  </Metadata>
  <Installation><InstallationTarget Id="Microsoft.VisualStudio.Code"/></Installation>
  <Dependencies/>
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE-MIT" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Icons.Default" Path="extension/media/icon.png" Addressable="true"/>
  </Assets>
</PackageManifest>
`),
  ],
  [
    "[Content_Types].xml",
    Buffer.from(`<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension=".json" ContentType="application/json"/>
  <Default Extension=".cjs" ContentType="application/javascript"/>
  <Default Extension=".png" ContentType="image/png"/>
  <Default Extension=".svg" ContentType="image/svg+xml"/>
  <Default Extension=".md" ContentType="text/markdown"/>
  <Default Extension=".vsixmanifest" ContentType="text/xml"/>
  <Default Extension="" ContentType="text/plain"/>
</Types>
`),
  ],
  ["extension/package.json", Buffer.from(`${JSON.stringify(packed, null, 2)}\n`)],
  ...shipped.map(
    (path) => /** @type {[string, Uint8Array]} */ ([`extension/${path}`, source(path)]),
  ),
];

/** CRC-32 of a zip entry. @param {Uint8Array} bytes */
function crc32(bytes) {
  let crc = ~0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

/** @type {Buffer[]} */
const parts = [];
/** @type {Buffer[]} */
const central = [];
let offset = 0;
for (const [name, bytes] of files) {
  const data = deflateRawSync(bytes, { level: 9 });
  const crc = crc32(bytes);
  const path = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(0x00210000, 10);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(bytes.length, 22);
  local.writeUInt16LE(path.length, 26);
  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50, 0);
  entry.writeUInt16LE(20, 4);
  entry.writeUInt16LE(20, 6);
  entry.writeUInt16LE(0x0800, 8);
  entry.writeUInt16LE(8, 10);
  entry.writeUInt32LE(0x00210000, 12);
  entry.writeUInt32LE(crc, 16);
  entry.writeUInt32LE(data.length, 20);
  entry.writeUInt32LE(bytes.length, 24);
  entry.writeUInt16LE(path.length, 28);
  entry.writeUInt32LE(offset, 42);
  parts.push(local, path, data);
  central.push(entry, path);
  offset += local.length + path.length + data.length;
}
const directory = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(files.length, 8);
end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(directory.length, 12);
end.writeUInt32LE(offset, 16);
writeFileSync(out, Buffer.concat([...parts, directory, end]));
console.log(`${out}: ${String(statSync(out).size)} bytes, ${String(files.length)} files`);
