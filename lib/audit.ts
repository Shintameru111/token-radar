export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
}

export interface RadarSnapshot {
  as_of: string;
  source?: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface RankedProtocol extends SnapshotProtocol {
  rank: number;
  token_status: string;
  age_days: number | null;
  implied_value_usd: number;
}

type CountValue = { label: string; count: number; share: number };
type Aggregate = { label: string; count: number; tvl_usd: number; implied_value_usd: number };

const percent = (part: number, whole: number): number => whole === 0 ? 0 : Number((part / whole * 100).toFixed(2));
const money = (amount: number): number => Number.isFinite(amount) ? Math.round(amount) : 0;

function countsFor<T>(values: T[], label: (value: T) => string): CountValue[] {
  const counts = new Map<string, number>();
  for (const value of values) {
    const key = label(value).trim() || "Unclassified";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const total = values.length;
  return [...counts.entries()]
    .map(([name, count]) => ({ label: name, count, share: percent(count, total) }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label));
}

function aggregateBy<T>(values: T[], label: (value: T) => string, amount: (value: T) => number, score: (value: T) => number): Aggregate[] {
  const totals = new Map<string, Aggregate>();
  for (const value of values) {
    const name = label(value).trim() || "Unclassified";
    const current = totals.get(name) ?? { label: name, count: 0, tvl_usd: 0, implied_value_usd: 0 };
    current.count += 1;
    current.tvl_usd += amount(value);
    current.implied_value_usd += score(value);
    totals.set(name, current);
  }
  return [...totals.values()]
    .map((row) => ({ ...row, tvl_usd: money(row.tvl_usd), implied_value_usd: money(row.implied_value_usd) }))
    .sort((left, right) => right.implied_value_usd - left.implied_value_usd || left.label.localeCompare(right.label));
}

function rangeBuckets(rows: RankedProtocol[], value: (row: RankedProtocol) => number | null, edges: Array<{ label: string; min: number; max: number }>): CountValue[] {
  const assigned = new Map(edges.map((edge) => [edge.label, 0]));
  let unknown = 0;
  for (const row of rows) {
    const sample = value(row);
    if (sample === null || !Number.isFinite(sample)) {
      unknown += 1;
      continue;
    }
    const bucket = edges.find((edge) => sample >= edge.min && sample < edge.max);
    if (bucket) assigned.set(bucket.label, (assigned.get(bucket.label) ?? 0) + 1);
    else unknown += 1;
  }
  const denominator = rows.length;
  const result = edges.map(({ label }) => {
    const count = assigned.get(label) ?? 0;
    return { label, count, share: percent(count, denominator) };
  });
  if (unknown) result.push({ label: "Unknown", count: unknown, share: percent(unknown, denominator) });
  return result;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const ordered = [...values].sort((left, right) => left - right);
  const middle = Math.floor(ordered.length / 2);
  const center = ordered[middle]!;
  return money(ordered.length % 2 ? center : (ordered[middle - 1]! + center) / 2);
}

function watchlistAudit(snapshot: RadarSnapshot, bySlug: Map<string, RankedProtocol>) {
  const items = snapshot.watchlist.map((slug) => {
    const match = bySlug.get(slug);
    return {
      slug,
      found: Boolean(match),
      rank: match?.rank ?? null,
      implied_value_usd: match ? money(match.implied_value_usd) : null,
    };
  });
  const present = items.filter((item) => item.found).length;
  return {
    total: items.length,
    present,
    missing: items.length - present,
    coverage_pct: percent(present, items.length),
    protocols: items.sort((left, right) => (left.rank ?? Number.MAX_SAFE_INTEGER) - (right.rank ?? Number.MAX_SAFE_INTEGER)),
  };
}

function validateRows(snapshot: RadarSnapshot, rows: RankedProtocol[]) {
  const seen = new Set<string>();
  const duplicates: string[] = [];
  const badTvl: string[] = [];
  const badGrowth: string[] = [];
  const badAge: string[] = [];
  const badRank: string[] = [];
  const badValue: string[] = [];
  for (const row of rows) {
    if (seen.has(row.slug)) duplicates.push(row.slug);
    seen.add(row.slug);
    if (!Number.isFinite(row.tvl_usd) || row.tvl_usd <= 0) badTvl.push(row.slug);
    if (row.change_7d !== null && !Number.isFinite(row.change_7d)) badGrowth.push(row.slug);
    if (row.age_days !== null && (!Number.isFinite(row.age_days) || row.age_days < 0)) badAge.push(row.slug);
    if (!Number.isInteger(row.rank) || row.rank < 1) badRank.push(row.slug);
    if (!Number.isFinite(row.implied_value_usd) || row.implied_value_usd < 0) badValue.push(row.slug);
  }
  const known = new Set(snapshot.protocols.map((protocol) => protocol.slug));
  const foreignRows = rows.map((row) => row.slug).filter((slug) => !known.has(slug));
  const watchlist = watchlistAudit(snapshot, new Map(rows.map((row) => [row.slug, row])));
  return {
    duplicate_slugs: [...new Set(duplicates)].sort(),
    non_positive_tvl: badTvl.sort(),
    invalid_growth: badGrowth.sort(),
    invalid_age: badAge.sort(),
    invalid_rank: badRank.sort(),
    invalid_implied_value: badValue.sort(),
    rows_missing_from_snapshot: [...new Set(foreignRows)].sort(),
    watchlist_missing_from_board: watchlist.protocols.filter((item) => !item.found).map((item) => item.slug),
    rank_sequence_is_contiguous: rows.every((row, index) => row.rank === index + 1),
  };
}

export function buildSnapshotAudit(snapshot: RadarSnapshot, rows: RankedProtocol[], liveTokenCount: number) {
  const preTokenRows = rows.filter((row) => row.token_status === "pre-token");
  const valueTotals = preTokenRows.map((row) => row.implied_value_usd).filter(Number.isFinite);
  const sumValue = valueTotals.reduce((total, amount) => total + amount, 0);
  const firstTenValue = preTokenRows.slice(0, 10).reduce((total, row) => total + row.implied_value_usd, 0);
  const bySlug = new Map(rows.map((row) => [row.slug, row]));
  const swings = preTokenRows.filter((row) => row.change_7d !== null).slice().sort((left, right) => (right.change_7d ?? 0) - (left.change_7d ?? 0));
  const sortedValues = [...valueTotals].sort((left, right) => left - right);
  const splitPoint = Math.floor(sortedValues.length / 2);
  const scoreQuantiles = [
    { percentile: 25, implied_value_usd: median(sortedValues.slice(0, splitPoint)) },
    { percentile: 50, implied_value_usd: median(sortedValues) },
    { percentile: 75, implied_value_usd: median(sortedValues.slice(Math.ceil(sortedValues.length / 2))) },
  ];

  const chainRows = aggregateBy(
    preTokenRows.flatMap((row) => row.chains.map((chain) => ({ ...row, chain }))),
    (row) => row.chain,
    (row) => row.tvl_usd,
    (row) => row.implied_value_usd,
  );
  const categoryRows = aggregateBy(preTokenRows, (row) => row.category, (row) => row.tvl_usd, (row) => row.implied_value_usd);
  const growthCounts = countsFor(preTokenRows, (row) => {
    if (row.change_7d === null) return "Missing seven-day change";
    if (row.change_7d < -20) return "Below -20%";
    if (row.change_7d < 0) return "-20% to 0%";
    if (row.change_7d === 0) return "Flat";
    if (row.change_7d <= 20) return "0% to +20%";
    return "Above +20%";
  });

  const watchlist = watchlistAudit(snapshot, bySlug);
  const validation = validateRows(snapshot, rows);
  const top = preTokenRows[0] ?? null;
  const lows = swings.slice().reverse().slice(0, 5).map((row) => ({ slug: row.slug, name: row.name, change_7d: row.change_7d }));
  const highs = swings.slice(0, 5).map((row) => ({ slug: row.slug, name: row.name, change_7d: row.change_7d }));

  return {
    schema: "token-radar/snapshot-audit-v1",
    snapshot: { as_of: snapshot.as_of, source: snapshot.source ?? "sealed competition snapshot", floor_usd: snapshot.floor_usd },
    coverage: {
      snapshot_protocols: snapshot.protocols.length,
      scored_rows: rows.length,
      pre_token_rows: preTokenRows.length,
      live_token_rows: liveTokenCount,
      watchlist,
    },
    concentration: {
      total_implied_value_usd: money(sumValue),
      top_protocol: top ? { slug: top.slug, name: top.name, implied_value_usd: money(top.implied_value_usd) } : null,
      top_ten_value_share_pct: percent(firstTenValue, sumValue),
      median_implied_value_usd: median(valueTotals),
      score_quantiles: scoreQuantiles,
    },
    distributions: {
      categories: categoryRows,
      chains: chainRows,
      tvl_bands: rangeBuckets(preTokenRows, (row) => row.tvl_usd, [
        { label: "Under $10M", min: 0, max: 10_000_000 },
        { label: "$10M-$25M", min: 10_000_000, max: 25_000_000 },
        { label: "$25M-$50M", min: 25_000_000, max: 50_000_000 },
        { label: "$50M-$100M", min: 50_000_000, max: 100_000_000 },
        { label: "$100M and above", min: 100_000_000, max: Number.POSITIVE_INFINITY },
      ]),
      age_bands: rangeBuckets(preTokenRows, (row) => row.age_days, [
        { label: "Under 90 days", min: 0, max: 90 },
        { label: "90-365 days", min: 90, max: 365 },
        { label: "1-3 years", min: 365, max: 1095 },
        { label: "Over 3 years", min: 1095, max: Number.POSITIVE_INFINITY },
      ]),
      seven_day_momentum: growthCounts,
    },
    momentum_extremes: { strongest: highs, weakest: lows },
    integrity: validation,
    interpretation: {
      measure: "implied value is a deterministic ranking heuristic built from the sealed snapshot",
      formula: "TVL x 0.25 x (1 + clamp(7-day change, -60%, 120%) x 0.5) x (0.6 + min(age, 3 years) / 3 years x 0.4)",
      not_a_forecast: true,
      token_or_airdrop_confirmation: false,
      action: "verify each protocol's current terms, contract, and risks independently",
    },
  };
}
