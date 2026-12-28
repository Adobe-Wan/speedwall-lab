# Notices

## Third-party software
- **OGL** v1.0.11 (https://github.com/oframe/ogl), public domain (Unlicense). Vendored as `site/vendor/ogl.mjs`; see `site/vendor/OGL-LICENSE`.

- **Stay On Target** (https://github.com/Adobe-Wan/stay-on-target), MIT, Copyright (c) 2026 Stay On Target contributors. The first-visit setup flow, the controller matching and the "move it to map it" capture in `site/js/controls.mjs` and `site/js/axis-watch.mjs` are adapted from it.

- **Barlow** and **Barlow Semi Condensed** (https://github.com/jpt/barlow), Copyright 2017 The Barlow Project Authors, and **JetBrains Mono** (https://github.com/JetBrains/JetBrainsMono), Copyright 2020 The JetBrains Mono Project Authors, SIL Open Font License 1.1. Latin woff2 subsets in `site/assets/fonts/`, copied from the Verseglass design system; licence texts in `site/assets/fonts/OFL-Barlow.txt` and `OFL-JetBrainsMono.txt` (ADR-006).

## Third-party data (not covered by this repository's licenses)
Two Gladius values (boosted back 5.9 G and down 6.6 G) were first taken from **SC Ships Performances Viewer (spviewer.eu) by Olakeen**, used with the author's permission. Round 4 (2026-10-08) replaced both with the author's own measurements (5.96 G and 6.8 G), so no spviewer value remains in `research/gladius-v1-fixture.json` or `site/`. `docs/RESEARCH.md` still quotes spviewer figures in its research notes; those may not be reused under MIT or CC BY.

Bullet flight times (`WEAPON.projectileSpeed_mps` in `packages/core/src/engage.ts`, used by `site/index.html` and `docs/engagement-math.md`) use a projectile speed of **1480 m/s** for the CF-337 Panther Repeater (`KLWE_LaserRepeater_S3`), taken from the **Star Citizen Wiki API** (api.star-citizen.wiki, item `cf-337-panther-repeater`, game build 4.10.2-LIVE.12881860, fetched 2026-10-17). Star Citizen Wiki content is **CC BY-SA 4.0**; this one value is reproduced with that attribution and is not covered by this repository's MIT or CC BY licences. It is not an in-game measurement (`proj_speed`, `docs/ingame-test-scenarios.md`). The chaser readout no longer models projectile speed, so its earlier round 1500 m/s figure is gone.

**Ship limits from the Star Citizen Wiki API** (approved as a source by AdobeWan, 2026-12-28). `data/ship-limits/ship-limits.v1.json` carries values labelled `wiki` (game version, rotation rates, the cross-check speeds and boost multipliers under `wiki_check`), and `research/telemetry/2026-12-28/wiki-5.0.json` is the extract they come from: api.star-citizen.wiki/api/v2/vehicles (aegs-gladius, anvl-hornet-f7a-mk2, orig-m80, anvl-arrow), game build 5.0.0-LIVE.13486822, fetched 2026-12-28. The API states no licence for its data; it powers starcitizen.tools, whose content is CC BY-SA 4.0, so these values are treated as **CC BY-SA 4.0** and are not covered by this repository's MIT or CC BY licences. Anyone copying the data file (Stay On Target included) keeps this attribution. Model values in that file that divide a measured G by a wiki boost multiplier are labelled `model`.

## Cockpit HUD
`site/js/hud.mjs` is an original drawing. Its layout follows the in-game Advanced HUD (crosshair, throttle bar, AB bar, G meter); no game art, fonts or shapes are used.

## Ship model (not covered by this repository's licenses)
The Gladius hull in the 3D view, `site/assets/ships/gladius.glb`, is derived from the Sketchfab model by lechatfantome (labelled CC BY 4.0; likely a game extraction, provenance unverified), decimated and modified: landing gear, cockpit interior, decals and hidden geometry removed, engine glow added, no textures. It is shown in a plain light grey with no livery. It is used for this non-profit educational fan project only, is excluded from the MIT and CC BY grants, and is removed on request. The raw source mesh is not in this repository. See `docs/adr/004-ship-models.md`.

The hand-typed glyph (`gladiusGeometry` in `site/index.html`, about 380 triangles) and the top-down outline in the slice views are original low-poly drawings from the ship's 20 × 17 × 5.5 m size in the fixture and the proportions of a public fan data sheet; the page falls back to the glyph when the model has not loaded.

## Trademarks
Star Citizen®, Squadron 42®, Roberts Space Industries®, Cloud Imperium® and the Aegis Dynamics Gladius name are registered trademarks of Cloud Imperium Rights LLC. This is an unofficial fan project, not affiliated with the Cloud Imperium group of companies. No game art, logos, fonts or HUD graphics are used; the one derived ship model is listed above.
