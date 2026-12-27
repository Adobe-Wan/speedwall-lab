// SPDX-FileCopyrightText: 2026 AdobeWan
// SPDX-License-Identifier: MIT
//
// Smoke tests for the live alpha in a real browser. Every test fails on a page error, a console error, a
// Content-Security-Policy violation, or any request that leaves the site's own origin.
import { test as base, expect } from "@playwright/test";

const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    const problems = [];
    const origin = new URL(baseURL).origin;
    await page.addInitScript(() => {
      window.__csp = [];
      document.addEventListener("securitypolicyviolation", e => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
    });
    page.on("pageerror", e => problems.push(`pageerror: ${e.message}`));
    page.on("console", m => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
    page.on("request", r => { const u = r.url(); if (!u.startsWith(origin) && !u.startsWith("data:") && !u.startsWith("blob:")) problems.push(`off-site request: ${u}`); });
    await use(page);
    const csp = await page.evaluate(() => window.__csp || []).catch(() => []);
    expect([...problems, ...csp.map(c => `csp: ${c}`)]).toEqual([]);
  },
});

// A first desktop visit opens the Start step; most tests look at the page behind it, so they close it first.
async function open(page, path = "index.html", { start = false } = {}) {
  await page.goto(path);
  await page.waitForFunction(() => window.speedwallDebug && window.speedwallDebug.dodgeTable().ready, null, { timeout: 90_000 });
  if (!start && await page.locator("#ctl-dlg").isVisible()) await page.click("#c-x");
}
// Simulated controllers: axes and buttons are set from the test through window.__pads. Not a real stick.
async function pads(page, ...ids) {
  await page.addInitScript(list => {
    window.__pads = list.map((id, index) => ({ index, id, connected: true, mapping: "", axes: Array(8).fill(0), buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) }));
    navigator.getGamepads = () => window.__pads;
  }, ids);
}
const axis = (page, pad, i, v) => page.evaluate(([p, a, x]) => { window.__pads[p].axes[a] = x; }, [pad, i, v]);
const RIGHT = "VKB Gladiator EVO R (Vendor: 231d Product: 0200)", LEFT = "VKB Gladiator EVO L (Vendor: 231d Product: 0201)";
async function lesson(page, key, seconds) {
  await page.click(`[data-preset="${key}"]`);
  await page.waitForFunction(T => { const r = window.speedwallDebug.get().run; return r && r.t >= T; }, seconds, { timeout: 90_000 });
}

