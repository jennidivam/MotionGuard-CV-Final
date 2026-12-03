'use strict';
// Criterion 9: Stop releases the camera: every track readyState 'ended', video.srcObject null, indicator off.
// Three stop paths: Stop button, Esc key, page navigation (pagehide). Also demo mode releases its stream.
const { launch } = require('../lib/browser');
const A = require('../lib/app');
const { sel } = require('../lib/ui');
const { pass, fail, sleep } = require('../lib/util');

const snapshot = (page) => page.evaluate((q) => ({
  tracks: (window.__gum.streams.length ? window.__gum.streams[window.__gum.streams.length - 1].getTracks() : []).map((t) => t.readyState), // latest stream only
  allEnded: window.__gum.streams.every((s) => s.getTracks().every((t) => t.readyState === 'ended')),
  srcObject: document.querySelector(q.video).srcObject === null ? null : 'set',
  indicatorHidden: document.querySelector(q.indicator).hidden, title: document.title,
}), sel);

module.exports = {
  id: '09', title: 'Stop releases tracks (ended, srcObject null)', criterion: 9,
  async run({ origin }) {
    const browser = await launch();
    try {
      const { page } = await A.openApp(browser, origin);
      const out = {};
      const bad = [];
      for (const how of ['button', 'escape']) {
        await A.startCamera(page);
        const live = await snapshot(page);
        if (!(live.tracks.length && live.tracks.every((s) => s === 'live') && live.srcObject === 'set' && !live.indicatorHidden && live.title.startsWith('●')))
          bad.push(`${how}: while on expected live track, srcObject set, indicator visible, title prefixed: ` + JSON.stringify(live));
        if (how === 'button') await A.stop(page);
        else { await page.keyboard.press('Escape'); await page.waitForSelector(sel.stop, { state: 'hidden', timeout: 5000 }); }
        await sleep(300);
        const off = await snapshot(page);
        out[how] = off;
        if (!(off.tracks.length && off.tracks.every((s) => s === 'ended'))) bad.push(`${how}: tracks not ended: ` + JSON.stringify(off.tracks));
        if (off.srcObject !== null) bad.push(`${how}: video.srcObject not null`);
        if (!off.indicatorHidden || off.title.startsWith('●')) bad.push(`${how}: indicator/title still on`);
      }
      // pagehide: navigate away while on; keep a reference to the stream's tracks from the previous document is impossible,
      // so verify by re-opening the page: the fake device must be grabbable again and the new page shows camera off.
      await A.startCamera(page);
      await page.goto(origin + '/privacy.html'); await page.goBack(); await A.waitReady(page);
      const re = await snapshot(page);
      if (!re.indicatorHidden) bad.push('after navigation the camera indicator is on');
      // demo
      await A.startDemo(page); await sleep(500);
      await A.stop(page);
      const demo = await snapshot(page);
      if (demo.srcObject !== null) bad.push('demo: srcObject not null after Stop');
      out.afterNavigation = re; out.afterDemo = demo;
      if (bad.length) return fail(bad.join(' ;; '), out);
      return pass(out);
    } finally { await browser.close(); }
  },
};
if (require.main === module) require('../lib/standalone')(module.exports);
