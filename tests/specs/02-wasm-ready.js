'use strict';
// Criterion 2: OpenCV/Wasm ready. The real worker posts `ready` with a build string containing 4.13.0.
// Engine-level (detector.js + cv-worker.js via tests/fixtures/engine.html). The UI "Detector ready" state is checked in spec 01.
const { launch, newSession, mountFixtures } = require('../lib/browser');
const { pass, fail } = require('../lib/util');

module.exports = {
  id: '02', title: 'OpenCV/Wasm ready (worker `ready`, build 4.13.0)', criterion: 2,
  async run({ origin }) {
    const browser = await launch();
    try {
      const { context, page, rec } = await newSession(browser, origin);
      await mountFixtures(context, origin);
      await page.goto(origin + '/__fx/engine.html');
      await page.waitForFunction(() => window.QA, null, { timeout: 10000 });
      const r = await page.evaluate(async () => {
        const t0 = performance.now();
        const { info, fatal } = await QA.makeDetector();
        return { info, fatal, ms: Math.round(performance.now() - t0) };
      });
      if (r.fatal) return fail('detector fatal: ' + JSON.stringify(r.fatal), r);
      const build = String(r.info.build || '') + ' ' + String(r.info.version || '');
      if (!/4\.13\.0/.test(build)) return fail('ready.build does not contain 4.13.0: ' + JSON.stringify(r.info), r);
      const csp = await rec.cspViolations(page);
      if (csp.length || rec.cspConsole.length) return fail('CSP violations while loading OpenCV', { csp, console: rec.cspConsole });
      const pageErr = rec.pageErrors.concat(rec.consoleErrors);
      if (pageErr.length) return fail('console/page errors: ' + pageErr.join(' | '), r);
      return pass({ ready: r.info, loadMsFromTest: r.ms });
    } finally { await browser.close(); }
  },
};
if (require.main === module) require('../lib/standalone')(module.exports);
