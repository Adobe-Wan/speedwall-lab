#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 AdobeWan
// SPDX-License-Identifier: MIT
//
// Speed wall flight analysis. Reads one Speed Wall Recorder CSV on the pilot's own PC and prints a short Markdown summary to
// paste back. It sends nothing anywhere, writes nothing unless --json is given, and never prints heart rate, oxygen, shield,
// health, clock times, file paths or a player name. Raw CSVs stay on the PC (see .gitignore); only the printed summary leaves it.
//
//   node tools/telemetry/analyze-flight.mjs <flight.csv>                       Flight 1 order (docs/telemetry-flights.md)
//   node tools/telemetry/analyze-flight.mjs <flight.csv> --plan trial          the trial's two runs
//   node tools/telemetry/analyze-flight.mjs <flight.csv> --plan my-order.txt   one label per line, e.g. "boost fwd", "scm down"
//   node tools/telemetry/analyze-flight.mjs <flight.csv> --drop 7=stick,12=turn   runs the pilot reports as broken, with the rule
//   node tools/telemetry/analyze-flight.mjs <free.csv> --free                  warning misfires only (normal flying, no test runs)
//   options: --json out.json (measured values for the data file)  --cap 225 (SCM cap if the file has no SCM runs)
//
// Needs Node 18 or later and nothing else. Labels: dir = fwd | back | left | right | up | down; mode = boost | scm.

/* global console, process */
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";

export const G0 = 9.80665;
const DIRS = ["fwd", "back", "left", "right", "up", "down"];

// Gladius control values: research/gladius-v1-fixture.json (measured, game 4.x, vJoy + HUD OCR, Oct 2026). Down boosted wall
// 391 is a hand measurement. G for left = right (lat).
export const GLADIUS = {
  scm: { speed: { fwd: 225, back: 225, left: 225, right: 225, up: 225, down: 225 }, g: { fwd: 13.7, back: 4.24, left: 9.95, right: 9.95, up: 10.02, down: 4.97 } },
  boost: { speed: { fwd: 520, back: 268, left: 394, right: 394, up: 394, down: 391 }, g: { fwd: 21.2, back: 5.96, left: 12.9, right: 12.9, up: 12.99, down: 6.8 } },
};

// Planned run orders. Each label repeats 3 times in the flight; extra runs need a --plan file (or key columns in the CSV).
const rep = (labels, n = 3) => labels.flatMap((l) => Array(n).fill(l));
export const PLANS = {
  trial: ["scm fwd", "boost fwd"],
  flight1: rep(["boost fwd", "boost back", "boost right", "boost up", "boost left", "boost down",
    "scm fwd", "scm back", "scm right", "scm up", "scm left", "scm down"]).map((l) => (l === "boost down" ? "boost down g" : l)),
  flight2: rep(["boost fwd", "boost back", "boost right", "boost up", "boost down g", "scm fwd"]),
};

// ---------- parsing ----------
const BOOL = { true: 1, false: 0, yes: 1, no: 0, on: 1, off: 0 };
function cell(s) {
  const t = s.trim();
  if (t === "") return null;
  const low = t.toLowerCase();
  if (low in BOOL) return BOOL[low];
  const n = Number(t);
  return Number.isFinite(n) ? n : t;
}

/** Parse CSV text. Skips comment or banner lines before the header (the header is the first line with a speed column). */
export function parseCsv(text) {
  const lines = text.split(/\r?\n/);
  let h = lines.findIndex((l) => /(^|,)speed(,|$)/.test(l) && /(^|,)g(,|$)/.test(l));
  if (h < 0) throw new Error("No header with 'speed' and 'g' columns found.");
  const cols = lines[h].split(",").map((c) => c.trim());
  const rows = [];
  for (const line of lines.slice(h + 1)) {
    if (!line.trim() || line.startsWith("#")) continue;
    const parts = line.split(",");
    const r = {};
    cols.forEach((c, i) => { r[c] = parts[i] === undefined ? null : cell(parts[i]); });
    if (typeof r.speed === "number") rows.push(r);
  }
  return { cols, rows };
}

// ---------- helpers ----------
const median = (a) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return NaN; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const pct = (a, p) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.max(0, Math.round((p / 100) * (s.length - 1))))] : NaN; };
const spread = (a) => (a.length > 1 ? (Math.max(...a) - Math.min(...a)) / median(a) : 0);
const f = (x, d = 0) => (Number.isFinite(x) ? (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d) : "–");
const sgn = (x, d = 1) => (Number.isFinite(x) ? (x >= 0 ? "+" : "") + x.toFixed(d) : "–");

