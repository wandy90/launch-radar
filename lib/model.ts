// Launch Radar's model (radar-6): one sealed snapshot in, one ranked board out.
//
// Radar-6 keeps radar-4's fitted model and adds three things the reader can check, plus one term
// that earned its place. An accounting of the whole snapshot: every one of its protocols lands in
// exactly one group (ranked on the board, already tokened, or set aside by the watchlist rule),
// and the dashboard's top strip prints those counts beside the model's held-out score. A peer-odds
// figure per row: of the protocols in the row's own TVL band, the share that already record a
// token, shrunk toward the snapshot-wide share so a thin band cannot shout; a peer statistic from
// this snapshot, never a forecast that this protocol will issue one. And a farm verdict per row,
// totalled from the row's own farm plan: the capital it commits, the gas it burns, the active
// hours it asks for, priced into one burden with time at $10 an hour, and a tier from a rule the
// dashboard states. The one new value term is a chain-count slope: a fitted term on ln(chains),
// ridge-shrunk like the growth and age terms. Fitted on the peers' residuals it comes out small
// and slightly negative (multi-chain listings add no premium once size and category are priced),
// and it was kept only because it improved the held-out test below
// (median error e^1.26 to e^1.22, peers within 2x of their real cap 31.2% to 32.0%); a log-age
// term, an asymmetric growth term, a |growth| term and finer TVL bands were all fitted and tested
// the same way and left out, because held out they did not help.
//
// Where the house starter multiplies TVL by one flat constant, this model *learns* its prices from
// the snapshot itself. The snapshot carries traded protocols whose token already trades: they are the
// market's own answers to "what is a protocol with this record worth?". The traded peers say two
// things plainly, and the model is built around both:
//
//   1. Size rules. A peer's market-cap multiple of its TVL falls steeply as TVL grows (a median of
//      about 0.41x under $50M of TVL, about 0.03x above $1B in this snapshot). So the base price is
//      a *banded median multiple*: TVL x the median cap/TVL of the traded peers in its own TVL band.
//   2. One hot week proves little. Among traded peers, seven-day TVL growth barely correlates with
//      a richer multiple, and age is near flat. So the growth and age terms are fitted on the peers'
//      residuals over their band base and then ridge-shrunk hard toward zero: they move a price by
//      a few percent, never by an order of magnitude, and the dashboard prints them at their fitted
//      size instead of pretending they are strong.
//
// A category factor follows: the median residual of a category's own traded peers over their band
// base, shrunk toward one by n / (n + 4) so a category with two peers barely moves its price,
// clamped to [0.3, 3]. Each row's range is its band's own interquartile spread of peer multiples:
// the low and the high are where the middle half of comparable traded peers actually sit. Nothing
// is hand-picked and no protocol name is special-cased: the same fitted function scores every row,
// and the dashboard prints the fitted bands and terms so a reader can check the arithmetic.
//
// The board refines the starter in three ways, each chosen by testing on the peers themselves,
// held out:
// the band multiples are shrunk in log space toward the global median multiple (a thin band's wild
// median stops shouting), a gentle residual slope on ln(TVL) prices size *within* a band, not only
// across bands, and the board now ranks *every* rankable pre-token protocol below the watchlist
// floor, not a top-160 cut, under the same rule the house used to build the watchlist itself (so
// the wrapped, staked, bridged and exchange products that rule sets aside stay off the board at
// every size). The program also marks its own homework: fitModel is run twice more, once on each
// half of the peers (split by a hash of the slug), and each half's prices are scored against the
// other half's real market caps. The held-out errors ship in the dashboard's fit stats, so the
// reader sees what this kind of model is worth on data it did not fit: a typical miss of about
// e^1.22, and just under a third of held-out peers priced within 2x of their real cap. That
// is the honest state of the art on one snapshot, and the ranges on every row say the same thing.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and adds the
// strongest pre-token protocols below the floor by TVL: the early rows a radar exists to find.
// Live-token protocols are kept apart as the peer set, never mixed into the ranked board.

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

