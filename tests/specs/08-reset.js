'use strict';
// Criterion 8: "Delete all data" (Reset app data) empties the database and the UI, and restores default settings.
const { launch } = require('../lib/browser');
const A = require('../lib/app');
const { sel } = require('../lib/ui');
const { pass, fail, until } = require('../lib/util');

module.exports = {
  id: '08', title: 'Reset app data empties the DB and the UI', criterion: 8,
  async run({ origin }) {
    const browser = await launch();
    try {
      const { page, rec } = await A.openApp(browser, origin);
      await A.recordEvents(page, 1);
      await page.evaluate(([q]) => { const i = document.querySelector(q); i.value = '33'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, [sel.sensitivity]);
      await until(async () => (await A.rawDb(page)).settings.includes('sensitivity'), { timeout: 5000, what: 'setting saved' });
      const before = await A.rawDb(page);
      if (!before.events.length) return fail('precondition: no event to delete');
      // Cancel must keep everything
      await page.click(sel.reset);
      await page.click('#dlg-confirm-cancel');
      const kept = await A.rawDb(page);
      if (kept.events.length !== before.events.length) return fail('Cancel in the confirm dialog still deleted data');
      await page.click(sel.reset);
      await page.click(sel.confirmOk);
      await until(async () => (await page.locator(sel.eventItem).count()) === 0, { timeout: 8000, what: 'timeline empty' });
      const db = await A.rawDb(page);                       // the app reopens a fresh DB right away
      const ui = await page.evaluate((q) => ({ saved: document.querySelector(q.countSaved).textContent, emptyShown: !document.querySelector(q.timelineEmpty).hidden, slider: document.querySelector(q.sensitivity).value }), sel);
      const bad = [];
      if (db.exists && (db.events.length || db.snapshots.length || db.settings.length)) bad.push('DB not empty: ' + JSON.stringify({ e: db.events.length, s: db.snapshots.length, set: db.settings }));
      if (ui.saved !== '0') bad.push('saved counter ' + ui.saved);
      if (!ui.emptyShown) bad.push('empty-state message not shown');
      if (ui.slider !== '80') bad.push('settings not back to default (sensitivity ' + ui.slider + ')');
      // and it survives a reload
      await page.reload(); await A.waitReady(page);
      const re = await A.rawDb(page);
      if (re.exists && (re.events.length || re.snapshots.length)) bad.push('data came back after reload');
      if (await page.locator(sel.eventItem).count()) bad.push('timeline items after reload');
      if (rec.consoleErrors.length || rec.pageErrors.length) bad.push('errors: ' + rec.consoleErrors.concat(rec.pageErrors).join(' | '));
      if (bad.length) return fail(bad.join(' ;; '), { before: before.events.length, db, ui });
      return pass({ deletedEvents: before.events.length, dbAfter: db.exists ? { events: db.events.length, snapshots: db.snapshots.length, settings: db.settings.length } : 'database absent', ui });
    } finally { await browser.close(); }
  },
};
if (require.main === module) require('../lib/standalone')(module.exports);
