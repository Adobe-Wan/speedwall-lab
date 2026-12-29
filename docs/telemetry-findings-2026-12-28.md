# Telemetry speed wall flights: findings (2026-12-28)

Four ships flown by hand on the keyboard with game telemetry: Gladius (control), Hornet F7A Mk II, M80, Arrow. Data file:
`data/ship-limits/ship-limits.v1.json`. Per-flight summaries: `research/telemetry/2026-12-28/`. Plan: `docs/telemetry-flights.md`.

## 1. Can telemetry be trusted? Yes (high confidence)

- Every Gladius direction matched the October vJoy fixture within **0.4 % in speed and 1.1 % in G**. SCM reads 226 m/s (the
  wiki says 226; the fixture's 225 came from the HUD).
- **Sample rate:** the recorder keeps about **19–20 readings a second** (one in 8–9 game frames; the game streams about
  150–175 frames a second). One gap of 20 s was a game reload, which also restarts `game_ms`.
- **`g` is in G** (it equals the slope of `speed` divided by 9.81). At rest it reads 0: no gravity term in space.
- **No lag** between G and speed at this sample rate (best fit 0 ms, correlation 1.00). Pushes reach 90 % of full G in
  0.15–0.45 s; the boosted ones ramp slowest.
- Readings repeat almost exactly: two boosted right strafes per ship agreed within 2 m/s and 0.1 % G. Three runs per
  direction is more than this needs.

## 2. How does G fall near the wall? (high confidence for straight pushes)

- **Without boost, G stays at 100 % until the SCM limit** on all four ships, then drops to 0 within one reading. G gives no
  early hint; a warning has to count down from speed.
- **With boost, G fades before the wall.** It falls below 90 % of full push about **2.2–2.9 s before the forward and side
  walls**, but only **0.6–1.0 s before the tail wall**. The M80's weak side push (6.2 G) fades from about 5 s out.
- Speeds where the boosted push falls to 75 / 50 / 25 %, forward: Gladius 381 / 439 / 484, Hornet 356 / 405 / 445,
  M80 400 / 465 / 517, Arrow 378 / 433 / 478 m/s (side and back in the data file).
- Boosted G ÷ SCM G equals the wiki's per-axis boost multiplier exactly (Gladius all six axes; forward on every ship:
  1.55, 1.55, 1.65, 1.55).

## 3. How early can the warning fire? (medium confidence; misfires not yet measured)

- **Without boost:** the trigger speed for a lead time L is SCM − G × 9.81 × L, per direction. Forward pushes are so
  strong that a 1 s warning fires 40 % of the way into a 1.7 s push (Gladius 88 m/s); back and down pushes are weak, so
  the same warning fires at 182 / 175 m/s. A lead of 0.5 s is the most that means anything forward.
- **With boost, "red at a quarter of full push"** comes about **1 s before the forward and side walls** (G is at 14–23 % of
  full one second out), but only about **0.3 s before the tail wall** (still 43–75 % half a second out).
- Lead-time table per ship and direction: the per-flight summaries.
- **Misfires:** one minute of normal Gladius flying gave 1 SCM warning (it reached the cap) and 5 boost-rule fires,
  4 without a wall. That rule cannot see the keys, so most of those are let-gos the app would skip. A rate needs
  ordinary sessions (`analyze-flight.mjs --free`); a Squadron Battle match in the Arrow is the first.
- Not tested: pushes combined with rotation (see 5).

## 4. What predicts boosted side speed? No single rule (high confidence)

| Ship | Measured side | (nose + tail) / 2 | 1.75 × SCM |
|---|---|---|---|
| Gladius | 394 | 394 | 396 |
| Hornet F7A Mk II | 364 | **364** | 385 (+5.8 %) |
| M80 | 394 | 405 (+2.7 %) | **394** |
| Arrow | 390 | **390** | 401 (+2.8 %) |

Each rule fails on one ship. The lower of the two fits all four (it predicted the Arrow before it flew), but it was found
after the data and has no stated mechanism: label it `model`, and measure each ship. The owner's view: the designers tune
each ship by hand across archetypes, so a formula should not be expected.

## 5. Not covered

- **Roll and other rotation while pushing.** Every value is a straight push. Turning the ship turns the push, and the wall
  then depends on the angle between nose and velocity, which telemetry does not report.
- **Blackout:** boosted down from a stop blacked out the Gladius (4.5 s, 273 m/s) and the Arrow (275 m/s); the Arrow also
  blacked out at its side wall (13.4 G). Telemetry has no blackout field; the script spots it as boost cutting out while the
  boost key is still held.
- Hardware: flown on one PC; nothing here depends on the sticks, which were not touched during runs.
