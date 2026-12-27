// SPDX-FileCopyrightText: 2026 AdobeWan
// SPDX-License-Identifier: MIT
//
// Controls: bindings for keyboard, mouse, joysticks/HOTAS, pedals and gamepads. A first visit starts here: import
// the Star Citizen bindings file or set up by hand, check every control, then fly the first lesson. The flow, the
// device matching and the "move it to bind it" capture are adapted from Stay On Target
// (https://github.com/Adobe-Wan/stay-on-target, MIT).
//
import { createAxisWatch, WATCH } from './axis-watch.mjs';

// Model: six logical axes (f throttle, l strafe left/right, u strafe up/down, roll, pitch, yaw), each
// driven by a device axis and/or a pair of buttons (pos / neg), plus two buttons (boost, brake).

const STORE = 'speedwall.controls.v2';
export const AXES = ['f', 'l', 'u', 'roll', 'pitch', 'yaw'];
export const BUTTONS = ['boost', 'brake'];

/** What the player flies with; the wizard's checkboxes. They shape the prompts. */
export const KINDS = ['keyboard', 'mouse', 'stick', 'pedals', 'gamepad'];

// The essential bindings, in Star Citizen's words, in the order the wizard asks for them: point the nose, move, then the
// buttons. Forward and back is the throttle; it is never called a strafe.
// target: [logical axis, sign] or ['button', name]. pair: the step an axis capture also covers.
// short: the name used in conflict warnings. kb: the Star Citizen keyboard default. tip: advice per device kind.
// note: always shown.
export const STEPS = [
  { id: 'pitchUp', label: 'Pitch (nose up)', short: 'Pitch up', target: ['pitch', +1], pair: 'pitchDown', mouse: 'y', mouseDefault: true, tip: { stick: 'With a stick, pull it back.', gamepad: 'With a gamepad, pull the right stick back.' } },
  { id: 'pitchDown', label: 'Pitch (nose down)', short: 'Pitch down', target: ['pitch', -1], pair: 'pitchUp', mouse: 'y', note: 'Only asked if pitch is on keys or buttons.' },
  { id: 'yawRight', label: 'Yaw (nose right)', short: 'Yaw right', target: ['yaw', +1], pair: 'yawLeft', mouse: 'x', mouseDefault: true, tip: { stick: 'Use whatever turns your nose right: the stick, a twist or a pedal.', pedals: 'With pedals, push the right one.', gamepad: 'With a gamepad, push the right stick right.' } },
  { id: 'yawLeft', label: 'Yaw (nose left)', short: 'Yaw left', target: ['yaw', -1], pair: 'yawRight', mouse: 'x', note: 'Only asked if yaw is on keys or buttons.' },
  { id: 'rollRight', label: 'Roll right', short: 'Roll right', target: ['roll', +1], pair: 'rollLeft', kb: 'E', tip: { stick: 'Use whatever rolls you right: the stick, a twist or a pedal.' } },
  { id: 'rollLeft', label: 'Roll left', short: 'Roll left', target: ['roll', -1], pair: 'rollRight', kb: 'Q' },
  { id: 'strafeRight', label: 'Strafe right', short: 'Strafe right', target: ['l', +1], pair: 'strafeLeft', kb: 'D', tip: { stick: 'A thumb stick on the throttle works too.', gamepad: 'With a gamepad, push the left stick right.' } },
  { id: 'strafeLeft', label: 'Strafe left', short: 'Strafe left', target: ['l', -1], pair: 'strafeRight', kb: 'A' },
  { id: 'strafeUp', label: 'Strafe up', short: 'Strafe up', target: ['u', +1], pair: 'strafeDown', kb: 'Space' },
  { id: 'strafeDown', label: 'Strafe down', short: 'Strafe down', target: ['u', -1], pair: 'strafeUp', kb: 'Left Ctrl' },
  { id: 'throttleFwd', label: 'Throttle forward', short: 'Throttle forward', target: ['f', +1], pair: 'throttleBack', kb: 'W', tip: { stick: 'With a throttle, push it forward.', gamepad: 'With a gamepad, push the left stick forward.' } },
  { id: 'throttleBack', label: 'Throttle back', short: 'Throttle back', target: ['f', -1], pair: 'throttleFwd', kb: 'S' },
  { id: 'boost', label: 'Boost (afterburner)', short: 'Boost', target: ['button', 'boost'], kb: 'Left Shift', note: 'Hold to boost.' },
  { id: 'brake', label: 'Spacebrake (optional)', short: 'Spacebrake', target: ['button', 'brake'], kb: 'X' },
];
/** The rows of the summary: the six flight jobs in the order the wizard asks, then the two buttons. */
export const ROWS = ['pitch', 'yaw', 'roll', 'l', 'u', 'f', 'boost', 'brake'];
export const ROW_NAMES = { f: 'Throttle', l: 'Strafe Left / Right', u: 'Strafe Up / Down', roll: 'Roll', pitch: 'Pitch', yaw: 'Yaw', boost: 'Boost', brake: 'Spacebrake' };
const ROW_SHORT = { f: 'Throttle', l: 'Strafe left / right', u: 'Strafe up / down', roll: 'Roll', pitch: 'Pitch', yaw: 'Yaw', boost: 'Boost', brake: 'Spacebrake' };
const rowOf = (st) => (st.target[0] === 'button' ? st.target[1] : st.target[0]);
/** Indices into STEPS of the steps that set one summary row, in wizard order. */
export const rowSteps = (row) => STEPS.map((s, i) => [s, i]).filter(([s]) => rowOf(s) === row).map(([, i]) => i);

const key = (code) => ({ t: 'key', code });
const emptyMap = () => ({
  axes: Object.fromEntries(AXES.map((a) => [a, { axis: null, pos: [], neg: [] }])),
  buttons: { boost: [], brake: [] },
  deadzone: 0.05,
  mouse: { enabled: false, sens: 1 },
  devices: [],
  kinds: [], // what the wizard was last told the player flies with (empty: not asked yet)
  source: 'none',
});
/** Star Citizen keyboard defaults (decoupled flight); pitch and yaw on the mouse. */
export function scDefaults() {
  const m = emptyMap();
  m.axes.f.pos = [key('KeyW')]; m.axes.f.neg = [key('KeyS')];
  m.axes.l.pos = [key('KeyD')]; m.axes.l.neg = [key('KeyA')];
  m.axes.u.pos = [key('Space')]; m.axes.u.neg = [key('ControlLeft')];
  m.axes.roll.pos = [key('KeyE')]; m.axes.roll.neg = [key('KeyQ')];
  m.axes.pitch.axis = { t: 'mouse', axis: 'y', inv: false };
  m.axes.yaw.axis = { t: 'mouse', axis: 'x', inv: false };
  m.buttons.boost = [key('ShiftLeft')]; m.buttons.brake = [key('KeyX')];
  m.source = 'defaults';
  return m;
}

// ---------- devices (from Stay On Target) ----------
// Browsers name the same device differently: Chrome/Edge say "T-Rudder (Vendor: 231d Product: 011f)",
// Firefox says "231d-11f-T-Rudder". Match on USB vendor + product, falling back to the cleaned-up name.
export const prettyName = (id) => (id || '').replace(/\s*\((STANDARD GAMEPAD\s*)?Vendor:.*\)\s*$/i, '').replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, '').trim() || id;
export function devKey(id) {
  const m = /Vendor:\s*([0-9a-f]{1,4})\s*Product:\s*([0-9a-f]{1,4})/i.exec(id || '') || /^([0-9a-f]{1,4})-([0-9a-f]{1,4})-/i.exec(id || '');
  return m ? m[1].toLowerCase().padStart(4, '0') + ':' + m[2].toLowerCase().padStart(4, '0') : prettyName(id).toLowerCase();
}
export function connectedPads() {
  const list = [], pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) if (p && p.connected !== false) list.push(p);
  list.sort((a, b) => a.index - b.index);
  const count = {}; // identical twins (two of the same stick) are told apart by order
  return list.map((p) => { const k = devKey(p.id); return { pad: p, id: p.id, key: k, nth: (count[k] = (count[k] ?? -1) + 1) }; });
}
const padFor = (b, pads) => {
  if (b.key === '*standard*') return (pads.find((d) => d.pad.mapping === 'standard') || {}).pad || null;
  return (pads.find((d) => d.key === b.key && d.nth === (b.nth || 0)) || {}).pad || null;
};
function snapshotAll() {
  const s = {};
  for (const d of connectedPads()) s[d.pad.index + '|' + d.id] = { axes: d.pad.axes.slice(), buttons: d.pad.buttons.map((b) => b.pressed) };
  return s;
}

const esc = (x) => String(x).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const KEY_NAMES = { ControlLeft: 'L Ctrl', ControlRight: 'R Ctrl', ShiftLeft: 'L Shift', ShiftRight: 'R Shift', AltLeft: 'L Alt', AltRight: 'R Alt', Space: 'Space' };
export const keyName = (code) => KEY_NAMES[code] || code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num ').replace(/^Arrow/, '');
export function describe(b) {
  if (!b) return '–';
  if (b.t === 'key') return keyName(b.code);
  if (b.t === 'mouse') return `Mouse ${b.axis === 'x' ? 'left/right' : 'up/down'}${b.inv ? ' (inverted)' : ''}`;
  const dev = b.key === '*standard*' ? 'Gamepad' : `${prettyName(b.id || b.key)}${b.nth ? ' #' + (b.nth + 1) : ''}`;
  return b.t === 'btn' ? `${dev} · button ${b.button + 1}` : `${dev} · axis ${b.axis + 1}${b.inv ? ' (inverted)' : ''}`;
}

// Rebuild a saved map from known fields only, dropping anything malformed.
const okBinding = (b) => !!b && typeof b === 'object' && (
  (b.t === 'key' && typeof b.code === 'string') || (b.t === 'mouse' && (b.axis === 'x' || b.axis === 'y')) ||
  ((b.t === 'btn' || b.t === 'axis') && typeof b.key === 'string' && Number.isInteger(b.t === 'btn' ? b.button : b.axis)));