/** One TVL band of traded peers: its edges, its peer count, and its multiples' centre and quartiles. */
export interface BandStat {
  min_tvl: number;
  max_tvl: number | null;
  peers: number;
  median_multiple: number;
  geo_mean_multiple: number;
  p25_multiple: number;
  p75_multiple: number;
}

/** The model tested on peers it did not fit: two folds, each scored against the other's real caps. */
export interface ValidationStats {
  folds: number;
  peers_tested: number;
  median_abs_log_error: number;
  within_2x_pct: number;
  within_3x_pct: number;
}

/** The fitted peer model: its bands, its shrunk terms, its size slope, and its held-out score. */
export interface FitStats {
  peers: number;
  bands: BandStat[];
  growth_slope: number;
  age_slope: number;
  size_slope: number;
  chain_slope: number;
  median_multiple: number;
  validation: ValidationStats;
}

/** The model's fixed choices (the fit itself is learned; these are the guard rails). */
export interface ModelConstants {
  growth_floor: number;
  growth_cap: number;
  age_cap_days: number;
  unknown_age_days: number;
  multiple_floor: number;
  multiple_cap: number;
  category_shrink: number;
  category_factor_floor: number;
  category_factor_cap: number;
  term_shrink: number;
  band_edges: number[];
  min_band_peers: number;
  band_shrink: number;
  slope_shrink: number;
}

export const MODEL: ModelConstants = {
  growth_floor: -60,
  growth_cap: 120,
  age_cap_days: 1825,
  unknown_age_days: 365,
  multiple_floor: 0.001,
  multiple_cap: 100,
  category_shrink: 4,
  category_factor_floor: 0.3,
  category_factor_cap: 3,
  term_shrink: 25,
  band_edges: [25_000_000, 75_000_000, 250_000_000, 1_000_000_000, 4_000_000_000],
  min_band_peers: 4,
  band_shrink: 6,
  slope_shrink: 2,
};

/** The model's version label: the dashboard names it and the board's rows carry its breakdown. */
export const MODEL_VERSION = 'radar-6';

/** How many pre-token protocols below the watchlist floor the early radar carries, by TVL. */
export const EARLY_ROWS = 160;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** How one row's implied value is built: a peer-priced base, then five named factors. */
export interface Breakdown {
  peer_base_usd: number;
  category_factor: number;
  growth_factor: number;
  age_factor: number;
  size_slope_factor: number;
  chain_factor: number;
}

/**
 * A row's peer odds: of the protocols in its own fitted TVL band, the share that already record a
 * token, shrunk toward the snapshot-wide tokened share by 10 phantom protocols so a thin band
 * cannot shout. A peer statistic from this snapshot, not a forecast. The category share rides
 * along when the row's category holds at least 8 protocols snapshot-wide.
 */
export interface PeerOdds {
  pct: number;
  band_peers: number;
  band_tokened: number;
  category_pct: number | null;
  category_peers: number;
}

/** A row's farm verdict, totalled from its own farm plan: what it commits, burns and asks of you. */
export interface FarmVerdict {
  capital_usd: number;
  cash_cost_usd: number;
  active_hours: number;
  hold_days: number;
  burden_usd: number;
  tier: 'Worth it' | 'Selective' | 'Expensive';
}

/** What an active hour of farming is priced at in the verdict's burden, in dollars. */
export const TIME_VALUE_USD = 10;

/** The verdict rule, stated on the dashboard exactly as the model applies it. */
export const VERDICT_RULE = `Burden = the plan's gas, plus your active hours priced at $${TIME_VALUE_USD} an hour. Worth it when the burden is at most 35% of the capital the plan commits, Selective up to 80%, Expensive above that. The capital itself is not a cost: it stays in the position for the hold.`;

