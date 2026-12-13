# Changelog

## 2.4.23 · Changelog alignment and cache refresh · December 13, 2026

- Replaced the stale in-app update label with the current release entry.
- Enforced one shared left edge for Changelog card headings, paragraphs, and repository action, including narrow screens.
- Bumped root and dashboard asset cache keys so browsers request the updated dashboard bundle.


## 2.4.16 · Layout consistency and QA safeguards · December 3, 2026

- Aligned the Feedback & Privacy heading and description to the existing GitHub Issues action inset without shifting the action button or privacy note.
- Synchronized the in-app version label, browser asset cache keys, and ReSignal favicon cache key.
- Added a UI asset contract test so version and official logo references stay consistent across both entry points.

## 2.3.0 · Competition readiness · November 30, 2026

- Expanded the ranked universe to all conservatively eligible tokenless records in the sealed snapshot, including eligible records above the watchlist floor, while preserving full watchlist coverage.
- Corrected token-status classification to use the snapshot's token identifiers rather than market-cap availability alone.
- Added category-aware, risk-conscious six-step activity plans to protocol dossiers, with explicit checks for live incentives, fees, eligibility, contract safety and exit paths.
- Added local preflight checks for board integrity, dashboard network references, and screenshot image dimensions before dossier generation.
- Kept the implied-value formula transparent and labelled it as a heuristic, not a forecast or airdrop promise.

## 2.2.1 · Filter dialog fix · November 30, 2026

- Replaced the browser-native filter naming prompt with an accessible in-app dialog that works consistently in embedded and regular browsers.

## 2.2.0 · Product experience update · November 30, 2026

- Added a keyboard-accessible command palette for navigating all modules and opening matching protocol dossiers (Ctrl/Cmd+K).
- Added locally saved discovery filters and recent searches, with remove/apply controls.
- Added a System theme option that follows the device preference, including live preference changes.
- Added Help & Feedback and Changelog pages; updated the navigation to 17 functional modules.
- Refined the ReSignal mark, active states, and loading accent around the official emerald and cyan palette.
- Added visible product versioning and documented local-only research storage.
- Preserved the snapshot dataset, scoring model, existing preference keys, static generator, and Pages paths.

## ReSignal brand update

- Adopted the official **ReSignal by RemuStudio** product identity.
- Added the descriptor **Blockchain Protocol Intelligence & Research Platform** and tagline **Discover. Analyze. Anticipate.**
- Replaced dashboard identity with a custom ReSignal mark, favicon, branded loading state, browser metadata, and an About ReSignal page.
- Branded downloaded reports and renamed their filenames with the `resignal-` prefix.
- Kept the source repository, Pages URL, snapshot data, calculations, build architecture, and existing browser preference storage keys intact.