function interpT(t, v, target, i0, i1) { // first time in [i0, i1] where v crosses up through target
  for (let i = Math.max(i0 + 1, 1); i <= i1; i++) if (v[i] >= target && v[i - 1] < target) return t[i - 1] + ((target - v[i - 1]) / (v[i] - v[i - 1] || 1)) * (t[i] - t[i - 1]);
  return v[i0] >= target ? t[i0] : NaN;
}
function at(t, v, time) { // linear interpolation of v at a time
  if (!Number.isFinite(time)) return NaN;
  let i = t.findIndex((x) => x >= time);
  if (i <= 0) return i === 0 ? v[0] : NaN;
  return v[i - 1] + ((time - t[i - 1]) / (t[i] - t[i - 1] || 1)) * (v[i] - v[i - 1]);
}

/** Build the time series: seconds, speed, G (in G), smoothed G, acceleration from speed (m/s²), flags. */
export function series(rows, unitsOverride) {
  // game_ms restarts when the game reloads (seen in the first real file), so use it only if it never steps back
  const mono = (c) => rows.every((r, i) => typeof r[c] === "number" && (i === 0 || r[c] >= rows[i - 1][c]));
  const tcol = mono("game_ms") ? "game_ms" : "ms";
  const clockResets = rows.filter((r, i) => i > 0 && typeof r.game_ms === "number" && r.game_ms < rows[i - 1].game_ms).length;
  const t0 = rows[0][tcol];
  const t = rows.map((r) => (r[tcol] - t0) / 1000);
  const v = rows.map((r) => r.speed);
  const gRaw = rows.map((r) => (typeof r.g === "number" ? Math.abs(r.g) : NaN));
  const dts = t.slice(1).map((x, i) => x - t[i]).filter((d) => d > 0);
  const dt = median(dts);
  const k = Math.max(1, Math.round(0.1 / dt));
  const a = v.map((_, i) => { const lo = Math.max(0, i - k), hi = Math.min(v.length - 1, i + k); return (v[hi] - v[lo]) / (t[hi] - t[lo] || dt); });
  const units = unitsOverride ?? detectUnits(gRaw, a);
  const scale = units === "m/s²" ? 1 / G0 : 1;
  const g = gRaw.map((x) => x * scale);
  const gs = g.map((_, i) => median(g.slice(Math.max(0, i - 2), i + 3))); // 5-sample running median
  const bool = (c) => rows.map((r) => (typeof r[c] === "number" ? r[c] : null));
  return { t, v, g, gs, a, dt, dts, tcol, clockResets, units, boost: bool("boost"), boostLeft: bool("boost_left"), coupled: bool("coupled"), gsafe: bool("gsafe"), landed: bool("landed"), limiter: bool("limiter"), seq: bool("seq") };
}

/** g column units: ratio of G to speed slope while speed is clearly rising (expected 1/9.81 if G, 1 if m/s²). */
export function detectUnits(g, a) {
  const r = [];
  for (let i = 0; i < g.length; i++) if (a[i] > 15 && Number.isFinite(g[i]) && g[i] > 0) r.push(g[i] / a[i]);
  if (r.length < 10) return "unknown (no clear pushes)";
  const m = median(r);
  if (m > 0.06 && m < 0.16) return "G";
  if (m > 0.6 && m < 1.6) return "m/s²";
  return `unknown (G per m/s² of speed slope ${m.toFixed(3)})`;
}

// ---------- telemetry health ----------
export function telemetry(s) {
  const gaps = s.dts.filter((d) => d > 3 * s.dt).length;
  const seqSteps = []; for (let i = 1; i < s.seq.length; i++) if (s.seq[i] != null && s.seq[i - 1] != null) seqSteps.push(s.seq[i] - s.seq[i - 1]);
  const seqStep = median(seqSteps);
  let stale = 0;
  for (let i = 1; i < s.v.length; i++) if (s.v[i] === s.v[i - 1] && s.g[i] === s.g[i - 1] && s.v[i] > 5) stale++;
  return { hz: 1 / s.dt, p95: pct(s.dts, 95), maxGap: Math.max(...s.dts), gaps, seqStep, seqHz: seqStep / s.dt, stale, staleShare: stale / s.v.length, seconds: s.t[s.t.length - 1] };
}