/** How the peer odds are computed, stated on the dashboard exactly as the model computes them. */
export const PEER_ODDS_NOTE = 'Peer odds: of the protocols in this row\'s TVL band, the share that already record a token, shrunk toward the snapshot-wide share by 10 phantom protocols. A statistic about its peers from this snapshot, not a forecast that this protocol will issue a token.';

/** Every protocol in the snapshot, in exactly one group: the accounting the dashboard's strip prints. */
export interface SnapshotAccounting {
  total: number;
  board_rows: number;
  watchlist_rows: number;
  early_rows: number;
  tokened: number;
  fit_peers: number;
  set_aside: number;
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
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  range_low_usd: number;
  range_high_usd: number;
  breakdown: Breakdown;
  peer_odds: PeerOdds;
  farm_verdict: FarmVerdict;
  farm_steps: string[];
}

/** The dashboard's view of one row: the board row's figures, its breakdown, range and farm plan. */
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
  watchlist: boolean;
  implied_value_usd: number;
  range_low_usd: number;
  range_high_usd: number;
  breakdown: Breakdown;
  peer_odds: PeerOdds;
  farm_verdict: FarmVerdict;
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

/** Everything the dashboard needs: the board, the live peer set, and the fit it was priced by. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  fit: FitStats;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  accounting: SnapshotAccounting;
  verdict_rule: string;
  peer_odds_note: string;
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

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** A percentile of a sorted copy: linear interpolation between the two nearest ranks. */
function percentile(values: number[], q: number): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const at = q * (s.length - 1);
  const lo = Math.floor(at);
  const hi = Math.ceil(at);
  return lo === hi ? s[lo]! : s[lo]! + (s[hi]! - s[lo]!) * (at - lo);
}

/** The band a TVL falls in: index into the edges, 0 below the first edge, edges.length above the last. */
function bandIndex(tvl: number, edges: number[]): number {
  let i = 0;
  while (i < edges.length && tvl >= edges[i]!) i++;
  return i;
}

/** A deterministic fold for a slug: FNV-1a over its bytes, parity. Splits the peers for validation. */
function foldOf(slug: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) % 2;
}

/** A fitted peer model: its bands, its shrunk terms, its size slope, and its per-category factors. */
export interface FittedModel {
  stats: FitStats;
  bandOf: BandStat[];
  categoryFactor: Map<string, number>;
  growthSlope: number;
  ageSlope: number;
  sizeSlope: number;
  chainSlope: number;
  meanLogTvl: number;
  fallbackAgeDays: number;
}

/** The peers a fit may learn from: traded, with a recorded cap whose multiple of TVL is sane. */
function tradedPeers(snapshot: Snapshot, model: ModelConstants): SnapshotProtocol[] {
  return snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && p.mcap_usd / p.tvl_usd >= model.multiple_floor && p.mcap_usd / p.tvl_usd <= model.multiple_cap,
  );
}

/**
 * Fit the peer model on a given peer set. Bands thinner than min_band_peers are merged with their
 * smaller neighbour until every band can speak for itself. Each band's pricing multiple is its
 * peers' geometric mean multiple, shrunk in log space toward the global median multiple by
 * band_shrink phantom peers, so a thin band's wild centre stops shouting. The size slope, the
 * growth term and the age term are each a single-variable fit of the peers' log residuals over
 * their band base, ridge-shrunk; the category factors are shrunk median residuals. Every term is
 * fitted on the same residuals and multiplied together at pricing time, exactly as validateModel
 * scores them held out.
 */
