'use strict';
// Shared engine-level demo runs (real detector.js + cv-worker.js + demo-source.js + webcam.js, no app UI).
// Memoised so specs 04/05/10 reuse one 22 s run instead of three.
const { launch, newSession, mountFixtures } = require('./browser');

const cache = new Map();

async function demoRun(origin, key, configs, seconds, opts = {}) {
  if (cache.has(key)) return cache.get(key);
  const p = (async () => {
    const browser = await launch();
    try {
      const { context, page, rec } = await newSession(browser, origin);
      await mountFixtures(context, origin);
      await page.goto(origin + '/__fx/engine.html');
      await page.waitForFunction(() => window.QA, null, { timeout: 10000 });
      const data = await page.evaluate(([c, s, o]) => QA.runDemo(c, s, o), [configs, seconds, opts]);
      const gum = await page.evaluate(() => window.__gum.calls);
      const csp = await rec.cspViolations(page);
      return { data, gum, csp, requests: rec.requests, errors: rec.pageErrors.concat(rec.consoleErrors), cspConsole: rec.cspConsole };
    } finally { await browser.close(); }
  })();
  cache.set(key, p);
  return p;
}

// sensitivity -> threshold per the build brief: threshold = clamp(105 - sensitivity, 5, 100)
const SETTINGS = (sensitivity) => ({ method: 'diff', threshold: Math.min(100, Math.max(5, 105 - sensitivity)),
  minAreaRatio: 0.005, blurSize: 11, alpha: 0.05, dilateIterations: 2, roi: null });

const sensRun = (origin) => demoRun(origin, 'sens22', [
  { label: 'high', settings: SETTINGS(80) },   // default sensitivity 80 -> threshold 25
  { label: 'low', settings: SETTINGS(10) },    // sensitivity 10 -> threshold 95
], 22);

const summarise = (rows) => {
  const live = rows.filter((r) => !r.warmup);
  return { frames: rows.length, active: live.length, withBoxes: live.filter((r) => r.n > 0).length,
    maxBoxes: Math.max(0, ...live.map((r) => r.n)), sumRatio: +live.reduce((a, r) => a + r.ratio, 0).toFixed(4),
    avgMs: +(rows.reduce((a, r) => a + (r.ms || 0), 0) / Math.max(1, rows.length)).toFixed(2) };
};

module.exports = { demoRun, sensRun, SETTINGS, summarise };
