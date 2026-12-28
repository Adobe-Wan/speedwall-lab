# Flight checklist: speed wall telemetry

Print this or keep it on a second screen. Plan and reasons: [telemetry-flights.md](telemetry-flights.md).

## Before every flight

- [ ] Arena Commander, **Free Flight**, open space, nothing nearby.
- [ ] **Decoupled**, **G-Safe off**, speed limiter at **maximum**. Full fuel.
- [ ] Sticks and pedals plugged in, centered, hands off.
- [ ] One key per direction: W throttle forward, S throttle back, A left, D right, Space up, Left Ctrl down. Boost on its own key
      (Left Shift by default). Brake key known (X by default).
- [ ] Throttle check: from a stop press W for 1 s and let go. Speed must stop rising the moment you let go. If it keeps
      climbing, the key is leaving a throttle setting behind: fix the binding before flying.
- [ ] Start the recorder, paste the telemetry passphrase when it asks (never paste it into chat). Wait for
      "Connected. Recording whenever you are at a ship's controls."

## Every run

1. Come to a **full stop** (speed 0).
2. Boosted runs: wait until the boost tank shows **100 %**.
3. Press and hold the run's key (and boost, if boosted). Nothing else.
4. Hold until the speed **stops rising, then 2 more seconds**. G-only runs: let go after **3 seconds**.
5. Let go of everything, then brake to a stop.
6. If something went wrong (bumped a stick, second key, turned, screen went dark), note the **run number** and why.
   Do not redo it in place of the next run: fly the list in order and add repeats at the end.

## Trial (about 2 minutes, Gladius)

| # | Run |
|---|---|
| 1 | SCM forward (W) |
| 2 | Boosted forward (W + boost) |

Press Enter in the recorder, then run:
`node tools/telemetry/analyze-flight.mjs <file>.csv --plan trial` and paste the summary back. **Stop here until it is checked.**

## Flight 1 (Gladius, about 15–20 minutes)

Three of each, in this order:

| Runs | Key | Mode | Expect |
|---|---|---|---|
| 1–3 | W | boost | about 520 m/s; grey-out near 2 s is normal |
| 4–6 | S | boost | about 268 m/s |
| 7–9 | D | boost | about 394 m/s; may grey out |
| 10–12 | Space | boost | about 394 m/s |
| 13–15 | A | boost | about 394 m/s; may grey out |
| 16–18 | Left Ctrl | boost, **let go after 3 s** | G only; holding longer blacks out |
| 19–21 | W | no boost | 225 m/s |
| 22–24 | S | no boost | 225 m/s |
| 25–27 | D | no boost | 225 m/s |
| 28–30 | Space | no boost | 225 m/s |
| 31–33 | A | no boost | 225 m/s |
| 34–36 | Left Ctrl | no boost | 225 m/s; red-out near 3.5 s is normal; let go if the screen goes dark |

Then **1 minute of normal flying on the sticks** (boost as you like), and press Enter in the recorder.

Run `node tools/telemetry/analyze-flight.mjs <file>.csv` and add `--drop 7=stick,22=turn` for any runs you noted.
Paste the summary back. **Stop here until it is checked.** If it says "fly 2 more" for a direction, those go at the end of the
next session with a `--plan` file.

## Flight 2 (second ship, about 10 minutes)

Same setup in the ship agreed after Flight 1 (M60 first choice; Sabre or Lightning F8C next).

| Runs | Key | Mode |
|---|---|---|
| 1–3 | W | boost |
| 4–6 | S | boost |
| 7–9 | D | boost |
| 10–12 | Space | boost |
| 13–15 | Left Ctrl | boost, **let go after 3 s** |
| 16–18 | W | no boost |

Run `node tools/telemetry/analyze-flight.mjs <file>.csv --plan flight2` and paste the summary back.

## After

- Keep the CSVs on your PC. Do not upload, attach or commit them.
- Optional, for warning misfires: leave the recorder running during ordinary sessions, then run
  `node tools/telemetry/analyze-flight.mjs <file>.csv --free`.
