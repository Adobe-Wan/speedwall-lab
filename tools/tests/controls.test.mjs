// SPDX-FileCopyrightText: 2026 AdobeWan
// SPDX-License-Identifier: MIT
import { describe, it, expect } from "vitest";
import {
  STEPS,
  ROWS,
  scDefaults,
  findConflicts,
  otherUses,
  anyPadBinding,
  bindingId,
  rowSteps,
  rowText,
  stepPrompt,
  andList,
  mapFromActionmaps,
  swapTwins,
} from "../../site/js/controls.mjs";
import * as sc from "../../site/js/sc-bindings.mjs";
import { createAxisWatch } from "../../site/js/axis-watch.mjs";

const step = (id) => STEPS.find((s) => s.id === id);
const kinds = (...k) => new Set(k);
const key = (code) => ({ t: "key", code });
const btn = (button, nth = 0) => ({ t: "btn", id: "VKB Gladiator EVO R (Vendor: 231d Product: 0200)", key: "231d:0200", nth, button });
const axis = (a, nth = 0) => ({ t: "axis", id: "VKB Gladiator EVO R (Vendor: 231d Product: 0200)", key: "231d:0200", nth, axis: a, inv: false });

describe("findConflicts", () => {
  it("finds none in the Star Citizen defaults", () => {
    expect(findConflicts(scDefaults())).toEqual([]);
  });

  it("flags a key bound to two rows", () => {
    const m = scDefaults();
    m.buttons.boost = [key("Space")];
    const c = findConflicts(m);
    expect(c).toHaveLength(1);
    expect(c[0].text).toBe("Space is bound to Strafe up and Boost");
    expect(c[0].rows.sort()).toEqual(["boost", "u"]);
  });

  it("flags a key bound to both directions of one row", () => {
    const m = scDefaults();
    m.axes.roll.neg = [key("KeyE")];
    const c = findConflicts(m);
    expect(c).toHaveLength(1);
    expect(c[0].rows).toEqual(["roll"]);
    expect(c[0].text).toBe("E is bound to Roll right and Roll left");
  });

  it("flags the same pad button and the same pad axis, but tells twin devices apart", () => {
    const m = scDefaults();
    m.buttons.boost = [btn(3)];
    m.buttons.brake = [btn(3)];
    m.axes.pitch.axis = axis(1);
    m.axes.yaw.axis = axis(1);
    m.axes.roll.axis = axis(1, 1); // the second, identical stick
    const c = findConflicts(m);
    expect(c.map((x) => x.rows.sort().join("+")).sort()).toEqual(["boost+brake", "pitch+yaw"]);
  });

  it("does not flag one key listed twice in the same slot", () => {
    const m = scDefaults();
    m.axes.u.pos = [key("Space"), key("Space")];
    expect(findConflicts(m)).toEqual([]);
  });

  it("lists three uses with commas", () => {
    const m = scDefaults();
    m.buttons.boost = [key("Space")];
    m.buttons.brake = [key("Space")];
    expect(findConflicts(m)[0].text).toBe("Space is bound to Strafe up, Boost and Spacebrake");
  });
});

describe("otherUses", () => {
  it("ignores the slot being bound", () => {
    const m = scDefaults();
    expect(otherUses(m, key("Space"), "u", "pos")).toEqual([]);
    expect(otherUses(m, key("Space"), "boost", "btn").map((s) => s.name)).toEqual(["Strafe up"]);
  });
});

describe("bindingId", () => {
  it("identifies inputs by device, twin number and index", () => {
    expect(bindingId(key("KeyW"))).toBe("k:KeyW");
    expect(bindingId(btn(2))).toBe("b:231d:0200#0:2");
    expect(bindingId(axis(2, 1))).toBe("a:231d:0200#1:2");
    expect(bindingId({ t: "mouse", axis: "x" })).toBe("m:x");
    expect(bindingId(btn(2))).not.toBe(bindingId(axis(2)));
  });
});

