'use strict';
// Criterion 10: UI stays responsive during processing. Measures long tasks (PerformanceObserver 'longtask', >50 ms by definition)
// and requestAnimationFrame gaps on the main thread while the worker processes demo frames for 22 s (>= 10 s required).
// Thresholds (Design choice, justified): RAIL says respond to input within 100 ms, so
//   - no long task >= 100 ms, and
//   - rAF gap p99 < 50 ms (60 Hz is 16.7 ms; 50 ms = 3 dropped frames), max gap < 150 ms.
// Frame grabbing + getImageData + postMessage happen on the main thread, so this is a real test of that code path.
const { sensRun } = require('../lib/engine');
const { uiExists, PENDING_UI } = require('../lib/ui');
const { fail, pending } = require('../lib/util');
const ui = require('../lib/ui-checks');

const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };

function judge(m) {
  const reasons = [];
  if (m.maxLong >= 100) reasons.push(`long task ${m.maxLong} ms >= 100 ms`);
  if (m.p99 >= 50) reasons.push(`rAF gap p99 ${m.p99.toFixed(1)} ms >= 50 ms`);
  if (m.maxGap >= 150) reasons.push(`rAF max gap ${m.maxGap.toFixed(1)} ms >= 150 ms`);
  if (m.samples < 200) reasons.push(`only ${m.samples} rAF samples (page throttled?)`);
  return reasons;
}

module.exports = {
  id: '10', title: 'UI responsive during processing (long tasks / rAF gaps)', criterion: 10, judge, pct,
  async run({ origin }) {
    const r = await sensRun(origin); // 2 detectors processing the same frames = worst case for the main thread
    const g = r.data.gaps.slice(2);
    const m = { samples: g.length, p50: pct(g, 0.5), p95: pct(g, 0.95), p99: pct(g, 0.99), maxGap: Math.max(...g),
      longTasks: r.data.long.length, maxLong: Math.max(0, ...r.data.long), submitted: r.data.submitted };
    const reasons = judge(m);
    if (reasons.length) return fail(reasons.join('; '), m);
    if (!uiExists()) return pending(PENDING_UI + '. Engine-level part PASSED (details.engine).', { engine: m });
    return ui.responsiveUi(origin, m, judge);
  },
};
if (require.main === module) require('../lib/standalone')(module.exports);
