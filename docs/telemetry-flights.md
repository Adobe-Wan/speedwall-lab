# Speed wall test flights with game telemetry (plan)

Status: **flown 2026-12-28** (Gladius, Hornet F7A Mk II, M80, Arrow; results in
[telemetry-findings-2026-12-28.md](telemetry-findings-2026-12-28.md)). Written the same day from the Stay On Target handoff.
Changes after flying: the M60 is not available, so Flight 2 was the Hornet F7A Mk II (365 vs 385 m/s), then the M80 and the
Arrow; runs are labelled from the recorder's key columns, so order no longer matters; readings repeat almost exactly, so most
directions were flown once. The flight checklist is in
[telemetry-flight-checklist.md](telemetry-flight-checklist.md); the analysis script is `tools/telemetry/analyze-flight.mjs`.

Every number below is labelled: **measured** (`research/gladius-v1-fixture.json`, vJoy + HUD, game 4.x, October 2026),
**wiki** (Star Citizen Wiki API, game files 5.0.0-LIVE.13486822, fetched 2026-12-28) or **model**.

## 1. Changes from the handoff, and why

| # | Handoff says | This plan | Why |
|---|---|---|---|
| 1 | Every direction with boost, from a full stop, held to the wall | **Boosted down is a 3-second G-only push.** Lateral is flown in full but may grey out | The Lab already flew it: `r11_boost_down_long` blacked out at 5.0 s and 250 m/s, before the wall, and a blackout cuts thrust and boost. The down wall needs about 6 s at 6.8 G. The October G-LOC tests were flown at the same 95 % resistance. Down G (6.8) is measured; the down wall (391) is a hand measurement. |
| 2 | Flight 2 measures G in all six directions, with and without boost | **Measure boosted G only; derive SCM G** from the wiki's per-axis boost multiplier, labelled `model` | On the Gladius, boosted G ÷ SCM G matches the wiki's `boost_multiplier` within 1.3 % in every direction: fwd 1.547 vs 1.55, back 1.406 vs 1.40, side 1.296 vs 1.30, up 1.296 vs 1.30, down 1.368 vs 1.35. Flight 1 re-checks this on telemetry. It saves 15 runs per ship. |
| 3 | One minute of normal flying answers how often the warning misfires | **The minute is a smoke test.** The rate comes from ordinary sessions with the recorder running (`--free`), at no extra flying cost | One minute of solo free flight holds a handful of pushes at most, which is far too few to estimate a rate, and it is not how people fly in a fight. |
| 4 | M60 separates the two side-speed rules | **Confirmed.** Wiki 5.0: SCM 290, nose 550, tail 295, so (nose + tail) / 2 = 422 and 1.75 × SCM = 508 (20 % apart) | Of 14 fighters checked it is the only one with a clear gap. Next best: Sabre 355 vs 390 (10 %), Lightning F8C 332 vs 368 (11 %). Arrow 390 vs 401 (3 %) cannot separate them. |
| 5 | Wiki is an approved source; update CLAUDE.md and NOTICE.md | Do it in the pull request, with a licence note | The API states no licence for its data. It powers starcitizen.tools, whose text is CC BY-SA 4.0 (the German star-citizen.wiki is CC BY-NC-SA 4.0). NOTICE.md already treats the one wiki value it uses as CC BY-SA. Wiki values in the data file need that attribution, and Stay On Target must keep it when it copies the file. |
| 6 | Use the keyboard so input is 0 % or 100 % | Same, plus a check that the forward key does not leave a throttle setting behind | The Lab found that the game keeps a throttle setting after an axis returns to centre (docs/HANDOFF-REPLY.md §3.1). A key bound to throttle may do the same. |

Kept as written: hand flying only (no vJoy harness with telemetry: the developer terms forbid automated gameplay and say a
display update must never trigger a gameplay action), 3 runs per direction, the 2 % / 5 % repeat and control limits, telemetry
staying on the PC.

## 2. Questions and how each is answered

1. **Can telemetry be trusted?** Trial + Flight 1. The script reports the sample rate (from `game_ms` steps and `seq` gaps), the
   units of `g` (ratio of `g` to the slope of `speed`: about 0.10 if G, about 1 if m/s²), the lag of speed behind G at the start
   of each push, and each direction against the fixture.
2. **How does G fall near the wall?** Flight 1. Per direction: the speeds where G falls to 75, 50 and 25 % of full push, and how
   many seconds before the wall G first drops below 90 %. Model expectation: without boost G stays full to the cap (no hint);
   with boost it fades over the last 1 to 3 seconds.