test("loads with the views, the Vitals and no price on Dodge Potential at rest", async ({ page }) => {
  await open(page);
  await expect(page).toHaveTitle("Speedwall Lab");
  // Two Views by default on desktops: the Speed Egg beside the Top-Down slice; One View (tabs) is one click away
  await expect(page.locator("#v-egg")).toBeVisible();
  await expect(page.locator("#v-slice")).toBeVisible();
  await expect(page.locator("#v-pilot")).toBeHidden();
  await expect(page.locator('[data-layout="two"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#c-inset")).toBeHidden();
  await page.click('[data-layout="one"]');
  await expect(page.locator("#tab-third")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#v-pilot")).toBeVisible();
  await expect(page.locator("#v-egg")).toBeHidden();
  await expect(page.locator("#cap-pilot")).toContainText("ship");
  await page.click("#tab-egg");
  await expect(page.locator("#v-egg")).toBeVisible();
  await page.click('[data-layout="two"]');
  await expect(page.locator("#v-egg")).toBeVisible();
  await expect(page.locator("#v-slice")).toBeVisible();
  await expect(page.locator("#r-dodge")).not.toHaveText("–");
  await expect(page.locator("#r-dodge-price")).toHaveText(/^best push: (left|right|up|down)$/);
  await expect(page.locator("#ro-range")).toBeHidden();
  // readouts by stage: Dodge Potential and the detail row wait for group 2 unless the visitor asks for everything
  await expect(page.locator("#vt-dodge")).toBeHidden();
  await expect(page.locator(".readouts")).toBeHidden();
  await page.click("#ro-all");
  await expect(page.locator("#vt-dodge")).toBeVisible();
  await expect(page.locator(".readouts")).toBeVisible();
});

test("every lesson starts and runs", async ({ page }) => {
  await open(page);
  const keys = await page.locator("[data-preset]").evaluateAll(bs => bs.map(b => b.dataset.preset));
  expect(keys.length).toBeGreaterThan(5);
  for (const k of keys) {
    await page.click(`[data-preset="${k}"]`);
    await page.waitForFunction(() => window.speedwallDebug.get().script?.t > 0.3);
    await expect(page.locator("#runbar")).toBeVisible();
  }
});

test("First Flight strip starts lesson one; the lesson ends with a takeaway, your keys and Next", async ({ page }) => {
  await open(page);
  await expect(page.locator("#first")).toBeVisible();
  await expect(page.locator("#lesson-note .term[data-term='scm']")).toHaveAttribute("data-def", /^SCM: /);
  await page.click("#first-go");
  await expect(page.locator("#first")).toBeHidden();
  await page.waitForFunction(() => { const r = window.speedwallDebug.get().run; return r && r.shown; }, null, { timeout: 90_000 });
  await expect(page.locator("#run-result")).toContainText("In Game 226 m/s");
  await expect(page.locator("#run-result")).not.toContainText("r1_scm_right");
  await expect(page.locator("#run-end .take")).toContainText("225 m/s is the limit");
  await expect(page.locator("#run-stop")).toHaveText("Close");
  await expect(page.locator("#run-end .try kbd")).toHaveText("D");
  await page.click("#run-next");
  await expect(page.locator("#run-name")).toHaveText(/^Strafe From a Stop With Boost/);
  await expect(page.locator('[data-preset="scm-strafe"]')).toHaveClass(/done/);
  await page.reload();
  await open(page);
  await expect(page.locator("#first")).toBeHidden();   // remembered: the strip is for the first visit
});

test("Flee: Hold the Wall marks the chaser in the Cockpit and prices the dodge", async ({ page }) => {
  await open(page);
  await page.click('[data-layout="one"]');
  await page.click("#tab-pilot");
  await lesson(page, "flee-wall", 4);
  await expect(page.locator("#ro-range")).toBeVisible();
  await expect(page.locator("#h-chs-lbl")).toHaveText(/^chaser \d+ m behind$/);
  await expect(page.locator("#r-dodge-price")).toHaveText(/^costs \d+ m of range$/);
  // the marker stays inside the view, above the caption
  const view = await page.locator("#v-pilot").boundingBox(), cap = await page.locator("#cap-pilot").boundingBox();
  const mark = await page.locator("#h-chs-edge").boundingBox();
  expect(mark.y).toBeGreaterThan(view.y);
  expect(mark.y + mark.height).toBeLessThanOrEqual(cap.y);
});

test("desktop right-hand switch swaps Top-Down for the Cockpit and is remembered", async ({ page }) => {
  await open(page);
  await expect(page.locator("#v-slice")).toBeVisible();
  await page.click('#v-slice [data-right="pilot"]');
  await expect(page.locator("#v-pilot")).toBeVisible();
  await expect(page.locator("#v-slice")).toBeHidden();
  await expect(page.locator("#c-inset")).toBeVisible();
  await page.reload();
  await open(page);
  await expect(page.locator("#v-pilot")).toBeVisible();
  await page.click('#v-pilot [data-right="slice"]');
  await expect(page.locator("#v-slice")).toBeVisible();
  await expect(page.locator("#c-inset")).toBeHidden();
});

test("the TVI readout never overlaps the HUD bars, numbers or G column", async ({ page }) => {
  await open(page);
  await page.click('[data-layout="one"]');
  await page.click("#tab-pilot");
  await lesson(page, "ck-shoot", 8);   // parks the TVI ~10° off the nose, right on the bars
  const boxes = await page.evaluate(() => {
    const all = [...document.querySelectorAll("#ahud text")].filter(t => t.getAttribute("display") !== "none" && t.textContent.trim());
    const tvi = all.find(t => /^TVI \d+°$/.test(t.textContent));
    const r = e => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom, e.textContent]; };
    const rects = [...document.querySelectorAll("#ahud rect")].filter(e => e.getBoundingClientRect().width > 0);
    return { tvi: tvi && r(tvi), others: [...all.filter(t => t !== tvi), ...rects].map(r) };
  });
  expect(boxes.tvi, "TVI readout shown").toBeTruthy();
  const [a, b, c, d] = boxes.tvi;
  const hits = boxes.others.filter(([x0, y0, x1, y1]) => x0 < c && x1 > a && y0 < d && y1 > b).map(o => o[4] || "bar");
  expect(hits).toEqual([]);
});

// Desktop layout: the views sit in a sticky cockpit beside the lesson rail, so a lesson picked anywhere in the list
// starts with the views, the Vitals and the running lesson in the window (the owner's report, 2026-11-01).
for (const vp of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
  test(`at ${vp.width}x${vp.height} a lesson low in the list starts with the views in sight`, async ({ page }) => {
    await page.setViewportSize(vp);
    await open(page);
    const last = page.locator("[data-preset]").last();
    await last.scrollIntoViewIfNeeded();
    await last.click();
    await page.waitForFunction(() => window.speedwallDebug.get().script?.t > 0.3);
    const inWindow = async sel => { const b = await page.locator(sel).boundingBox(); return b && b.y >= 0 && b.y + b.height <= vp.height + 1; };
    expect(await inWindow(".views"), "views in the window").toBe(true);
    expect(await inWindow("#vitals"), "Vitals in the window").toBe(true);
    expect(await inWindow("#runbar"), "running lesson in the window").toBe(true);
    expect(await inWindow('[data-preset][aria-pressed="true"]'), "the picked card stays where it was clicked").toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width);
  });
}

