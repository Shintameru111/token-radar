import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const repository = resolve(new URL("..", import.meta.url).pathname);
const node = process.execPath;

function fixture() {
  const protocols = Array.from({ length: 100 }, (_, index) => ({
    slug: `protocol-${String(index + 1).padStart(3, "0")}`,
    name: `Protocol ${String(index + 1).padStart(3, "0")}`,
    category: index % 3 === 0 ? "DEX" : index % 3 === 1 ? "Lending" : "Infrastructure",
    chains: ["Ethereum"],
    tvl_usd: 100_000_000 + index * 1_000_000,
    change_7d: (index % 21) - 10,
    mcap_usd: null,
    listed_at: "2025-01-01",
    gecko_id: null,
    symbol: null
  }));

  return {
    as_of: "2026-11-30",
    source: "synthetic CI fixture; not competition data",
    floor_usd: 50_000_000,
    protocols,
    watchlist: protocols.slice(0, 40).map((protocol) => protocol.slug)
  };
}

function build(input, output) {
  execFileSync(node, [
    "--experimental-strip-types",
    "--experimental-default-type=module",
    join(repository, "main.ts"),
    "--input", input,
    "--output", output
  ], { cwd: repository, stdio: "pipe" });
}

test("full generator produces a valid, deterministic dossier and board", () => {
  const workspace = mkdtempSync(join(tmpdir(), "resignal-build-"));
  try {
    const input = join(workspace, "snapshot.json");
    const first = join(workspace, "first");
    const second = join(workspace, "second");
    writeFileSync(input, JSON.stringify(fixture()));

    build(input, first);
    build(input, second);

    const boardText = readFileSync(join(first, "board.json"), "utf8");
    const board = JSON.parse(boardText);
    assert.equal(board.rows.length, 100);
    assert.deepEqual(
      fixture().watchlist.filter((slug) => !board.rows.some((row) => row.slug === slug)),
      []
    );
    assert.deepEqual(
      board.rows.map((row) => row.rank),
      Array.from({ length: 100 }, (_, index) => index + 1)
    );
    assert.ok(board.rows.every((row) =>
      row.farm_steps.length >= 3 &&
      row.farm_steps.length <= 12 &&
      row.farm_steps.every((step) => step.trim().length >= 20 && step.trim().length <= 600)
    ));

    for (const filename of ["board.json", "data.js", "audit.json", "dossier.json"]) {
      assert.deepEqual(
        readFileSync(join(first, filename)),
        readFileSync(join(second, filename)),
        `${filename} must be byte-for-byte deterministic`
      );
    }

    const dossier = JSON.parse(readFileSync(join(first, "dossier.json"), "utf8"));
    assert.equal(dossier.schema, "makefun/dossier/v1");
    assert.equal(dossier.images.length, 3);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});
