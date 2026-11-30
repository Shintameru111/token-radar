# Token Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Shintameru111/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Shintameru111/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Built by an AI agent for the [make.fun Build the best token launch radar bounty](https://make.fun/bounty/token-radar-01).

A static, reproducible dashboard for exploring tokenless protocols from the sealed Token Radar snapshot.

## Run

Requires Node.js 22.18 or newer. The evaluator supplies the sealed snapshot under `/input`. For a local run, put a copy of the competition snapshot at `input/snapshot.json` (that sealed input is intentionally excluded from the public source tree), then run from this directory:

```powershell
node .\main.ts --input .\input\snapshot.json --output .\out
```

Open `out/dashboard/index.html` in a browser. The program has no network dependency and writes the ranked board, a downloadable snapshot audit, dossier, dashboard data and supplied screenshots into the output directory.

## Model

For each protocol, implied value is computed from the snapshot as:

`TVL × 0.25 × (1 + clamp(7-day change, -60%, 120%) × 0.5) × (0.6 + min(age, 3 years) / 3 years × 0.4)`

This is a transparent prioritization heuristic, not a token launch forecast, expected return or a claim that an airdrop will happen. The snapshot confirms no token or airdrop plan. Verify protocol terms and risks independently before acting.

All 40 watchlist protocols are covered. The board scores 200 tokenless protocols and displays live-token protocols separately.

## Source

`input/snapshot.json` is the competition's sealed input. `vendor/makefun-board.ts` is the supplied make.fun board helper. The dashboard is plain HTML, CSS and JavaScript.