test("taking the keys early keeps the lesson's note and offers a replay; Continue picks up where you left off", async ({ page }) => {
  await open(page);
  await page.click("#first-go");
  await page.waitForFunction(() => window.speedwallDebug.get().script?.t > 0.5);
  await page.keyboard.down("KeyW");
  await expect(page.locator("#run-msg")).toHaveText(/You took over/);
  await expect(page.locator("#run-again")).toBeVisible();
  await expect(page.locator('[data-preset="scm-strafe"]')).not.toHaveClass(/done/);
  await page.keyboard.up("KeyW");
  await page.click("#run-again");
  await page.waitForFunction(() => { const r = window.speedwallDebug.get().run; return r && r.shown; }, null, { timeout: 90_000 });
  await page.click("#run-stop");
  await expect(page.locator("#note-next")).toHaveText(/^Continue: Strafe From a Stop With Boost/);
  await expect(page.locator("#lessons-count")).toHaveText(/^1 of \d+ done$/);
  await page.click("#note-next");
  await expect(page.locator("#run-name")).toHaveText(/^Strafe From a Stop With Boost/);
});

test("Controls: Done is in reach, the mouse flies the nose on a first desktop visit", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await open(page);
  await page.click("#ctl-open");
  const done = await page.locator("#c-close").boundingBox();
  expect(done.y + done.height).toBeLessThanOrEqual(768);
  await expect(page.locator("#c-mouse")).toBeChecked();
  await expect(page.locator("#c-wizard")).toHaveText("Set Up Controls");
  await expect(page.locator("#ctl-dlg .primary")).toHaveCount(1);
  await page.click("#c-x");
  await expect(page.locator("#ctl-dlg")).toBeHidden();
});

test("first visit: Start offers the bindings file and setup by hand, equal in size; it is not shown again", async ({ page }) => {
  await open(page, "index.html", { start: true });
  await expect(page.locator("#ctl-h")).toHaveText("Fly the Lessons With Your Own Controls");
  await expect(page.locator(".rail [aria-current]")).toHaveText("Start");
  const [a, b] = [await page.locator("#st-import").boundingBox(), await page.locator("#st-hand").boundingBox()];
  expect([a.width, a.height, a.y]).toEqual([b.width, b.height, b.y]);
  await page.click("#st-later");
  await expect(page.locator("#first")).toBeVisible();
  await page.reload();
  await open(page, "index.html", { start: true });
  await expect(page.locator("#ctl-dlg")).toBeHidden();
});

