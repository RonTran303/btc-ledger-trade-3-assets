# BTC Ledger — Strategy

## The problem

Start with 1 BTC. Trade ETH, SOL and RAY, each quoted in BTC, over 288
15-minute steps (3 days). One decision per asset per step: hold, or buy/sell
a whole percentage (20–100%) of total holdings. Fills happen at the next
candle's open minus a 0.3% fee. At the end, everything is liquidated at the
latest close minus 0.3%. Score = final BTC × (1 − worst drawdown), so a
strategy is punished both for losing money and for riding big dips.

## What the dev window taught us

The dev window (2026-12-01 → 2026-12-04) is a BTC crash in disguise: BTC
fell 11.28% in USD (59,476 → 52,765) while ETH/SOL/RAY fell only 2.5–5% in
USD, so quoted in BTC all three alts ROSE — ETH +9.51%, SOL +7.08%,
RAY +9.86%. The shape matters more than the totals: ~60 hours of flat chop
(max 15-min moves ±1.5–2.4%), then a sharp +4–5% jump in the last 12 hours.
The +7–10% total gain is concentrated at the end.

Two kit baselines frame the space:

- **Hold** (no trades): score exactly 1.000. Safe, but a no-trade entry
  ranks below every trader and takes no prize.
- **Momentum** (buy 20% on an up candle, sell 100% on a down candle):
  score 0.621 with 440 trades. Per-candle momentum churns itself to death
  in the chop — fees alone eat 0.23 BTC.

Our sibling BTC-race bots (4h and 24h races, both profitable in dev at
+$18.93 and +$19.99) use the opposite of momentum: a pullback-in-uptrend
entry (buy the dip only while the long trend is up) with a take-profit and a
stop-loss. The lesson carries over: **don't chase every candle; wait for a
confirmed move, and let the position ride.**

## The strategy

1. **Buy at the open.** At step 0, buy 33% of total holdings in each of
   ETH, SOL and RAY (99% invested, 1% BTC kept as buffer). In a window
   where alts grind up in BTC terms, time in market beats timing.
2. **Exit only on a confirmed systematic decline.** Sell an asset 100%
   when two things are true at once: the asset itself is down ≥1.2% over
   the last 12 steps (3h), AND all three assets are down over the same
   12 steps (each off ≥0.5%). The cross-asset confirmation is the key
   idea: a real BTC-rally regime pushes all alts down together in BTC
   terms, while single-asset chop is idiosyncratic noise and should be
   held through.
3. **Re-enter only on a strong bounce.** Buy back 33% when the asset is
   up ≥3% over 12 steps — a move that only happens on a real reversal,
   not on chop. Never open a new position in the last 12 steps (an order
   placed there can never fill).
4. **Mirror ledger.** The bot keeps its own books exactly like the
   harness: BTC balance, positions, pending fills (settled at the next
   candle's open, minus 0.3%), so every buy size uses the true total
   holdings E. All arithmetic is integer (BigInt) — no floats, no
   randomness, no time, no network. Two runs on the same candles give
   identical decisions.

## Results (kit grade-local, process driver)

| Test | Score | Final BTC | Max drawdown | Trades |
| --- | --- | --- | --- | --- |
| Dev window 2026-12-01 → 12-04 | **1.0501** | 1.0711 | 1.96% | 5 |
| Mirror test (inverted returns = steady BTC rally) | **0.9470** | 0.9791 | 3.28% | 6 |
| Buy-and-hold, dev window (reference) | 1.0544 | 1.0809 | 2.45% | 3 |
| Buy-and-hold, mirror test (reference) | ~0.91 | — | — | 3 |
| Kit momentum baseline, dev window | 0.6209 | 0.7880 | 21.20% | 440 |

The mirror test is the honest one: if the final window (2026-12-11 →
2026-12-14) turns out to be a BTC rally instead of a BTC slide, this bot
still scores 0.947 — about 4 points above plain buy-and-hold — while
giving up only 0.4 points on the dev window. Only 5–6 trades per window,
so fees cost ~0.5% total instead of the momentum baseline's ~23%.

## Why this beats the baselines

- **vs momentum:** 5 trades instead of 440 — the chop can't churn it.
- **vs buy-and-hold:** same upside in an alt-friendly window, but it
  steps aside when all three assets confirm a BTC rally, cutting the
  worst drawdown from ~2.5% to ~2% on the dev window and from ~9% to
  ~3% on the mirror.
- **vs a lone-asset stop-loss:** the cross-asset confirmation avoids
  selling on idiosyncratic dips. In the dev window the bot sells only
  once mid-window (SOL) and buys it back higher — a small, bounded cost
  for the insurance.

## Files

- `main.ts` — the bot (Node 22, erasable TypeScript, BigInt only).
  Reads btc-ledger/v1 candle lines on stdin, writes one decision per line.
- `STRATEGY.md` — this file.
