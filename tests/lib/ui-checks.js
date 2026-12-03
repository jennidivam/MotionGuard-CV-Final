'use strict';
// UI-level halves of specs 04, 05 and 10 (engine-level halves live in the specs themselves).
const { launch } = require('./browser');
const { sel } = require('./ui');
const A = require('./app');
const { until, sleep, pass, fail } = require('./util');

async function withApp(origin, fn, opts) {
  const browser = await launch();
  try { return await fn(await A.openApp(browser, origin, opts)); } finally { await browser.close(); }
}

async function motionBoxesUi(origin, engine) {
  return withApp(origin, async ({ page, rec }) => {
    const out = { engine };
    for (const mode of ['demo', 'camera']) {
      await (mode === 'demo' ? A.startDemo(page) : A.startCamera(page));
      let peak = 0, detectedSeen = false;
      try {
        await until(async () => { peak = Math.max(peak, await A.overlayPixels(page)); detectedSeen ||= (await A.motionState(page)) === 'detected'; return peak > 100 && detectedSeen; },
          { timeout: 30000, every: 150, what: `${mode}: overlay boxes drawn + motion state 'detected'` });
      } catch (e) { out[mode] = { peak, detectedSeen }; return fail(`${mode}: ${e.message}`, out); }
      out[mode] = { overlayPixelsPeak: peak, detectedSeen };
      await A.stop(page);
      await sleep(300);
      const after = await A.overlayPixels(page);
      if (after !== 0) return fail(`${mode}: overlay not cleared after Stop (${after} px)`, out);
    }
    return pass(out);
  });
}

async function sampleRun(page, seconds) {
  await A.startDemo(page);
  const t0 = Date.now(); let detected = 0, samples = 0, pix = 0;
  while (Date.now() - t0 < seconds * 1000) {
    samples++; pix += Math.max(0, await A.overlayPixels(page));
    if ((await A.motionState(page)) === 'detected') detected++;
    await sleep(100);
  }
  await A.stop(page);
  return { samples, detectedSamples: detected, overlayPixelSum: pix };
}
async function setSlider(page, value) {
  await page.evaluate(([q, v]) => { const i = document.querySelector(q); i.value = String(v); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, [sel.sensitivity, value]);
}

async function sensitivityUi(origin, engine) {
  return withApp(origin, async ({ page }) => {
    await setSlider(page, 80); const high = await sampleRun(page, 14);
    await setSlider(page, 10); const low = await sampleRun(page, 14);     // demo scene restarts at frame 0 on every Start
    const out = { engine, uiHigh80: high, uiLow10: low };
    if (!(high.overlayPixelSum > low.overlayPixelSum * 1.3 && high.detectedSamples > low.detectedSamples))
      return fail('UI: sensitivity 80 should draw clearly more boxes/motion than 10 on the same demo segment', out);
    return pass(out);
  });
}

async function responsiveUi(origin, engine, judge) {
  return withApp(origin, async ({ page }) => {
    await page.evaluate(() => {
      window.__probe = { long: [], gaps: [], on: true };
      try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__probe.long.push(Math.round(e.duration)))).observe({ entryTypes: ['longtask'] }); } catch { /* n/a */ }
      let last = performance.now();
      const tick = (n) => { window.__probe.gaps.push(n - last); last = n; if (window.__probe.on) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    await A.startDemo(page);
    await sleep(12000);                         // >= 10 s of processing
    const p = await page.evaluate(() => { window.__probe.on = false; return window.__probe; });
    await A.stop(page);
    const g = p.gaps.slice(2).sort((a, b) => a - b);
    const m = { samples: g.length, p99: g[Math.min(g.length - 1, Math.floor(g.length * 0.99))], maxGap: g[g.length - 1], maxLong: Math.max(0, ...p.long), longTasks: p.long.length };
    const reasons = judge(m);
    return reasons.length ? fail('UI: ' + reasons.join('; '), { engine, ui: m }) : pass({ engine, ui: m });
  });
}

module.exports = { motionBoxesUi, sensitivityUi, responsiveUi };
