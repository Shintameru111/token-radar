// Deterministic entry point for the Token Radar snapshot competition.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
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
    if (!statSync(source).isFile()) continue;
    copyFileSync(source, join(to, name));
    copied.push(name);
  }
  return copied;
}

const inputReference = option("input", "/input");
const snapshotPath = inputReference.endsWith(".json")
  ? inputReference
  : join(inputReference, "snapshot.json");
if (!existsSync(snapshotPath)) {
  process.stderr.write(`Token Radar needs the sealed snapshot at ${snapshotPath}; pass --input <file-or-directory>.\n`);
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

const dashboardFiles = copyFlatFiles(join(repository, "dashboard"), join(destination, "dashboard"));
const evidenceFiles = copyFlatFiles(join(repository, "screenshots"), join(destination, "screenshots"));
if (dashboardFiles.length < 3) {
  process.stderr.write("The static dashboard needs its HTML, styles and client script.\n");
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
}

const dossierOptions = {
  text_max_bytes: 65_536,
  screenshots: { max: 4, max_bytes: 524_288 },
  dashboard: { max_files: 400, max_bytes: 4_194_304 },
};
const dossier = assembleDossier(destination, dossierOptions);
writeFileSync(join(destination, "dossier.json"), dossier);
writeFileSync(join(destination, "audit.json"), `${JSON.stringify(snapshotAudit, null, 2)}\n`);
process.stdout.write(`Token Radar wrote ${rankedRows.length} ranked rows from ${snapshot.protocols.length} protocols.\n`);