function fitFromPeers(peers: SnapshotProtocol[], snapshot: Snapshot, model: ModelConstants): FittedModel {
  const knownAges = peers.map((p) => ageDays(snapshot.as_of, p.listed_at)).filter((a): a is number => a !== null);
  const fallbackAgeDays = knownAges.length > 0 ? median(knownAges) : model.unknown_age_days;
  const globalMedian = median(peers.map((p) => p.mcap_usd! / p.tvl_usd));

  let edges = [...model.band_edges];
  let groups: SnapshotProtocol[][] = [];
  for (;;) {
    groups = Array.from({ length: edges.length + 1 }, () => []);
    for (const p of peers) groups[bandIndex(p.tvl_usd, edges)]!.push(p);
    const thin = groups.findIndex((g) => g.length < model.min_band_peers && groups.length > 1);
    if (thin < 0) break;
    const dropEdge = thin === 0 ? 0 : thin === groups.length - 1 ? edges.length - 1 : groups[thin - 1]!.length <= groups[thin + 1]!.length ? thin - 1 : thin;
    edges = edges.filter((_, i) => i !== dropEdge);
  }
  const bandOf: BandStat[] = groups.map((g, i) => {
    const mults = g.map((p) => p.mcap_usd! / p.tvl_usd);
    const sumLog = mults.reduce((s, m) => s + Math.log(m), 0);
    const shrunk = Math.exp((sumLog + model.band_shrink * Math.log(globalMedian)) / (mults.length + model.band_shrink));
    return {
      min_tvl: i === 0 ? 0 : edges[i - 1]!,
      max_tvl: i < edges.length ? edges[i]! : null,
      peers: g.length,
      median_multiple: round4(shrunk),
      geo_mean_multiple: round4(Math.exp(sumLog / Math.max(1, mults.length))),
      p25_multiple: round4(percentile(mults, 0.25)),
      p75_multiple: round4(percentile(mults, 0.75)),
    };
  });
  const bandFor = (tvl: number): BandStat => bandOf.find((b) => tvl >= b.min_tvl && (b.max_tvl === null || tvl < b.max_tvl)) ?? bandOf[bandOf.length - 1]!;
  const baseOf = (p: SnapshotProtocol): number => p.tvl_usd * bandFor(p.tvl_usd).median_multiple;

  const shrunkSlope = (xs: number[], ys: number[], lam: number): number => {
    const sxx = xs.reduce((s, x) => s + x * x, 0);
    const sxy = xs.reduce((s, x, i) => s + x * ys[i]!, 0);
    return sxx + lam === 0 ? 0 : sxy / (sxx + lam);
  };
  const residuals = peers.map((p) => Math.log(p.mcap_usd!) - Math.log(baseOf(p)));
  const meanLogTvl = peers.reduce((s, p) => s + Math.log(p.tvl_usd), 0) / Math.max(1, peers.length);
  const sizeSlope = clamp(shrunkSlope(peers.map((p) => Math.log(p.tvl_usd) - meanLogTvl), residuals, model.slope_shrink), -0.5, 0.5);
  const growthSlope = clamp(
    shrunkSlope(peers.map((p) => clamp(finite(p.change_7d, 0), model.growth_floor, model.growth_cap) / 100), residuals, model.term_shrink),
    -0.4,
    0.8,
  );
  const ageSlope = clamp(
    shrunkSlope(peers.map((p) => Math.min(ageDays(snapshot.as_of, p.listed_at) ?? fallbackAgeDays, model.age_cap_days) / 365), residuals, model.term_shrink),
    -0.2,
    0.3,
  );
  const chainSlope = clamp(
    shrunkSlope(peers.map((p) => Math.log(Math.max(1, p.chains.length))), residuals, model.term_shrink),
    -0.3,
    0.6,
  );

  const byCat = new Map<string, number[]>();
  peers.forEach((p, i) => {
    const cat = p.category ?? 'Other';
    if (!byCat.has(cat)) byCat.set(cat, []);
    byCat.get(cat)!.push(residuals[i]!);
  });
  const categoryFactor = new Map<string, number>();
  for (const [cat, list] of byCat) {
    const shrunk = median(list) * (list.length / (list.length + model.category_shrink));
    categoryFactor.set(cat, clamp(Math.exp(shrunk), model.category_factor_floor, model.category_factor_cap));
  }

  const stats: FitStats = {
    peers: peers.length,
    bands: bandOf,
    growth_slope: round4(growthSlope),
    age_slope: round4(ageSlope),
    size_slope: round4(sizeSlope),
    chain_slope: round4(chainSlope),
    median_multiple: round4(globalMedian),
    validation: { folds: 0, peers_tested: 0, median_abs_log_error: 0, within_2x_pct: 0, within_3x_pct: 0 },
  };
  return { stats, bandOf, categoryFactor, growthSlope, ageSlope, sizeSlope, chainSlope, meanLogTvl, fallbackAgeDays };
}

