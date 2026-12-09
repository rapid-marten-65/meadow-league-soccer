# Strategy: confirmed-trend following with a hard drawdown budget

The score is final BTC multiplied by (1 - worst drawdown), so this bot is built
defence-first: it would rather sit in BTC than be invested through a falling or
choppy market, and it only commits once a trend has proven itself on several
independent tests at once.

## Per-asset state

For each of ETH, SOL and RAY the bot tracks, from the closes it has seen:

- the full close history,
- a 96-candle EMA of closes (~24 h, the slow trend) and a 48-candle EMA (~12 h),
- whether it holds the asset, the best close since entry, and a re-entry cooldown.

Prices are handled as exact integers for validation; indicator maths uses the
same deterministic floating-point path on every run, and there is no randomness,
clock or external input, so repeated runs produce identical decisions.

## Entry (all conditions together, per asset)

- At least 96 candles of history have been seen (warm-up).
- The close is more than 0.2% above the slow EMA.
- The slow EMA is higher than it was 16 candles (4 h) ago (the trend itself rises).
- The 32-candle (8 h) momentum is greater than +2%.
- The 16-candle (4 h) momentum is also positive (short-horizon confirmation).
- The asset is not held and at least 16 candles have passed since its last sale.

Then: buy 30% of total holdings. With three assets the bot can be at most ~90%
invested, always keeping a BTC buffer, and no single asset can dominate the
drawdown.

## Exit (any condition, per asset)

- The 32-candle momentum falls below 0%, or
- the close drops more than 0.2% below the fast EMA, or
- the close falls 4% below the highest close since entry (trailing stop).

Then: sell 100% of that position.

## Why these parameters

They were chosen on the practice window by robustness, not by best score: the
same settings were also run against the practice window's halves and against a
mirrored (log-return-inverted) copy of it, and the settings picked are ones that
stay near or above 1.0 BTC across all of those scenarios instead of maximising
the practice score alone. The naive baselines frame the trade-off: holding
scores exactly 1.0 but is prize-ineligible, one-candle momentum churns hundreds
of trades and loses heavily to fees and whipsaws, and unconditional buy-and-hold
wins in a rising window but gives back ~9-16% in the mirrored one. Requiring
+2% eight-hour momentum above a rising 24 h EMA cuts the trade count to a
handful, keeps fees negligible, and in the mirrored window the same exits limit
the loss to ~2%.
