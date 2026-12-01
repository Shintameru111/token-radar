# ReSignal

**ReSignal by RemuStudio**

*Blockchain Protocol Intelligence & Research Platform.*

**Discover. Analyze. Anticipate.**

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Shintameru111/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Shintameru111/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

ReSignal is a static, reproducible blockchain protocol research workspace built from a sealed snapshot. The [live dashboard](https://shintameru111.github.io/token-radar/) includes 17 modules for discovery, cross-sectional analytics, opportunity screening, comparison, protocol research, data transparency, product help, and updates.

The product has no backend and the dashboard does not fetch data from remote services. Personal favorites, notes, tags, saved filters, recent searches, and display preferences stay in the current browser and are not synced across devices.

## Run locally

Requires Node.js 22.18 or newer. The competition evaluator supplies the sealed snapshot under `/input`. For a local run, place an authorized copy at `input/snapshot.json` (the private sealed input is excluded from this repository), then run from the repository root:

```powershell
node .\main.ts --input .\input\snapshot.json --output .\out
```

Open `out/dashboard/index.html`. The build writes the ranked board, audit report, dossier, dashboard data, and supplied screenshots. The generator remains deterministic; the ranking model, farming guidance, and local preflight checks have been extended while preserving the static output contract.

## Modules

- **Main:** Overview, Protocol Discovery, Market Intelligence, Opportunity Radar, and Rankings.
- **Research:** My Watchlist, Protocol Comparison, Protocol Dossiers, Ecosystem Analytics, and Research Workspace.
- **Intelligence:** Scoring Methodology and Data Audit & Sources.
- **Tools:** Export Center.
- **System:** Settings, About ReSignal, Changelog, and Help & Feedback.

Discovery supports combined snapshot filters, named filters saved locally, recent searches, sortable columns, saved column visibility, table/card views, row selection, and page sizes of 10, 25, 50, or 100. The command palette (Ctrl/Cmd+K) navigates pages and opens matching protocol dossiers. Theme selection supports system, dark, and light modes. Opportunity Radar maps snapshot TVL against its seven-day change field, with age bands and a separate token-status filter. Market charts switch between bars and compact values.

## Data and methodology

The browser app uses the build's generated `data.js` and audit object. The source snapshot is not published. The competition's 40-protocol watchlist is fully covered. ReSignal ranks 200 records from the frozen snapshot: all 40 watchlist protocols plus 160 additional eligible pre-token candidates selected by TVL before value scoring. A separate 24-entry live-token view keeps records with a token identifier out of the pre-token ranking. Eligibility conservatively screens obvious bridge, liquid-staking, wrapped/staked, exchange and versioned products; the snapshot does not expose parent-protocol metadata, so this screen is not a guarantee that every record is an independent project.

For each scored protocol, the unchanged implied-value heuristic is:

`round(TVL × 0.25 × (1 + clamp(7-day change, -60%, 120%) / 100 × 0.5) × (0.6 + min(age, 1095 days) / 1095 × 0.4))`

Missing growth is treated as zero by the existing scorer; missing age uses the model's one-year fallback. This derived score is a prioritization aid, not market capitalization, token value, airdrop likelihood, or expected return. The source includes only one dated snapshot, so the dashboard does not claim historical trends or live market data. Farming guidance is a category-aware diligence checklist, not proof that a campaign exists: the snapshot contains no verified campaign, contract address, official URL, reward schedule or gas quote. Confirm these independently before acting. Missing descriptions and protocol-specific source links are reported as unavailable.

## GitHub Pages

The repository root is the Pages entrypoint. `index.html` loads `dashboard/app.css`, `dashboard/app.js`, and the generated root `data.js`. The public product identity is ReSignal by RemuStudio; the existing repository and deployment URL remain unchanged. To publish a refreshed authorized snapshot, rebuild `out/`, copy `out/data.js` to the repository root, then commit and push it with the source changes. Never copy `input/snapshot.json` into the public repository.