/** Lag between G and the speed slope at the start of each push (first 1.5 s), where thrust switches on. Positive = speed lags G. */
export function lag(s, runs) {
  const maxK = Math.round(0.5 / s.dt);
  let best = { k: 0, c: -Infinity };
  for (let k = -maxK; k <= maxK; k++) {
    let sxy = 0, sxx = 0, syy = 0, sx = 0, sy = 0, n = 0;
    for (const r of runs) for (let i = Math.max(r.i0 - 10, 0); i <= r.iEnd && s.t[i] <= r.t0 + 1.5; i++) {
      const j = i + k; if (j < 0 || j >= s.v.length || !Number.isFinite(s.g[i])) continue;
      const x = s.g[i], y = s.a[j] / G0; sx += x; sy += y; sxy += x * y; sxx += x * x; syy += y * y; n++;
    }
    if (n < 20) continue;
    const c = (sxy - (sx * sy) / n) / Math.sqrt((sxx - (sx * sx) / n) * (syy - (sy * sy) / n) || 1);
    if (c > best.c) best = { k, c };
  }
  return { ms: best.k * s.dt * 1000, corr: best.c };
}

// ---------- runs ----------
/** Find test runs: pushes that start from (near) rest, rise at least 50 m/s and end when the speed falls off its peak. */
export function findRuns(s) {
  const { v } = s, n = v.length, runs = [];
  let i = 0; const ignored = [];
  while (i < n - 1) {
    if (v[i] >= 15 || v[i + 1] < v[i]) { i++; continue; }
    // rising from below 15 m/s: walk up to the peak
    let start = i, j = i, peak = v[i], ip = i;
    while (j < n - 1) { j++; if (v[j] > peak) { peak = v[j]; ip = j; } if (v[j] < peak - Math.max(3, 0.01 * peak)) break; }
    const iEnd = v[j] < peak - Math.max(3, 0.01 * peak) ? j - 1 : j;
    if (peak - v[start] < 50) { i = j; continue; }
    // the run starts at the last sample at or below 2 m/s before the rise (else the low point)
    let i0 = start; for (let q = start; q <= ip && v[q] < 15; q++) if (v[q] <= 2) i0 = q;
    const fromStop = v[i0] <= 2;
    if (!fromStop) { ignored.push({ i0, ip, iEnd }); i = j; continue; }
    runs.push({ i0, ip, iEnd });
    i = j;
  }
  runs.ignored = ignored;
  return runs;
}

const keyDir = { key_w: "fwd", key_s: "back", key_a: "left", key_d: "right", key_space: "up", key_lctrl: "down" };

