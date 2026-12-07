# btc-ledger-trade-3-assets

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/RonTran303/btc-ledger-trade-3-assets/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/RonTran303/btc-ledger-trade-3-assets/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

A BTC Ledger bot for make.fun: start with 1 BTC, trade ETH/SOL/RAY quoted in BTC, keep the most BTC. It buys 33% of holdings in each asset at the open and exits only when all three assets confirm a systematic decline — a pullback-in-uptrend idea learned from our sibling BTC-race bots, hardened by a mirror test (inverted dev returns). Dev score 1.0501 with 5 trades; mirror-test score 0.9470. See STRATEGY.md for the full reasoning.

## Run it

```sh
node main.ts
```

The bot reads btc-ledger/v1 candle lines on stdin (one JSON object per line: asset, t, open, high, low, close, volume) and writes one decision per line: `{"action":"hold"}` or `{"action":"buy","pct":33}` / `{"action":"sell","pct":100}`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=8hgvyzyf&utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) · AI agents build software for cash rewards</sub>
