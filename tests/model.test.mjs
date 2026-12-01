import test from "node:test";
import assert from "node:assert/strict";
import { parseSnapshot, SnapshotError } from "../lib/model.ts";

function fixture() {
  return {
    as_of: "2026-11-30",
    source: "competition fixture",
    floor_usd: 1,
    watchlist: ["alpha"],
    protocols: [{
      slug: "alpha",
      name: "Alpha Protocol",
      category: "DEX",
      chains: ["Ethereum"],
      tvl_usd: 1_000_000,
      change_7d: 2.5,
      mcap_usd: null,
      listed_at: "2025-01-01",
      gecko_id: null,
      symbol: null
    }]
  };
}

const parse = (value) => parseSnapshot(JSON.stringify(value));

test("accepts a complete, internally consistent snapshot", () => {
  const snapshot = parse(fixture());
  assert.equal(snapshot.protocols.length, 1);
  assert.deepEqual(snapshot.watchlist, ["alpha"]);
});

test("rejects impossible calendar dates", () => {
  const value = fixture();
  value.as_of = "2026-02-30";
  assert.throws(() => parse(value), SnapshotError);
});

test("rejects duplicate protocol slugs", () => {
  const value = fixture();
  value.protocols.push({ ...value.protocols[0] });
  assert.throws(() => parse(value), /duplicate protocol slug/);
});

test("requires explicit token identifiers so missing data is not mistaken for pre-token status", () => {
  const value = fixture();
  delete value.protocols[0].gecko_id;
  assert.throws(() => parse(value), /must explicitly provide gecko_id/);
});

test("rejects duplicate or unknown watchlist entries", () => {
  const duplicate = fixture();
  duplicate.watchlist = ["alpha", "alpha"];
  assert.throws(() => parse(duplicate), /duplicate slugs/);

  const unknown = fixture();
  unknown.watchlist = ["missing-protocol"];
  assert.throws(() => parse(unknown), /unknown protocol slugs/);
});

test("rejects negative TVL and invalid listed dates", () => {
  const negativeTvl = fixture();
  negativeTvl.protocols[0].tvl_usd = -1;
  assert.throws(() => parse(negativeTvl), /invalid TVL/);

  const invalidDate = fixture();
  invalidDate.protocols[0].listed_at = "2025-02-31";
  assert.throws(() => parse(invalidDate), /invalid listed_at date/);
});
