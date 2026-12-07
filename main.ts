// BTC Ledger bot — "buy at open, exit only on a confirmed systematic decline".
//
// Strategy, learned from the sibling BTC-race bots and the dev window
// (2026-12-01 .. 2026-12-04, 288 steps of 15 minutes):
//   - In the dev window BTC crashed 11% in USD while ETH/SOL/RAY fell only
//     2.5-5%, so quoted in BTC all three alts ROSE: ETH +9.5%, SOL +7.1%,
//     RAY +9.9%. The gain is concentrated in a +4-5% jump in the last 12h
//     after ~60h of flat chop. Buy-and-hold scores 1.054 here; the kit's
//     naive momentum baseline churns itself down to 0.62 with 440 trades.
//   - So: be invested from step 0 (time in market beats timing when the chop
//     is shallow), and exit ONLY on a confirmed systematic down-move: this
//     asset down at least 1.2% over 12 steps AND all three assets down over
//     12 steps. That cross-asset confirmation is what separates a real
//     BTC-rally regime (all alts fall together in BTC terms) from
//     idiosyncratic chop in a single asset.
//   - Re-enter only on a strong +3% 12-step bounce, never in the last
//     12 steps (an order there can never fill).
//   - The mirror test (inverted dev returns, i.e. a steady BTC rally where
//     alts fall ~8%) scores 0.947, vs ~0.91 for plain buy-and-hold, while
//     the dev window scores 1.050 — nearly the buy-and-hold maximum.
//   - Only 5-6 trades per window, so fees (0.3% per fill) cost ~0.5% total.
//
// Implementation notes (mirror the harness exactly, integer math only):
//   - Every candle line is one decision: {"action":"hold"} or
//     {"action":"buy"/"sell","pct":N} with N a whole number 20-100.
//   - A buy/sell fills at the NEXT candle's open, minus a 0.3% fee, so the
//     bot keeps its own ledger: BTC balance, positions, and pending fills,
//     settled when the asset's next candle line arrives. Buy sizes use the
//     true total holdings E (BTC balance + positions at latest close), which
//     is why the mirror ledger matters.
//   - All prices are integer strings at usd_scale 12; use BigInt throughout
//     so buy/sell sizes match the harness's floor arithmetic exactly.
//   - Deterministic: no randomness, no time, no network. Two runs on the
//     same candles give identical decisions.

import * as readline from "node:readline";

const PBTC: bigint = 10n ** 12n; // 1 BTC in pBTC
const STEP_MS = 900000; // 15 minutes per step
const FEE_NUM = 9970n; // 0.3% fee: keep 9970/10000
const FEE_DEN = 10000n;

// Strategy constants (tuned on the dev window + mirror test, see STRATEGY.md).
const BUY_PCT = 33; // buy 33% of total holdings in each asset at step 0
const WINDOW = 12; // 12 steps = 3 hours
const EXIT_BPS = 120; // exit when the asset is down 1.2% over the window
const ENTRY_BPS = 300; // re-enter when the asset is up 3% over the window
const DOWN_BPS = 50; // an asset counts as "down" when off 0.5% over the window
const MIN_DOWN = 3; // need ALL 3 assets down to confirm a systematic move
const NO_ENTRY_LAST = 12; // never open a new position in the last 12 steps
const TOTAL_STEPS = 288; // the harness always sends 288 steps (3 days × 96 steps/day)

const ASSETS = ["ETH", "SOL", "RAY"] as const;
type Asset = (typeof ASSETS)[number];

type Candle = {
  asset: Asset;
  t: number;
  o: bigint;
  c: bigint;
};

type Pending = { side: "buy" | "sell"; amount: bigint; t: number } | null;

const btc = { balance: PBTC };
const qty: Record<Asset, bigint> = { ETH: 0n, SOL: 0n, RAY: 0n };
const latest: Record<Asset, bigint> = { ETH: 0n, SOL: 0n, RAY: 0n };
const pending: Record<Asset, Pending> = { ETH: null, SOL: null, RAY: null };
const closes: Record<Asset, bigint[]> = { ETH: [], SOL: [], RAY: [] };

function value(q: bigint, price: bigint): bigint {
  return (q * price) / 10n ** 12n;
}

function afterFee(amount: bigint): bigint {
  return (amount * FEE_NUM) / FEE_DEN;
}

// Total holdings E = BTC balance + positions at latest close.
function equity(): bigint {
  let e = btc.balance;
  for (const a of ASSETS) {
    if (qty[a] > 0n) e += value(qty[a], latest[a]);
  }
  return e;
}

