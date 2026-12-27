# ADR-006: Verseglass 2.3 and a first visit that starts with the controls

- **Status:** accepted (requested by the project owner, 2026-12-27)
- **Date:** 2026-12-27
- **Supersedes:** ADR-005 (Verseglass 1 and IBM Plex)

## Context
The owner asked for the latest Verseglass and for Stay On Target's introduction: start the pilot by importing their Star Citizen bindings or by following a wizard. Verseglass 2 changed the typefaces, squared every corner and cut the top right one, and draws lines and ink in the accent color. The page already had an import and a wizard, but both sat behind Controls, then Set up, so a new pilot met the lessons first and might never find them.

## Decision
- **Tokens:** `site/css/verseglass.css` is a copy of Verseglass 2.3's tokens (Glass theme) and mode rules. Values change in the design system and are copied here. Speedwall Lab's own choices sit in `index.html`: the teal accent, with the lines and ink that follow it, and Title Case controls (`--vg-case-control: none`). Diagram colors (amber boost, blue SCM, mint TVI) are unchanged.
- **Fonts:** Barlow, Barlow Semi Condensed and JetBrains Mono replace IBM Plex, self-hosted, about 140 KB. SIL OFL 1.1, licence texts beside them. The CSP is unchanged.
- **First visit (desktop only):** a Start step offers two equal choices, "Import My Bindings" and "Choose My Devices" (set up by hand), then Check Your Controls, then the first lesson. The default keyboard and mouse, or looking around first, are one click. It shows once; Controls, Set Up Again reopens it. Phones only watch lessons, so they never see it.
- **Import is a file the pilot chooses.** Stay On Target Link reads the file by itself, but it refuses connections from public websites by design, so a page on GitHub Pages can't use it. The file is read in the page and never uploaded.
- **The game's file lists only what the pilot changed.** Pitch, yaw and roll fall back to the game's joystick defaults (y, x, rotz on the first stick) unless the pilot cleared them. The other jobs have no joystick default, so the check step asks for those and only those. These defaults come from Stay On Target and need a look after big game patches.
- **By hand:** the axis that travels farthest within 250 ms of the first one wins; if two are within 25 % of each other the page asks which one was meant (`site/js/axis-watch.mjs`). No job is assumed for any device.
- **Taking over a lesson needs a movement.** Before, any axis off zero ended a lesson, so a throttle lever parked at 60 % would have stopped every lesson at once.

## Consequences
- PLAN.md §9's font row reads ≤ 144 KB. The transfer budget without fonts is unchanged.
- Browsers can't tell two identical sticks apart, so the check step offers Swap Sticks. Axis numbers are matched by USB usage order, which holds in Chromium on Windows and is a guess elsewhere; the check step is where a wrong one shows.
- Tests use simulated controllers. Real sticks, pedals and a real bindings file still need a check on hardware.
