// BTC Ledger entry: confirmed-trend follower for ETH, SOL and RAY quoted in BTC.
//
// Strategy (see STRATEGY.md for the full description):
//   Per asset, independently, the bot keeps the close history and two EMAs of the closes
//   (a slow 96-candle EMA, about 24 h, and a faster 48-candle EMA, about 12 h).
//   It buys 30% of total holdings only when a trend is confirmed on every test at once:
//     - the close is above the slow EMA by more than 0.2%,
//     - the slow EMA itself is higher than it was 16 candles (4 h) ago,
//     - the 32-candle (8 h) momentum is above +2%,
//     - the 16-candle (4 h) momentum is also positive (no buying a bounce whose
//       last few hours are already rolling over).
//   It sells the whole position when any exit test fires:
//     - the 32-candle momentum falls below 0%, or
//     - the close drops under the fast EMA by more than 0.2%, or
//     - the close falls 4% below the highest close since the position was opened.
//   After a sale it waits at least 16 candles before re-entering the same asset.
//   The strict entry keeps the bot in cash through downtrends and chop (the score
//   multiplies final BTC by one minus the worst drawdown, so avoiding drawdowns is
//   worth as much as gains), and the 30% size caps any single asset at under a third
//   of holdings, so three simultaneous positions still leave a cash buffer and no
//   buy is ever rejected for lack of BTC.
//
// The protocol (agent-fun/btc-ledger/v1): one JSON candle line in, exactly one JSON
// decision line out, prices are decimal integer strings in pBTC per whole unit.
// Decisions are pure functions of the lines seen so far: no randomness, no clock,
// no I/O beyond stdin/stdout, so the two graded runs agree line for line.

const STEP_MS = 15 * 60_000;
const BUY_PCT = 30;
const SELL_PCT = 100;
const HOLD = { action: 'hold' } as const;

const EMA_SLOW = 96; // ~24 h of 15-minute candles
const EMA_FAST = 48; // ~12 h
const EMA_RISE_LAG = 16; // slow EMA must be above its value 16 candles ago
const MOM_LAG = 32; // 8 h momentum window
const MOM_SHORT_LAG = 16; // 4 h momentum window, used as an entry confirmation
const ENTRY_MOM = 0.02; // require +2% over the momentum window to enter
const ENTRY_BUF = 0.002; // close must clear the slow EMA by 0.2%
const EXIT_BUF = 0.002; // close under the fast EMA by 0.2% exits
const TRAIL = 0.04; // 4% trailing stop from the best close since entry
const COOLDOWN = 16; // candles to sit out after a sale fills

interface AssetState {
  closes: number[];
  emaSlow: number;
  emaFast: number;
  emaSlowHist: number[];
  held: boolean;
  pending: { side: 'buy' | 'sell'; t: number } | null;
  peak: number;
  cooldownFrom: number; // candle index of the last filled sale; -1e9 when none
}

const states = new Map<string, AssetState>();

function stateFor(asset: string): AssetState {
  let s = states.get(asset);
  if (s === undefined) {
    s = {
      closes: [],
      emaSlow: 0,
      emaFast: 0,
      emaSlowHist: [],
      held: false,
      pending: null,
      peak: 0,
      cooldownFrom: -1_000_000_000,
    };
    states.set(asset, s);
  }
  return s;
}

async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString('utf8');
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString('utf8');
}

function decide(line: string): object {
  let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
  try {
    c = JSON.parse(line);
  } catch {
    return HOLD;
  }
  if (c === null || typeof c !== 'object') return HOLD;
  const { asset, t, open, close } = c;
  if (
    typeof asset !== 'string' ||
    !Number.isSafeInteger(t) ||
    typeof open !== 'string' ||
    typeof close !== 'string' ||
    !/^[0-9]{1,20}$/.test(open) ||
    !/^[0-9]{1,20}$/.test(close)
  ) {
    return HOLD;
  }
  const s = stateFor(asset);
  const price = Number(BigInt(close));
  if (!Number.isFinite(price) || price <= 0) return HOLD;

  // A pending order filled at this candle's open only when this is the very next step.
  if (s.pending !== null) {
    if ((t as number) === s.pending.t + STEP_MS) {
      s.held = s.pending.side === 'buy';
      if (s.held) {
        s.peak = price;
      } else {
        s.cooldownFrom = s.closes.length; // index this candle will occupy
      }
    }
    s.pending = null;
  }

  const i = s.closes.length; // zero-based index of this candle
  s.closes.push(price);
  if (i === 0) {
    s.emaSlow = price;
    s.emaFast = price;
  } else {
    s.emaSlow += (price - s.emaSlow) * (2 / (EMA_SLOW + 1));
    s.emaFast += (price - s.emaFast) * (2 / (EMA_FAST + 1));
  }
  s.emaSlowHist.push(s.emaSlow);
  if (s.held && price > s.peak) s.peak = price;

  // Warm-up: the slow EMA and both lookbacks need a full window of history first.
  if (i < EMA_SLOW || i < MOM_LAG + 1) return HOLD;
  const momBase = s.closes[i - MOM_LAG]!;
  if (momBase <= 0) return HOLD;
  const mom = price / momBase - 1;

  if (!s.held) {
    if (i - s.cooldownFrom < COOLDOWN) return HOLD;
    const rising = s.emaSlow > s.emaSlowHist[i - EMA_RISE_LAG]!;
    // Short-horizon confirmation: the last 4 h must also be net positive, so the bot
    // does not buy the first candle of a bounce whose final hours are already
    // rolling over. (Added after the first local grade: it left the practice score
    // unchanged and slightly improved the mirrored-window stress score.)
    const momShortBase = s.closes[i - MOM_SHORT_LAG]!;
    const momShort = momShortBase > 0 ? price / momShortBase - 1 : 0;
    if (price > s.emaSlow * (1 + ENTRY_BUF) && rising && mom > ENTRY_MOM && momShort > 0) {
      s.pending = { side: 'buy', t: t as number };
      return { action: 'buy', pct: BUY_PCT };
    }
    return HOLD;
  }

  const belowFast = price < s.emaFast * (1 - EXIT_BUF);
  const trailed = s.peak > 0 && price < s.peak * (1 - TRAIL);
  if (belowFast || trailed || mom < 0) {
    s.pending = { side: 'sell', t: t as number };
    return { action: 'sell', pct: SELL_PCT };
  }
  return HOLD;
}

for await (const line of stdinLines()) {
  if (!process.stdout.write(`${JSON.stringify(decide(line))}\n`)) {
    await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
  }
}
