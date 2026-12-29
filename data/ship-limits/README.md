# Ship limits data file

`ship-limits.v1.json` is the data contract between Speedwall Lab and Stay On Target: per ship, the top speed without boost,
the full push (G) in six directions with and without boost, the boosted speed walls, where the boosted push fades, and the
rotation rates. Stay On Target copies the file per release; Speedwall Lab publishes it. Schema: `ship-limits.v1.schema.json`.

## Reading a value

Every number is `{ "value": …, "label": … }`:

| Label | Meaning |
|---|---|
| `measured` | Flown and recorded with game telemetry on the owner's PC (method below) |
| `wiki` | Star Citizen Wiki API, game build in `game_version` |
| `model` | Worked out from measured values by the rule in its `note` |

Unknown values are `null` with a `note` saying why. Nothing is invented.

## Ships (version 1.0.0, 2026-12-28)

| Ship | Telemetry ID | SCM | Boosted nose / side / tail | Full boosted G fwd / side / back |
|---|---|---|---|---|
| Gladius | `AEGS_Gladius` | 226 | 520 / 394 / 268 | 21.36 / 13.04 / 5.98 |
| Hornet F7A Mk II | `ANVL_Hornet_F7A_Mk2` | 220 | 478 / 364 / 249 | 17.42 / 10.31 / 5.67 |
| M80 | `ORIG_m80` | 225 | 560 / 395 / 250 | 23.73 / 6.16 / 4.60 |
| Arrow | `ANVL_Arrow` | 229 | 514 / 390 / 265 | 20.07 / 13.41 / 6.04 |

## Method

Keyboard only (0 or 100 % input), from a full stop, one key per run, held until speed stopped rising plus 2 s.
Arena Commander Free Flight, decoupled, G-Safe off, speed limiter at maximum. Recorded with Stay On Target's flight recorder and
summarised on the PC by `tools/telemetry/analyze-flight.mjs`; only those summaries (`research/telemetry/2026-12-28/`) left the
PC. Runs were labelled from the logged keys. Drop rules and the plan: `docs/telemetry-flights.md`.

The readings repeat almost exactly (two boosted right strafes per ship agreed within 2 m/s and 0.1 % G), so most directions
were flown once. Telemetry matched the October vJoy measurements of the Gladius within 0.4 % in speed and 1.1 % in G.

## Limits

- **Straight pushes only.** Rolling, pitching or yawing while pushing turns the push with the ship, so the wall the ship is
  heading for changes. Telemetry reports neither attitude nor the direction of travel. Rotation rates are included so a
  model can account for it, but nothing here measures a combined push and turn.
- **SCM G in some directions is `model`:** boosted G divided by the wiki's boost multiplier. On the Gladius (all six
  directions) and on every ship's forward axis that division matches measurement exactly.
- **Boosted down walls are mostly unknown:** from a stop the pilot blacks out before reaching them (Gladius, Arrow).
- **Boosted side speed has no single formula** across these four ships. Measure each new ship.

## Licence

Measured and model values: CC BY 4.0, "ship limits by AdobeWan (Speedwall Lab)". Values labelled `wiki` come from the Star
Citizen Wiki API, which states no licence for its data and powers starcitizen.tools (CC BY-SA 4.0); they are treated as
CC BY-SA 4.0 and keep that attribution in any copy. See `NOTICE.md`.

## Rebuilding

`node tools/telemetry/build-ship-limits.mjs` (`--check` to verify). New ships: fly the Flight 2 list in
`docs/telemetry-flight-checklist.md`, run `analyze-flight.mjs --json`, add the JSON and the ship's wiki entry under
`research/telemetry/<date>/`, and add the ship to the build script.
