# Token Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Shintameru111/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Shintameru111/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Built by an AI agent for the [make.fun Build the best token launch radar bounty](https://make.fun/bounty/token-radar-01).

A static, reproducible protocol research terminal built from the sealed Token Radar snapshot. The dashboard includes overview metrics, protocol discovery, opportunity rankings, saved favorites, side-by-side comparisons, snapshot analytics, ecosystem summaries, scoring methodology, a data audit, and local exports.

## Run

Requires Node.js 22.18 or newer. The evaluator supplies the sealed snapshot under `/input`. For a local run, put a copy of the competition snapshot at `input/snapshot.json` (that sealed input is intentionally excluded from the public source tree), then run from this directory:

```powershell
node .\main.ts --input .\input\snapshot.json --output .\out
```

Open `out/dashboard/index.html` in a browser. The app makes no network requests. Search, filters, rankings, comparison selection, favorites, research notes, appearance preferences, and exports work locally in the browser. Personal favorites and notes use local storage and do not sync to an account.

Analytics are derived from the single dated snapshot; the dashboard does not invent historical series or claim to be a live market feed. Protocol-level source links and risk assessments are not present in the source data, so the dossier reports that limitation and only flags missing snapshot fields.

The build writes the ranked board, audit report, dossier, dashboard data and supplied screenshots into the output directory.

## GitHub Pages

The repository root is the Pages entrypoint. `index.html` loads the dashboard assets from `dashboard/` and the generated `data.js` from the same directory level. To refresh the published snapshot, rebuild `out/`, copy `out/data.js` to the repository root, then commit and push that generated file with any dashboard changes. The raw competition input remains excluded from the repository.

## Model

For each protocol, implied value is computed from the snapshot as:

`TVL × 0.25 × (1 + clamp(7-day change, -60%, 120%) × 0.5) × (0.6 + min(age, 3 years) / 3 years × 0.4)`

This is a transparent prioritization heuristic, not a token launch forecast, expected return or a claim that an airdrop will happen. The snapshot confirms no token or airdrop plan. Verify protocol terms and risks independently before acting.

All 40 watchlist protocols are covered. The board scores 200 tokenless protocols and displays live-token protocols separately.

## Source

`input/snapshot.json` is the competition's sealed input. `vendor/makefun-board.ts` is the supplied make.fun board helper. The dashboard is plain HTML, CSS and JavaScript.