const okList = (l) => (Array.isArray(l) ? l.filter(okBinding) : []);
function sanitize(j) {
  const m = emptyMap();
  for (const a of AXES) {
    const x = Object.hasOwn(j.axes, a) && j.axes[a] && typeof j.axes[a] === 'object' ? j.axes[a] : {};
    m.axes[a] = { axis: okBinding(x.axis) && x.axis.t !== 'key' && x.axis.t !== 'btn' ? x.axis : null, pos: okList(x.pos), neg: okList(x.neg) };
  }
  for (const n of BUTTONS) m.buttons[n] = okList(j.buttons && Object.hasOwn(j.buttons, n) ? j.buttons[n] : []);
  if (Number.isFinite(j.deadzone)) m.deadzone = Math.min(0.5, Math.max(0, j.deadzone));
  if (j.mouse && typeof j.mouse === 'object') m.mouse = { enabled: !!j.mouse.enabled, sens: Number.isFinite(j.mouse.sens) ? j.mouse.sens : 1 };
  if (typeof j.source === 'string') m.source = j.source;
  if (Array.isArray(j.kinds)) m.kinds = KINDS.filter((k) => j.kinds.includes(k));
  return m;
}
const STILL_MS = 150; // no axis moving for this long counts as at rest (time, not frames: a slow page must not wait longer)
// Some browsers report a joystick hat as an axis that rests outside -1..1 (e.g. 1.2857): never treat it as an axis.
const isHat = (v) => Math.abs(v) > 1.05;

// ---------- pure helpers (tested in tools/tests/controls.test.mjs) ----------
/** "A", "A and B", "A, B and C". */
export const andList = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
/** One physical input: the same key, the same button or axis of the same device (vendor:product + twin number), or a mouse axis. */
export function bindingId(b) {
  if (!b) return null;
  if (b.t === 'key') return 'k:' + b.code;
  if (b.t === 'btn') return `b:${b.key}#${b.nth || 0}:${b.button}`;
  if (b.t === 'axis') return `a:${b.key}#${b.nth || 0}:${b.axis}`;
  if (b.t === 'mouse') return 'm:' + b.axis;
  return null;
}
const stepFor = (row, sign) => STEPS.find((s) => s.target[0] === row && s.target[1] === sign);
/** Every place a map uses each input: Map id → [{ row, slot: 'axis'|'pos'|'neg'|'btn', name, binding }]. */
function usage(m) {
  const u = new Map();
  const add = (b, row, slot, name) => {
    const id = bindingId(b); if (!id) return;
    const l = u.get(id) || []; u.set(id, l);
    if (!l.some((s) => s.row === row && s.slot === slot)) l.push({ row, slot, name, binding: b });
  };
  for (const a of AXES) {
    const x = m.axes[a];
    if (x.axis) add(x.axis, a, 'axis', ROW_SHORT[a]);
    for (const b of x.pos) add(b, a, 'pos', stepFor(a, 1).short);
    for (const b of x.neg) add(b, a, 'neg', stepFor(a, -1).short);
  }
  for (const n of BUTTONS) for (const b of m.buttons[n]) add(b, n, 'btn', ROW_SHORT[n]);
  return u;
}
/**
 * Inputs bound to two different rows, or to both directions of one row.
 * @returns {{ binding: object, rows: string[], names: string[], text: string }[]}
 */
export function findConflicts(m) {
  const out = [];
  for (const slots of usage(m).values()) {
    if (slots.length < 2) continue;
    const names = slots.map((s) => s.name);
    out.push({ binding: slots[0].binding, rows: [...new Set(slots.map((s) => s.row))], names, text: `${describe(slots[0].binding)} is bound to ${andList(names)}` });
  }
  return out;
}
/** Where else a draft already uses the input `b`, other than the given row/slot. */
export function otherUses(m, b, row, slot) {
  return (usage(m).get(bindingId(b)) || []).filter((s) => !(s.row === row && s.slot === slot));
}
/** True when any pad (joystick, pedals, gamepad) input is bound: then the automatic gamepad layout is off. */
export function anyPadBinding(m) {
  return AXES.some((a) => m.axes[a].axis?.t === 'axis' || [...m.axes[a].pos, ...m.axes[a].neg].some((b) => b.t === 'btn'))
    || BUTTONS.some((n) => m.buttons[n].some((b) => b.t === 'btn'));
}
const rowEmpty = (m, r) => (BUTTONS.includes(r) ? !m.buttons[r].length : !m.axes[r].axis && !m.axes[r].pos.length && !m.axes[r].neg.length);
function clearRow(m, r) { if (BUTTONS.includes(r)) m.buttons[r] = []; else m.axes[r] = { axis: null, pos: [], neg: [] }; }
function copyRow(from, to, r) { if (BUTTONS.includes(r)) to.buttons[r] = from.buttons[r]; else to.axes[r] = from.axes[r]; }
/** Plain-text description of one row's bindings. */
export function rowText(m, r) {
  if (BUTTONS.includes(r)) return m.buttons[r].map(describe).join(' / ') || 'not bound';
  const x = m.axes[r], parts = [];
  if (x.axis) parts.push(describe(x.axis));
  if (x.pos.length || x.neg.length) parts.push(`${x.neg.map(describe).join(' / ') || '–'} ↔ ${x.pos.map(describe).join(' / ') || '–'}`);
  return parts.join(' · ') || 'not bound';
}
/**
 * The instruction for one wizard step, shaped by the kinds of device the player picked.
 * @param {object} st a STEPS entry
 * @param {Set<string>} kinds
 * @param {boolean} [buttonsOnly] only keys and buttons are taken (binding reverse thrust next to a throttle axis)
 * @returns {{ text: string, tip: string, mouse: boolean }}
 */
export function stepPrompt(st, kinds, buttonsOnly = false) {
  const kb = kinds.has('keyboard'), js = kinds.has('stick'), gp = kinds.has('gamepad'), ped = kinds.has('pedals');
  const isBtn = buttonsOnly || st.target[0] === 'button';
  const yawPedal = ped && st.target[0] === 'yaw' && !isBtn;
  const mouse = !isBtn && !!st.mouse && kinds.has('mouse');
  const ways = [];
  if (yawPedal) ways.push(js ? 'push a pedal or twist the stick' : 'push a pedal');
  else if (!isBtn && (js || ped)) ways.push('move a stick or pedal');
  else if (!isBtn && gp) ways.push('move a stick');
  const press = [];
  if (kb || (!js && !gp && !ped && !mouse)) press.push('key');
  if (js || gp || ped) press.push('button');
  if (gp) press.push('trigger');
  if (press.length) ways.push('press a ' + (press.length === 3 ? `${press[0]}, ${press[1]} or ${press[2]}` : press.join(' or ')));
  if (mouse) ways.push('use the mouse');
  const text = ways.length > 1 ? `${ways.slice(0, -1).join(', ')}, or ${ways.at(-1)}` : ways[0];
  const tips = [];
  if (!isBtn && st.tip) for (const k of ['stick', 'pedals', 'gamepad']) if (kinds.has(k) && st.tip[k] && !(k === 'stick' && yawPedal)) tips.push(st.tip[k]);
  if (kb && st.kb) tips.push(`Default: ${st.kb}.`);
  else if (mouse && st.mouseDefault) tips.push('Default: the mouse.');
  if (st.note && !(buttonsOnly && st.note.startsWith('Only asked'))) tips.push(st.note);
  return { text: text[0].toUpperCase() + text.slice(1) + '.', tip: tips.join(' '), mouse };
}

// ---------- Star Citizen bindings (pure: tested in tools/tests/controls.test.mjs) ----------
// The game writes down only what the pilot changed. These are its own defaults for the first joystick, used when the
// file neither binds nor clears that job on a stick. The other three jobs have no joystick default in the game.
const SC_STICK_DEFAULTS = { pitch: 'y', yaw: 'x', roll: 'rotz' };
const IMPORT_AXES = [['pitch', 'pitch'], ['yaw', 'yaw'], ['roll', 'roll'], ['strafeLat', 'l'], ['strafeVert', 'u'], ['strafeLong', 'f']];
/**
 * A parsed Star Citizen bindings file as this page's map.
 * @param {object} sc the sc-bindings module
 * @param {object} r parseActionmaps() result
 * @param {object} base the current map (deadzone, mouse and device kinds are kept)
 * @param {object[]} pads connectedPads()
 * @returns {{ ok: boolean, message?: string, map?: object, count: number, stick: boolean, onKeys: string[], skipped: string[] }}
 *   `onKeys`: jobs a stick pilot's file has no stick or pedal for, so they stay on the keyboard until bound.
 */