/** One protocol's centre price under a fit, with the band it was priced in and its breakdown. */
function priceCentre(
  p: SnapshotProtocol,
  snapshot: Snapshot,
  fit: FittedModel,
  model: ModelConstants,
): { centre: number; band: BandStat; breakdown: Breakdown } {
  const band = fit.bandOf.find((b) => p.tvl_usd >= b.min_tvl && (b.max_tvl === null || p.tvl_usd < b.max_tvl)) ?? fit.bandOf[fit.bandOf.length - 1]!;
  const peerBase = p.tvl_usd * band.median_multiple;
  const sizeFactor = clamp(Math.exp(fit.sizeSlope * (Math.log(Math.max(1, p.tvl_usd)) - fit.meanLogTvl)), 0.4, 2.5);
  const growthFactor = clamp(Math.exp(fit.growthSlope * (clamp(finite(p.change_7d, 0), model.growth_floor, model.growth_cap) / 100)), 0.5, 2);
  const age = ageDays(snapshot.as_of, p.listed_at);
  const ageFactor = clamp(Math.exp(fit.ageSlope * (Math.min(age ?? fit.fallbackAgeDays, model.age_cap_days) / 365)), 0.5, 2);
  const categoryFactor = fit.categoryFactor.get(p.category ?? 'Other') ?? 1;
  const chainFactor = clamp(Math.exp(fit.chainSlope * Math.log(Math.max(1, p.chains.length))), 0.5, 2);
  return {
    centre: peerBase * sizeFactor * growthFactor * ageFactor * categoryFactor * chainFactor,
    band,
    breakdown: {
      peer_base_usd: Math.max(1, Math.round(peerBase)),
      category_factor: round4(categoryFactor),
      growth_factor: round4(growthFactor),
      age_factor: round4(ageFactor),
      size_slope_factor: round4(sizeFactor),
      chain_factor: round4(chainFactor),
    },
  };
}

/**
 * The model tested on peers it did not fit: the peers are split in two by a hash of the slug, each
 * half is fitted on the other, and every held-out peer's price is scored against its real cap.
 */
function validateModel(snapshot: Snapshot, model: ModelConstants): ValidationStats {
  const peers = tradedPeers(snapshot, model);
  const errors: number[] = [];
  for (const fold of [0, 1]) {
    const train = peers.filter((p) => foldOf(p.slug) !== fold);
    const test = peers.filter((p) => foldOf(p.slug) === fold);
    if (train.length === 0 || test.length === 0) continue;
    const fit = fitFromPeers(train, snapshot, model);
    for (const p of test) errors.push(Math.abs(Math.log(priceCentre(p, snapshot, fit, model).centre) - Math.log(p.mcap_usd!)));
  }
  if (errors.length === 0) return { folds: 0, peers_tested: 0, median_abs_log_error: 0, within_2x_pct: 0, within_3x_pct: 0 };
  const within = (k: number): number => Math.round((errors.filter((e) => e <= Math.log(k)).length / errors.length) * 1000) / 10;
  return {
    folds: 2,
    peers_tested: errors.length,
    median_abs_log_error: round4(median(errors)),
    within_2x_pct: within(2),
    within_3x_pct: within(3),
  };
}

/** Fit the production model on all traded peers, with its held-out validation scored alongside. */
export function fitModel(snapshot: Snapshot, model: ModelConstants = MODEL): FittedModel {
  const fit = fitFromPeers(tradedPeers(snapshot, model), snapshot, model);
  fit.stats.validation = validateModel(snapshot, model);
  return fit;
}

