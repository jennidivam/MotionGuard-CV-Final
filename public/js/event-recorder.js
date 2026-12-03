// MotionGuard event recorder: pure logic, no DOM, no timers, no storage. Owner: Uma.
//
// Feed it one detector result per frame with update(). It tells you when an event STARTS (take the
// snapshot now) and when it ENDS (save the record). All times are plain millisecond numbers that the
// caller supplies (Date.now() in the app), so tests can use fake clocks.
//
// Rules (build-brief "UI behaviour"):
//  - an event starts after `triggerFrames` consecutive non-warmup frames that each have >= 1 box;
//  - it ends once `endGapMs` (1500) passed without a box (endedAt = time of the last frame with a box);
//  - a new event cannot START within `cooldownSec` after the previous event STARTED;
//  - the record keeps peakRatio, the union box of every box seen, and the largest box count in one frame.

export const END_GAP_MS = 1500;

/** @typedef {{x:number,y:number,w:number,h:number}} Box */

/**
 * Smallest box that contains every given box.
 * @param {Box[]} boxes
 * @returns {Box|null} null for an empty list
 */
export function unionBoxes(boxes) {
  if (!boxes || boxes.length === 0) return null;
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const b of boxes) {
    x1 = Math.min(x1, b.x);
    y1 = Math.min(y1, b.y);
    x2 = Math.max(x2, b.x + b.w);
    y2 = Math.max(y2, b.y + b.h);
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/**
 * @param {{triggerFrames?:number, cooldownSec?:number, endGapMs?:number}} [options]
 */
export function createEventRecorder(options = {}) {
  const cfg = {
    triggerFrames: options.triggerFrames ?? 3,
    cooldownSec: options.cooldownSec ?? 10,
    endGapMs: options.endGapMs ?? END_GAP_MS,
  };
  let streak = 0;            // consecutive frames with boxes (not yet an event)
  let lastStartAt = -Infinity;
  let active = null;         // the running event, or null

  function endActive() {
    const a = active;
    active = null;
    streak = 0;
    return {
      type: 'end',
      event: {
        startedAt: a.startedAt,
        endedAt: a.lastBoxAt,
        peakRatio: a.peakRatio,
        boxCount: a.boxCount,
        boxes: a.union ? [a.union] : [],
        startBoxes: a.startBoxes,
        frameSize: a.frameSize,
      },
    };
  }

  return {
    /** Change settings while running (takes effect on the next frame). */
    setConfig(next = {}) {
      if (Number.isFinite(next.triggerFrames)) cfg.triggerFrames = Math.max(1, Math.round(next.triggerFrames));
      if (Number.isFinite(next.cooldownSec)) cfg.cooldownSec = Math.max(0, next.cooldownSec);
    },

    /** True while an event is running. */
    get active() { return active !== null; },

    /**
     * One detector result.
     * @param {{t:number, boxes:Box[], ratio?:number, warmup?:boolean, frameSize?:{w:number,h:number}}} frame
     * @returns {null | {type:'start', startedAt:number, startBoxes:Box[]} | {type:'end', event:object}}
     */
    update({ t, boxes, ratio = 0, warmup = false, frameSize = null }) {
      const hasBox = !warmup && Array.isArray(boxes) && boxes.length > 0;

      if (active) {
        if (t - active.lastBoxAt >= cfg.endGapMs) {
          const end = endActive();            // gap was long enough, even if this frame has boxes
          streak = hasBox ? 1 : 0;            // this frame can begin the next streak
          return end;
        }
        if (hasBox) {
          active.lastBoxAt = t;
          active.peakRatio = Math.max(active.peakRatio, ratio);
          active.boxCount = Math.max(active.boxCount, boxes.length);
          active.union = unionBoxes(active.union ? [active.union, ...boxes] : boxes);
        }
        return null;
      }

      if (!hasBox) {
        streak = 0;
        return null;
      }
      streak += 1;
      if (streak >= cfg.triggerFrames && t - lastStartAt >= cfg.cooldownSec * 1000) {
        lastStartAt = t;
        streak = 0;
        active = {
          startedAt: t,
          lastBoxAt: t,
          peakRatio: ratio,
          boxCount: boxes.length,
          union: unionBoxes(boxes),
          startBoxes: boxes.map((b) => ({ ...b })),
          frameSize,
        };
        return { type: 'start', startedAt: t, startBoxes: active.startBoxes };
      }
      return null;
    },

    /**
     * Call on a timer while no results arrive, so a running event still ends.
     * @param {number} t
     */
    tick(t) {
      if (active && t - active.lastBoxAt >= cfg.endGapMs) return endActive();
      return null;
    },

    /** End the running event now (camera stopped). Returns the end action or null. */
    flush() {
      return active ? endActive() : null;
    },

    /** Forget everything, including the cooldown (new session). */
    reset() {
      active = null;
      streak = 0;
      lastStartAt = -Infinity;
    },
  };
}

/**
 * Save an event; on QuotaExceededError delete the 10 oldest events once and retry once.
 * Any other error, or a second failure, is thrown to the caller.
 * @param {{saveEvent:Function, pruneOldest:Function}} api db.js (or a fake with the same two functions)
 * @param {*} conn database connection
 * @param {object} meta event record
 * @param {{blob:Blob,width:number,height:number}|null} snapshot
 * @param {number} [pruneCount=10]
 * @returns {Promise<{id:number, pruned:number}>} pruned = number of old events deleted to make room
 */
export async function saveEventWithRetry(api, conn, meta, snapshot, pruneCount = 10) {
  try {
    return { id: await api.saveEvent(conn, meta, snapshot), pruned: 0 };
  } catch (err) {
    if (!err || err.code !== 'QuotaExceededError') throw err;
    const pruned = await api.pruneOldest(conn, pruneCount);
    return { id: await api.saveEvent(conn, meta, snapshot), pruned };
  }
}
