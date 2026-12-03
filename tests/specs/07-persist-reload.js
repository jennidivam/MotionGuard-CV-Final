'use strict';
// Criterion 7: events (and settings) persist after reload.
const { launch } = require('../lib/browser');
const A = require('../lib/app');
const { sel } = require('../lib/ui');
const { pass, fail, until } = require('../lib/util');

module.exports = {
  id: '07', title: 'Events (and settings) persist after reload', criterion: 7,
  async run({ origin }) {
    const browser = await launch();
    try {
      const { page } = await A.openApp(browser, origin);
      await A.recordEvents(page, 1);
      await page.evaluate(([q]) => { const i = document.querySelector(q); i.value = '42'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, [sel.sensitivity]);
      await until(async () => (await A.rawDb(page)).settings.includes('sensitivity'), { timeout: 5000, what: 'sensitivity saved' });
      const before = await page.evaluate((q) => [...document.querySelectorAll(q)].map((li) => li.dataset.id), sel.eventItem);
      const dbBefore = await A.rawDb(page);
      await page.reload(); await A.waitReady(page);
      await until(async () => (await page.locator(sel.eventItem).count()) === before.length, { timeout: 8000, what: 'timeline restored' });
      const after = await page.evaluate((q) => [...document.querySelectorAll(q)].map((li) => li.dataset.id), sel.eventItem);
      const slider = await page.inputValue(sel.sensitivity);
      const saved = await A.savedCount(page);
      const dbAfter = await A.rawDb(page);
      const bad = [];
      if (JSON.stringify(before) !== JSON.stringify(after)) bad.push(`timeline ids ${before} -> ${after}`);
      if (slider !== '42') bad.push('sensitivity not restored: ' + slider);
      if (saved !== before.length) bad.push(`"saved" counter ${saved} != ${before.length}`);
      if (dbAfter.events.length !== dbBefore.events.length || dbAfter.snapshots.length !== dbBefore.snapshots.length) bad.push('DB counts changed across reload');
      // a brand-new context (= different browser profile) must start empty: IndexedDB is per origin/profile
      if (bad.length) return fail(bad.join(' ;; '), { before, after });
      return pass({ ids: after, sensitivityRestored: slider, dbEvents: dbAfter.events.length });
    } finally { await browser.close(); }
  },
};
if (require.main === module) require('../lib/standalone')(module.exports);