3. **How early can the warning fire?** Flight 1 gives, for 0.5, 1 and 2 s leads, the speed and the share of full G at that
   moment, per direction. Misfires: the script replays two rules over normal flying. SCM rule: time to cap =
   (cap − speed) / speed slope ≤ lead. Boost rule: G falls to a quarter of this push's peak. Counts are an upper bound, because
   the app also sees the keys and can ignore a let-go.
4. **What predicts boosted side speed?** Flight 2 (M60 if available). Side, up and down plateaus against (nose + tail) / 2 and
   1.75 × SCM, using measured nose, tail and SCM from the same flight.

## 3. Flights

Stop after each flight, run the script, paste the summary back, and wait for the go-ahead for the next one.

| Flight | Ship | Runs | Estimate |
|---|---|---|---|
| Trial | Gladius | SCM forward ×1, boosted forward ×1 | 2 min |
| 1 | Gladius (the control) | Boosted fwd, back, right, up, left ×3 to the wall; boosted down ×3 for 3 s only; SCM fwd, back, right, up, left, down ×3 to the cap; then 1 min normal flying on the sticks | 15–20 min |
| 2 | M60 (or Sabre / F8C) | Boosted fwd, back, right, up ×3 to the wall; boosted down ×3 for 3 s; SCM fwd ×3 | 10 min |

Per run: about 2–7 s of push, 2 s held at the wall, a stop, and for boosted runs a wait until the tank is back to 100 %
(a 6–9 s push uses 30–45 % of the tank at 5 %/s; refill is 3.75 %/s, measured). The wait also lets G stress recover.

**Expected G-LOC (measured, 95 % resistance):** boosted forward greys out at about 2 s; lateral 10 G greyed at 1.7–2.1 s, so
boosted lateral (12.9 G, about 3 s to the wall) may grey or black out; SCM down (5 G) reds out at about 3.5 s, before the cap
at about 4.6 s. If the screen goes fully dark, let go and say which run it was. If lateral runs black out twice, switch them to
3-second G-only pushes too.

## 4. Rules fixed before flying

A run is **dropped** only for these reasons, and every dropped run is listed with its reason:

1. It did not start from a stop (speed above 2 m/s). The script ignores it and counts it.
2. Boost dropped during a boosted push (tank empty or blackout).
3. Not held 2 s at the wall: speed still rising, or held less than 2 s (G-only runs exempt).
4. Still pushing at the wall: median G above 1 over the last 1.5 s (a turn or a second input).
5. Coupled, G-Safe on, or landed during the run.
6. A second key or stick movement, if the recorder writes those columns.
7. The pilot reports it (`--drop 7=stick`): a bumped stick, a second key, a turn.

**Repeat:** fewer than 3 kept runs, or spread above 2 % in top speed or 5 % in full G: fly 2 more of that direction.
**Control:** if the Gladius median differs from the fixture by more than 2 % in speed or 5 % in G, stop before Flight 2 and find
out why. Reasons to challenge these limits: the fixture's forward G is 21.2 from the HUD meter but 20.7 from the speed slope
(2.4 % apart), and the wiki's SCM is 226 against the fixture's 225.

Reported per direction: median, spread ((max − min) / median) and number of runs kept.

## 5. Running the analysis

On the PC that has the CSV (Node 18 or later, nothing to install):

```
node tools/telemetry/analyze-flight.mjs Speed-Wall-Flight-<…>.csv --plan trial
node tools/telemetry/analyze-flight.mjs Speed-Wall-Flight-<…>.csv              (Flight 1 order)
node tools/telemetry/analyze-flight.mjs Speed-Wall-Flight-<…>.csv --plan flight2
node tools/telemetry/analyze-flight.mjs <normal session>.csv --free             (misfires only)
```

If runs were added or skipped, write the order as flown in a text file, one label per line (`boost fwd`, `scm down`,
`boost down g`), and pass it with `--plan file.txt`. If the recorder writes key columns (`key_w` …), the script labels runs from
them instead. Paste back only the printed summary. It contains no player name, no clock times, no file path and no vitals.

## 6. What this cannot show

- Not verified on a real PC: the recorder has never run on Windows, and the script has only been run on synthetic CSVs shaped
  like the recorder's header (read from the program's text, not from a real file). The trial exists to catch this.
- Velocity direction is not in telemetry, so the boosted wall a pilot is heading for (268 to 520 m/s on the Gladius) has to come
  from the keys the app reads.
- Blackout is not in telemetry; the script can only see its effect (boost and thrust cut).
