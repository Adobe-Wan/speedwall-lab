// SPDX-FileCopyrightText: 2026 AdobeWan
// SPDX-License-Identifier: MIT
//
// "Move it to bind it": which axis did the pilot mean? Sticks bleed into each other (a push forward also moves
// sideways a little), so the first axis past a threshold is often the wrong one. Adapted from Stay On Target
// (https://github.com/Adobe-Wan/stay-on-target, MIT), with its values: the first axis to travel half its range opens
// a short window, the one that traveled farthest by its end wins, and when two are too close to call the pilot picks.

export const WATCH = {
  ARM: 0.5, // travel from rest that counts as a deliberate move
  FRAMES: 3, // readings in a row past ARM, so one noisy sample can't bind
  GRACE_MS: 250, // how long the others get to overtake the first one
  RATIO: 1.25, // the winner must have traveled this much farther than the runner-up
};

/**
 * @returns {{ feed: (now: number, axes: { id: string, value: number, rest: number }[]) => null | { pick: object } | { doubt: object[] }, travel: () => number }}
 * An answer entry is { id, delta, rest }: `delta` is the signed travel at its farthest point.
 */
export function createAxisWatch() {
  const seen = new Map();
  let openedAt = null, top = 0;
  return {
    feed(now, axes) {
      top = 0;
      for (const a of axes) {
        const s = seen.get(a.id) || { id: a.id, rest: a.rest, delta: 0, run: 0, armed: false };
        seen.set(a.id, s);
        const d = a.value - a.rest, far = Math.abs(d);
        top = Math.max(top, far);
        if (far > Math.abs(s.delta)) s.delta = d;
        s.run = far >= WATCH.ARM ? s.run + 1 : 0;
        if (s.run >= WATCH.FRAMES) { s.armed = true; openedAt ??= now; }
      }
      if (openedAt == null || now - openedAt < WATCH.GRACE_MS) return null;
      const order = [...seen.values()].sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));
      const [best, next] = order;
      if (next && next.armed && Math.abs(best.delta) < Math.abs(next.delta) * WATCH.RATIO) return { doubt: [best, next] };
      return { pick: best };
    },
    /** The farthest any axis is from its rest right now, for the progress bar. */
    travel: () => top,
  };
}