test("first visit: a Star Citizen bindings file fills the controls, the check shows them live, then lesson one runs", async ({ page }) => {
  await pads(page, RIGHT, LEFT);
  await open(page, "index.html", { start: true });
  await page.click("#st-import");
  await expect(page.locator("#wiz-path")).toContainText("actionmaps.xml");
  await page.setInputFiles("#wiz-file", { name: "notes.xml", mimeType: "text/xml", buffer: Buffer.from("<ActionMaps/>") });
  await expect(page.locator("#wiz-import-msg")).toContainText("no flight bindings");
  const guid = pid => `{${pid}231D-0000-0000-0000-504944564944}`;
  await page.setInputFiles("#wiz-file", { name: "actionmaps.xml", mimeType: "text/xml", buffer: Buffer.from(`<ActionMaps><ActionProfiles profileName="default">
    <options type="joystick" instance="1" Product="VKB R ${guid("0200")}"/><options type="joystick" instance="2" Product="VKB L ${guid("0201")}"/>
    <actionmap name="spaceship_movement"><action name="v_strafe_lateral"><rebind input="js2_x"/></action><action name="v_strafe_vertical"><rebind input="js2_y"/></action></actionmap>
    </ActionProfiles></ActionMaps>`) });
  await expect(page.locator("#ctl-h")).toHaveText("Check Your Controls");
  // the file lists only changes: pitch, yaw and roll are the game's own joystick defaults; the throttle has none, so it is asked for
  await expect(page.locator('[data-row="pitch"] .src')).toHaveText("VKB Gladiator EVO R · axis 2");
  await expect(page.locator('[data-row="l"] .src')).toContainText("VKB Gladiator EVO L · axis 1");
  await expect(page.locator(".c-ask")).toContainText("no stick or pedal for Throttle");
  await axis(page, 1, 0, 0.8);
  await expect(page.locator('[data-row="l"]')).toHaveClass(/ok/);
  await expect(page.locator('[data-row="u"]')).not.toHaveClass(/ok/);
  await axis(page, 1, 0, 0);
  await page.click("#ck-ask");
  await expect(page.locator(".ask")).toHaveText("Throttle forward");
  await page.waitForTimeout(400);
  await axis(page, 1, 2, -1);
  await expect(page.locator("#ctl-h")).toHaveText("Check Your Controls");
  await expect(page.locator('[data-row="f"] .src')).toHaveText("VKB Gladiator EVO L · axis 3 (inverted)");
  await expect(page.locator(".c-ask")).toHaveCount(0);
  // the lever stays where it was pushed: a parked control must not end the lesson
  await page.click("#ck-go");
  await expect(page.locator("#run-name")).toHaveText(/^Strafe From a Stop in SCM/);
  await page.waitForFunction(() => window.speedwallDebug.get().script?.t > 1);
  await axis(page, 1, 2, 0.2);
  await expect(page.locator("#run-msg")).toHaveText(/You took over/);
});

test("setup by hand: a clear move binds, a close call asks which one, Previous Step undoes it", async ({ page }) => {
  await pads(page, RIGHT);
  await open(page, "index.html", { start: true });
  await page.click("#st-hand");
  await page.click("#wiz-next");
  await expect(page.locator(".ask")).toHaveText("Pitch (nose up)");
  await expect(page.locator("#wiz-skip")).toHaveCount(0);   // Use the Mouse already is pitch's skip
  await expect(page.locator("#wiz-mouse")).toBeVisible();
  await page.waitForTimeout(300);
  await axis(page, 0, 0, 0.3);   // the stick bleeds sideways a little: not a close call
  await axis(page, 0, 1, 1);
  await expect(page.locator(".ask")).toHaveText("Yaw (nose right)");
  await expect(page.locator(".c-conf")).toContainText("Pitch → VKB Gladiator EVO R · axis 2");
  await expect(page.locator("#wiz-wait")).toBeVisible();   // still held: it must not bind yaw when it is let go
  await axis(page, 0, 0, 0); await axis(page, 0, 1, 0);
  await expect(page.locator("#wiz-wait")).toBeHidden();
  await page.waitForTimeout(500);
  await axis(page, 0, 5, 0.9); await axis(page, 0, 0, 0.8);
  await expect(page.locator(".ask")).toHaveText("Which One Is Yaw (nose right)?");
  await axis(page, 0, 0, 0);   // each choice's bar follows its own control, so letting go of one empties one bar
  await expect.poll(() => page.locator("[data-pick-live]").evaluateAll((l) => l.map((e) => parseFloat(e.style.width) > 50))).toEqual([true, false]);
  await page.click('[data-pick="0"]');
  await expect(page.locator(".ask")).toHaveText("Roll right");
  await axis(page, 0, 5, 0); await axis(page, 0, 0, 0);
  await page.click("#wiz-back");
  await expect(page.locator(".ask")).toHaveText("Yaw (nose right)");
});

test("definitions open from the keyboard and stay inside the window; First Flight can be brought back", async ({ page }) => {
  await open(page);
  await page.locator('#vitals .term', { hasText: "Flight Mode" }).focus();
  await expect(page.locator("#tip")).toContainText("Which limit applies now");
  const t = await page.locator("#tip").boundingBox(), vp = page.viewportSize();
  expect(t.x >= 0 && t.x + t.width <= vp.width && t.y >= 0 && t.y + t.height <= vp.height).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator("#tip")).toBeHidden();
  await page.click("#first-hide");
  await expect(page.locator("#first")).toBeHidden();
  await page.click("#first-show");
  await expect(page.locator("#first")).toBeVisible();
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test("tabs name the views and the desktop switch is hidden", async ({ page }) => {
    await open(page, "index.html", { start: true });
    await expect(page.locator("#ctl-dlg")).toBeHidden();   // phones only watch: no setup
    await expect(page.locator(".tabs")).toBeVisible();
    await expect(page.locator(".vswitch").first()).toBeHidden();
    await page.click("#tab-slice");
    await expect(page.locator("#v-slice")).toBeVisible();
  });
});