/** Measure one run. full G = 90th percentile of the smoothed G during the push. */
export function measure(s, r, rows) {
  const { t, v, gs } = s;
  const ii = []; for (let i = r.i0; i <= r.iEnd; i++) ii.push(i);
  const tEnd = t[r.iEnd];
  const tail = ii.filter((i) => t[i] >= tEnd - 1.5);
  const plateau = median(tail.map((i) => v[i]));
  const tWall = interpT(t, v, 0.99 * plateau, r.i0, r.iEnd);
  const push = ii.filter((i) => t[i] <= tWall);
  const full = pct(push.map((i) => gs[i]), 90);
  const iStart = push.find((i) => gs[i] > 0.5) ?? r.i0;
  const tStart = t[iStart];
  const tFull = push.find((i) => gs[i] >= 0.9 * full);
  const rampS = tFull === undefined ? NaN : t[tFull] - tStart;
  // where G first falls below each fraction of full (after it has reached 90 %) and stays below until the wall
  const drop = {};
  for (const fr of [0.9, 0.75, 0.5, 0.25]) {
    let tf = NaN;
    for (let q = push.length - 1; q >= 0; q--) { const i = push[q]; if (tFull !== undefined && i <= tFull) break; if (gs[i] >= fr * full) { tf = t[Math.min(i + 1, r.iEnd)]; break; } }
    drop[fr] = { speed: at(t, v, tf), before: tWall - tf };
  }
  const lead = {};
  for (const L of [0.5, 1, 2]) lead[L] = { speed: at(t, v, tWall - L), gShare: at(t, gs, tWall - L) / full };
  const held = tEnd - tWall;
  const flat = v[r.iEnd] - at(t, v, tEnd - 2);
  // keys and stick (only if the recorder wrote such columns)
  const keyCols = Object.keys(rows[0]).filter((c) => /^key_/.test(c));
  const stickCols = Object.keys(rows[0]).filter((c) => /^joy\d+_(x|y|z|r|u|v)$/i.test(c));
  let keyDirGuess = null, keys2 = [], stick = 0;
  if (keyCols.length) {
    const held2 = keyCols.map((c) => [c, push.filter((i) => rows[i][c] === 1).length / push.length]);
    const main = held2.filter(([c]) => c in keyDir).sort((a, b) => b[1] - a[1])[0];
    if (main && main[1] > 0.5) keyDirGuess = keyDir[main[0]];
    keys2 = held2.filter(([c, sh]) => c in keyDir && sh > 0.05 && c !== main?.[0]).map(([c]) => c.slice(4));
  }
  if (stickCols.length) for (const c of stickCols) {
    const rest = median(ii.slice(0, 5).map((i) => rows[i][c]));
    const span = Math.abs(rest) > 2 ? 32768 : 1;
    stick = Math.max(stick, ...ii.map((i) => Math.abs((rows[i][c] ?? rest) - rest) / span));
  }
  const boosted = push.filter((i) => s.boost[i] === 1).length > push.length / 2;
  const flags = [];
  if (boosted) {
    const late = ii.filter((i) => t[i] > tStart + 0.7 && t[i] < tEnd - 0.6); // the last 0.6 s may be the let-go
    const cut = late.find((i) => s.boost[i] === 0);
    const tankAtCut = cut === undefined ? NaN : (s.boostLeft[cut] ?? NaN) * (Math.max(...s.boostLeft.filter((x) => x != null)) <= 1 ? 100 : 1);
    // with key columns: boost switching off while the boost key is still held (and fuel left) is the blackout signature
    const held2 = rows[0].key_lshift !== undefined ? s.t.findIndex((x, i) => x > tStart + 0.7 && x <= tEnd + 1 && s.boost[i] === 0 && rows[i].key_lshift === 1) : -1;
    if (held2 >= 0) flags.push(`boost cut at ${f(v[held2])} m/s with the boost key held and the tank at ${f((s.boostLeft[held2] ?? NaN) * (Math.max(...s.boostLeft.filter((x) => x != null)) <= 1 ? 100 : 1))} %: likely blackout`);
    else if (rows[0].key_lshift !== undefined) { /* keys known: boost off with the key released is a planned let-go */ }
    else if (cut !== undefined && tankAtCut > 30) flags.push(`boost cut at ${f(v[cut])} m/s with the tank at ${f(tankAtCut)} %: likely blackout`);
    else if (late.some((i) => s.boost[i] === 0)) flags.push(`boost dropped (tank low ${f(Math.min(...ii.map((i) => s.boostLeft[i] ?? 1)) * (Math.max(...s.boostLeft.filter((x) => x != null)) <= 1 ? 100 : 1))} %, or blackout)`);
  }
  if (ii.some((i) => s.coupled[i] === 1)) flags.push("coupled");
  if (ii.some((i) => s.gsafe[i] === 1)) flags.push("G-Safe on");
  if (ii.some((i) => s.landed[i] === 1)) flags.push("landed");
  if (!(held >= 2) || flat > 0.01 * plateau) flags.push(`not held 2 s at the wall (${f(held, 1)} s)`);
  if (median(tail.map((i) => gs[i])) > 1) flags.push("still pushing at the wall (turn or second input)");
  if (keys2.length) flags.push(`second key: ${keys2.join(" ")}`);
  if (stick > 0.05) flags.push(`stick moved ${f(stick * 100)} %`);
  const steady = push.filter((i) => v[i] > 0.1 * plateau && v[i] < 0.6 * plateau).map((i) => gs[i]);
  const unsteady = steady.length > 5 && pct(steady, 90) / pct(steady, 10) > 1.15;
  // a boosted push whose boost was let go before the end (planned 3 s G-only push): its plateau is not a boosted wall
  const letGoEarly = boosted && tail.filter((i) => s.boost[i] === 0).length > tail.length / 2;
  return { letGoEarly, t0: tStart, plateau, full, rampS, drop, lead, held, boosted, keyDir: keyDirGuess, flags, unsteady, tWall, i0: r.i0, iEnd: r.iEnd };
}