export function mapFromActionmaps(sc, r, base, pads = []) {
  const d = scDefaults(); d.deadzone = base.deadzone; d.mouse = { ...base.mouse }; d.kinds = base.kinds || [];
  const skipped = [], fail = (message) => ({ ok: false, message, count: 0, stick: false, onKeys: [], skipped });
  const keyOf = (dv, inst) => dv?.vidPid || (dv?.product ? prettyName(dv.product).toLowerCase() : `js${inst}`);
  const isJs = (x) => x.type === 'joystick';
  const devFor = (e) => {
    if (e.device === 'gp') return { key: '*standard*', nth: 0, id: r.devices.find((x) => x.type === 'gamepad' && x.instance === e.instance)?.product || 'Gamepad' };
    const dv = r.devices.find((x) => x.instance === e.instance && isJs(x)), k = keyOf(dv, e.instance);
    // identical sticks: the game numbers them; the 2nd one in the file is taken as the 2nd one the browser sees
    const nth = r.devices.filter((x) => isJs(x) && x.instance < e.instance && keyOf(x, x.instance) === k).length;
    const live = pads.find((p) => p.key === k && p.nth === nth);
    return { key: k, nth, id: live?.id || dv?.product || `Joystick ${e.instance}` };
  };
  const axisOf = (e) => {
    if (e.axis === 'slider2') { skipped.push(e.scInput); return null; } // browsers report one slider per device
    const idx = sc.browserAxisIndex(e.axis, e.device === 'gp' ? 'gamepad' : 'joystick');
    return idx == null || idx < 0 ? null : { t: 'axis', ...devFor(e), axis: idx, inv: !!e.invert };
  };
  const conv = (e) => {
    if (e.modifiers?.length || e.kind === 'hat' || e.kind === 'wheel') { skipped.push(e.scInput); return null; }
    if (e.device === 'kb' && e.code) return key(e.code);
    if (e.device === 'mouse' && e.kind === 'axis' && /^(x|y)$/.test(e.axis || '')) return { t: 'mouse', axis: e.axis, inv: !!e.invert };
    if (e.device !== 'js' && e.device !== 'gp') return null;
    if (e.kind === 'button' && e.button != null) return { t: 'btn', ...devFor(e), button: e.button };
    return e.kind === 'axis' ? axisOf(e) : null;
  };
  const listed = (action) => (Object.hasOwn(r.bindings, action) ? r.bindings[action] : []);
  const replaced = new Set(), ranks = {}; let count = 0;
  const list = (target, sign) => (target[0] === 'button' ? d.buttons[target[1]] : sign > 0 ? d.axes[target[0]].pos : d.axes[target[0]].neg);
  const put = (action, target) => {
    for (const e of listed(action)) {
      const b = conv(e); if (!b) continue;
      count++;
      if (b.t === 'axis' || b.t === 'mouse') {
        // several devices can fly one job in the game; here one does: what is plugged in, then stick, gamepad, mouse
        const rank = b.t === 'mouse' ? 0 : (b.key === '*standard*' ? 1 : 2) + (padFor(b, pads) ? 2 : 0);
        if (target[0] !== 'button' && rank >= (ranks[target[0]] ?? 0)) { ranks[target[0]] = rank; d.axes[target[0]].axis = b; }
        continue;
      }
      const sign = target[1] * (e.sign || 1), l = list(target, sign), id = `${target[0]}${target[0] === 'button' ? target[1] : sign}`;
      if (!replaced.has(id)) { l.length = 0; replaced.add(id); }
      l.push(b);
    }
  };
  put('strafeUp', ['u', 1]); put('strafeDown', ['u', -1]); put('strafeLeft', ['l', -1]); put('strafeRight', ['l', 1]);
  put('throttleFwd', ['f', 1]); put('throttleBack', ['f', -1]); put('rollLeft', ['roll', -1]); put('rollRight', ['roll', 1]);
  for (const [action, row] of IMPORT_AXES) put(action, [row, 1]);
  put('boost', ['button', 'boost']); put('spacebrake', ['button', 'brake']);

  const first = r.devices.find((x) => isJs(x) && x.instance === 1);
  const stick = Object.values(r.bindings).flat().some((e) => e.device === 'js') || !!(first && pads.some((p) => p.key === keyOf(first, 1)));
  if (stick && first) for (const [job, axis] of Object.entries(SC_STICK_DEFAULTS)) {
    if (listed(job).some((e) => e.device === 'js') || r.cleared?.includes(`js:${job}`)) continue;
    if ((ranks[job] ?? 0) > (pads.some((p) => p.key === keyOf(first, 1)) ? 4 : 2)) continue; // a gamepad that is plugged in, with no stick
    d.axes[job].axis = axisOf({ device: 'js', instance: 1, axis, invert: !!r.inverts?.[`joystick:1:${job}`], scInput: `js1_${axis}` }); count++;
  }
  if (!count) return fail('That file has no flight bindings in it. Choose actionmaps.xml from the folder in step 2, or set up by hand.');
  d.mouse.enabled = AXES.some((a) => d.axes[a].axis?.t === 'mouse') && base.mouse.enabled !== false;
  d.source = 'import';
  const onPad = (row) => d.axes[row].axis?.t === 'axis' || [...d.axes[row].pos, ...d.axes[row].neg].some((b) => b.t === 'btn');
  return { ok: true, map: d, count, stick, onKeys: stick ? AXES.filter((a) => !onPad(a)) : [], skipped: [...new Set(skipped)] };
}
/** Swap two identical devices everywhere in a map: browsers can't say which twin is left and which is right. */
export function swapTwins(m, devKeyId) {
  const out = structuredClone(m), flip = (b) => { if (b && b.key === devKeyId) b.nth = b.nth ? 0 : 1; };
  for (const a of AXES) { flip(out.axes[a].axis); out.axes[a].pos.forEach(flip); out.axes[a].neg.forEach(flip); }
  for (const n of BUTTONS) out.buttons[n].forEach(flip);
  return out;
}

// Styles for the controls dialog, on Verseglass tokens (css/verseglass.css); the shared pieces (.cut, .fine, .eyebrow) live in index.html.
const CSS = `
#ctl-dlg { width: min(960px, calc(100vw - 32px)); }
#ctl-dlg h3 { margin: 0; font: var(--vg-weight-bold) var(--vg-text-lg)/var(--vg-leading-lg) var(--vg-font-label); letter-spacing: var(--vg-tracking-wide); color: var(--vg-text-1); }
.rail { list-style: none; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--vg-space-2); margin: 0 0 var(--vg-space-4); padding: 0; font: var(--vg-weight-semibold) var(--vg-text-xs)/var(--vg-leading-xs) var(--vg-font-label); letter-spacing: var(--vg-tracking-wide); color: var(--vg-text-3); }
.rail li { border-top: 2px solid var(--vg-line-default); padding-top: var(--vg-space-2); }
.rail li.past { border-color: var(--vg-line-control); }
.rail li[aria-current] { border-color: var(--vg-accent-default); color: var(--vg-text-accent); }
.ways { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--vg-space-4); margin: var(--vg-space-4) 0; }
.way { position: relative; display: flex; flex-direction: column; gap: var(--vg-space-2); padding: var(--vg-space-4) var(--vg-space-4) var(--vg-space-4) var(--vg-space-5); border: 1px solid var(--vg-line-control); --cut-line: var(--vg-line-control); background-color: var(--vg-surface-ink-1); }
.way::before { content: ""; position: absolute; left: -1px; top: -1px; bottom: -1px; width: var(--vg-size-keel); background: var(--vg-accent-default); }
.way p { margin: 0; color: var(--vg-text-2); } .way .eyebrow { color: var(--vg-text-accent); } .way button { margin-top: auto; }
dialog button.big { min-height: var(--vg-size-control-lg); font-size: var(--vg-text-md); }
.howto-steps { margin: 0 0 var(--vg-space-3); padding: 0; list-style: none; counter-reset: how; display: grid; gap: var(--vg-space-4); color: var(--vg-text-2); }
.howto-steps > li { counter-increment: how; position: relative; padding-left: var(--vg-space-8); }
.howto-steps > li::before { content: counter(how); position: absolute; left: 0; top: 0; width: 20px; text-align: center; font: var(--vg-weight-medium) var(--vg-text-sm)/var(--vg-leading-sm) var(--vg-font-data); color: var(--vg-accent-default); }
.howto-steps b { color: var(--vg-text-1); font-weight: var(--vg-weight-semibold); }
.howto-steps .fine { display: block; }
.howto-steps .path { display: flex; gap: var(--vg-space-2); align-items: center; margin: var(--vg-space-2) 0; }
.howto-steps .path code { flex: 1; min-width: 0; padding: var(--vg-space-2); background: var(--vg-surface-ink-2); overflow-wrap: anywhere; }
dialog .kinds { grid-template-columns: repeat(auto-fit, minmax(152px, 1fr)); }
label.file { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: var(--vg-space-3); min-height: 72px; margin-top: var(--vg-space-2); border: 1px dashed var(--vg-line-control); background: var(--vg-surface-ink-1); padding: var(--vg-space-3); cursor: pointer; }
label.file:hover, label.file.over { border-color: var(--vg-accent-default); background: var(--vg-accent-soft); }
label.file:focus-within { outline: 2px solid var(--vg-focus-ring); outline-offset: -2px; }
label.file input { position: absolute; width: 1px; height: 1px; opacity: 0; }
label.file .btnlike { padding: var(--vg-space-2) var(--vg-space-4); background: var(--vg-accent-default); color: var(--vg-text-on-accent); font: var(--vg-weight-semibold) var(--vg-text-sm)/var(--vg-leading-sm) var(--vg-font-label); letter-spacing: var(--vg-tracking-button); }
dialog .c-conf { display: flex; gap: var(--vg-space-3); align-items: center; border: 1px solid var(--vg-status-ok); padding: var(--vg-space-2) var(--vg-space-3); margin: 0 0 var(--vg-space-3); }
dialog .c-conf p { margin: 0; min-width: 0; overflow-wrap: anywhere; }
dialog .c-conf.warn { border-color: var(--vg-status-warn); background: var(--vg-status-warn-soft); }
dialog .c-warnline { display: block; color: var(--vg-status-warn); margin-top: 2px; }
dialog button.c-act { padding: 3px var(--vg-space-2); min-height: var(--vg-size-control-sm); font-size: var(--vg-text-xs); line-height: var(--vg-leading-xs); flex: none; }
dialog .c-box { border: 1px solid var(--vg-status-warn); background: var(--vg-status-warn-soft); padding: var(--vg-space-2) var(--vg-space-3); margin: 0 0 var(--vg-space-3); color: var(--vg-text-1); }
dialog .c-box p { margin: 2px 0; }
dialog .c-box.c-auto { border-color: var(--vg-line-default); background: var(--vg-surface-ink-1); color: var(--vg-text-2); }
dialog .c-box.c-auto b { color: var(--vg-text-1); }
dialog .c-ask { display: flex; flex-wrap: wrap; gap: var(--vg-space-2) var(--vg-space-3); align-items: center; } dialog .c-ask p { flex: 1 1 320px; }
dialog .c-pick { display: grid; gap: var(--vg-space-2); margin: var(--vg-space-3) 0; } dialog .c-pick button { display: grid; grid-template-columns: 1fr 160px; gap: var(--vg-space-3); align-items: center; text-align: left; } dialog .c-pick .meter { margin: 0; }
dialog .ask { font-size: var(--vg-text-xl); line-height: 32px; margin-top: 0; }
dialog .binds { display: grid; gap: 0; margin: var(--vg-space-2) 0 var(--vg-space-3); border: 1px solid var(--vg-line-default); }
dialog .brow { display: grid; grid-template-columns: 8px 144px minmax(0, 1fr) 96px 64px 248px; gap: var(--vg-space-1) var(--vg-space-3); align-items: center; min-height: var(--vg-size-control); padding: 2px var(--vg-space-3); border-top: 1px solid var(--vg-line-subtle); }
dialog .brow:first-child { border-top: 0; }
dialog .brow .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--vg-text-disabled); }
dialog .brow .what { font: var(--vg-weight-semibold) var(--vg-text-sm)/var(--vg-leading-sm) var(--vg-font-label); letter-spacing: var(--vg-tracking-wide); color: var(--vg-text-1); }
dialog .brow .src { min-width: 0; overflow-wrap: anywhere; color: var(--vg-text-2); }
#ctl-dlg .lead { max-width: none; text-wrap: pretty; }
dialog .brow .bar { position: relative; height: var(--vg-size-meter-h); background: var(--vg-meter-track); }
dialog .brow .bar::after { content: ""; position: absolute; left: 50%; top: 0; bottom: 0; width: 1px; background: var(--vg-line-control); } dialog .brow .bar.one::after { content: none; }
dialog .brow .bar i { position: absolute; top: 0; bottom: 0; width: 0; background: var(--vg-accent-default); }
dialog .brow .live { font: var(--vg-weight-medium) var(--vg-text-xs)/var(--vg-leading-xs) var(--vg-font-data); font-variant-numeric: tabular-nums; text-align: right; color: var(--vg-text-2); white-space: nowrap; }
dialog .brow .opts { display: flex; gap: var(--vg-space-1); align-items: center; } dialog .brow .opts .tog { margin-left: var(--vg-space-2); font-size: var(--vg-text-xs); }
dialog .brow.ok .bar i { background: var(--vg-status-ok); }
dialog .brow.ok .dot { width: 6px; height: 12px; margin: 0 1px 4px; border-radius: 0; background: none; border: solid var(--vg-status-ok); border-width: 0 2px 2px 0; transform: rotate(45deg); } dialog .brow.ok .live { color: var(--vg-status-ok); }
dialog .brow.away .live { color: var(--vg-status-warn); } dialog .brow.conflict .dot { background: var(--vg-status-warn); }
dialog .c-note { grid-column: 3 / -1; display: flex; flex-wrap: wrap; gap: var(--vg-space-2) var(--vg-space-3); align-items: center; padding-bottom: var(--vg-space-1); }
dialog button:disabled { opacity: .45; cursor: not-allowed; }
dialog .row > .primary { margin-left: auto; }
dialog .c-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
dialog h2:focus, dialog .ask:focus { outline: none; }
@media (max-width: 720px) {
  .ways { grid-template-columns: minmax(0, 1fr); }
  dialog .brow { grid-template-columns: 8px minmax(0, 1fr) 64px; padding: var(--vg-space-2) var(--vg-space-3); } dialog .brow .src, dialog .brow .opts, dialog .c-note { grid-column: 2 / -1; } dialog .brow .src { white-space: normal; } dialog .brow .bar { display: none; }
}
`;
function injectCss() {
  if (typeof document === 'undefined' || document.getElementById('controls-css')) return;
  const s = document.createElement('style');
  s.id = 'controls-css'; s.textContent = CSS;
  document.head.appendChild(s);
}