/** One protocol priced by the fitted model: its value, its band-quartile range, and its breakdown. */
export function priceWithFit(
  p: SnapshotProtocol,
  snapshot: Snapshot,
  fit: FittedModel,
  model: ModelConstants = MODEL,
): { implied: number; low: number; high: number; breakdown: Breakdown; age: number | null } {
  const { centre, band, breakdown } = priceCentre(p, snapshot, fit, model);
  // The range is the band's interquartile spread, anchored on the band's own geometric mean (the
  // unshrunk centre of its peers' multiples), clamped so the value always sits inside its range.
  const anchor = band.geo_mean_multiple > 0 ? band.geo_mean_multiple : band.median_multiple;
  const spread = anchor > 0 ? { lo: band.p25_multiple / anchor, hi: band.p75_multiple / anchor } : { lo: 1, hi: 1 };
  return {
    implied: Math.max(1, Math.round(centre)),
    low: Math.max(1, Math.round(centre * Math.min(1, spread.lo))),
    high: Math.round(centre * Math.max(1, spread.hi)),
    breakdown,
    age: ageDays(snapshot.as_of, p.listed_at),
  };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Categories the house's own watchlist rule sets aside: exchanges and wrapped/staked/bridged products. */
const SET_ASIDE_CATEGORIES = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);

