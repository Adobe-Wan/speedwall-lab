# Speedwall Lab: notes for Claude Code

- **Build spec:** `PLAN.md`. Build phase by phase (P0 → P7) and stop for review after each. `docs/RESEARCH.md` is background; where they disagree, PLAN.md wins.
- **Source of truth for numbers:** `research/gladius-v1-fixture.json`. Never invent a stat; anything not in the fixture is out of scope or marked `assumed`.
- **The live alpha:** `site/index.html`, a single file deployed to GitHub Pages by `.github/workflows/pages.yml` on every push to `main`.
  - Keep it working while the real app is built. Once P5 ships, replace it with the built app (same `site/` folder or the Vite `dist/`).
  - Its physics is a prototype port; `PLAN.md` §4 is the spec.
- **Rules:**
  - MIT code, CC BY data. No CIG assets, with one exception: the ship models under `site/assets/ships/` may be derived (decimated, stripped, rebuilt) from third-party game-extracted meshes for this non-profit educational fan project. Each one carries its provenance in `NOTICE.md`, `REUSE.toml` and `docs/adr/004-ship-models.md`, is excluded from the MIT/CC BY grants, and is removed on request. The raw source meshes are never committed.
  - No new third-party data, with one exception: the **Star Citizen Wiki** (api.star-citizen.wiki) is an approved source (AdobeWan, 2026-12-28). Label its values `wiki` with the game build, list them in `NOTICE.md`, and keep them out of the MIT/CC BY grants (treated as CC BY-SA 4.0). Measured values win where they exist. Spviewer values stay listed in `NOTICE.md` until replaced.
  - Game telemetry stays on the player's PC: never commit raw recorder CSVs (`.gitignore`); commit only derived summaries from `tools/telemetry/analyze-flight.mjs`. Never drive the game with the vJoy harness while telemetry is recorded.
  - New runtime dependencies need an ADR and a license check.
  - Respect the performance budgets in PLAN.md §9.
- **Harness:** `tools/sc-flighttest` drives Star Citizen through vJoy. Use it only in Arena Commander, with the user present. Never in the PU or PvP.