/**
 * @param {{ dialog: HTMLDialogElement, body: HTMLElement, status: HTMLElement, onReady?: () => void, lessonLabel?: () => string }} ui
 *   lessonLabel: the text of the button that ends setup; onReady: what it does (the page starts the first lesson).
 */
export function createControls(ui) {
  injectCss();
  let map = null;
  try {
    const j = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (j && typeof j === 'object' && j.axes && typeof j.axes === 'object') map = sanitize(j); // a partial or damaged save can't break the page
  } catch { /* private mode or bad JSON: start fresh */ }
  const firstRun = !map;
  if (!map) {
    map = scDefaults();
    // A first visit on a desktop flies the nose with the mouse, as the game does: the lessons say "pitch with the mouse".
    try { map.mouse.enabled = window.matchMedia('(pointer: fine)').matches; } catch { /* no matchMedia: keep it off */ }
  }
  let saved = !firstRun;
  // Every save tells the page (window 'controls-changed'), so it can refresh key hints on its buttons.
  const save = () => {
    try { localStorage.setItem(STORE, JSON.stringify(map)); } catch { /* ignore */ }
    saved = true;
    try { window.dispatchEvent(new window.CustomEvent('controls-changed', { detail: { source: map.source } })); } catch { /* ignore */ }
  };

  // ---------- mouse as a virtual stick (pitch / yaw) ----------
  // With pointer lock, mouse movement moves a virtual stick; it stays where you leave it, like the game's
  // mouse flight. Click the pilot view to lock the pointer, Esc to release; middle click or C re-centers.
  const mouse = { x: 0, y: 0, locked: false };
  const MOUSE_RANGE = 240; // px of movement for full deflection, divided by sensitivity
  function mouseMove(dx, dy) {
    if (!map.mouse.enabled || !mouse.locked) return;
    const r = MOUSE_RANGE / (map.mouse.sens || 1);
    mouse.x = Math.max(-1, Math.min(1, mouse.x + dx / r));
    mouse.y = Math.max(-1, Math.min(1, mouse.y - dy / r));
  }
  const mouseCenter = () => { mouse.x = 0; mouse.y = 0; };

  // ---------- reading ----------
  const out = { f: undefined, l: undefined, u: undefined, roll: undefined, pitch: undefined, yaw: undefined, boost: false, brake: false, rollIsButton: false };
  function pressed(b, keys, pads) {
    if (b.t === 'key') return keys.has(b.code);
    if (b.t === 'btn') { const p = padFor(b, pads); return !!(p && p.buttons[b.button] && p.buttons[b.button].pressed); }
    return false;
  }
  function axisValue(b, pads) {
    const dz = map.deadzone;
    let v;
    if (b.t === 'mouse') { if (!map.mouse.enabled || !mouse.locked) return undefined; v = b.axis === 'x' ? mouse.x : mouse.y; if (b.inv) v = -v; return Math.abs(v) < 0.02 ? 0 : v; }
    const p = padFor(b, pads); if (!p) return undefined;
    v = p.axes[b.axis]; if (v == null || isHat(v)) return undefined;
    v = Math.max(-1, Math.min(1, b.inv ? -v : v));
    if (b.mode === 'throttle') { // a throttle lever is always in charge: at the back it means 0 %, not "not in use"
      v = (v + 1) / 2;
      return v < dz ? 0 : (v - dz) / (1 - dz);
    }
    if (Math.abs(v) < dz) return undefined;
    return Math.sign(v) * (Math.abs(v) - dz) / (1 - dz);
  }
  /** Current input from bound devices. Axes are undefined when nothing bound is active, so on-screen controls still work. */
  function read(keys) {
    const pads = connectedPads();
    const padBound = anyPadBinding(map);
    for (const a of AXES) {
      const m = map.axes[a];
      const bv = m.pos.reduce((s, b) => s + (pressed(b, keys, pads) ? 1 : 0), 0) - m.neg.reduce((s, b) => s + (pressed(b, keys, pads) ? 1 : 0), 0);
      out[a] = bv ? Math.max(-1, Math.min(1, bv)) : m.axis ? axisValue(m.axis, pads) : undefined;
      if (a === 'roll') out.rollIsButton = !!bv; // keys/buttons roll at the chosen rate; an axis is analog
    }
    for (const n of BUTTONS) out[n] = map.buttons[n].some((b) => pressed(b, keys, pads));
    // No controller bound yet: a standard-layout gamepad works out of the box. Left stick strafes,
    // right stick pitches/yaws, bumpers strafe down/up, triggers roll, A boosts, B spacebrakes.
    if (!padBound) {
      const gp = pads.find((d) => d.pad.mapping === 'standard');
      if (gp) {
        const p = gp.pad, btn = (i) => !!(p.buttons[i] && p.buttons[i].pressed), dz = map.deadzone;
        const sh = (v) => (Math.abs(v) < dz ? undefined : Math.sign(v) * (Math.abs(v) - dz) / (1 - dz));
        out.f ??= sh(-(p.axes[1] || 0)); out.l ??= sh(p.axes[0] || 0);
        out.yaw ??= sh(p.axes[2] || 0); out.pitch ??= sh(-(p.axes[3] || 0));
        const ud = (btn(5) ? 1 : 0) - (btn(4) ? 1 : 0); if (ud) out.u = ud;
        const rl = (p.buttons[7]?.value || 0) - (p.buttons[6]?.value || 0); if (Math.abs(rl) > dz && out.roll == null) out.roll = rl;
        out.boost ||= btn(0); out.brake ||= btn(1);
      }
    }
    return out;
  }
  /** Keyboard codes bound to anything: the page claims these keys. */
  function flightKeys() {
    const s = new Set();
    const add = (b) => { if (b.t === 'key') s.add(b.code); };
    for (const a of AXES) { map.axes[a].pos.forEach(add); map.axes[a].neg.forEach(add); }
    for (const n of BUTTONS) map.buttons[n].forEach(add);
    return s;
  }

  // ---------- wizard ----------
  const dlg = ui.dialog, body = ui.body;
  const setTitle = (t) => { const h = heading(); if (h) h.textContent = t; };
  // wiz: { stage: 'start' | 'import' | 'devices' | 'steps' | 'check', kinds: Set, from, found: what setup read (check),
  //        mode: 'full' | 'some' | 'rebind' | 'reverse', row, rows, back: the wiz to return to, seq: STEPS indices to ask,
  //        pos: index into seq, draft, done: Set of step ids, history: [], held: Set, settle, base,
  //        last: what the previous step captured (shown with Undo), buttonsOnly }
  let wiz = null;
  let keyCapture = null;
  // Keys held in the dialog (for the summary's live values) and keys still held from the last capture.
  const dlgKeys = new Set();
  let notice = '', noticeUndo = null, pendingFocus = null;
  // A change to one row turns the keyboard defaults into the player's own setup.
  const custom = () => { if (map.source === 'defaults' || map.source === 'none') map.source = 'wizard'; };

  function status() {
    const pads = connectedPads(), n = pads.length;
    const src = { defaults: 'Star Citizen defaults', wizard: 'your setup', import: 'your Star Citizen bindings' }[map.source] || 'not set up';
    ui.status.textContent = `Controls: ${src}${map.mouse.enabled ? ' · mouse steering on' : ''}${n ? ` · ${n} controller${n > 1 ? 's' : ''} connected` : ''}.`;
  }

  // After every re-render, focus moves somewhere sensible: the question in the wizard, the control that was
  // just used in the summary, or else the dialog's heading.
  const heading = () => { const h = dlg.querySelector('h2'); if (h && !h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1'); return h; };
  function placeFocus() {
    if (!dlg.open) return;
    let el = null;
    if (wiz?.stage === 'steps') el = body.querySelector('.ask');
    else if (pendingFocus) el = body.querySelector(pendingFocus);
    pendingFocus = null;
    if (el && !el.disabled) el.focus({ preventScroll: el.classList.contains('ask') });
    else heading()?.focus({ preventScroll: true });
  }
  function render() {
    if (!wiz) renderSummary();
    else ({ start: renderStart, import: renderImport, devices: renderDevices, steps: renderStep, check: renderCheck })[wiz.stage]();
    // each row starts from where its control is as the list opens, not at the next frame: a quick first move must count
    if (!wiz || wiz.stage === 'check') tickRows(keysRef);
    placeFocus();
  }
  // What the player flies with: what they told the wizard last time, plus whatever is plugged in now.
  function guessKinds() {
    const k = new Set(map.kinds?.length ? map.kinds : ['keyboard']);
    if (map.mouse.enabled) k.add('mouse');
    for (const d of connectedPads()) k.add(d.pad.mapping === 'standard' ? 'gamepad' : 'stick');
    return k;
  }

  // ---------- the first visit: Start, Set Up, Check Your Controls, First Lesson ----------
  const FLOW = ['Start', 'Set Up', 'Check Your Controls', 'First Lesson'];
  const rail = (at) => `<ol class="rail" aria-label="Steps">${FLOW.map((t, i) => `<li${i === at ? ' aria-current="step"' : ''}${i < at ? ' class="past"' : ''}>${t}</li>`).join('')}</ol>`;
  const go = (stage, extra = {}) => { checks = {}; wiz = { stage, kinds: wiz?.kinds || guessKinds(), ...extra }; render(); };
  const padLine = () => { const pads = connectedPads(); return pads.length ? `Connected: ${pads.map((d) => esc(prettyName(d.id) + (d.nth ? ` #${d.nth + 1}` : ''))).join(', ')}.` : 'No stick or gamepad found yet. Press any button on it so the browser can find it.'; };

  function renderStart() {
    setTitle('Fly the Lessons With Your Own Controls');
    body.innerHTML = `${rail(0)}
      <p class="lead">Learn why flying faster leaves less room to dodge. Watch each lesson, then fly it yourself with the controls you use in Star Citizen.</p>
      <div class="ways">
        <section class="way cut"><p class="eyebrow">Fewest Steps</p><h3>Import From Star Citizen</h3>
          <p>Choose the game's bindings file to bring in your sticks, pedals, mouse and keys.</p>
          <p class="fine">The file stays on your computer, and your game settings don't change.</p>
          <button type="button" id="st-import" class="primary big">Import My Bindings</button></section>
        <section class="way cut"><p class="eyebrow">No File Needed</p><h3>Set Up by Hand</h3>
          <p>Pick your devices, then move or press one control at a time.</p>
          <p class="fine">There are six flight controls and two buttons. Skip any to keep the game's default.</p>
          <button type="button" id="st-hand" class="primary big">Choose My Devices</button></section>
      </div>
      <div class="row foot"><button type="button" id="st-defaults" class="quiet">Use the Default Keyboard and Mouse</button><button type="button" id="st-later" class="quiet">Look Around First</button></div>`;
    body.querySelector('#st-import').onclick = () => go('import');
    body.querySelector('#st-hand').onclick = () => go('devices');
    body.querySelector('#st-defaults').onclick = () => {
      const m = scDefaults(); m.mouse = { ...map.mouse, enabled: true }; m.deadzone = map.deadzone; m.kinds = ['keyboard', 'mouse'];
      map = m; save(); status();
      go('check', { from: 'start', found: { lines: ['These are Star Citizen\'s default keys. The mouse steers the ship.'], ask: [] } });
    };
    body.querySelector('#st-later').onclick = () => dlg.close();
  }

  function renderImport() {
    setTitle('Import Your Star Citizen Bindings');
    body.innerHTML = `${rail(1)}
      <ol class="howto-steps">
        <li><b>Press a button on each stick</b> so the browser can find your devices. If you only use a keyboard and mouse, skip to step 2.<span class="fine" id="wiz-pads">${padLine()}</span></li>
        <li><b>Copy the path to your bindings file.</b><span class="path"><code id="wiz-path"></code><button id="wiz-copy" type="button" class="c-act">Copy Path</button></span>
          <span class="fine">If you installed the game somewhere else, find your <code>StarCitizen</code> folder and open <code>LIVE\\user\\client\\0\\Profiles\\default</code>.</span></li>
        <li><b>Choose the file.</b> In the window that opens, paste the path into <b>File name</b> and press Enter.
          <label class="file" id="wiz-drop"><input type="file" id="wiz-file" accept=".xml,text/xml"><span class="btnlike">Choose actionmaps.xml</span><span class="fine">or drag the file here</span></label></li>
      </ol>
      <p class="c-box" id="wiz-import-msg" role="alert" hidden></p>
      <p class="fine">The file stays on your computer. This page reads it and never uploads it.</p>
      <div class="row"><button type="button" id="im-back">Previous Step</button><button type="button" id="im-hand" class="quiet">Set Up by Hand Instead</button></div>`;
    body.querySelector('#im-back').onclick = () => go('start');
    body.querySelector('#im-hand').onclick = () => go('devices');
    const msg = body.querySelector('#wiz-import-msg'), say = (t) => { msg.hidden = !t; msg.textContent = t; };
    import('./sc-bindings.mjs').then((sc) => {
      const path = body.querySelector('#wiz-path'); if (!path) return;
      path.textContent = sc.DEFAULT_ACTIONMAPS_PATH;
      const copy = body.querySelector('#wiz-copy');
      copy.onclick = () => Promise.resolve(navigator.clipboard?.writeText(sc.DEFAULT_ACTIONMAPS_PATH))
        .then(() => { copy.textContent = 'Copied'; }, () => { say('Your browser blocked the copy. Select the path and press Ctrl+C.'); });
      const load = (file) => file.text().then((text) => {
        const r = mapFromActionmaps(sc, sc.parseActionmaps(text), map, connectedPads());
        if (!r.ok) { say(r.message); return; }
        map = r.map; save(); status();
        const lines = [`Imported ${r.count} flight binding${r.count === 1 ? '' : 's'}. Anything not in your file keeps the game's default.`];
        if (r.skipped.length) lines.push(`Not imported: ${r.skipped.slice(0, 6).map((x) => x.replace(/^(js|gp|kb|mo)(\d+)_/, (_, d, n) => `${{ js: 'stick', gp: 'gamepad', kb: 'keyboard', mo: 'mouse' }[d]} ${n} `).replace(/_/g, ' ')).join(', ')}. Key combos, hats and second sliders don't work here.`);
        go('check', { from: 'import', found: { lines, ask: r.onKeys } });
      }, () => say('Your browser could not read that file. Choose it again.'));
      body.querySelector('#wiz-file').onchange = (e) => { const f = e.target.files?.[0]; if (f) load(f); e.target.value = ''; };
      const drop = body.querySelector('#wiz-drop');
      drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
      drop.ondragleave = () => drop.classList.remove('over');
      drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer?.files?.[0]; if (f) load(f); };
    }).catch(() => say('The import did not load. Reload the page, or set up by hand.'));
  }

  function renderDevices() {
    setTitle('What Do You Fly With?');
    const kinds = wiz.kinds;
    const box = (k, label, hint) => `<label class="kind"><input type="checkbox" data-kind="${k}" ${kinds.has(k) ? 'checked' : ''}><span><b>${label}</b><small>${hint}</small></span></label>`;
    body.innerHTML = `${rail(1)}<p class="lead">Pick every device you use. Next, you'll move or press each control once.</p>
      <div class="kinds">
        ${box('keyboard', 'Keyboard', 'W A S D, Space, Q E')}
        ${box('mouse', 'Mouse', 'Steers the ship')}
        ${box('stick', 'Sticks or HOTAS', 'One or two sticks, a throttle')}
        ${box('pedals', 'Pedals', 'Yaw, roll or throttle')}
        ${box('gamepad', 'Gamepad', 'Xbox-style controller')}
      </div>
      <p class="fine" id="wiz-pads">${padLine()}</p>
      <p class="fine" id="wiz-kinds-msg" role="status"></p>
      <div class="row"><button type="button" id="dv-back">Previous Step</button><button id="wiz-next" type="button" class="primary">Start Setup</button></div>`;
    const next = body.querySelector('#wiz-next'), kmsg = body.querySelector('#wiz-kinds-msg');
    // Nothing to press with: nothing to set up.
    const sync = () => { next.disabled = !kinds.size; kmsg.textContent = kinds.size ? '' : 'Pick at least one device.'; };
    body.querySelectorAll('[data-kind]').forEach((c) => (c.onchange = () => { if (c.checked) kinds.add(c.dataset.kind); else kinds.delete(c.dataset.kind); sync(); }));
    sync();
    next.onclick = () => startSteps();
    body.querySelector('#dv-back').onclick = () => go('start');
  }

  const paintPads = (el) => { const t = padLine(); if (el.innerHTML !== t) el.innerHTML = t; };
  function startSteps() {
    const d = emptyMap();
    d.mouse = { ...map.mouse, enabled: wiz.kinds.has('mouse') };
    d.deadzone = map.deadzone;
    d.kinds = KINDS.filter((k) => wiz.kinds.has(k));
    begin({ mode: 'full', seq: STEPS.map((_, i) => i), draft: d });
  }
  function begin(o) {
    const back = wiz?.stage === 'check' ? { stage: 'check', kinds: wiz.kinds, from: wiz.from, found: wiz.found } : null; // where a rebind returns to
    wiz = { kinds: wiz?.kinds || guessKinds(), row: null, buttonsOnly: false, back, ...o, stage: 'steps', pos: 0, done: new Set(), base: snapshotAll(), history: [], held: new Set(), settle: null, last: null, watch: createAxisWatch(), doubt: null };
    render();
  }
  /**
   * Rebind one summary row: a small wizard for just that row's steps, with the same capture rules. With
   * `reverse`, only "Throttle back" is asked (keys and buttons only) and added next to the throttle axis.
   * The draft is the whole map, so a capture that duplicates another row's binding is flagged.
   */
  function startRebind(row, reverse = false) {
    const d = structuredClone(map);
    if (!reverse) clearRow(d, row);
    begin({ mode: reverse ? 'reverse' : 'rebind', row, seq: reverse ? [STEPS.findIndex((s) => s.id === 'throttleBack')] : rowSteps(row), draft: d, buttonsOnly: reverse });
  }
  const curStep = () => STEPS[wiz.seq[wiz.pos]];
  const lastLine = (l) => (l.skipped ? `Skipped ${l.label}.` : `✓ ${l.label} → ${l.text}${l.both ? ' (covers both directions)' : ''}`);
  function renderStep() {
    const st = curStep(), last = wiz.last;
    const pr = stepPrompt(st, wiz.kinds, wiz.buttonsOnly);
    const rows = [...new Set(wiz.seq.map((i) => rowOf(STEPS[i])))]; // counted by control: a stick covers both directions at once
    const where = wiz.mode === 'reverse' ? 'Reverse' : rows.length > 1 ? `Control ${rows.indexOf(rowOf(st)) + 1} of ${rows.length}` : `Rebind ${ROW_NAMES[wiz.row ?? rows[0]]}`;
    setTitle(wiz.mode === 'full' ? 'Set Up by Hand' : where);
    // What the previous step captured, with Undo (the same as Back), at the top of the next step.
    const conf = last ? `<div class="c-conf${last.warn ? ' warn' : ''}"><p>${esc(lastLine(last))}${last.warn ? `<span class="c-warnline">⚠ ${esc(last.warn)}</span>` : ''}</p><button type="button" id="wiz-undo" class="c-act">Undo</button></div>` : '';
    // skipping the first direction of a job skips both, and says which default keys stay
    const pair = !wiz.done.has(st.pair) && STEPS.findIndex((x) => x.id === st.pair) > STEPS.indexOf(st) ? STEPS.find((x) => x.id === st.pair) : null;
    // pitch and yaw fall back to the mouse, so Use the Mouse is their Skip
    const same = wiz.mode === 'full' && pr.mouse && st.mouseDefault;
    const skip = wiz.mode === 'full' && st.kb ? `Skip, Keep ${andList([st.kb, pair?.kb].filter(Boolean))}` : 'Skip';
    body.innerHTML = `${wiz.mode === 'full' ? rail(1) : ''}${conf}<p class="eyebrow">${esc(where)}</p>
      <p class="ask" tabindex="-1">${wiz.doubt ? `Which One Is ${esc(st.label)}?` : esc(st.label)}</p>
      <p class="c-sr" role="status">${last ? `${esc(lastLine(last))} ${last.warn ? esc(last.warn) : ''} ` : ''}${esc(where)}: ${esc(st.label)}</p>
      ${wiz.doubt ? `<p>Two controls moved together. Move only the one you want, then pick the button whose bar moves.</p>
        <div class="c-pick">${wiz.doubt.map((b, i) => `<button type="button" data-pick="${i}"><span>${esc(describe(b))}</span><span class="meter" aria-hidden="true"><i data-pick-live="${i}"></i></span></button>`).join('')}</div>` : `<p id="wiz-how">${esc(pr.text)}</p>${pr.tip ? `<p class="fine">${esc(pr.tip)}</p>` : ''}
      <p class="c-box" id="wiz-wait" role="status" ${wiz.settle?.release ? '' : 'hidden'}>Let go of ${esc(wiz.settle?.release?.name || 'the control')} so it returns to rest. <button type="button" id="wiz-go" class="c-act">It Stays Here</button></p>
      <div class="meter" aria-hidden="true"><i id="wiz-live"></i></div>
      <p class="fine" id="wiz-pads"${connectedPads().length ? ' hidden' : ''}>${padLine()}</p>`}
      <div class="row">
        <button type="button" id="wiz-back" ${wiz.history.length || wiz.mode === 'full' ? '' : 'disabled'}>Previous Step</button>
        ${wiz.doubt ? '<button type="button" id="wiz-retry">Try Again</button>' : same ? '' : `<button type="button" id="wiz-skip">${skip}</button>`}
        <button type="button" id="wiz-stop" class="quiet">Cancel</button>
        ${pr.mouse && !wiz.doubt ? '<button id="wiz-mouse" type="button">Use the Mouse</button>' : ''}
      </div>`;
    if (wiz.doubt) {
      keyCapture = null;
      const doubt = wiz.doubt;
      body.querySelectorAll('[data-pick]').forEach((b) => (b.onclick = () => { const { release, ...bind } = doubt[+b.dataset.pick]; wiz.doubt = null; wiz.release = release; bindCaptured(bind, true); }));
      body.querySelector('#wiz-retry').onclick = () => { wiz.doubt = null; wiz.base = null; wiz.settle = { frames: 0, last: null, release: null }; render(); };
      body.querySelector('#wiz-back').onclick = goBack;
      body.querySelector('#wiz-stop').onclick = cancel;
      return;
    }
    if (!same) body.querySelector('#wiz-skip').onclick = () => { remember(); if (pair) wiz.done.add(pair.id); wiz.last = { skipped: true, label: pair ? ROW_NAMES[rowOf(st)] : st.label }; advance(); };
    body.querySelector('#wiz-back').onclick = goBack;
    // a lever that really rests somewhere else (e.g. a throttle left at 100 %): listen from here
    body.querySelector('#wiz-go').onclick = () => { if (wiz.settle) wiz.settle.release = null; body.querySelector('#wiz-wait').hidden = true; };
    if (last) body.querySelector('#wiz-undo').onclick = goBack;
    body.querySelector('#wiz-stop').onclick = cancel;
    if (pr.mouse) body.querySelector('#wiz-mouse').onclick = () => bindCaptured({ t: 'mouse', axis: st.mouse, inv: false }, true);
    keyCapture = (e) => {
      if (e.code === 'Escape' || e.code === 'Tab') return;
      // Enter/Space on a focused wizard button press the button (keyboard users need Skip, Back, Undo, Cancel)
      if ((e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') && e.target.closest?.('button, summary, input, select')) return;
      e.preventDefault(); e.stopPropagation();
      if (e.repeat || wiz.held.has(e.code)) return; // auto-repeat, or still holding the key bound a step ago
      wiz.held.add(e.code);
      bindCaptured(key(e.code), false);
    };
  }
  function cancel() {
    keyCapture = null;
    if (wiz.mode === 'full') { go('devices'); return; }
    if (wiz.row) pendingFocus = `[data-rebind="${wiz.row}"]`;
    wiz = wiz.back; render();
  }
  const remember = () => wiz.history.push({ pos: wiz.pos, draft: structuredClone(wiz.draft), done: new Set(wiz.done), last: wiz.last });
  // Back (and Undo) undoes the previous step completely: its binding, and any step its axis covered.
  function goBack() {
    if (wiz.doubt) { wiz.doubt = null; wiz.base = null; wiz.settle = { frames: 0, last: null, release: null }; render(); return; }
    const h = wiz.history.pop();
    if (!h) { if (wiz.mode === 'full') cancel(); return; }
    Object.assign(wiz, { pos: h.pos, draft: h.draft, done: h.done, last: h.last, settle: { frames: 0, last: null, release: null }, base: null });
    render();
  }
  const addOnce = (l, b) => { if (!l.some((x) => bindingId(x) === bindingId(b))) l.push(b); };
  // Store a captured control for the current step. An axis covers both directions of the step's logical
  // axis, so the paired step is skipped. A control the draft already uses elsewhere is still bound, with a warning.
  function bindCaptured(b, isAxis) {
    const st = curStep(), d = wiz.draft, [a, sign] = st.target;
    const slot = a === 'button' ? 'btn' : isAxis ? 'axis' : sign > 0 ? 'pos' : 'neg';
    const others = otherUses(d, b, rowOf(st), slot);
    remember();
    if (a === 'button') addOnce(d.buttons[sign], b);
    else if (isAxis) { d.axes[a].axis = b; if (st.pair) wiz.done.add(st.pair); if (b.t === 'mouse') d.mouse.enabled = true; }
    else addOnce(sign > 0 ? d.axes[a].pos : d.axes[a].neg, b);
    wiz.done.add(st.id);
    wiz.last = { label: isAxis ? ROW_NAMES[a] : st.label, text: describe(b), both: isAxis && !!st.pair, warn: others.length ? `${describe(b)} is also bound to ${andList(others.map((s) => s.name))}.` : '' };
    advance();
  }
  function advance() {
    do wiz.pos++; while (wiz.pos < wiz.seq.length && wiz.done.has(curStep().id));
    // Don't listen again until every control is back at rest: releasing the axis just bound must not bind it
    // to the next step.
    wiz.base = null; wiz.settle = { frames: 0, last: null, release: wiz.release || null }; wiz.release = null;
    if (wiz.pos >= wiz.seq.length) finishWizard();
    render();
  }
  function finishWizard() {
    const d = wiz.draft, row = wiz.row, back = wiz.back, kinds = wiz.kinds;
    keyCapture = null;
    if (wiz.mode === 'full') {
      const def = scDefaults();
      // anything skipped keeps its Star Citizen default
      for (const r of ROWS) if (rowEmpty(d, r) && (def.axes[r]?.axis?.t !== 'mouse' || d.mouse.enabled)) copyRow(def, d, r);
      for (const a of AXES) if (!d.axes[a].axis) for (const side of ['pos', 'neg']) if (!d.axes[a][side].length) d.axes[a][side] = def.axes[a][side];
      map = { ...d, source: 'wizard' }; save(); status();
      wiz = { stage: 'check', kinds, from: 'hand', found: { lines: [], ask: [] } };
      return;
    }
    // Only the rows asked for change; the rest of the draft was there to spot conflicts.
    const before = structuredClone(map), rows = wiz.rows || [row], set = [];
    if (wiz.mode === 'reverse') { if (d.axes.f.neg.length) { map.axes.f.neg = d.axes.f.neg; set.push('f'); } }
    else for (const r of rows) if (!rowEmpty(d, r)) {
      copyRow(d, map, r); set.push(r); delete checks[r];
      if (map.axes[r]?.axis?.t === 'mouse') map.mouse.enabled = true;
    }
    if (set.length) { custom(); save(); noticeUndo = before; notice = set.length === 1 ? `${ROW_NAMES[set[0]]} is now ${rowText(map, set[0])}.` : `Set ${andList(set.map((r) => ROW_NAMES[r]))}.`; }
    else notice = `Nothing changed: ${andList(rows.map((r) => ROW_NAMES[r]))} kept ${rows.length > 1 ? 'their bindings' : 'its binding'}.`;
    if (row) pendingFocus = `[data-rebind="${row}"]`;
    wiz = back; status();
  }
  // Wait until the axis just bound is back where it started (a held stick must not bind the next step when
  // it is released), then until no axis has moved for STILL_MS, before taking the new step's baseline.
  function settled() {
    const snap = snapshotAll(), st = wiz.settle, r = st.release;
    const wait = body.querySelector('#wiz-wait');
    if (r && snap[r.k] && Math.abs((snap[r.k].axes[r.i] ?? r.start) - r.start) > 0.25) {
      st.frames = 0; st.last = snap; st.since = performance.now();
      if (wait) wait.hidden = false;
      return false;
    }
    if (r) { st.release = null; if (wait) wait.hidden = true; }
    const moved = !st.last || Object.keys(snap).some((k) => !st.last[k] || snap[k].axes.some((v, i) => Math.abs(v - (st.last[k].axes[i] ?? v)) > 0.02));
    st.last = snap; st.frames = moved ? 0 : st.frames + 1; if (moved) st.since = performance.now();
    if (st.frames < 3 || performance.now() - st.since < STILL_MS) return false;
    wiz.base = snap; wiz.settle = null; wiz.watch = createAxisWatch(); return true;
  }
  function tickStep() {
    if (wiz.doubt) { // show which is which: each choice's bar follows its own control
      const pads = connectedPads();
      wiz.doubt.forEach((b, i) => {
        const el = body.querySelector(`[data-pick-live="${i}"]`), d = padFor(b, pads);
        if (el) el.style.width = `${Math.min(1, Math.abs((d?.axes[b.axis] ?? b.release.start) - b.release.start)) * 100}%`;
      });
      return;
    }
    const st = curStep(), pads = connectedPads();
    const np = body.querySelector('#wiz-pads'); if (np) { paintPads(np); np.hidden = pads.length > 0; }
    if (wiz.settle && !settled()) return;
    for (const d of pads) { // a controller that appeared during this step: take its baseline now
      const k = d.pad.index + '|' + d.id;
      if (!wiz.base[k]) wiz.base[k] = { axes: d.pad.axes.slice(), buttons: d.pad.buttons.map((b) => b.pressed) };
    }
    for (const d of pads) { // a new button press
      const b0 = (wiz.base[d.pad.index + '|' + d.id] || {}).buttons || [];
      const i = d.pad.buttons.findIndex((b, k) => b.pressed && !b0[k]);
      if (i >= 0) return bindCaptured({ t: 'btn', id: d.id, key: d.key, nth: d.nth, button: i }, false);
    }
    if (st.target[0] === 'button' || wiz.buttonsOnly) return;
    const axes = [], at = new Map();
    for (const d of pads) {
      const a0 = (wiz.base[d.pad.index + '|' + d.id] || {}).axes || [];
      d.pad.axes.forEach((v, i) => {
        if (isHat(v) || isHat(a0[i] ?? 0)) return; // a hat reported as an axis
        const id = `${d.pad.index}|${i}`;
        axes.push({ id, value: v, rest: a0[i] ?? v }); at.set(id, { d, i });
      });
    }
    const got = wiz.watch.feed(performance.now(), axes);
    const live = body.querySelector('#wiz-live'); if (live) live.style.width = `${Math.min(1, wiz.watch.travel() / WATCH.ARM) * 100}%`;
    if (!got) return;
    const bind = ({ id, delta, rest }) => {
      const { d, i } = at.get(id), inv = Math.sign(delta) !== st.target[1];
      const b = { t: 'axis', id: d.id, key: d.key, nth: d.nth, axis: i, inv };
      // a throttle rests at one end of its travel: treat it as 0 → 100 % forward
      if (st.target[0] === 'f') b.mode = Math.abs(rest) > 0.9 ? 'throttle' : 'centered';
      return { ...b, release: { k: d.pad.index + '|' + d.id, i, start: rest, name: describe(b) } };
    };
    if (got.doubt) { wiz.doubt = got.doubt.map(bind); render(); return; }
    const { release, ...b } = bind(got.pick);
    wiz.release = release;
    bindCaptured(b, true);
  }

  // ---------- the controls list, shared by Check Your Controls and the Controls window ----------
  // A standard-layout gamepad flies with no setup while nothing is bound to any pad (see read()).
  const autoPad = () => !anyPadBinding(map) && connectedPads().some((d) => d.pad.mapping === 'standard');
  // Each row turns "working" once its control has moved clearly from where it was when the list opened.
  let checks = {};
  const missingPad = (r, pads) => {
    const l = BUTTONS.includes(r) ? map.buttons[r] : [map.axes[r].axis, ...map.axes[r].pos, ...map.axes[r].neg];
    const pad = l.filter((b) => b && (b.t === 'axis' || b.t === 'btn'));
    return pad.length > 0 && pad.every((b) => !padFor(b, pads));
  };
  /** Two identical sticks, at least one of them bound: the browser can't tell left from right, so offer to swap. */
  function twinKey() {
    const twin = connectedPads().find((d) => d.nth === 1); if (!twin) return null;
    return ROWS.some((r) => (BUTTONS.includes(r) ? map.buttons[r] : [map.axes[r].axis, ...map.axes[r].pos, ...map.axes[r].neg]).some((b) => b?.key === twin.key)) ? twin.key : null;
  }
  function rowsHtml(conflicts) {
    const bad = new Set(conflicts.flatMap((c) => c.rows));
    return ROWS.map((r) => {
      const m = AXES.includes(r) ? map.axes[r] : null, flag = bad.has(r);
      let opts = `<button type="button" class="c-act" data-rebind="${r}" aria-label="Rebind ${esc(ROW_NAMES[r])}">Rebind</button>`
        + `<button type="button" class="c-act quiet" data-clear="${r}" aria-label="Clear ${esc(ROW_NAMES[r])}"${rowEmpty(map, r) ? ' disabled' : ''}>Clear</button>`;
      if (m?.axis && m.axis.t !== 'key') opts += `<label class="tog"><input type="checkbox" data-inv="${r}" ${m.axis.inv ? 'checked' : ''} aria-label="Invert ${esc(ROW_NAMES[r])}"> Invert</label>`;
      let note = '';
      if (r === 'f' && m.axis?.t === 'axis') {
        note = `<span class="c-note"><label class="tog">Throttle Range <select data-mode="f"><option value="centered" ${m.axis.mode !== 'throttle' ? 'selected' : ''}>Reverse to Forward, Zero in the Middle</option><option value="throttle" ${m.axis.mode === 'throttle' ? 'selected' : ''}>Zero to Full Forward</option></select></label>`
          // a zero-to-full lever has no reverse: that needs a button
          + (m.axis.mode === 'throttle' && !m.neg.length ? '<button type="button" class="c-act" data-reverse>Bind Reverse to a Button</button>' : '') + '</span>';
      }
      const what = `${esc(ROW_NAMES[r])}${flag ? '<span class="c-sr"> (used twice)</span>' : ''}`;
      return `<div class="brow${flag ? ' conflict' : ''}" data-row="${r}"><span class="dot" aria-hidden="true"></span><span class="what">${what}</span><span class="src" title="${esc(rowText(map, r))}">${esc(rowText(map, r))}</span>`
        + `<span class="bar${m ? '' : ' one'}" aria-hidden="true"><i id="c-b-${r}"></i></span><span class="live" id="c-v-${r}">0</span><span class="opts">${opts}</span>${note}</div>`;
    }).join('');
  }
  const conflictHtml = (conflicts) => (conflicts.length ? `<div class="c-box" id="c-conflicts">${conflicts.map((c) => `<p>${esc(c.text)}.</p>`).join('')}<p>Rebind or clear one of them.</p></div>` : '');
  const noticeHtml = (undo) => (notice ? `<p class="notice" role="status">${esc(notice)}${undo ? ' <button type="button" id="c-undo" class="c-act">Undo</button>' : ''}</p>` : '');
  const twinHtml = () => (twinKey() ? '<p class="fine">Your two sticks are the same model. If left and right are reversed, swap them. <button type="button" class="c-act" id="c-swap">Swap Sticks</button></p>' : '');
  function wireRows(undo) {
    if (undo) body.querySelector('#c-undo')?.addEventListener('click', () => { map = undo; save(); status(); notice = 'Undone.'; render(); });
    body.querySelectorAll('[data-rebind]').forEach((b) => (b.onclick = () => startRebind(b.dataset.rebind)));
    body.querySelectorAll('[data-clear]').forEach((b) => (b.onclick = () => {
      const r = b.dataset.clear, before = structuredClone(map);
      clearRow(map, r); custom(); save(); status();
      notice = `Cleared ${ROW_NAMES[r]}.`; noticeUndo = before; pendingFocus = `[data-rebind="${r}"]`; render();
    }));
    body.querySelector('[data-reverse]')?.addEventListener('click', () => startRebind('f', true));
    body.querySelector('#c-swap')?.addEventListener('click', () => { map = swapTwins(map, twinKey()); save(); notice = 'Swapped your two sticks.'; checks = {}; render(); });
    body.querySelectorAll('[data-inv]').forEach((c) => (c.onchange = () => { map.axes[c.dataset.inv].axis.inv = c.checked; save(); pendingFocus = `[data-inv="${c.dataset.inv}"]`; render(); }));
    body.querySelectorAll('[data-mode]').forEach((c) => (c.onchange = () => { map.axes.f.axis.mode = c.value; save(); pendingFocus = '[data-mode="f"]'; render(); }));
  }

  /** Setup's last step: what was found, live, before the first lesson. */
  function renderCheck() {
    keyCapture = null; setTitle('Check Your Controls');
    const conflicts = findConflicts(map), undo = noticeUndo, f = wiz.found || { lines: [], ask: [] };
    // jobs still on the keyboard though the pilot flies with a stick: ask only for those
    const ask = f.ask.filter((r) => map.axes[r].axis?.t !== 'axis' && ![...map.axes[r].pos, ...map.axes[r].neg].some((b) => b.t === 'btn'));
    noticeUndo = null;
    const mouseOn = map.mouse.enabled && AXES.some((a) => map.axes[a].axis?.t === 'mouse');
    body.innerHTML = `${rail(2)}<p class="lead">Move or press each control. Its row gets a green check when it works.${mouseOn ? ' To steer with the mouse in a lesson, click the cockpit or Top-Down view. Press Esc to free the mouse.' : ''}</p>
      ${f.lines.map((l) => `<p class="fine">${esc(l)}</p>`).join('')}${noticeHtml(undo)}${conflictHtml(conflicts)}
      ${ask.length ? `<div class="c-box c-ask"><p><b>Your file has no stick or pedal for ${esc(andList(ask.map((r) => ROW_NAMES[r])))}.</b> ${ask.length > 1 ? 'They stay' : 'It stays'} on the game's default keys${ask.includes('pitch') || ask.includes('yaw') ? ' or mouse' : ''} until you set ${ask.length > 1 ? 'them' : 'it'} up.</p><button type="button" id="ck-ask" class="c-act">${ask.length > 1 ? 'Set Up These' : 'Set Up This One'}</button></div>` : ''}
      <div class="binds">${rowsHtml(conflicts)}</div>
      ${twinHtml()}<p class="fine" id="ck-count" role="status"></p>
      <div class="row"><button type="button" id="ck-back">Previous Step</button><button type="button" id="ck-go" class="primary">${ui.lessonLabel?.() || 'Done'}</button></div>`;
    notice = '';
    wireRows(undo);
    body.querySelector('#ck-ask')?.addEventListener('click', () => {
      for (const d of connectedPads()) wiz.kinds.add(d.pad.mapping === 'standard' ? 'gamepad' : 'stick');
      const d = structuredClone(map); for (const r of ask) clearRow(d, r);
      begin({ mode: 'some', rows: ask, seq: ask.flatMap(rowSteps), draft: d });
    });
    body.querySelector('#ck-back').onclick = () => go(wiz.from === 'import' ? 'import' : wiz.from === 'hand' ? 'devices' : 'start');
    body.querySelector('#ck-go').onclick = () => { dlg.close(); ui.onReady?.(); };
  }

  function renderSummary() {
    keyCapture = null; setTitle('Controls');
    const conflicts = findConflicts(map), undo = noticeUndo; noticeUndo = null;
    const pc = (v, min, max) => `--fill:${((v - min) / (max - min)) * 100}%`;
    const dz = Math.round(map.deadzone * 100), sens = Math.round((map.mouse.sens || 1) * 100);
    body.innerHTML = `${noticeHtml(undo)}${conflictHtml(conflicts)}
      <div class="c-box c-auto" id="c-auto" ${autoPad() ? '' : 'hidden'}><p><b>Your gamepad already works.</b> Left stick: throttle and strafe. Right stick: pitch and yaw. Bumpers: strafe down and up. Triggers: roll. A: boost. B: spacebrake. Binding any control to a controller turns this off.</p></div>
      <p class="fine">Move a control to check it. Changes are saved in this browser as you make them.</p>
      <div class="binds">${rowsHtml(conflicts)}</div>${twinHtml()}
      <div class="set">
        <span>Stick Deadzone</span><input type="range" id="c-dz" min="0" max="25" value="${dz}" style="${pc(dz, 0, 25)}" aria-label="Stick deadzone"><output id="c-dz-v">${dz}%</output>
        <span>Mouse Steering</span><label class="tog"><input type="checkbox" id="c-mouse" aria-label="Mouse Steering On" ${map.mouse.enabled ? 'checked' : ''}> On</label><span></span>
        <span>Mouse Speed</span><input type="range" id="c-sens" min="25" max="300" value="${sens}" style="${pc(sens, 25, 300)}" aria-label="Mouse speed"><output id="c-sens-v">${sens}%</output>
      </div>
      <p class="fine">To steer with the mouse, click the cockpit or Top-Down view. Press Esc to stop. Middle-click or press <kbd>C</kbd> to center the nose.</p>
      <div class="row">
        <button id="c-wizard" type="button">${map.source === 'defaults' ? 'Set Up Controls' : 'Set Up Again'}</button>
        <button id="c-defaults" type="button" class="quiet">Reset to Star Citizen Defaults</button>
        <button id="c-close" type="button" class="primary">Done</button>
      </div>`;
    notice = '';
    wireRows(undo);
    body.querySelector('#c-wizard').onclick = () => open(true);
    body.querySelector('#c-defaults').onclick = () => {
      const before = structuredClone(map), mouseOn = map.mouse.enabled, kinds = map.kinds;
      map = scDefaults(); map.mouse.enabled = mouseOn; map.kinds = kinds; save(); status();
      notice = 'Controls reset to the Star Citizen defaults.'; noticeUndo = before; pendingFocus = '#c-defaults'; render();
    };
    body.querySelector('#c-close').onclick = () => dlg.close();
    body.querySelector('#c-dz').oninput = (e) => { map.deadzone = +e.target.value / 100; body.querySelector('#c-dz-v').textContent = `${e.target.value}%`; save(); };
    body.querySelector('#c-sens').oninput = (e) => { map.mouse.sens = +e.target.value / 100; body.querySelector('#c-sens-v').textContent = `${e.target.value}%`; save(); };
    body.querySelector('#c-mouse').onchange = (e) => {
      map.mouse.enabled = e.target.checked;
      if (map.mouse.enabled) { map.axes.pitch.axis ??= { t: 'mouse', axis: 'y', inv: false }; map.axes.yaw.axis ??= { t: 'mouse', axis: 'x', inv: false }; }
      save(); status(); pendingFocus = '#c-mouse'; render();
    };
  }
  function tickRows(keys) {
    const v = read(new Set([...keys, ...dlgKeys])), pads = connectedPads();
    let ok = 0;
    for (const r of ROWS) {
      const row = body.querySelector(`[data-row="${r}"]`); if (!row) return;
      const axis = AXES.includes(r), x = axis ? v[r] ?? 0 : v[r] ? 1 : 0, c = (checks[r] ??= { from: x, ok: false });
      if (Math.abs(x - c.from) >= 0.3) c.ok = true;
      if (c.ok) ok++;
      row.classList.toggle('ok', c.ok);
      const away = missingPad(r, pads); row.classList.toggle('away', away);
      const t = away ? 'Not Found' : axis ? `${x > 0 ? '+' : ''}${Math.round(x * 100)}%` : x ? 'On' : 'Off';
      const e = row.querySelector('.live'); if (e.textContent !== t) e.textContent = t;
      const bar = row.querySelector('.bar i'); // from the middle for a job with two directions, from the left for a button
      bar.style.left = `${axis ? 50 + Math.min(0, x) * 50 : 0}%`; bar.style.width = `${Math.abs(x) * (axis ? 50 : 100)}%`;
    }
    const n = body.querySelector('#ck-count');
    if (n) {
      const lost = ROWS.some((r) => missingPad(r, pads));
      const t = `${ok} of ${ROWS.length} working.${lost ? ' If a row says "Not Found", press a button on that device.' : ok && ok < ROWS.length ? ' If a row doesn\'t respond, choose Rebind.' : ''}`;
      if (n.textContent !== t) n.textContent = t;
    }
    const auto = body.querySelector('#c-auto'); if (auto) { const on = autoPad(); if (auto.hidden === on) auto.hidden = !on; }
  }

  // ---------- dialog plumbing ----------
  let keysRef = new Set(), ticking = false;
  function tick() {
    if (!dlg.open) { ticking = false; return; }
    requestAnimationFrame(tick);
    if (wiz && wiz.stage === 'steps') tickStep();
    else if (!wiz || wiz.stage === 'check') tickRows(keysRef);
    else { const np = body.querySelector('#wiz-pads'); if (np) paintPads(np); }
  }
  /** Open the Controls window; `setup` opens the Start step instead (first visit, and Set Up Again). */
  function open(setup = false, keys) {
    if (keys) keysRef = keys;
    checks = {};
    wiz = setup ? { stage: 'start', kinds: guessKinds() } : null;
    render();
    if (!dlg.open) dlg.showModal();
    placeFocus();
    if (!ticking) { ticking = true; requestAnimationFrame(tick); }
  }
  addEventListener('keydown', (e) => { if (!dlg.open) return; if (keyCapture) keyCapture(e); else dlgKeys.add(e.code); }, true);
  addEventListener('keyup', (e) => { dlgKeys.delete(e.code); wiz?.held?.delete(e.code); }, true);
  addEventListener('blur', () => { dlgKeys.clear(); wiz?.held?.clear(); });
  dlg.addEventListener('close', () => {
    wiz = null; keyCapture = null; dlgKeys.clear(); checks = {}; notice = ''; noticeUndo = null;
    // closing the first-run setup keeps the defaults, so it doesn't reopen on every visit
    if (!saved) { save(); status(); }
  });
  /** Short label of the first keyboard key bound to a wizard step (e.g. 'boost', 'rollLeft', 'throttleBack'), or ''. */
  function hint(action) {
    const st = STEPS.find((s) => s.id === action); if (!st) return '';
    const [a, s] = st.target;
    const k = (a === 'button' ? map.buttons[s] : s > 0 ? map.axes[a].pos : map.axes[a].neg).find((b) => b.t === 'key');
    return k ? keyName(k.code) : '';
  }
  addEventListener('gamepadconnected', status); addEventListener('gamepaddisconnected', status);
  status();

  return {
    read, flightKeys, open, status, hint,
    dialogOpen: () => dlg.open,
    firstRun,
    mouse: { move: mouseMove, center: mouseCenter, setLocked: (on) => { mouse.locked = on; if (!on) mouseCenter(); }, get enabled() { return map.mouse.enabled; }, get state() { return mouse; } },
  };
}