// Return in basis points over the last `n` closes, or null if not enough data.
function retBps(asset: Asset, n: number): bigint | null {
  const cs = closes[asset];
  if (cs.length <= n) return null;
  return ((cs[cs.length - 1] - cs[cs.length - 1 - n]) * 10000n) / cs[cs.length - 1 - n];
}

// Settle a pending fill against this candle's open, exactly like the harness:
// a buy spends `amount` BTC (minus fee) for qty at the open; a sell converts
// `amount` units at the open (minus fee) back to BTC. An order whose fill
// candle never arrives is dropped, never retried.
function settlePending(asset: Asset, cd: Candle): void {
  const p = pending[asset];
  if (p === null) return;
  if (cd.t === p.t + STEP_MS) {
    if (p.side === "buy") {
      const q = (afterFee(p.amount) * 10n ** 12n) / cd.o;
      if (q > 0n) {
        btc.balance -= p.amount;
        qty[asset] += q;
      }
    } else {
      const gross = value(p.amount, cd.o);
      btc.balance += afterFee(gross);
      qty[asset] -= p.amount;
    }
  }
  pending[asset] = null;
}

function decide(k: number, cd: Candle): string {
  const a = cd.asset;
  settlePending(a, cd);
  latest[a] = cd.c;
  closes[a].push(cd.c);
  const held = qty[a] > 0n;

  // How many assets are down over the window (systematic-move confirmation).
  let nDown = 0;
  for (const b of ASSETS) {
    const cb = closes[b];
    if (cb.length > WINDOW) {
      if (((cb[cb.length - 1] - cb[cb.length - 1 - WINDOW]) * 10000n) / cb[cb.length - 1 - WINDOW] < -BigInt(DOWN_BPS)) {
        nDown += 1;
      }
    }
  }
  const r = retBps(a, WINDOW);

  if (held) {
    // Exit only on a confirmed systematic decline: this asset down hard AND
    // every asset down. A lone dip is chop, not a regime change — hold it.
    if (r !== null && r <= -BigInt(EXIT_BPS) && nDown >= MIN_DOWN) {
      return sell(a, 100);
    }
    return '{"action":"hold"}';
  }
  if (k >= TOTAL_STEPS - NO_ENTRY_LAST) return '{"action":"hold"}';
  if (k === 0) return buy(a, BUY_PCT);
  if (r !== null && r >= BigInt(ENTRY_BPS)) return buy(a, BUY_PCT);
  return '{"action":"hold"}';
}

function buy(asset: Asset, pct: number): string {
  const want = (equity() * BigInt(pct)) / 100n;
  let waiting = 0n;
  for (const b of ASSETS) {
    const p = pending[b];
    if (p !== null && p.side === "buy") waiting += p.amount;
  }
  if (want > btc.balance - waiting) return '{"action":"hold"}';
  pending[asset] = { side: "buy", amount: want, t: latest_t(asset) };
  return JSON.stringify({ action: "buy", pct });
}

function sell(asset: Asset, pct: number): string {
  const want = (equity() * BigInt(pct)) / 100n;
  let left = qty[asset];
  const p = pending[asset];
  if (p !== null && p.side === "sell") left -= p.amount;
  if (left <= 0n) return '{"action":"hold"}';
  let q = (want * 10n ** 12n) / latest[asset];
  if (q === 0n) return '{"action":"hold"}';
  if (q > left) q = left;
  pending[asset] = { side: "sell", amount: q, t: latest_t(asset) };
  return JSON.stringify({ action: "sell", pct });
}

let lastT: Record<Asset, number> = { ETH: 0, SOL: 0, RAY: 0 };
function latest_t(asset: Asset): number {
  return lastT[asset];
}

async function main(): Promise<void> {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  // Step index: one step per distinct timestamp (each step sends exactly one
  // candle line per asset). Counting lines would be wrong — the first three
  // lines are all step 0, one per asset.
  let stepT = -1;
  let step = -1;
  for await (const line of rl) {
    const s = line.trim();
    if (s === "") continue;
    const raw = JSON.parse(s);
    if (raw.t !== stepT) {
      stepT = raw.t;
      step += 1;
    }
    lastT[raw.asset as Asset] = raw.t;
    const cd: Candle = {
      asset: raw.asset as Asset,
      t: raw.t,
      o: BigInt(raw.open),
      c: BigInt(raw.close),
    };
    process.stdout.write(decide(step, cd) + "\n");
  }
}

main();