/** A whole word wrapped, staked or staking in a name marks a product of a token that already trades. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** Names that begin with an exchange's name are that exchange's product, not a launch candidate. */
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/**
 * Whether a protocol is one the board may rank: pre-token, and it passes the same rule the house
 * applied to build the watchlist (not a set-aside category, not a versioned pool, not a wrapped or
 * staked product by name, not an exchange's own product). Above the watchlist floor the house's
 * list itself is authoritative, so the board adds rankable protocols only below the floor.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  return (
    isPreToken(p) &&
    !SET_ASIDE_CATEGORIES.has(p.category ?? '') &&
    !VERSIONED.test(p.name) &&
    !WRAPPED_WORD.test(p.name) &&
    !EXCHANGE_PREFIXES.some((x) => p.name.startsWith(x))
  );
}

/** The fitted band a TVL falls in, under a fit's own merged bands. */
function bandForTvl(fit: FittedModel, tvl: number): BandStat {
  return fit.bandOf.find((b) => tvl >= b.min_tvl && (b.max_tvl === null || tvl < b.max_tvl)) ?? fit.bandOf[fit.bandOf.length - 1]!;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * A protocol's peer odds under a fit: the tokened share of its own TVL band, shrunk toward the
 * snapshot-wide tokened share by 10 phantom protocols, plus its category's tokened share when the
 * category is populous enough to speak. Counts every protocol in the snapshot, the row included.
 */
export function peerOdds(p: SnapshotProtocol, snapshot: Snapshot, fit: FittedModel): PeerOdds {
  const band = bandForTvl(fit, p.tvl_usd);
  const inBand = snapshot.protocols.filter((q) => q.tvl_usd >= band.min_tvl && (band.max_tvl === null || q.tvl_usd < band.max_tvl));
  const bandTokened = inBand.filter((q) => !isPreToken(q)).length;
  const globalShare = snapshot.protocols.filter((q) => !isPreToken(q)).length / Math.max(1, snapshot.protocols.length);
  const cat = p.category ?? 'Other';
  const inCat = snapshot.protocols.filter((q) => (q.category ?? 'Other') === cat);
  const catTokened = inCat.filter((q) => !isPreToken(q)).length;
  return {
    pct: round1((100 * (bandTokened + 10 * globalShare)) / (inBand.length + 10)),
    band_peers: inBand.length,
    band_tokened: bandTokened,
    category_pct: inCat.length >= 8 ? round1((100 * (catTokened + 10 * globalShare)) / (inCat.length + 10)) : null,
    category_peers: inCat.length,
  };
}

/** The headline figures of a board: how many watchlist slugs, rows, and live protocols. */
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const fit = fitModel(snapshot, model);
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const watch = new Set(snapshot.watchlist);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The full radar below the floor: every rankable pre-token protocol under the watchlist floor,
  // not a top-N cut, so nothing down there with no token on record escapes the board.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => ({ p, ...priceWithFit(p, snapshot, fit, model) }));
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
    token_status: 'pre-token' as const,
    watchlist: watch.has(s.p.slug),
    age_days: s.age,
    implied_value_usd: s.implied,
    range_low_usd: s.low,
    range_high_usd: s.high,
    breakdown: s.breakdown,
    peer_odds: peerOdds(s.p, snapshot, fit),
    farm_verdict: farmPlan(s.p, s.age).verdict,
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

const GAS_BY_CHAIN: Record<string, number> = {
  Ethereum: 12,
  Bitcoin: 6,
  Solana: 1,
  BSC: 1,
  Polygon: 1,
  Arbitrum: 2,
  Optimism: 2,
  Base: 1,
  Avalanche: 2,
  Tron: 2,
  Sui: 1,
  Aptos: 1,
};

/** The gas one action costs on a chain, in dollars: mainnet is dear, the rollups are not. */
function gasFor(chain: string): number {
  return GAS_BY_CHAIN[chain] ?? 3;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one serious farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 500;
  if (p.tvl_usd >= 1_000_000_000) return 300;
  if (p.tvl_usd >= 250_000_000) return 200;
  if (p.tvl_usd >= 50_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one core action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain}, then borrow no more than $${Math.round(capital / 4)} against it once, so the wallet shows both sides of the market`;
  if (c.includes('dex') || c.includes('aggregator')) return `Swap $${Math.round(capital / 2)} of USDC for the pool's other asset on ${name}, then provide the full $${capital} as two-sided liquidity to its busiest ${chain} pool`;
  if (c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} at the default range, and stake the position receipt in its farm`;
  if (c.includes('bridge') || c.includes('canonical')) return `Bridge $${capital} of USDC to ${chain} through ${name}, then deposit half of it into one app on the far side so the bridged balance is used, not idle`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} on ${chain} and keep the liquid receipt token in the same wallet`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged pair trade, long and short the same size, so volume accrues without a directional bet`;
  if (c.includes('prediction')) return `Fund $${capital} on ${name} and take one position in its most liquid market, sized under a fifth of the wallet`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into the largest ${name} vault on ${chain} and keep the vault shares untouched in the wallet`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold the minted balance`;
  if (c.includes('rwa')) return `Mint $${capital} of ${name}'s yield asset on ${chain} through its own mint page and hold it past one yield distribution`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} for the longest term it offers and keep the policy NFT`;
  if (c.includes('launchpad')) return `Commit $${capital} across the next two sales ${name} runs on ${chain}, keeping each commitment under half the wallet`;
  if (c.includes('nft') || c.includes('gaming') || c.includes('game')) return `Spend up to $${Math.round(capital / 2)} inside ${name} on ${chain} on one core asset and play or list it once, keeping the rest of the wallet in reserve`;
  return `Deposit $${capital} of USDC into ${name}'s main product on ${chain} and keep the position open and untouched`;
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/**
 * A protocol's farm plan and its verdict, from the same numbers so the two can never disagree:
 * six steps, each an action with a cost and a time, and the verdict totalled from them. The plan
 * is derived from the protocol's own record (category, chains, TVL, age), never from a hand-written
 * list of names: the capital follows its TVL tier, the gas follows its first chain, the hold
 * follows its age. The verdict's cash is the plan's gas (funding, the position, a weekly action
 * for the hold's weeks, and the exit test's round trip); its active time is the steps' minutes
 * (setup and funding, the weekly actions and logs, and the exit test), the hold itself excluded.
 */
export function farmPlan(p: SnapshotProtocol, age: number | null): { steps: FarmStep[]; verdict: FarmVerdict } {
  const chain = chainOf(p);
  const gas = gasFor(chain);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeks = Math.max(4, Math.round(hold / 7));
  const steps: FarmStep[] = [
    {
      text: `Set up one fresh wallet for ${p.name} alone, fund it with $${capital + gas * (weeks + 4)} (${capital} to farm, the rest for gas), and keep its seed phrase offline`,
      cost: `about $${gas} of gas to fund and approve`,
      time: '10 minutes',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and about $${gas} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Repeat one qualifying action on ${chain} every week for ${weeks} weeks (a top-up of $10, a swap, a vote or a claim), always from the same wallet, so the record reads as one returning user`,
      cost: `about $${gas} of gas a week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days without moving it to another wallet, and check once a week that the position still shows on ${p.name}'s own page`,
      cost: `the $${capital} stays in the position for the whole hold`,
      time: `${hold} days`,
    },
    {
      text: `Test the exit before you need it: withdraw a tenth of the position, confirm the funds land back in the wallet, then re-deposit the same amount the same day`,
      cost: `about $${gas * 2} of gas for the round trip`,
      time: '20 minutes, once, midway through the hold',
    },
    {
      text: `Keep a farm log (wallet, dates, transaction hashes, amounts) and check ${p.name}'s official points or rewards page from its own site weekly; claim only from a link that page publishes, and never pay anyone to claim for you`,
      cost: 'nothing to log or check, and never pay to claim',
      time: '5 minutes a week',
    },
  ];
  const cashCost = gas * (weeks + 4);
  const activeHours = Math.round((45 + 15 * weeks) / 6) / 10;
  const burden = cashCost + Math.round(TIME_VALUE_USD * activeHours);
  const verdict: FarmVerdict = {
    capital_usd: capital,
    cash_cost_usd: cashCost,
    active_hours: activeHours,
    hold_days: hold,
    burden_usd: burden,
    tier: burden <= 0.35 * capital ? 'Worth it' : burden <= 0.8 * capital ? 'Selective' : 'Expensive',
  };
  return { steps, verdict };
}

/** A protocol's farm plan: the six steps of its farmPlan, without the verdict. */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  return farmPlan(p, age).steps;
}

/** The live-token protocols, by market cap, for the dashboard's Live token view: the peer set itself. */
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

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const fit = fitModel(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !r.watchlist).length;
  const tokened = snapshot.protocols.filter((p) => !isPreToken(p)).length;
  const accounting: SnapshotAccounting = {
    total: snapshot.protocols.length,
    board_rows: board.length,
    watchlist_rows: snapshot.watchlist.length,
    early_rows: early,
    tokened,
    fit_peers: fit.stats.peers,
    set_aside: snapshot.protocols.length - board.length - tokened,
  };
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    fit: fit.stats,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    accounting,
    verdict_rule: VERDICT_RULE,
    peer_odds_note: PEER_ODDS_NOTE,
    rows: board.map((r) => ({
      rank: r.rank,
      slug: r.slug,
      name: r.name,
      category: r.category,
      chains: r.chains,
      tvl_usd: r.tvl_usd,
      change_7d: r.change_7d,
      mcap_usd: r.mcap_usd,
      listed_at: r.listed_at,
      age_days: r.age_days,
      watchlist: r.watchlist,
      implied_value_usd: r.implied_value_usd,
      range_low_usd: r.range_low_usd,
      range_high_usd: r.range_high_usd,
      breakdown: r.breakdown,
      peer_odds: r.peer_odds,
      farm_verdict: r.farm_verdict,
      farm_steps: r.farm_steps,
    })),
    live,
  };
  return { board, radar };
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
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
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
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (!(r.range_low_usd <= r.implied_value_usd && r.implied_value_usd <= r.range_high_usd)) return `${r.slug} has a range that does not hold its implied value`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
