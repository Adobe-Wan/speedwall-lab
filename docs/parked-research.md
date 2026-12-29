# Parked research (moved from Stay On Target, 2026-12-28)

**Status: parked.** Do not work on these until AdobeWan asks. Everything here is a **model** result or an open question
unless it says otherwise. Moved from the Stay On Target handoff of 2026-12-28; the original simulation scripts are not in
this repository.

## Corkscrew
- The sideways push is what makes a shot miss; roll keeps that push alive (a held strafe reaches the wall within about 2 s).
- Whether the PIP leads the target's acceleration is unknown. AdobeWan's view: corkscrews work because the PIP cannot account
  for roll.
- Model: if the PIP leads velocity only, the miss at 550 m is about 0.67 m per G of sideways push; if it also leads
  acceleration, roll itself is what it misses, about 0.5 m at 60 °/s and 2.1 m at 240 °/s at the wall (6 G).

## S turn, as AdobeWan defines it
- Closing distance by up-strafing while throttling, reversing direction, and repeating: "kind of a linear corkscrew".
- Modelled miss at the wall, if the PIP leads velocity only: corkscrew 4.0 m, side strafe 2.8 m, S turn 2.2–2.5 m.
- AdobeWan's ruling: "Both, situationally useful. The objective isn't always closing as fast as possible. When facing a
  hornets 6 guns, deflecting and avoiding shots while rating them is more important." Rank neither.
- The Lab's rule still stands: never teach side-to-side strafing as a dodge at the wall.

## Coupled mode
- Decoupled first. Coupled "kind of breaks things with immediate jerk", and PIP wiggling there is a current exploit.

## Blackout
- The October 2026 tests were flown at **95 % G resistance** as shown on the HUD (AdobeWan). Game data agrees: flight suit
  97.5 %, flight helmet −2.5 %. Earlier notes that say 90 % are out of date.
- How that number becomes a G limit or a time is not published; it needs a test. Telemetry has no blackout field.
- 2026-12-28 telemetry flights (measured): boosted down from a stop blacked out the Gladius at about 4.5 s and the Arrow at
  275 m/s; the Arrow blacked out at its boosted side wall (13.4 G).

## Dodging speed
- Model: dodging has a speed ceiling, not a sweet-spot band; slower dodges at least as well. For a boosted Gladius the
  ceiling is about 300 m/s.

## Bend G
- `sqrt(G² − (dv/dt / 9.81)²)`: the part of a push that turns the ship's path, from telemetry alone. Reads about 0 for a
  strafe from a near stop; can show 0.4–0.9 G that isn't real during straight throttle changes at 20 Hz (model).

## Coaching cues mocked up, not approved
Dodge Meter, Speed Ceiling, After-Fight Review, Dodge and Speed.

## Open question for RSI
Whether live coaching fits its rule against unfair advantage.
