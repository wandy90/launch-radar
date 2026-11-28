// Launch Radar's model (radar-3): one sealed snapshot in, one ranked board out.
//
// Where the house starter multiplies TVL by one flat constant, this model *learns* its prices from
// the snapshot itself. The snapshot carries 144 protocols whose token already trades: they are the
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

/** One TVL band of traded peers: its edges, its peer count, and its multiples' median and quartiles. */
export interface BandStat {
  min_tvl: number;
  max_tvl: number | null;
  peers: number;
  median_multiple: number;
  p25_multiple: number;
  p75_multiple: number;
}

/** The fitted peer model: its bands, its shrunk growth and age terms, and its peer count. */
export interface FitStats {
  peers: number;
  bands: BandStat[];
  growth_slope: number;
  age_slope: number;
  median_multiple: number;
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
};

/** The model's version label: the dashboard names it and the board's rows carry its breakdown. */
export const MODEL_VERSION = 'radar-3';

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

/** How one row's implied value is built: a peer-priced base, then three named factors. */
export interface Breakdown {
  peer_base_usd: number;
  category_factor: number;
  growth_factor: number;
  age_factor: number;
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

/** A fitted peer model: its bands, its shrunk terms, and its per-category factors. */
export interface FittedModel {
  stats: FitStats;
  bandOf: BandStat[];
  bandMedian: number[];
  categoryFactor: Map<string, number>;
  growthSlope: number;
  ageSlope: number;
  fallbackAgeDays: number;
}

/**
 * Fit the peer model on the snapshot's traded protocols. A peer is a protocol whose token trades
 * with a recorded market cap whose multiple of TVL sits inside the guard rails: the wildest prints
 * (a near-empty pool under a huge cap, a dead token at a thousandth of TVL) teach the bands nothing.
 * Bands thinner than min_band_peers are merged with their smaller neighbour until every band can
 * speak for itself, so the bands a thin snapshot ends with are the bands its peers can support.
 */
export function fitModel(snapshot: Snapshot, model: ModelConstants = MODEL): FittedModel {
  const peers = snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && p.mcap_usd / p.tvl_usd >= model.multiple_floor && p.mcap_usd / p.tvl_usd <= model.multiple_cap,
  );
  const knownAges = peers.map((p) => ageDays(snapshot.as_of, p.listed_at)).filter((a): a is number => a !== null);
  const fallbackAgeDays = knownAges.length > 0 ? median(knownAges) : model.unknown_age_days;

  // Bands over the peers' multiples, merged upward until each holds at least min_band_peers peers.
  let edges = [...model.band_edges];
  let groups: SnapshotProtocol[][] = [];
  for (;;) {
    groups = Array.from({ length: edges.length + 1 }, () => []);
    for (const p of peers) groups[bandIndex(p.tvl_usd, edges)]!.push(p);
    const thin = groups.findIndex((g, i) => g.length < model.min_band_peers && groups.length > 1 && i < groups.length);
    if (thin < 0) break;
    // Merge the thin band with its smaller neighbour: drop the edge between them.
    const dropEdge = thin === 0 ? 0 : thin === groups.length - 1 ? edges.length - 1 : (groups[thin - 1]!.length <= groups[thin + 1]!.length ? thin - 1 : thin);
    edges = edges.filter((_, i) => i !== dropEdge);
  }
  const bandMedian: number[] = [];
  const bandOf: BandStat[] = groups.map((g, i) => {
    const mults = g.map((p) => p.mcap_usd! / p.tvl_usd);
    const med = median(mults);
    bandMedian.push(med);
    return {
      min_tvl: i === 0 ? 0 : edges[i - 1]!,
      max_tvl: i < edges.length ? edges[i]! : null,
      peers: g.length,
      median_multiple: round4(med),
      p25_multiple: round4(percentile(mults, 0.25)),
      p75_multiple: round4(percentile(mults, 0.75)),
    };
  });
  const baseOf = (p: SnapshotProtocol): number => p.tvl_usd * bandMedian[bandIndex(p.tvl_usd, edges)]!;