/** Read a plan: a name from PLANS or a file with one "boost fwd" style label per line. */
export function readPlan(p) {
  if (!p) return PLANS.flight1;
  if (PLANS[p]) return PLANS[p];
  return readFileSync(p, "utf8").split(/\r?\n/).map((l) => l.replace(/#.*/, "").trim().toLowerCase()).filter(Boolean);
}
function parseLabel(l) {
  const m = /^(boost|scm)\s+(fwd|back|left|right|up|down)(\s+g)?$/.exec(l);
  if (!m) throw new Error(`Plan label "${l}" should look like "boost fwd", "scm down" or "boost down g" (G only: let go after 3 s).`);
  return { mode: m[1], dir: m[2], gOnly: !!m[3] };
}

// ---------- warning rules ----------
/**
 * Replay the two warning rules over the normal flying after the last test run (or the whole file with --free).
 * SCM rule (boost off): time to the cap = (cap - speed) / speed slope; fires when that is <= the lead time.
 * Boost rule (boost on): G falls to a quarter of the highest G of the current push.
 * A fire is a hit if the wall follows within the lead + 0.5 s (SCM) or 1.5 s (boost), else a misfire.
 * The app also knows which keys are held, so it can skip fires caused by letting go: these counts are an upper bound.
 */
export function misfires(s, cap, from = 0) {
  const free = []; for (let i = from; i < s.v.length; i++) free.push(i);
  const minutes = (free.length * s.dt) / 60;
  const out = { minutes, scm: {}, boost: { fires: 0, misses: 0 } };
  for (const L of [0.5, 1, 2]) {
    let fires = 0, misses = 0, quietUntil = -1;
    for (const i of free) {
      if (s.boost[i] === 1 || s.t[i] < quietUntil) continue;
      const tt = (cap - s.v[i]) / s.a[i];
      if (s.a[i] > 1 && s.v[i] < cap - 2 && tt <= L) {
        fires++; quietUntil = s.t[i] + L + 1;
        const end = s.t[i] + L + 0.5; let hit = false;
        for (let q = i; q < s.v.length && s.t[q] <= end; q++) if (s.v[q] >= cap - 2) { hit = true; break; }
        if (!hit) misses++;
      }
    }
    out.scm[L] = { fires, misses };
  }
  let peak = 0, quiet = -1;
  for (const i of free) {
    if (s.boost[i] !== 1) { peak = 0; continue; }
    if (s.gs[i] < 0.5) peak = 0; else peak = Math.max(peak, s.gs[i]);
    if (peak >= 3 && s.gs[i] <= 0.25 * peak && s.v[i] > 150 && s.t[i] > quiet) {
      out.boost.fires++; quiet = s.t[i] + 2; peak = 0;
      let hit = false;
      for (let q = i; q < s.v.length && s.t[q] <= s.t[i] + 1.5; q++) if (s.boost[q] === 1 && Math.abs(s.a[q]) < 0.3 * G0 && s.gs[q] < 1) { hit = true; break; }
      if (!hit) out.boost.misses++;
    }
  }
  return out;
}

// ---------- report ----------
export function analyze(text, opt = {}) {
  const { rows } = parseCsv(text);
  if (rows.length < 50) throw new Error("Fewer than 50 readings: was the recorder connected?");
  const s = series(rows, opt.units);
  const tel = telemetry(s);
  const ships = [...new Set(rows.map((r) => r.ship).filter((x) => typeof x === "string" && x))];
  const ship = ships[0] ?? "unknown";
  const ctl = /gladius/i.test(ship) ? GLADIUS : null;
  const out = [];
  out.push(`## Speed wall flight summary`);
  out.push(`File ${opt.name ?? "(stdin)"} · ship \`${ships.join(", ") || "unknown"}\` · ${f(tel.seconds / 60, 1)} min · script v1`);
  out.push("", `### Telemetry`);
  out.push(`- Sample rate ${f(tel.hz, 1)} Hz (clock \`${s.tcol}\`; 95 % of steps ≤ ${f(tel.p95 * 1000)} ms, longest ${f(tel.maxGap * 1000)} ms, ${tel.gaps} gaps > 3 steps, ${f(tel.staleShare * 100, 1)} % repeated readings while moving). Game frames advance ${f(tel.seqStep)} per reading, so the game sends about ${f(tel.seqHz)} frames/s and the recorder keeps one in ${f(tel.seqStep)}.${s.clockResets ? ` The game clock restarted ${s.clockResets}× (game reload), so times use the recorder clock.` : ""}`);
  out.push(`- \`g\` column units: ${s.units}.`);
  const settings = (arr, name) => { const vals = [...new Set(arr.filter((x) => x != null))]; return `${name} ${vals.length ? vals.join("/") : "–"}`; };
  out.push(`- Seen: ${settings(s.coupled, "coupled")}, ${settings(s.gsafe, "gsafe")}, ${settings(s.limiter, "limiter")}, modes ${[...new Set(rows.map((r) => r.mode).filter((x) => x != null))].join("/") || "–"}.`);

  if (opt.free) {
    const cap = opt.cap ?? (ctl ? 225 : NaN);
    out.push("", ...misfireLines(misfires(s, cap), cap));
    return { text: out.join("\n"), json: null };
  }

  const found = findRuns(s);
  let runs = found.map((r) => ({ ...r, ...measure(s, r, rows) }));
  const plan = readPlan(opt.plan).map(parseLabel);
  const useKeys = runs.some((r) => r.keyDir); // the recorder logs W/S/A/D/Space/LCtrl: label from them; runs with none are stick flying
  if (useKeys) runs = runs.filter((r) => r.keyDir);
  const extra = useKeys ? 0 : Math.max(0, runs.length - plan.length);
  const allFound = runs.length;
  if (extra) runs = runs.slice(0, plan.length); // pushes after the planned list count as the normal flying
  const lg = lag(s, runs);
  out.push(`- Lag: speed follows G by ${f(lg.ms)} ms (best fit, correlation ${f(lg.corr, 2)}; one step is ${f(s.dt * 1000)} ms).`);
  out.push(`- Found ${allFound} runs from a stop${found.ignored.length ? `, ignored ${found.ignored.length} pushes that did not start from a stop` : ""}. Labels from ${useKeys ? "the key columns" : `the plan (${plan.length} runs)`}.`);
  if (!useKeys && allFound !== plan.length) out.push(`- **Run count does not match the plan (${allFound} found, ${plan.length} planned).** ${extra ? `The last ${extra} count as normal flying. ` : ""}If you flew extra or fewer test runs, labels may be shifted: rerun with a --plan file listing the runs as flown.`);

  const drops = new Map((opt.drop ?? "").split(",").filter(Boolean).map((d) => { const [n, why] = d.split("="); return [Number(n), why || "pilot report"]; }));
  out.push("", "### Runs", "| # | label | t s | wall m/s | full G | ramp s | held s | kept |", "|---|---|---|---|---|---|---|---|");
  runs.forEach((r, k) => {
    const p = plan[k] ?? { mode: r.boosted ? "boost" : "scm", dir: r.keyDir ?? "?" };
    r.mode = r.boosted ? "boost" : "scm"; r.dir = useKeys ? r.keyDir : p.dir;
    if (useKeys && r.mode === "boost" && r.dir === "down" && r.flags.some((x) => /^not held/.test(x))) p.gOnly = true; // a 3 s G-only push
    if (useKeys && r.letGoEarly) p.gOnly = true;
    if (p.gOnly && (!useKeys || r.dir === "down" || r.letGoEarly)) { r.gOnly = true; r.flags = r.flags.filter((x) => !/^not held|^still pushing/.test(x)); }
    if (!useKeys && p.mode !== r.mode) r.flags.push(`plan says ${p.mode}, boost column says ${r.mode}`);
    if (ctl && DIRS.includes(r.dir) && !r.gOnly) { const exp = ctl[r.mode].speed[r.dir]; if (Math.abs(r.plateau - exp) / exp > 0.1) r.flags.push(`wall ${f(r.plateau)} is far from ${exp}: wrong label?`); }
    if (drops.has(k + 1)) r.flags.push(`pilot: ${drops.get(k + 1)}`);
    r.kept = r.flags.length === 0;
    out.push(`| ${k + 1} | ${r.mode} ${r.dir}${r.gOnly ? " (G only)" : ""} | ${f(r.t0)} | ${f(r.plateau)} | ${f(r.full, 2)} | ${f(r.rampS, 2)} | ${f(r.held, 1)} | ${r.kept ? "yes" : "no: " + r.flags.join("; ")}${r.unsteady ? " (push unsteady)" : ""} |`);
  });

  for (const r of found.ignored) {
    const m = measure(s, r, rows);
    out.push(`- Ignored: a ${m.boosted ? "boosted" : "SCM"} ${m.keyDir ?? "stick"} push at ${f(m.t0)} s that started at ${f(s.v[r.i0], 1)} m/s (rule: from a stop means 2 m/s or less) and peaked at ${f(s.v[r.ip])} m/s, full G ${f(m.full, 2)}${m.flags.filter((x) => /boost/.test(x)).map((x) => "; " + x).join("")}.`);
  }

  // groups
  const groups = new Map();
  for (const r of runs) { const key = `${r.mode} ${r.dir}${r.gOnly ? " g" : ""}`; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(r); }
  const json = { ship, script: "analyze-flight v1", units: s.units, hz: tel.hz, lag_ms: lg.ms, values: {} };
  out.push("", "### Per direction (kept runs: median, spread = (max − min) / median)",
    "| label | n | wall m/s | spread | full G | spread | ramp s | vs control | G falls to 75 / 50 / 25 % at m/s | repeat? |", "|---|---|---|---|---|---|---|---|---|---|");
  for (const [key, rs] of groups) {
    const k = rs.filter((r) => r.kept);
    if (!k.length) { out.push(`| ${key} | 0 | | | | | | | | all dropped |`); continue; }
    const W = k.map((r) => r.plateau), Gf = k.map((r) => r.full);
    const [mode, dir, gOnly] = key.split(" ");
    const cmp = ctl && DIRS.includes(dir) ? `${gOnly ? "" : sgn((100 * (median(W) - ctl[mode].speed[dir])) / ctl[mode].speed[dir]) + " % speed, "}${sgn((100 * (median(Gf) - ctl[mode].g[dir])) / ctl[mode].g[dir])} % G` : "–";
    const sp = gOnly ? 0 : spread(W), sg = spread(Gf);
    if (gOnly) { out.push(`| ${key} (G only) | ${k.length} | – | – | ${f(median(Gf), 2)} | ${f(sg * 100, 1)} % | ${f(median(k.map((r) => r.rampS)), 2)} | ${cmp} | – | ${k.length < 3 ? "fly to 3" : sg > 0.05 ? "fly 2 more" : "no"} |`);
      json.values[key] = { n: k.length, full_g: median(Gf), g_spread: sg, ramp_s: median(k.map((r) => r.rampS)), label: "measured" }; continue; }
    const again = k.length < 3 ? "fly to 3" : sp > 0.02 || sg > 0.05 ? "fly 2 more" : "no";
    const d = (fr) => f(median(k.map((r) => r.drop[fr].speed)));
    out.push(`| ${key} | ${k.length} | ${f(median(W))} | ${f(sp * 100, 1)} % | ${f(median(Gf), 2)} | ${f(sg * 100, 1)} % | ${f(median(k.map((r) => r.rampS)), 2)} | ${cmp} | ${d(0.75)} / ${d(0.5)} / ${d(0.25)} | ${again} |`);
    json.values[key] = { n: k.length, wall_mps: median(W), wall_spread: sp, full_g: median(Gf), g_spread: sg, ramp_s: median(k.map((r) => r.rampS)),
      g75_mps: median(k.map((r) => r.drop[0.75].speed)), g50_mps: median(k.map((r) => r.drop[0.5].speed)), g25_mps: median(k.map((r) => r.drop[0.25].speed)), label: "measured" };
  }

  // warning: trigger speeds per lead time
  out.push("", "### Warning lead times (speed and G share at that many seconds before the wall; wall = 99 % of top speed)",
    "| label | 0.5 s | 1 s | 2 s | G at 90 % first falls, s before wall |", "|---|---|---|---|---|");
  for (const [key, rs] of groups) {
    const k = rs.filter((r) => r.kept && !r.gOnly); if (!k.length) continue;
    const c = (L) => `${f(median(k.map((r) => r.lead[L].speed)))} m/s, G ${f(100 * median(k.map((r) => r.lead[L].gShare)))} %`;
    out.push(`| ${key} | ${c(0.5)} | ${c(1)} | ${c(2)} | ${f(median(k.map((r) => r.drop[0.9].before)), 2)} |`);
  }

  // boosted G / SCM G per direction (compare with the wiki's boost_multiplier: Gladius y+ 1.55, y- 1.40, x 1.30, z+ 1.30, z- 1.35)
  const ratio = DIRS.map((d) => {
    const gb = DIRS.includes(d) ? median([...(groups.get(`boost ${d}`) ?? []), ...(groups.get(`boost ${d} g`) ?? [])].filter((r) => r.kept).map((r) => r.full)) : NaN;
    const gsc = median((groups.get(`scm ${d}`) ?? []).filter((r) => r.kept).map((r) => r.full));
    return Number.isFinite(gb) && Number.isFinite(gsc) ? `${d} ${f(gb / gsc, 3)}` : null;
  }).filter(Boolean);
  if (ratio.length) out.push("", "### Boosted G ÷ SCM G", `- ${ratio.join(" · ")}`);

  // question 4
  const side = ["boost left", "boost right", "boost up", "boost down"].flatMap((g) => (groups.get(g) ?? []).filter((r) => r.kept).map((r) => r.plateau));
  const nose = (groups.get("boost fwd") ?? []).filter((r) => r.kept).map((r) => r.plateau), tail = (groups.get("boost back") ?? []).filter((r) => r.kept).map((r) => r.plateau);
  const scmW = DIRS.flatMap((d) => (groups.get(`scm ${d}`) ?? []).filter((r) => r.kept).map((r) => r.plateau));
  if (side.length) {
    out.push("", "### Boosted side speed rules (question 4)");
    const S = median(side), F = median(nose), B = median(tail), C = opt.cap ?? median(scmW);
    out.push(`- Measured side ${f(S)} m/s (median of ${side.length} side, up and down runs).`);
    out.push(`- (nose + tail) / 2 = ${Number.isFinite(F) && Number.isFinite(B) ? f((F + B) / 2) + ` m/s (${sgn((100 * ((F + B) / 2 - S)) / S)} %)` : "needs nose and tail runs"} · 1.75 × SCM = ${Number.isFinite(C) ? f(1.75 * C) + ` m/s (${sgn((100 * (1.75 * C - S)) / S)} %)` : "needs an SCM run or --cap"}.`);
    if ([F, B, C].every(Number.isFinite)) { const m = Math.min((F + B) / 2, 1.75 * C); out.push(`- The lower of the two = ${f(m)} m/s (${sgn((100 * (m - S)) / S)} %): fits the Gladius, Hornet F7A Mk II and M80 flights of 2026-12-28.`); }
  }

  // misfires in the flying outside the runs (the final minute of normal flying)
  const cap = opt.cap ?? (scmW.length ? median(scmW) : ctl ? 225 : NaN);
  const mf = misfires(s, cap, runs.length ? runs[runs.length - 1].iEnd + 1 : 0);
  if (mf.minutes > 0.3) out.push("", ...misfireLines(mf, cap));
  const dropped = runs.filter((r) => !r.kept).length;
  out.push("", `Dropped ${dropped} of ${runs.length} runs (reasons in the run table). Nothing here names the pilot.`);
  if (opt.json) json.runs = runs.map((r) => ({ label: `${r.mode} ${r.dir}`, wall_mps: r.plateau, full_g: r.full, ramp_s: r.rampS, kept: r.kept, flags: r.flags }));
  return { text: out.join("\n"), json };
}

function misfireLines(mf, cap) {
  const L = [`### Warning misfires in normal flying (${f(mf.minutes, 1)} min after the test runs; SCM cap ${f(cap)} m/s)`];
  if (!Number.isFinite(cap)) return [...L, "- No SCM cap known: pass --cap."];
  for (const lead of [0.5, 1, 2]) L.push(`- SCM rule, ${lead} s lead: ${mf.scm[lead].fires} fires, ${mf.scm[lead].misses} without reaching the cap.`);
  L.push(`- Boost rule (G at a quarter of this push's peak): ${mf.boost.fires} fires, ${mf.boost.misses} without reaching a wall.`);
  L.push(`- Upper bound: the app also sees the keys, so it can ignore fires caused by letting go. Under 10 minutes of flying is too little to judge a rate.`);
  return L;
}

// ---------- CLI ----------
function cli(argv) {
  const args = argv.slice(2);
  const opt = {}; let file = null;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--plan") opt.plan = args[++i];
    else if (a === "--drop") opt.drop = args[++i];
    else if (a === "--json") opt.json = args[++i];
    else if (a === "--cap") opt.cap = Number(args[++i]);
    else if (a === "--free") opt.free = true;
    else if (a === "--units") opt.units = args[++i];
    else if (a === "-h" || a === "--help") { file = null; break; }
    else file = a;
  }
  if (!file) { console.log("Usage: node tools/telemetry/analyze-flight.mjs <flight.csv> [--plan trial|flight1|flight2|file] [--drop 7=stick] [--free] [--cap 225] [--json out.json]"); return 1; }
  opt.name = basename(file);
  const { text, json } = analyze(readFileSync(file, "utf8"), opt);
  console.log(text);
  if (opt.json && json) { writeFileSync(opt.json, JSON.stringify(json, null, 2)); console.log(`\n(Wrote ${basename(opt.json)}.)`); }
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try { process.exitCode = cli(process.argv); } catch (e) { console.error(`analyze-flight: ${e.message}`); process.exitCode = 1; }
}
