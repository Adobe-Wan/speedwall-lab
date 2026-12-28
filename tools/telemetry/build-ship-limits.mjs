#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 AdobeWan
// SPDX-License-Identifier: MIT
//
// Builds the ship limits data file (data/ship-limits/ship-limits.v1.json) from the derived flight summaries in
// research/telemetry/<date>/*.json (written by analyze-flight.mjs --json; no raw telemetry), the wiki extract next to them
// and the Gladius fixture. Every value is { value, label } with label measured | wiki | model, or null when unknown.
//
//   node tools/telemetry/build-ship-limits.mjs            writes the file
//   node tools/telemetry/build-ship-limits.mjs --check    exits 1 if the file is out of date

/* global console, process, URL */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const R = (p) => JSON.parse(readFileSync(root + p, "utf8"));
const DATE = "2026-12-28";
const dir = `research/telemetry/${DATE}/`;
const wiki = R(dir + "wiki-5.0.json");
const DIRS = ["fwd", "back", "left", "right", "up", "down"];
const round = (x, d = 2) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);
const M = (value, note, d = 2) => ({ value: round(value, d), label: "measured", ...(note ? { note } : {}) });
const W = (value) => ({ value, label: "wiki" });
const MOD = (value, note, d = 2) => ({ value: round(value, d), label: "model", note });
const NUL = (note) => ({ value: null, label: null, note });

const FLIGHT = `hand-flown on keyboard (0 or 100 % input) from a full stop, decoupled, G-Safe off, Arena Commander Free Flight, ${DATE}`;
const SIDE_NOTE = "left assumed equal to right: the wiki boost multiplier is the same both ways";

function ship(file, extra) {
  const f = R(dir + file);
  const w = wiki.ships[f.ship];
  const v = (k) => f.values[k];
  const bm = w.boost_multiplier;
  const g = { scm: {}, boost: {} };
  for (const d of DIRS) {
    const b = v(`boost ${d}`) ?? v(`boost ${d} g`);
    if (b) g.boost[d] = M(b.full_g);
    else if (d === "left" && v("boost right")) g.boost.left = MOD(v("boost right").full_g, SIDE_NOTE);
    else if (extra.boostG?.[d]) g.boost[d] = extra.boostG[d];
    else g.boost[d] = NUL("not flown");
    const s = v(`scm ${d}`);
    if (s) g.scm[d] = M(s.full_g);
    else if (g.boost[d].value != null) g.scm[d] = MOD(g.boost[d].value / bm[d], `boosted G / wiki boost multiplier ${bm[d]} (checked on the Gladius and the forward axis of every ship flown: exact to 0.1 %)`);
    else g.scm[d] = NUL("not flown");
  }
  const wall = (k) => v(k)?.wall_mps;
  const scmMeasured = DIRS.map((d) => wall(`scm ${d}`)).filter((x) => x != null);
  const scm = scmMeasured.length ? M(Math.max(...scmMeasured), scmMeasured.length > 1 ? `same in all ${scmMeasured.length} directions flown` : "forward run; the SCM limit is a sphere (Gladius: same in all six directions)", 0) : NUL("not flown");
  const side = wall("boost right") ?? wall("boost left");
  const speeds = {
    nose: wall("boost fwd") != null ? M(wall("boost fwd"), null, 0) : NUL("not flown"),
    side: side != null ? M(side, null, 0) : NUL("not flown"),
    up: wall("boost up") != null ? M(wall("boost up"), null, 0) : NUL("not flown"),
    down: extra.downWall ?? NUL("not reached: a boosted down push from a stop blacks the pilot out first (G-LOC cuts boost)"),
    tail: wall("boost back") != null ? M(wall("boost back"), null, 0) : NUL("not flown"),
  };
  const fall = {};
  for (const [k, key] of [["fwd", "boost fwd"], ["side", "boost right"], ["back", "boost back"]]) {
    const x = v(key);
    fall[k] = x ? { g75: M(x.g75_mps, null, 0), g50: M(x.g50_mps, null, 0), g25: M(x.g25_mps, null, 0) } : null;
  }
  const rot = (k) => (extra.rotation?.[k] ?? W(w.rotation[k]));
  return {
    id: f.ship,
    name: w.name,
    game_version: { value: w.version, label: "wiki", note: "build of the wiki data; the flights were on LIVE the same week and matched it within 1 m/s" },
    flown: FLIGHT,
    runs_kept: f.runs.filter((r) => r.kept).length,
    scm_speed_mps: scm,
    full_g: g,
    boost_speed_mps: speeds,
    boost_g_falls_at_mps: fall,
    rotation_dps: {
      scm: { pitch: rot("pitch"), yaw: rot("yaw"), roll: rot("roll") },
      boost: { pitch: rot("pitch_boosted"), yaw: rot("yaw_boosted"), roll: rot("roll_boosted") },
    },
    wiki_check: { scm_speed: w.scm_speed, boost_nose: w.boost_speed_forward, boost_tail: w.boost_speed_backward, boost_multiplier: bm },
    ...(extra.notes ? { notes: extra.notes } : {}),
  };
}