describe("anyPadBinding", () => {
  it("is false for keyboard and mouse only", () => {
    expect(anyPadBinding(scDefaults())).toBe(false);
  });
  it("is true once a pad button or axis is bound", () => {
    const a = scDefaults(); a.buttons.brake.push(btn(1));
    const b = scDefaults(); b.axes.f.axis = axis(2);
    expect(anyPadBinding(a)).toBe(true);
    expect(anyPadBinding(b)).toBe(true);
  });
});

describe("rowSteps and rowText", () => {
  it("maps rows to their wizard steps", () => {
    const ids = (r) => rowSteps(r).map((i) => STEPS[i].id);
    expect(ids("f")).toEqual(["throttleFwd", "throttleBack"]);
    expect(ids("roll")).toEqual(["rollRight", "rollLeft"]);
    expect(ids("boost")).toEqual(["boost"]);
    expect(ROWS.flatMap(rowSteps).sort((x, y) => x - y)).toEqual(STEPS.map((_, i) => i));
  });
  it("describes rows", () => {
    const m = scDefaults();
    expect(rowText(m, "u")).toBe("L Ctrl ↔ Space");
    expect(rowText(m, "boost")).toBe("L Shift");
    m.axes.roll = { axis: null, pos: [], neg: [] };
    expect(rowText(m, "roll")).toBe("not bound");
  });
});

describe("stepPrompt", () => {
  it("keyboard only: press a key", () => {
    expect(stepPrompt(step("strafeUp"), kinds("keyboard")).text).toBe("Press a key.");
    expect(stepPrompt(step("strafeUp"), kinds("keyboard")).tip).toBe("Default: Space.");
  });
  it("joystick / HOTAS: key or button, or an axis", () => {
    expect(stepPrompt(step("strafeUp"), kinds("keyboard", "stick")).text).toBe("Press a key or button, or move a stick or pedal.");
    expect(stepPrompt(step("boost"), kinds("keyboard", "stick")).text).toBe("Press a key or button.");
  });
  it("gamepad: buttons, triggers and sticks", () => {
    const p = stepPrompt(step("pitchUp"), kinds("gamepad"));
    expect(p.text).toBe("Press a button or trigger, or move a stick.");
    expect(p.tip).toContain("right stick");
  });
  it("pedals: the yaw steps ask for a pedal", () => {
    expect(stepPrompt(step("yawRight"), kinds("keyboard", "pedals")).text).toBe("Press a pedal (or twist the stick), or press a key or button.");
    expect(stepPrompt(step("strafeUp"), kinds("keyboard", "pedals")).text).not.toContain("pedal (or");
  });
  it("mouse: pitch and yaw offer the mouse", () => {
    const p = stepPrompt(step("pitchUp"), kinds("keyboard", "mouse"));
    expect(p.mouse).toBe(true);
    expect(p.text).toBe("Press a key, or use the mouse.");
    expect(stepPrompt(step("strafeUp"), kinds("keyboard", "mouse")).mouse).toBe(false);
  });
  it("buttons only (reverse thrust): no axes, no mouse", () => {
    const p = stepPrompt(step("throttleBack"), kinds("keyboard", "stick", "mouse"), true);
    expect(p.text).toBe("Press a key or button.");
    expect(p.mouse).toBe(false);
  });
});

describe("andList", () => {
  it("joins", () => {
    expect(andList(["A"])).toBe("A");
    expect(andList(["A", "B"])).toBe("A and B");
    expect(andList(["A", "B", "C"])).toBe("A, B and C");
  });
});

