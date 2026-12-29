// SPDX-FileCopyrightText: 2026 AdobeWan
// SPDX-License-Identifier: MIT
import { describe, expect, it } from "vitest";
import { G0, GLADIUS, PLANS, analyze, detectUnits, findRuns, parseCsv, series } from "../telemetry/analyze-flight.mjs";

// Synthetic recorder CSV: 20 Hz, Gladius-like pushes from rest. SCM: full G until a hard cap. Boost: full G until 80 % of the
// wall, then G falls in proportion to the room left (a soft wall). Speed lags G by `lagMs`. Small deterministic noise.
function synth({ plan = PLANS.flight1, lagMs = 50, hz = 20, gScale = 1, boostOutAt = null, freeMinutes = 0, wallJitter = 0 } = {}) {
  const dt = 1 / hz, rows = [];
  let t = 0, v = 0, seq = 0, noise = 1;
  const rnd = () => { noise = (noise * 16807) % 2147483647; return noise / 2147483647 - 0.5; };
  const gHist = [];
  const push = (g, boost, extra = {}) => {
    gHist.push(extra.decel ? -g : g);
    const lagK = Math.round(lagMs / 1000 / dt), gl = gHist[Math.max(0, gHist.length - 1 - lagK)];
    v = Math.min(extra.cap ?? Infinity, Math.max(0, v + gl * G0 * dt));
    rows.push([Math.round(t * 1000) + 1_700_000_000_000, seq++, Math.round(t * 1000), "AEGS_Gladius", "scm", "false", (v + rnd() * 0.2).toFixed(2), ((g + rnd() * 0.05) * gScale).toFixed(3), "0", "0", "0", boost ? "true" : "false", boost ? "1" : "0", extra.left ?? 100, "false", "1", "false", 72 + rnd(), 100, 100, 100, 0]);
    t += dt;
  };
  plan.forEach((label, n) => {
    const [mode, dir, gOnly] = label.split(" "), boost = mode === "boost";
    const G = GLADIUS[mode].g[dir], W = GLADIUS[mode].speed[dir] * (1 + wallJitter * ((n % 3) - 1));
    for (let i = 0; i < 2 * hz; i++) push(0, false);
    const ramp = boost ? 0.6 : 0.3; let tp = 0, held = 0, left = 100;
    while (held < 3 && !(gOnly && tp >= 3)) {
      let g = G * Math.min(1, tp / ramp);
      if (boost && v > 0.8 * W) g *= Math.max(0, (W - v) / (0.2 * W));
      if (!boost && v >= W - 0.01) g = 0;
      const out = boostOutAt !== null && n === boostOutAt && tp > 2;
      push(out ? 0 : g, boost && !out, { left: (left -= 5 * dt).toFixed(1), cap: boost ? Infinity : W });
      if (v >= 0.99 * W) held += dt;
      tp += dt;
      if (tp > 40) break;
    }
    while (v > 0) push(8, false, { decel: true });
  });
  // normal flying: SCM pushes to the cap and let-offs short of it, alternating with braking
  for (let i = 0; i < freeMinutes * 60 * hz; i++) { const ph = i % (8 * hz); push(ph < 3 * hz ? 5 : ph < 5 * hz ? 0 : 2, false, { decel: ph >= 5 * hz, cap: 225 }); }
  const header = "ms,seq,game_ms,ship,mode,landed,speed,g,g_max,vsi,air,boost,boost_out,boost_left,coupled,limiter,gsafe,heart_rate,shield,health,oxygen,hit_light";
  return ["# speed wall flight recorder 2", header, ...rows.map((r) => r.join(","))].join("\n");
}

describe("analyze-flight", () => {
  it("parses the header after a banner line and reads booleans", () => {
    const { rows } = parseCsv(synth({ plan: PLANS.trial }));
    expect(rows[0].ship).toBe("AEGS_Gladius");
    expect(rows[0].boost).toBe(0);
  });
  it("finds every run of Flight 1 and recovers walls and G within 1 % and 3 %", () => {
    const s = series(parseCsv(synth()).rows);
    expect(findRuns(s)).toHaveLength(36);
    const { json, text } = analyze(synth());
    for (const [key, val] of Object.entries(json.values)) {
      const [mode, dir, gOnly] = key.split(" ");
      if (!gOnly) expect(Math.abs(val.wall_mps - GLADIUS[mode].speed[dir]) / GLADIUS[mode].speed[dir]).toBeLessThan(0.01);
      expect(Math.abs(val.full_g - GLADIUS[mode].g[dir]) / GLADIUS[mode].g[dir]).toBeLessThan(0.03);
    }
    expect(text).toContain("Found 36 runs from a stop");
    expect(text).not.toMatch(/heart|oxygen|1700000/i);
  });
  it("reports 20 Hz, G units and the speed lag", () => {
    const { json } = analyze(synth({ lagMs: 100 }));
    expect(json.hz).toBeCloseTo(20, 0);
    expect(json.units).toBe("G");
    expect(json.lag_ms).toBeGreaterThanOrEqual(75);
    expect(json.lag_ms).toBeLessThanOrEqual(125);
  });
  it("detects a g column written in m/s² and converts it", () => {
    const { json } = analyze(synth({ plan: PLANS.trial, gScale: G0 }), { plan: "trial" });
    expect(json.units).toBe("m/s²");
    expect(json.values["boost fwd"].full_g).toBeCloseTo(21.2, 0);
    expect(detectUnits([1, 2], [1, 2])).toMatch(/unknown/);
  });
  it("drops a boosted run whose boost cuts out, and asks for repeats when walls disagree", () => {
    const { text } = analyze(synth({ boostOutAt: 15 }));
    expect(text).toMatch(/\| 16 \| boost down .*no: boost (dropped|cut)/);
    expect(analyze(synth({ wallJitter: 0.02 })).text).toMatch(/\| boost fwd \| 3 \|.*fly 2 more \|/);
    expect(analyze(synth()).text).not.toContain("Run count does not match");
    expect(analyze(synth(), { plan: "trial" }).text).toContain("Run count does not match");
  });
  it("counts warning fires in normal flying outside the runs", () => {
    const { text } = analyze(synth({ plan: PLANS.trial, freeMinutes: 1 }), { plan: "trial" });
    expect(text).toMatch(/SCM rule, 1 s lead: \d+ fires/);
  });
});
