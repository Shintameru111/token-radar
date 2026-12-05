// Deterministic entry point for the ReSignal snapshot competition build.
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { boardIssue as validateBoard, buildRadar as rankProtocols, dataScript as makeClientData, parseSnapshot as readSnapshot } from "./lib/model.ts";
import { buildSnapshotAudit } from "./lib/audit.ts";
import { buildDossier as assembleDossier } from "./vendor/makefun-board.ts";

const repository = fileURLToPath(new URL(".", import.meta.url));
const cliArgs = process.argv.slice(2);

function option(name: string, fallback: string): string {
  const at = cliArgs.indexOf(`--${name}`);
  if (at >= 0 && cliArgs[at + 1]) return cliArgs[at + 1]!;
  const inline = cliArgs.find((value) => value.startsWith(`--${name}=`));
  return inline ? inline.slice(name.length + 3) : fallback;
}

function copyFlatFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith(".")) continue;
    const source = join(from, name);
    const entry = lstatSync(source);
    if (entry.isSymbolicLink()) throw new Error(`Dashboard entry must not be a symbolic link: ${name}`);
    if (!entry.isFile()) continue;
    copyFileSync(source, join(to, name));
    copied.push(name);
  }
  return copied;
}
function imageDimensions(bytes: Buffer): { width: number; height: number } | null {
  if (bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 4 < bytes.length) {
    if (bytes[offset] !== 0xff) { offset++; continue; }
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++]!;
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker >= 0xd0 && marker <= 0xd7) continue;
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length) return null;
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      return { height: bytes.readUInt16BE(offset + 3), width: bytes.readUInt16BE(offset + 5) };
    }
    offset += length;
  }
  return null;
}

function checkDashboardSource(directory: string): void {
  const files: string[] = [];
  function collect(folder: string, relative = ""): void {
    for (const name of readdirSync(folder).sort()) {
      const path = join(folder, name);
      const rel = relative ? join(relative, name) : name;
      const entry = lstatSync(path);
      if (entry.isSymbolicLink()) throw new Error(`Dashboard entry must not be a symbolic link: ${rel}`);
      const stat = statSync(path);
      if (stat.isDirectory()) {
        if (name.startsWith(".")) throw new Error(`Dashboard directory starts with a dot: ${rel}`);
        collect(path, rel);
      } else if (stat.isFile()) {
        if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
          throw new Error(`Dashboard file has an unsupported name: ${rel}`);
        }
        files.push(rel);
      } else {
        throw new Error(`Dashboard entry is not a regular file: ${rel}`);
      }
    }
  }
  collect(directory);
  let total = 0;
  for (const relative of files) {
    const bytes = readFileSync(join(directory, relative));
    total += bytes.byteLength;
    const source = bytes.toString("utf8");
    const lower = relative.toLowerCase();
    const isHtml = lower.endsWith(".html");
    const isCss = lower.endsWith(".css");
    const isScript = lower.endsWith(".js") || lower.endsWith(".mjs");
    const remoteAttribute = isHtml && /=\s*(?:"https?:\/\/[^"]*"|'https?:\/\/[^']*'|https?:\/\/[^\s>]+)/i.test(source);
    const remoteCss = isCss && /https?:\/\//i.test(source);
    const remoteImport = /\bimport\s*(?:\(\s*["']https?:\/\/|["']https?:\/\/|[\s\S]*?\bfrom\s*["'])|\bexport\s+[^;]*?\bfrom\s*["']https?:\/\/|\brequire\s*\(\s*["']https?:\/\//i;
    const inlineStyle = isHtml && Array.from(source.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)).some((match) => /https?:\/\//i.test(match[1] ?? ""));
    const inlineImport = isHtml && Array.from(source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)).some((match) => remoteImport.test(match[1] ?? ""));
    const remoteRequest = isScript && (
      /\b(?:fetch|sendBeacon|WebSocket|EventSource)\s*\([^)]{0,512}https?:\/\//i.test(source)
      || /\bXMLHttpRequest\b[\s\S]{0,512}?\.\s*open\s*\([^)]*https?:\/\//i.test(source)
    );
    if (remoteAttribute || remoteCss || (isScript && remoteImport.test(source)) || remoteRequest || inlineStyle || inlineImport) {
      throw new Error(`Dashboard source references a remote network address: ${relative}`);
    }
  }
  if (files.length > 400 || total > 4_194_304) {
    throw new Error(`Dashboard exceeds competition limits: ${files.length} files, ${total} bytes`);
  }
  if (total > 65_536) {
    process.stderr.write(`Note: dashboard assets total ${total} bytes. The dossier's readable source excerpt is capped at 65,536 bytes; the full dashboard files are still copied intact into dashboard/. This affects how much source appears in the dossier text, not the deployed dashboard payload.\n`);
  }
}


