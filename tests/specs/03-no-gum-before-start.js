'use strict';
// Criterion 3: getUserMedia is not called before the Start Camera click (spy installed with addInitScript, runs before app code).
// Also: demo mode never calls it; one click = exactly one call, one live video track, no audio track.
const { launch } = require('../lib/browser');
const A = require('../lib/app');
const { sel } = require('../lib/ui');
const { pass, fail, sleep } = require('../lib/util');

module.exports = {
  id: '03', title: 'getUserMedia not called before Start click', criterion: 3,
  async run({ origin }) {
    const browser = await launch();
    try {
      const { page } = await A.openApp(browser, origin);
      await sleep(3000);                                                   // idle after ready: still nothing
      const before = await page.evaluate(() => window.__gum.calls);
      if (before !== 0) return fail(`getUserMedia called ${before}x before any click`);
      // pressing a DISABLED-looking control or the demo must not touch the camera
      await A.startDemo(page); await sleep(1500);
      const demo = await page.evaluate(() => window.__gum.calls);
      await A.stop(page);
      if (demo !== 0) return fail(`demo mode called getUserMedia ${demo}x`);
      await A.startCamera(page);
      const after = await page.evaluate(() => ({ calls: window.__gum.calls, tracks: window.__gum.streams.flatMap((s) => s.getTracks().map((t) => `${t.kind}:${t.readyState}`)) }));
      await A.stop(page);
      if (after.calls !== 1) return fail(`expected exactly 1 getUserMedia call after Start, got ${after.calls}`, after);
      if (JSON.stringify(after.tracks) !== '["video:live"]') return fail('expected one live video track and no audio: ' + after.tracks.join(','), after);
      // reload must again start at zero (no auto-start from a stored permission)
      await page.reload(); await A.waitReady(page); await sleep(1500);
      const reload = await page.evaluate(() => window.__gum.calls);
      if (reload !== 0) return fail(`after reload getUserMedia was called ${reload}x without a click`);
      return pass({ beforeClick: before, demoMode: demo, afterStart: after, afterReload: reload });
    } finally { await browser.close(); }
  },
};
if (require.main === module) require('../lib/standalone')(module.exports);
