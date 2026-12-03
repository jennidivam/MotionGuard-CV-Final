'use strict';
// Criterion 11: cv.Mat cleanup. detector.requestStats() liveMats and heapMB flat over >= SOAK_SECONDS (default 60) of demo
// processing through the real worker. Pipeline-level check (600 synthetic frames) is spec 11b.
const { demoRun, SETTINGS } = require('../lib/engine');
const { fail, pass } = require('../lib/util');

module.exports = {
  id: '11', title: 'cv.Mat cleanup: liveMats + heapMB flat over >=60 s demo soak', criterion: 11,
  async run({ origin, soakSeconds = 60 }) {
    const secs = Math.max(soakSeconds, 60) + 5;
    const r = await demoRun(origin, 'soak' + secs, [{ label: 'a', settings: SETTINGS(80) }], secs, { sampleStatsEveryMs: 2000 });
    const rows = r.data.stats.map((s) => ({ t: s.t, ...s.a }));
    const bad = rows.filter((x) => x.error);
    const ok = rows.filter((x) => !x.error);
    const det = { samples: rows.length, first: ok[0], last: ok[ok.length - 1], processed: r.data.byLabel.a.length, errors: r.errors.slice(0, 3) };
    if (bad.length > rows.length * 0.2) return fail(`${bad.length}/${rows.length} stats requests failed: ${bad[0].error}`, det);
    if (ok.length < 20) return fail('fewer than 20 stats samples', det);
    if (det.processed < 300) return fail(`only ${det.processed} frames processed in ${secs} s`, det);
    const after = ok.filter((x) => x.t >= 8);                  // 8 s warm-up (background seeded, first Mats allocated)
    const mats = new Set(after.map((x) => x.liveMats)), heaps = new Set(after.map((x) => x.heapMB));
    det.liveMatsValues = [...mats]; det.heapMBValues = [...heaps]; det.seconds = secs;
    if (mats.size !== 1) return fail('liveMats not constant after warm-up: ' + [...mats].join(','), det);
    if (heaps.size !== 1) return fail('heapMB changed after warm-up: ' + [...heaps].join(','), det);
    if (r.errors.length) return fail('console/page errors during soak: ' + r.errors[0], det);
    return pass(det);
  },
};
if (require.main === module) require('../lib/standalone')(module.exports);