const fx = R("research/gladius-v1-fixture.json").constants;
const ships = [
  ship("gladius.json", {
    boostG: { down: M(6.78, "from a push that started at 2.5 m/s (so not a counted run); the October fixture has 6.8") },
    downWall: M(391, "hand measurement, October 2026 (game 4.x), research/gladius-v1-fixture.json; from a stop the pilot blacks out first", 0),
    rotation: {
      pitch: M(fx.scm.rotation_dps.pitch, "fixture (vJoy, October 2026)", 1), yaw: M(fx.scm.rotation_dps.yaw, "fixture", 1), roll: M(fx.scm.rotation_dps.roll, "fixture", 1),
      pitch_boosted: M(fx.boost.rotation_dps.pitch, "fixture", 1), yaw_boosted: M(fx.boost.rotation_dps.yaw, "fixture", 1), roll_boosted: M(fx.boost.rotation_dps.roll, "fixture", 1),
    },
    notes: ["Control ship: every value matched the October vJoy fixture within 0.4 % in speed and 1.1 % in G."],
  }),
  ship("hornet-f7a-mk2.json", {}),
  ship("m80.json", {}),
  ship("arrow.json", {
    boostG: { down: M(6.8, "from a push that blacked out at 275 m/s; G before the blackout") },
    notes: ["A boosted right strafe blacked out at the wall (13.4 G); the wall speed had already been reached."],
  }),
];

const doc = {
  $schema: "./ship-limits.v1.schema.json",
  name: "speedwall-ship-limits",
  version: "1.0.0",
  published: DATE,
  license: "Measured and model values: CC BY 4.0 (Speedwall Lab). Values labelled wiki: Star Citizen Wiki API, treated as CC BY-SA 4.0; keep this attribution when copying the file.",
  labels: {
    measured: "flown and recorded with game telemetry on the owner's PC; only derived numbers leave the PC",
    wiki: "Star Citizen Wiki API (game files), build named in game_version",
    model: "derived from measured values by a stated rule; check before relying on it",
  },
  scope: [
    "Straight pushes only: one translation input at 100 %, no rotation. Roll, pitch or yaw while pushing turns the push with the ship, and the wall then depends on the angle between the nose and the velocity, which telemetry does not report.",
    "full_g is the push at the start of a run. The boosted push fades before the wall; boost_g_falls_at_mps gives the speeds where it falls to 75, 50 and 25 % (side = right strafe).",
    "Without boost the push stays at 100 % right up to the SCM limit on every ship flown, so G gives no early hint there.",
    "Boosted side speed was not predictable from one formula: (nose + tail) / 2 fitted the Gladius, Hornet and Arrow but not the M80; 1.75 x SCM fitted the M80 and Gladius but not the Hornet. Measure each ship.",
  ],
  ships,
};

const text = JSON.stringify(doc, null, 2) + "\n";
const out = root + "data/ship-limits/ship-limits.v1.json";
if (process.argv.includes("--check")) {
  const cur = readFileSync(out, "utf8");
  if (cur !== text) { console.error("data/ship-limits/ship-limits.v1.json is out of date: run node tools/telemetry/build-ship-limits.mjs"); process.exit(1); }
  console.log("ship-limits.v1.json is current.");
} else {
  writeFileSync(out, text);
  console.log(`Wrote ${ships.length} ships to data/ship-limits/ship-limits.v1.json`);
}