const inputReference = option("input", "/input");
const snapshotPath = inputReference.endsWith(".json")
  ? inputReference
  : join(inputReference, "snapshot.json");
if (!existsSync(snapshotPath)) {
  process.stderr.write(`ReSignal needs the sealed snapshot at ${snapshotPath}; pass --input <file-or-directory>.\n`);
  process.exit(2);
}

const destination = option("output", process.env.MAKEFUN_OUTPUT_DIR ?? "/output");
const snapshot = readSnapshot(readFileSync(snapshotPath, "utf8"));
const { board: rankedRows, radar: dashboardData } = rankProtocols(snapshot);
const validationIssue = validateBoard(rankedRows, snapshot);
if (validationIssue) {
  process.stderr.write(`The ranked board did not satisfy its invariants: ${validationIssue}\n`);
  process.exit(1);
}

const snapshotAudit = buildSnapshotAudit(snapshot, rankedRows, dashboardData.live_size);
mkdirSync(destination, { recursive: true });
writeFileSync(join(destination, "board.json"), `${JSON.stringify({ rows: rankedRows })}\n`);
writeFileSync(join(destination, "data.js"), `${makeClientData(dashboardData)}\nwindow.RADAR_AUDIT = ${JSON.stringify(snapshotAudit)};\n`);

// Validate the repository source before copying: copying a symlink would otherwise turn its target
// into an ordinary file and hide the forbidden source entry from the output-side audit.
checkDashboardSource(join(repository, "dashboard"));
const dashboardFiles = copyFlatFiles(join(repository, "dashboard"), join(destination, "dashboard"));
const evidenceFiles = copyFlatFiles(join(repository, "screenshots"), join(destination, "screenshots"));
if (!dashboardFiles.includes("index.html")
  || !dashboardFiles.some((name) => name.endsWith(".css"))
  || !dashboardFiles.some((name) => name.endsWith(".js"))) {
  process.stderr.write("The competition dashboard must include index.html, at least one .css file and at least one .js file.\n");
  process.exit(1);
}
if (evidenceFiles.length < 3 || evidenceFiles.length > 4) {
  process.stderr.write(`Provide three or four board, detail and filtered screenshots; found ${evidenceFiles.length}.\n`);
  process.exit(1);
}
for (const filename of evidenceFiles) {
  const imagePath = join(destination, "screenshots", filename);
  if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(filename) || statSync(imagePath).size > 524_288) {
    process.stderr.write(`Screenshot ${filename} has an unsupported name or exceeds 512 KiB.\n`);
    process.exit(1);
  }
  const dimensions = imageDimensions(readFileSync(imagePath));
  if (!dimensions) {
    process.stderr.write(`Screenshot ${filename} is not a complete PNG or JPEG.\n`);
    process.exit(1);
  }
  const longSide = Math.max(dimensions.width, dimensions.height);
  const shortSide = Math.min(dimensions.width, dimensions.height);
  if (longSide > 1440 || shortSide < 800) {
    process.stderr.write(`Screenshot ${filename} is ${dimensions.width}×${dimensions.height}; expected long side ≤1440 and short side ≥800.\n`);
    process.exit(1);
  }
}
checkDashboardSource(join(destination, "dashboard"));

const dossierOptions = {
  text_max_bytes: 65_536,
  screenshots: { max: 4, max_bytes: 524_288 },
  dashboard: { max_files: 400, max_bytes: 4_194_304 },
};
const dossier = assembleDossier(destination, dossierOptions);
const dossierBytes = Buffer.byteLength(dossier, "utf8");
if (dossierBytes > 1_572_864) {
  process.stderr.write(`Dossier is ${dossierBytes} bytes; the competition limit is 1.5 MiB. Reduce screenshot payloads before submission.\n`);
  process.exit(1);
}
writeFileSync(join(destination, "dossier.json"), dossier);
writeFileSync(join(destination, "audit.json"), `${JSON.stringify(snapshotAudit, null, 2)}\n`);
process.stdout.write(`ReSignal wrote ${rankedRows.length} ranked rows from ${snapshot.protocols.length} protocols.\n`);

