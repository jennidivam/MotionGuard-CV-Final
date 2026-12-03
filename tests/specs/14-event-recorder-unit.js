'use strict';
// Unit tests for public/js/event-recorder.js (pure logic: no DOM, no timers) with a fake clock. Runs in Node, no browser.
// Rules under test come from knowledge/orchestrator/build-brief.md ("Event recorder").
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { ROOT } = require('../lib/server');
const { pass, fail } = require('../lib/util');

module.exports = {
  id: '14', title: 'event-recorder.js unit tests (start/end/cooldown/union/retry)', criterion: 'T-301',
  async run() {
    const R = await import(pathToFileURL(path.join(process.env.MG_ROOT || path.join(ROOT, 'public'), 'js', 'event-recorder.js')).href);
    const checks = [];
    const ok = (name, cond, info) => checks.push({ name, ok: !!cond, info });
    const B = (x, y, w, h) => ({ x, y, w, h });
    const box = (t, ratio = 0.05, boxes = [B(10, 10, 20, 20)], extra = {}) => ({ t, boxes, ratio, ...extra });
    const none = (t) => ({ t, boxes: [], ratio: 0 });

    // start after triggerFrames consecutive frames with boxes
    let r = R.createEventRecorder({ triggerFrames: 3, cooldownSec: 10 });
    ok('no start on frame 1 and 2', r.update(box(0)) === null && r.update(box(100)) === null);
    const st = r.update(box(200));
    ok('start on frame 3, startedAt = that frame, startBoxes copied', st && st.type === 'start' && st.startedAt === 200 && st.startBoxes[0].w === 20 && r.active === true, JSON.stringify(st));

    // a frame without boxes resets the streak
    r = R.createEventRecorder({ triggerFrames: 3, cooldownSec: 0 });
    r.update(box(0)); r.update(box(100)); r.update(none(200));
    ok('streak reset by an empty frame (needs 3 more)', r.update(box(300)) === null && r.update(box(400)) === null && r.update(box(500))?.type === 'start');

    // warmup frames never count, even with boxes
    r = R.createEventRecorder({ triggerFrames: 1, cooldownSec: 0 });
    ok('warmup frame with boxes does not start an event', r.update(box(0, 0.5, [B(0, 0, 5, 5)], { warmup: true })) === null && r.active === false);

    // end: 1500 ms without boxes; endedAt = time of last box; peak / union / max count
    r = R.createEventRecorder({ triggerFrames: 1, cooldownSec: 0 });
    r.update(box(1000, 0.02, [B(10, 10, 10, 10)], { frameSize: { w: 320, h: 180 } }));
    r.update(box(1200, 0.09, [B(50, 40, 10, 10), B(100, 5, 10, 10)]));
    r.update(box(1400, 0.03, [B(5, 90, 10, 10)]));
    ok('no end 1499 ms after last box', r.update(none(2899)) === null && r.active === true);
    const end = r.update(none(2900));
    const e = end && end.event;
    ok('ends at exactly 1500 ms without boxes', end && end.type === 'end' && r.active === false);
    ok('endedAt = last frame with a box; startedAt = first', e && e.endedAt === 1400 && e.startedAt === 1000, JSON.stringify(e));
    ok('peakRatio = max, boxCount = max boxes in one frame', e && e.peakRatio === 0.09 && e.boxCount === 2);
    ok('boxes = single union of every box seen', e && e.boxes.length === 1 && JSON.stringify(e.boxes[0]) === JSON.stringify(B(5, 5, 105, 95)), e && JSON.stringify(e.boxes));
    ok('frameSize carried from the start frame', e && e.frameSize && e.frameSize.w === 320);

    // tick() ends an event while no results arrive; flush() ends now; both idempotent
    r = R.createEventRecorder({ triggerFrames: 1, cooldownSec: 0 });
    r.update(box(0));
    ok('tick before gap -> null, after gap -> end', r.tick(1499) === null && r.tick(1500)?.type === 'end' && r.tick(9999) === null);
    r.update(box(5000));
    ok('flush ends the running event once; second flush null', r.flush()?.type === 'end' && r.flush() === null && r.active === false);

    // cooldown: no new START within cooldownSec after the previous START; allowed after
    r = R.createEventRecorder({ triggerFrames: 1, cooldownSec: 10 });
    r.update(box(0)); r.update(none(2000));                               // event 1: 0..0, ended at 2000 (gap)
    ok('inside cooldown (t=3000 < 10000) no new start', r.update(box(3000)) === null && r.active === false);
    ok('streak keeps counting during cooldown: first boxed frame after it starts', r.update(box(10000))?.type === 'start');
    r = R.createEventRecorder({ triggerFrames: 1, cooldownSec: 0 });
    r.update(box(0)); r.update(none(1500));
    ok('cooldown 0 -> immediate restart allowed', r.update(box(1600))?.type === 'start');

    // gap longer than 1500 ms but the next frame has boxes: end first, and that frame begins a new streak
    r = R.createEventRecorder({ triggerFrames: 2, cooldownSec: 0 });
    r.update(box(0)); r.update(box(100));
    const a = r.update(box(5000));
    ok('late box frame ends the old event (and does not extend it)', a?.type === 'end' && a.event.endedAt === 100, JSON.stringify(a));
    ok('...and counts as streak frame 1 of the next event', r.update(box(5100))?.type === 'start');

    // setConfig
    r = R.createEventRecorder({ triggerFrames: 5 }); r.setConfig({ triggerFrames: 0 }); 
    ok('setConfig clamps triggerFrames to >= 1', r.update(box(0))?.type === 'start');
    r = R.createEventRecorder(); r.update(box(0)); r.update(box(10));
    ok('defaults: triggerFrames 3 (2 frames are not enough)', r.active === false);
    r.reset();
    ok('reset clears running event and cooldown', R.createEventRecorder({ triggerFrames: 1, cooldownSec: 100 }) && (() => { const q = R.createEventRecorder({ triggerFrames: 1, cooldownSec: 100 }); q.update(box(0)); q.update(none(2000)); q.reset(); return q.update(box(2100))?.type === 'start'; })());

    // input robustness
    r = R.createEventRecorder({ triggerFrames: 1 });
    let threw = null; try { r.update({ t: 0 }); r.update({ t: 1, boxes: null }); r.update({ t: 2, boxes: [] }); } catch (x) { threw = x.message; }
    ok('missing/null boxes are treated as "no boxes", no throw', threw === null, threw);

    // unionBoxes
    ok('unionBoxes([]) is null, one box is itself', R.unionBoxes([]) === null && R.unionBoxes(null) === null && JSON.stringify(R.unionBoxes([B(1, 2, 3, 4)])) === JSON.stringify(B(1, 2, 3, 4)));

    // saveEventWithRetry
    const mkApi = (script) => { const calls = []; return { calls, saveEvent: async () => { calls.push('save'); const s = script.shift(); if (s) throw Object.assign(new Error(s), { code: s }); return 7; }, pruneOldest: async (c, n) => { calls.push('prune' + n); return n; } }; };
    let api = mkApi([]);
    let out = await R.saveEventWithRetry(api, {}, {}, null);
    ok('success: one save, no prune', out.id === 7 && out.pruned === 0 && api.calls.join() === 'save');
    api = mkApi(['QuotaExceededError']); out = await R.saveEventWithRetry(api, {}, {}, null);
    ok('quota: prune 10 oldest once then retry once', out.id === 7 && out.pruned === 10 && api.calls.join() === 'save,prune10,save', api.calls.join());
    api = mkApi(['QuotaExceededError', 'QuotaExceededError']);
    const e2 = await R.saveEventWithRetry(api, {}, {}, null).then(() => null, (x) => x.code);
    ok('quota twice: error is thrown after exactly one prune', e2 === 'QuotaExceededError' && api.calls.join() === 'save,prune10,save', api.calls.join());
    api = mkApi(['DataCloneError']);
    const e3 = await R.saveEventWithRetry(api, {}, {}, null).then(() => null, (x) => x.code);
    ok('other errors are thrown at once, no prune', e3 === 'DataCloneError' && api.calls.join() === 'save');

    const failed = checks.filter((c) => !c.ok);
    if (failed.length) return fail(failed.map((c) => `${c.name} => ${c.info ?? ''}`).join(' ;; '), { checks: checks.length });
    return pass({ checks: checks.length, list: checks.map((c) => c.name) });
  },
};
if (require.main === module) require('../lib/standalone')(module.exports);
