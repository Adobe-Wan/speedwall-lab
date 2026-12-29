// SPDX-FileCopyrightText: 2026 AdobeWan
// SPDX-License-Identifier: MIT
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const doc = JSON.parse(readFileSync(new URL("../../data/ship-limits/ship-limits.v1.json", import.meta.url), "utf8"));
const LABELS = ["measured", "wiki", "model", null];
const values = (o, out = []) => { for (const v of Object.values(o ?? {})) if (v && typeof v === "object") ("label" in v && "value" in v ? out.push(v) : values(v, out)); return out; };

describe("ship limits data file", () => {
  it("is what the build script produces", () => {
    expect(() => execFileSync(process.execPath, ["tools/telemetry/build-ship-limits.mjs", "--check"], { stdio: "pipe" })).not.toThrow();
  });
  it("labels every value, and leaves unknown values null with a note", () => {
    for (const ship of doc.ships) for (const key of ["scm_speed_mps", "full_g", "boost_speed_mps", "boost_g_falls_at_mps", "rotation_dps"]) {
      for (const v of values({ x: ship[key] })) {
        expect(LABELS).toContain(v.label);
        if (v.value === null) { expect(v.label).toBeNull(); expect(v.note).toBeTruthy(); } else expect(v.label).not.toBeNull();
      }
    }
  });
  it("has the Gladius with six directions both ways, all measured", () => {
    const g = doc.ships.find((s) => s.id === "AEGS_Gladius");
    for (const mode of ["scm", "boost"]) for (const d of ["fwd", "back", "left", "right", "up", "down"]) expect(g.full_g[mode][d].label).toBe("measured");
  });
});