describe("mapFromActionmaps", () => {
  const GUID = (pid) => `{${pid}231D-0000-0000-0000-504944564944}`;
  const file = (acts, opts = "", twins = false) => sc.parseActionmaps(`<ActionMaps><ActionProfiles profileName="default">
    <options type="joystick" instance="1" Product="R ${GUID("0200")}">${opts}</options><options type="joystick" instance="2" Product="L ${GUID(twins ? "0200" : "0201")}"/>
    <actionmap name="spaceship_movement">${acts.map(([a, i]) => `<action name="${a}"><rebind input="${i}"/></action>`).join("")}</actionmap></ActionProfiles></ActionMaps>`);
  const run = (r, pads = []) => mapFromActionmaps(sc, r, scDefaults(), pads);
  const pad = (key, nth = 0, mapping = "") => ({ id: key, key, nth, pad: { mapping } });

  it("fills in the game's joystick defaults, with their Invert setting", () => {
    const { map, onKeys } = run(file([["v_strafe_lateral", "js2_x"]], '<flight_move_pitch invert="1"/>'));
    expect(map.axes.pitch.axis).toMatchObject({ key: "231d:0200", axis: 1, inv: true });
    expect(map.axes.yaw.axis).toMatchObject({ key: "231d:0200", axis: 0, inv: false });
    expect(map.axes.roll.axis).toMatchObject({ key: "231d:0200", axis: 5 });
    expect(map.axes.l.axis).toMatchObject({ key: "231d:0201", axis: 0 });
    expect(onKeys).toEqual(["f", "u"]);
    expect(map.mouse.enabled).toBe(false);
  });
  it("does not put back a default the pilot cleared, and reports what it can't bring in", () => {
    const { map, skipped } = run(file([["v_pitch", "js1_ "], ["v_strafe_vertical", "js2_slider2"], ["v_strafe_up", "js1_hat1_up"], ["v_strafe_lateral", "js2_x"]]));
    expect(map.axes.pitch.axis).toMatchObject({ t: "mouse" });
    expect(map.axes.u.axis).toBeNull();
    expect(skipped.sort()).toEqual(["js1_hat1_up", "js2_slider2"]);
  });
  it("a keyboard-only file keeps the mouse on the nose and asks for nothing", () => {
    const r = sc.parseActionmaps('<ActionMaps><actionmap name="spaceship_movement"><action name="v_strafe_up"><rebind input="kb1_f"/></action></actionmap></ActionMaps>');
    const { map, onKeys, stick } = run(r);
    expect([stick, onKeys]).toEqual([false, []]);
    expect(map.axes.u.pos).toEqual([key("KeyF")]);
    expect(map.axes.pitch.axis).toMatchObject({ t: "mouse" });
  });
  it("a stick wins over a gamepad bound to the same job, unless only the gamepad is plugged in", () => {
    const f = file([["v_strafe_lateral", "js2_x"]]);
    f.bindings.strafeLat.push({ device: "gp", instance: 1, kind: "axis", axis: "thumblx", sign: 1, scInput: "gp1_thumblx" });
    expect(run(f).map.axes.l.axis.key).toBe("231d:0201");
    expect(run(f, [pad("xbox", 0, "standard")]).map.axes.l.axis.key).toBe("*standard*");
  });
  it("tells twins apart by number, and swapTwins exchanges them", () => {
    const { map } = run(file([["v_strafe_lateral", "js2_x"]], "", true));
    expect([map.axes.pitch.axis.nth, map.axes.l.axis.nth]).toEqual([0, 1]);
    const s = swapTwins(map, "231d:0200");
    expect([s.axes.pitch.axis.nth, s.axes.l.axis.nth]).toEqual([1, 0]);
  });
  it("refuses a file with nothing to fly with", () => {
    expect(run(sc.parseActionmaps("<ActionMaps/>")).ok).toBe(false);
  });
});

describe("createAxisWatch", () => {
  const play = (moves, ms = 400) => { const w = createAxisWatch(); for (let t = 0; t <= ms; t += 16) { const r = w.feed(t, moves(t).map(([id, value, rest = 0]) => ({ id, value, rest }))); if (r) return r; } return null; };
  it("picks the axis that travels farthest, not the first past the threshold", () => {
    expect(play((t) => [["bleed", Math.min(0.6, t / 50)], ["meant", Math.min(1, t / 150)]]).pick.id).toBe("meant");
  });
  it("asks when two travel about as far", () => {
    expect(play(() => [["a", 0.9], ["b", -0.8]]).doubt.map((x) => x.id)).toEqual(["a", "b"]);
  });
  it("ignores small moves and one-sample noise, and measures from where the control rests", () => {
    expect(play(() => [["a", 0.4]])).toBeNull();
    expect(play((t) => [["a", t === 64 ? 1 : 0]])).toBeNull();
    expect(play(() => [["lever", -1, 1]]).pick.delta).toBe(-2);
  });
});
