'use strict';
// Pipeline unit tests on synthetic frames (cv-pipeline.js, Contract A) + criterion 11 (pipeline-level Mat cleanup).
const { launch, newSession, mountFixtures } = require('../lib/browser');
const { pass, fail } = require('../lib/util');

module.exports = {
  id: '11b', title: 'cv-pipeline unit: synthetic frames + Mat cleanup', criterion: 11,
  async run({ origin }) {
    const browser = await launch();
    const checks = [];
    const ok = (name, cond, info) => { checks.push({ name, ok: !!cond, info }); };
    try {
      const { context, page, rec } = await newSession(browser, origin);
      await mountFixtures(context, origin);
      await page.goto(origin + '/__fx/pipeline.html');
      await page.waitForFunction(() => window.QA, null, { timeout: 10000 });
      await page.evaluate(() => QA.ready);

      const S = { method: 'diff', threshold: 25, minAreaRatio: 0.005, blurSize: 11, alpha: 0.05, dilateIterations: 2, roi: null };
      const ev = (fn, ...a) => page.evaluate(fn, ...a);

      // 1 static scene: warm-up on frame 1 then zero boxes
      const stat = await ev((S) => { QA.free(); return QA.run(Array.from({ length: 12 }, () => QA.still()), S); }, S);
      ok('first frame is warm-up', stat[0].warmup === true && stat[0].n === 0);
      ok('static scene -> 0 boxes on every later frame', stat.slice(1).every((r) => r.n === 0 && !r.warmup), stat.map((r) => r.n).join(','));

      // 2 moving square: one box at the expected place
      const mv = await ev((S) => {
        QA.free();
        const f = [QA.still(), QA.still(), QA.still()];
        for (let i = 0; i < 6; i++) f.push(QA.withSquare(20 + i * 12, 40, 24));
        return QA.run(f, S);
      }, S);
      const last = mv[mv.length - 1];
      const expect = { x: 20 + 5 * 12, y: 40, w: 24, h: 24 };
      const b = last.boxes[0];
      ok('moving square -> exactly 1 box', last.n === 1, JSON.stringify(last.boxes));
      ok('box overlaps the square (IoU > 0.4)', b && iou(b, expect) > 0.4, JSON.stringify({ b, expect, iou: b && iou(b, expect) }));
      ok('ratio > 0 while moving', last.ratio > 0, last.ratio);

      // 3 noise below threshold: 0 boxes (+-6 gray levels, threshold 25)
      const nz = await ev((S) => { QA.free(); return QA.run(Array.from({ length: 30 }, (_, i) => QA.noisy(i + 1, 6)), S); }, S);
      ok('sub-threshold noise -> 0 boxes in all 30 frames', nz.every((r) => r.n === 0), nz.map((r) => r.n).join(''));

      // 4 sensitivity: a low-contrast patch (+45 gray levels) shows at threshold 25, not at 90
      const patch = (S, thr) => ({ ...S, threshold: thr });
      const run4 = (S, thr) => page.evaluate(([S, thr]) => {
        QA.free();
        const p = (x) => QA.frame((px, py) => (px >= x && px < x + 30 && py >= 40 && py < 70) ? 145 + 0 : 100 + ((px * 3 + py * 5) % 40) * 0);
        const base = () => QA.frame(() => 100);
        const f = [base(), base(), base(), p(30), p(60), p(90)];
        return QA.run(f, { ...S, threshold: thr });
      }, [S, thr]);
      const hi = await run4(S, 25), lo = await run4(S, 90);
      ok('threshold 25 sees a +45 patch, threshold 90 does not', hi[hi.length - 1].n >= 1 && lo[lo.length - 1].n === 0,
        `thr25 boxes=${hi.map(r=>r.n)} thr90 boxes=${lo.map(r=>r.n)}`);

      // 5 min area filter: a 24x24 square (3 % of the frame) is kept at 0.5 %, dropped at the 10 % maximum
      const small = await ev((S) => { const f = () => [QA.still(), QA.still(), QA.still(), QA.withSquare(50, 50, 24), QA.withSquare(60, 50, 24)];
        QA.free(); const a = QA.run(f(), { ...S, minAreaRatio: 0.005 }); QA.free(); const b = QA.run(f(), { ...S, minAreaRatio: 0.1 }); return { a, b }; }, S);
      ok('minAreaRatio 0.5 % keeps the square, 10 % drops it', small.a[4].n >= 1 && small.b[4].n === 0, JSON.stringify([small.a[4].n, small.b[4].n]));

      // 6 ROI: motion outside the zone ignored; inside detected
      const roi = await ev((S) => {
        QA.free();
        const z = { x: 0.5, y: 0, w: 0.5, h: 1 };
        const f = [QA.still(), QA.still(), QA.still(), QA.withSquare(10, 40, 24), QA.withSquare(25, 40, 24)];
        const out = QA.run(f, { ...S, roi: z });
        QA.free();
        const g = [QA.still(), QA.still(), QA.still(), QA.withSquare(100, 40, 24), QA.withSquare(115, 40, 24)];
        return { outside: out, inside: QA.run(g, { ...S, roi: z }) };
      }, S);
      ok('ROI: square outside zone -> 0 boxes', roi.outside[4].n === 0, JSON.stringify(roi.outside[4]));
      ok('ROI: square inside zone -> >=1 box', roi.inside[4].n >= 1, JSON.stringify(roi.inside[4]));

      // 7 MOG2: first ~15 frames are warm-up, then a static scene stays empty
      const mog = await ev(() => { QA.free(); return QA.run(Array.from({ length: 22 }, () => QA.still()), { method: 'mog2', threshold: 25, minAreaRatio: 0.005, blurSize: 11, alpha: 0.05, dilateIterations: 2, roi: null }); });
      ok('MOG2: warm-up flag for first 15 frames', mog.slice(0, 15).every((r) => r.warmup) && !mog[16].warmup, mog.map((r) => r.warmup ? 'w' : r.n).join(''));
      ok('MOG2: static scene -> 0 boxes after warm-up', mog.slice(15).every((r) => r.n === 0));

      // 8 bad input: bad ImageData rejected with Error, bad settings tolerated
      const bad = await ev((S) => { QA.free(); let msg = null; try { QA.process({ data: new Uint8ClampedArray(3), width: 1, height: 1 }, S); } catch (e) { msg = e.message; }
        const r = QA.process(QA.still(), { threshold: 'abc', blurSize: 4, roi: { x: NaN } }); return { msg, ok: Array.isArray(r.boxes) }; }, S);
      ok('invalid ImageData throws a readable Error', /RGBA ImageData/.test(bad.msg || ''), bad.msg);
      ok('garbage settings fall back instead of crashing', bad.ok);

      // 11 Mat cleanup (pipeline level): 600 frames incl. method switches, size change, ROI change
      const leak = await ev((S) => {
        QA.free(); QA.instrument();
        const snap = () => ({ ...QA.stats(), heap: QA.heapBytes(), bal: QA.balance() });
        const s0 = (QA.process(QA.still(), S), snap());
        const marks = [];
        for (let i = 0; i < 600; i++) {
          const m = i % 100 < 50 ? 'diff' : 'mog2';
          const roi = i % 7 === 0 ? { x: 0.1, y: 0.1, w: 0.5, h: 0.5 } : null;
          QA.process(i % 3 ? QA.withSquare((i * 5) % 130, 40, 24) : QA.still(), { ...S, method: m, roi });
          if (i % 100 === 99) marks.push(snap());
        }
        const sizeBefore = QA.stats().liveMats;
        QA.process(QA.still(80, 60), S); // size change re-allocates
        const sizeAfter = QA.stats();
        QA.free(); QA.free();            // idempotent
        return { s0, marks, sizeBefore, sizeAfter, afterFree: snap() };
      }, S);
      ok('liveMats constant over 600 frames (diff/mog2/ROI switching)', leak.marks.every((m) => m.liveMats === leak.s0.liveMats), JSON.stringify([leak.s0.liveMats, ...leak.marks.map(m => m.liveMats)]));
      ok('independent Mat/MatVector/MOG2 accounting: live objects identical after each 100 frames (no per-frame leak)', leak.marks.every((m) => m.bal.live === leak.s0.bal.live), JSON.stringify([leak.s0.bal, ...leak.marks.map((m) => m.bal)]));
      ok('independent accounting: after freeMats() every created object was deleted (live 0)', leak.afterFree.bal.live === 0, JSON.stringify(leak.afterFree.bal));
      ok('frameMats (per-frame objects) is 0 after every frame', leak.marks.every((m) => m.frameMats === 0) && leak.sizeAfter.frameMats === 0);
      ok('Wasm heap flat across the 600 frames (no growth after the first 100)', leak.marks.slice(1).every((m) => m.heap === leak.marks[0].heap), JSON.stringify(leak.marks.map((m) => m.heap)));
      ok('size change keeps liveMats the same (old Mats freed)', leak.sizeAfter.liveMats === leak.sizeBefore, JSON.stringify([leak.sizeBefore, leak.sizeAfter]));
      ok('freeMats() twice is safe and leaves liveMats 0', leak.afterFree.liveMats === 0);

      // Known artefact of loading opencv.js on the MAIN thread (fixture only): Emscripten tries fetch(data:...) for the
      // embedded Wasm, CSP connect-src 'self' blocks it and it falls back to ArrayBuffer instantiation. Not seen in the worker.
      const isDataWasm = (t) => /data:application\/octet-stream;base64/.test(t);
      const errs = rec.pageErrors.concat(rec.consoleErrors).filter((t) => !isDataWasm(t));
      ok('no console/page errors', errs.length === 0, errs.join(' | '));

      const failed = checks.filter((c) => !c.ok);
      if (failed.length) return fail(failed.map((c) => `${c.name}: ${c.info ?? ''}`).join(' ; '), { checks });
      return pass({ checks: checks.length, list: checks.map((c) => c.name) });
    } finally { await browser.close(); }
  },
};
function iou(a, b) {
  const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y), x2 = Math.min(a.x + a.w, b.x + b.w), y2 = Math.min(a.y + a.h, b.y + b.h);
  const i = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return i / (a.w * a.h + b.w * b.h - i);
}
if (require.main === module) require('../lib/standalone')(module.exports);