  // Growth and age terms: single-variable fits of the peers' log residuals over their band base,
  // each ridge-shrunk toward zero by term_shrink, so a weak signal stays a weak term.
  const shrunkSlope = (xs: number[], ys: number[]): number => {
    const sxx = xs.reduce((s, x) => s + x * x, 0);
    const sxy = xs.reduce((s, x, i) => s + x * ys[i]!, 0);
    return sxx + model.term_shrink === 0 ? 0 : sxy / (sxx + model.term_shrink);
  };
  const residuals = peers.map((p) => Math.log(p.mcap_usd!) - Math.log(baseOf(p)));
  const growthSlope = clamp(
    shrunkSlope(peers.map((p) => clamp(finite(p.change_7d, 0), model.growth_floor, model.growth_cap) / 100), residuals),
    -0.4,
    0.8,
  );
  const ageSlope = clamp(
    shrunkSlope(peers.map((p) => Math.min(ageDays(snapshot.as_of, p.listed_at) ?? fallbackAgeDays, model.age_cap_days) / 365), residuals),
    -0.2,
    0.3,
  );

  // Category factors: each category's median residual over band base and the two shrunk terms.
  const byCat = new Map<string, number[]>();
  peers.forEach((p, i) => {
    const g = clamp(finite(p.change_7d, 0), model.growth_floor, model.growth_cap) / 100;
    const a = Math.min(ageDays(snapshot.as_of, p.listed_at) ?? fallbackAgeDays, model.age_cap_days) / 365;
    const resid = residuals[i]! - growthSlope * g - ageSlope * a;
    const cat = p.category ?? 'Other';
    if (!byCat.has(cat)) byCat.set(cat, []);
    byCat.get(cat)!.push(resid);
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
    median_multiple: round4(median(peers.map((p) => p.mcap_usd! / p.tvl_usd))),
  };
  return { stats, bandOf, bandMedian, categoryFactor, growthSlope, ageSlope, fallbackAgeDays };
}

/** One protocol priced by the fitted model: its value, its band-quartile range, and its breakdown. */
export function priceWithFit(
  p: SnapshotProtocol,
  snapshot: Snapshot,
  fit: FittedModel,
  model: ModelConstants = MODEL,
): { implied: number; low: number; high: number; breakdown: Breakdown; age: number | null } {
  const age = ageDays(snapshot.as_of, p.listed_at);
  const band = fit.bandOf[bandIndex(p.tvl_usd, model.band_edges)] ?? fit.bandOf[fit.bandOf.length - 1]!;
  // bandIndex over the model's edges can overrun the merged bands; price by the band whose range holds the TVL.
  const priced = fit.bandOf.find((b) => p.tvl_usd >= b.min_tvl && (b.max_tvl === null || p.tvl_usd < b.max_tvl)) ?? band;
  const peerBase = p.tvl_usd * priced.median_multiple;
  const growthFactor = clamp(Math.exp(fit.growthSlope * (clamp(finite(p.change_7d, 0), model.growth_floor, model.growth_cap) / 100)), 0.5, 2);
  const ageFactor = clamp(Math.exp(fit.ageSlope * (Math.min(age ?? fit.fallbackAgeDays, model.age_cap_days) / 365)), 0.5, 2);
  const categoryFactor = fit.categoryFactor.get(p.category ?? 'Other') ?? 1;
  const centre = peerBase * growthFactor * ageFactor * categoryFactor;
  const spread = priced.median_multiple > 0 ? { lo: priced.p25_multiple / priced.median_multiple, hi: priced.p75_multiple / priced.median_multiple } : { lo: 1, hi: 1 };
  return {
    implied: Math.max(1, Math.round(centre)),
    low: Math.max(1, Math.round(centre * spread.lo)),
    high: Math.round(centre * spread.hi),
    breakdown: {
      peer_base_usd: Math.max(1, Math.round(peerBase)),
      category_factor: round4(categoryFactor),
      growth_factor: round4(growthFactor),
      age_factor: round4(ageFactor),
    },
    age,
  };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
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
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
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
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived from
 * the protocol's own record (category, chains, TVL, age), never from a hand-written list of names:
 * the capital follows its TVL tier, the gas follows its first chain, the hold follows its age.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const gas = gasFor(chain);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeks = Math.max(4, Math.round(hold / 7));
  return [
    {
      text: `Set up one fresh wallet for ${p.name} alone, fund it with $${capital + gas * 4} (${capital} to farm, the rest for gas), and keep its seed phrase offline`,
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
