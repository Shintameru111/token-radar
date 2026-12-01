// ReSignal's model: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and may add
// eligible pre-token protocols beyond the watchlist: the early rows the radar exists to find. A protocol is
// pre-token when its index entry records no token identifier (no CoinGecko id and no symbol); the
// snapshot's live-token protocols are kept apart and shown as the market's own values, never mixed into
// the ranked board.
//
// Implied value follows only from the snapshot's own figures:
//
//   base       = tvl_usd x BASE_MULTIPLE
//   growth     = clamp(change_7d, -60, 120) per cent
//   growthMult = 1 + (growth / 100) x GROWTH_WEIGHT
//   maturity   = 0.6 + min(age_days, 1095) / 1095 x 0.4   (age_days unknown: 365)
//   implied    = max(1, round(base x growthMult x maturity))
//
// The constants are the house model's, stated in the dashboard and changeable in the model sandbox. No
// protocol name is ever special-cased: the same function scores every row.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them and the sandbox may change them. */
export interface ModelConstants {
  base_multiple: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  base_multiple: 0.25,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-1.1';

/** Maximum number of additional eligible pre-token protocols beyond the watchlist, by TVL. */
export const EARLY_ROWS = 160;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    base_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The three multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(protocol: SnapshotProtocol, asOf: string, model: ModelConstants): { implied: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const base = protocol.tvl_usd * model.base_multiple;
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult));
  return { implied, growthPct, growthMult, maturityMult, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  // The competition defines token status from these two identifiers, not market-cap availability.
  return p.gecko_id === null && p.symbol === null;
}

const EXCLUDED_CATEGORIES = new Set([
  'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX',
]);
const BRIDGE_OR_STAKING_CATEGORY = /bridge|liquid staking|liquid restaking|restaked btc/i;
const WRAPPED_OR_STAKED = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;

/** Conservative screen for obvious wrappers, staking derivatives, bridges and exchange products. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p)
    && !EXCLUDED_CATEGORIES.has(p.category ?? '')
    && !BRIDGE_OR_STAKING_CATEGORY.test(p.category ?? '')
    && !VERSIONED.test(p.name)
    && !WRAPPED_OR_STAKED.test(p.name)
    && !EXCHANGE_PREFIX.test(p.name);
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The headline sentence's figures: how many watchlist slugs, how many rows, how many live protocols. */
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but the
  // board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every remaining eligible pre-token record, including records above the watchlist
  // floor that the house's screening rule left out. The watchlist is a floor, never a ceiling.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const { implied, growthPct, growthMult, maturityMult, age } = impliedValue(p, snapshot.as_of, model);
    return { p, implied, growthPct, growthMult, maturityMult, age };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      base_multiple: model.base_multiple,
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** Category-aware action guidance; it never assumes an incentive programme exists. */
function coreAction(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `If ${p.name} has a permissionless lending market on ${chain}, supply only a small supported asset after checking collateral quality, utilization, liquidation rules and withdrawal terms; do not borrow just to chase points.`;
  }
  if (c.includes('dex') || c.includes('exchange') || c.includes('swap')) {
    return `If ${p.name} has a live pool on ${chain}, make a small genuine swap or provide liquidity only after checking pool depth, fees and impermanent-loss exposure; avoid wash trading.`;
  }
  if (c.includes('vault') || c.includes('curator') || c.includes('allocator') || c.includes('yield')) {
    return `Inspect a ${p.name} vault on ${chain}: read its underlying strategy, assets, fees, withdrawal queue and contract risk, then make a small deposit only if the risks and exit path are acceptable.`;
  }
  if (c.includes('bridge')) {
    return `If ${p.name} supports a route to or from ${chain}, test it with the smallest useful transfer first; verify the official route, destination address, bridge status and quoted fee before moving more.`;
  }
  if (c.includes('rwa') || c.includes('real world')) {
    return `Check whether ${p.name} permits your jurisdiction and wallet to use its ${chain} product; review issuer, redemption, custody and lock-up terms, and do not bypass KYC or eligibility restrictions.`;
  }
  if (c.includes('stable')) {
    return `If ${p.name} supports minting, redemption or swaps on ${chain}, test the smallest supported amount and review reserves, redemption limits, peg risk and fees before increasing exposure.`;
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) {
    return `Prefer an official testnet or non-trading quest for ${p.name}; do not open leveraged positions solely for incentives. If you already use it, understand funding, liquidation and execution fees first.`;
  }
  if (c.includes('staking') || c.includes('restak')) {
    return `If ${p.name} offers native staking on ${chain}, verify validator or operator selection, slashing exposure, unbonding time and receipt-token liquidity before staking a small amount.`;
  }
  if (c.includes('prediction')) {
    return `Use a public demo or testnet for ${p.name} if available; otherwise participate only with a small amount you can afford to lose after checking market resolution rules and liquidity.`;
  }
  if (c.includes('insurance')) {
    return `Review the coverage exclusions, claim process, counterparty and policy duration at ${p.name}; buy cover only for a real risk you already need to manage, not merely to qualify for rewards.`;
  }
  return `Explore the core user flow that ${p.name} documents for ${chain}; use a testnet or read-only feature first, and make a small on-chain action only when its purpose, fees and exit path are clear.`;
}

