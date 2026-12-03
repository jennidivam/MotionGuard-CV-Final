'use strict';
// Criterion 1: the site opens in Chrome with no console errors and no CSP violations (real netlify.toml CSP).
// Loads all four pages; the app page must also reach "detector ready" (Start enabled).
const { launch } = require('../lib/browser');
const A = require('../lib/app');
const { pass, fail, sleep } = require('../lib/util');

module.exports = {
  id: '01', title: 'Site opens, no console errors / CSP violations (4 pages)', criterion: 1,
  async run({ origin }) {
    const browser = await launch();
    try {
      const { page, rec } = await A.openApp(browser, origin);           // index.html + worker ready
      const pages = ['index.html'];
      for (const p of ['how-it-works.html', 'resources.html', 'privacy.html']) {
        const resp = await page.goto(origin + '/' + p, { waitUntil: 'load' });
        if (!resp || resp.status() !== 200) return fail(`${p} -> HTTP ${resp && resp.status()}`);
        await sleep(400);
        pages.push(p);
      }
      await page.goto(origin + '/index.html'); await A.waitReady(page); await sleep(500);
      const csp = await rec.cspViolations(page);
      const problems = [];
      if (rec.consoleErrors.length) problems.push('console errors: ' + rec.consoleErrors.join(' | '));
      if (rec.pageErrors.length) problems.push('page errors: ' + rec.pageErrors.join(' | '));
      if (csp.length || rec.cspConsole.length) problems.push('CSP: ' + csp.concat(rec.cspConsole).join(' | '));
      const failed = rec.requests.filter((r) => r.offOrigin);
      if (failed.length) problems.push('off-origin requests: ' + failed.map((r) => r.url).join(', '));
      if (problems.length) return fail(problems.join(' ;; '), { pages });
      const title = await page.title();
      return pass({ pages, title, requests: rec.requests.length });
    } finally { await browser.close(); }
  },
};
if (require.main === module) require('../lib/standalone')(module.exports);