/**
 * Six practical, risk-aware steps derived from the snapshot's category and chain.
 * The snapshot contains no app URLs, points programme, gas quotes or contract addresses,
 * so the plan explicitly asks the reader to verify those from the protocol's official docs.
 */
export function farmSteps(p: SnapshotProtocol, _age: number | null): FarmStep[] {
  const chain = chainOf(p);
  return [
    {
      text: `Find ${p.name}'s official website from its verified documentation or social account, then confirm the ${chain} app URL and contract addresses there; the snapshot does not provide links.`,
      cost: 'No transaction cost; never trust sponsored links or unsolicited claim sites',
      time: '10 minutes',
    },
    {
      text: `Use a separate wallet for ${p.name}, keep its recovery phrase offline, check the connected network is ${chain}, and fund only the amount you are prepared to risk.`,
      cost: 'No fixed budget; wallet funding and network gas vary',
      time: '5–10 minutes',
    },
    {
      text: coreAction(p, chain),
      cost: 'Use the smallest supported test amount; check the wallet fee quote before signing',
      time: '10–20 minutes, if the feature is available',
    },
    {
      text: `Open ${p.name}'s official points, quests or rewards page and confirm that a programme is actually live, its dates and eligibility; if none is published, record “no verified programme” rather than assuming an airdrop.`,
      cost: 'No cost to verify; do not pay an activation or claim fee',
      time: '5–10 minutes',
    },
    {
      text: `Repeat only a useful action that the official programme explicitly recognises and only while its expected benefit justifies fees; avoid wash trading, spam, sybil activity and unnecessary capital rotation.`,
      cost: 'Variable network and protocol fees; stop if costs exceed your budget',
      time: 'Review weekly; no minimum holding period is guaranteed',
    },
    {
      text: `Log dates, transaction hashes, assets, fees and any points shown by ${p.name}; review withdrawal or unbonding terms, then revoke unused approvals and exit when the risk or cost no longer makes sense.`,
      cost: 'Usually no cost to record; exit and approval-revocation transactions may incur gas',
      time: "5 minutes to log; allow the protocol's stated exit period",
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** A strict calendar-date check; Date.parse alone accepts impossible dates by normalization. */
function isCalendarDate(value: string): boolean {
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !isCalendarDate(o.as_of)) throw new SnapshotError('snapshot.json has no valid as_of calendar date');
  if (typeof o.source !== 'string' || !o.source.trim()) throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string' || !s.trim())) {
    throw new SnapshotError('snapshot.json has no watchlist of non-empty slugs');
  }
  const watchlist = o.watchlist as string[];
  if (new Set(watchlist).size !== watchlist.length) throw new SnapshotError('snapshot.json watchlist contains duplicate slugs');

  const seen = new Set<string>();
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || !p.slug.trim() || typeof p.name !== 'string' || !p.name.trim()) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a non-empty slug or name`);
    }
    if (seen.has(p.slug)) throw new SnapshotError(`snapshot.json contains duplicate protocol slug: ${p.slug}`);
    seen.add(p.slug);
    if (typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd) || p.tvl_usd < 0) {
      throw new SnapshotError(`snapshot.json's protocol ${i} has an invalid TVL`);
    }
    if (p.gecko_id !== null && typeof p.gecko_id !== 'string') {
      throw new SnapshotError(`snapshot.json's protocol ${i} must explicitly provide gecko_id as a string or null`);
    }
    if (p.symbol !== null && typeof p.symbol !== 'string') {
      throw new SnapshotError(`snapshot.json's protocol ${i} must explicitly provide symbol as a string or null`);
    }
    if (p.mcap_usd !== null && p.mcap_usd !== undefined
      && (typeof p.mcap_usd !== 'number' || !Number.isFinite(p.mcap_usd) || p.mcap_usd < 0)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} has an invalid market cap`);
    }
    if (p.listed_at !== null && p.listed_at !== undefined
      && (typeof p.listed_at !== 'string' || !isCalendarDate(p.listed_at))) {
      throw new SnapshotError(`snapshot.json's protocol ${i} has an invalid listed_at date`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: p.gecko_id as string | null,
      symbol: p.symbol as string | null,
    };
  });

  const knownSlugs = new Set(protocols.map((protocol) => protocol.slug));
  const missingWatchlist = watchlist.filter((slug) => !knownSlugs.has(slug));
  if (missingWatchlist.length) {
    throw new SnapshotError(`snapshot.json watchlist references unknown protocol slugs: ${missingWatchlist.slice(0, 5).join(', ')}`);
  }

  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist,
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4_000) return `board has ${board.length} rows; expected 100–4,000`;
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  const slugs = new Set<string>();
  for (const r of board) {
    if (typeof r.slug !== 'string' || r.slug.length < 1 || r.slug.length > 128 || /\s/.test(r.slug)) return 'a board row has an invalid slug';
    if (!known.has(r.slug)) return `${r.slug} is not present in the snapshot`;
    if (slugs.has(r.slug)) return `duplicate protocol slug: ${r.slug}`;
    slugs.add(r.slug);
    if (typeof r.name !== 'string' || !r.name.trim()) return `${r.slug} has no display name`;
  }
  const missing = snapshot.watchlist.filter((slug) => !slugs.has(slug));
  if (missing.length) return `the board misses ${missing.length} watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  const ranked = [...board].sort((a, b) => a.rank - b.rank);
  for (let i = 0; i < ranked.length; i++) {
    const r = ranked[i]!;
    if (!Number.isSafeInteger(r.rank) || r.rank !== i + 1) return `rank sequence is invalid at position ${i + 1}`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) return `${r.slug} has an invalid implied value`;
    if (i > 0 && r.implied_value_usd > ranked[i - 1]!.implied_value_usd) return `${r.slug} rises above the preceding rank on implied value`;
    if (!Array.isArray(r.farm_steps)) return `${r.slug} has no farm-step array`;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const step of r.farm_steps) {
      if (typeof step !== 'string') return `${r.slug} has a non-text farm step`;
      const length = step.trim().length;
      if (length < 20 || length > 600) return `${r.slug} has a farm step of ${length} trimmed characters`;
    }
  }
  if (ranked.length >= 2 && ranked[0]!.implied_value_usd === ranked[ranked.length - 1]!.implied_value_usd) return 'all rows share the same implied value';
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

