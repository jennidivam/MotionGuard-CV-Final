'use strict';
// db.js (Contract C) unit/integration tests in a real browser: the real /js/db.js module is mounted on a fixture page.
// Contract checks decide PASS/FAIL. `probes` record observed behaviour of edge cases found in the code review (not pass/fail).
const { launch, newSession, mountFixtures } = require('../lib/browser');
const { pass, fail, sleep, until } = require('../lib/util');

module.exports = {
  id: '13', title: 'db.js: schema, atomic save, paging, prune, delete, blocked, versionchange, quota', criterion: 'T-202a',
  async run({ origin }) {
    const browser = await launch();
    const checks = [], probes = {};
    const ok = (name, cond, info) => checks.push({ name, ok: !!cond, info });
    try {
      const { context, page, rec } = await newSession(browser, origin);
      await mountFixtures(context, origin);
      const open = async (p) => { await p.goto(origin + '/__fx/db.html'); await p.waitForFunction(() => window.DBM && window.QAdb); };
      await open(page);
      const ev = (fn, arg) => page.evaluate(fn, arg);

      // fresh install
      const fresh = await ev(async () => { const c = await DBM.openDB(); const same = (await DBM.openDB()) === c; return { same, raw: await QAdb.raw(), v: c.version }; });
      ok('openDB twice returns the same cached connection', fresh.same);
      ok('fresh install: v1, stores events/settings/snapshots, index by_startedAt', fresh.raw.version === 1 && JSON.stringify(fresh.raw.stores) === '["events","settings","snapshots"]' && fresh.raw.eventIndexes.join() === 'by_startedAt', JSON.stringify(fresh.raw));

      // save/list/count/get/snapshot URL
      const s1 = await ev(async () => {
        const c = await DBM.openDB();
        const ids = [];
        for (let i = 1; i <= 5; i++) ids.push(await DBM.saveEvent(c, QAdb.meta(1000 * i, { note: 'n' + i }), i % 2 ? await QAdb.jpeg(64, 48) : null));
        const all = await DBM.listEvents(c);
        const p1 = await DBM.listEvents(c, { limit: 2 });
        const p2 = await DBM.listEvents(c, { limit: 2, before: p1[p1.length - 1].startedAt });
        const p3 = await DBM.listEvents(c, { limit: 2, before: p2[p2.length - 1].startedAt });
        const url = await DBM.getSnapshotURL(c, ids[0]);
        const noUrl = await DBM.getSnapshotURL(c, ids[1]);
        const loaded = url ? await new Promise((res) => { const im = new Image(); im.onload = () => res([im.naturalWidth, im.naturalHeight]); im.onerror = () => res('error'); im.src = url; }) : null;
        if (url) URL.revokeObjectURL(url);
        const raw = await QAdb.raw();
        return { ids, order: all.map((e) => e.startedAt), p1: p1.map((e) => e.startedAt), p2: p2.map((e) => e.startedAt), p3: p3.map((e) => e.startedAt),
          count: await DBM.countEvents(c), got: await DBM.getEvent(c, ids[2]), missing: await DBM.getEvent(c, 999), url: !!url, noUrl, loaded, hasSnap: all.map((e) => e.hasSnapshot), raw };
      });
      ok('ids autoIncrement 1..5', s1.ids.join() === '1,2,3,4,5', s1.ids.join());
      ok('listEvents newest first', s1.order.join() === '5000,4000,3000,2000,1000', s1.order.join());
      ok('paging by `before` returns 5000,4000 | 3000,2000 | 1000', s1.p1.join() === '5000,4000' && s1.p2.join() === '3000,2000' && s1.p3.join() === '1000');
      ok('countEvents = 5, getEvent hit/miss', s1.count === 5 && s1.got.startedAt === 3000 && s1.missing === undefined);
      ok('hasSnapshot set from the snapshot argument', s1.hasSnap.join() === 'false,true,false,true,false'.split(',').reverse().join() || s1.hasSnap.join() === 'true,false,true,false,true'.split(',').reverse().join(), s1.hasSnap.join());
      ok('snapshot count = events with a snapshot (3)', s1.raw.snapshots === 3, JSON.stringify(s1.raw));
      ok('getSnapshotURL gives a decodable JPEG; null when none', s1.url && Array.isArray(s1.loaded) && s1.loaded[0] === 64 && s1.noUrl === null, JSON.stringify([s1.loaded, s1.noUrl]));

      // atomicity: a REAL Blob whose wrapper object is uncloneable (width is a function) passes the Blob check, the event add
      // succeeds, then the snapshot put throws DataCloneError -> both writes must roll back. (A Blob itself always clones.)
      const atom = await ev(async () => {
        const c = await DBM.openDB(); const before = await QAdb.raw(); const good = await QAdb.jpeg(8, 8);
        const e1 = await DBM.saveEvent(c, QAdb.meta(9000), { blob: good.blob, width: () => 1, height: 1 }).then(() => null, (e) => ({ code: e.code, isDbError: e instanceof DBM.DbError }));
        const e2 = await DBM.saveEvent(c, { ...QAdb.meta(9100), fn: () => 1 }, null).then(() => null, (e) => ({ code: e.code }));
        const e3 = await DBM.saveEvent(c, QAdb.meta(9200), { blob: 'not a blob', width: 1, height: 1 }).then(() => null, (e) => ({ code: e.code, isDbError: e instanceof DBM.DbError }));
        const e4 = await DBM.saveEvent(c, { endedAt: 1 }, null).then(() => null, (e) => ({ code: e.code }));
        const e5 = await DBM.saveEvent(c, { ...QAdb.meta(NaN) }, null).then(() => null, (e) => ({ code: e.code }));
        const after = await QAdb.raw();
        return { e1, e2, e3, e4, e5, before: [before.events, before.snapshots], after: [after.events, after.snapshots] };
      });
      ok('snapshot put fails after the event add (DataCloneError): DbError, both writes rolled back', atom.e1 && atom.e1.code === 'DataCloneError' && atom.e1.isDbError, JSON.stringify(atom));
      ok('uncloneable event -> DataCloneError', atom.e2 && atom.e2.code === 'DataCloneError');
      ok('non-Blob snapshot.blob -> DbError DataError', atom.e3 && atom.e3.code === 'DataError' && atom.e3.isDbError, JSON.stringify(atom.e3));
      ok('missing / non-finite startedAt -> DataError', atom.e4?.code === 'DataError' && atom.e5?.code === 'DataError', JSON.stringify([atom.e4, atom.e5]));
      ok('none of the five failed saves stored anything (events and snapshots unchanged)', atom.before.join() === atom.after.join(), JSON.stringify(atom));

      // delete / prune
      const del = await ev(async () => {
        const c = await DBM.openDB();
        await DBM.deleteEvent(c, 1); await DBM.deleteEvent(c, 12345);              // missing id is not an error
        const afterDel = await QAdb.raw();
        const pOld = await DBM.pruneOlderThan(c, 0), pNaN = await DBM.pruneOlderThan(c, NaN);   // keep-all semantics
        const byAge = await DBM.pruneOlderThan(c, 1);                                // everything here is from 1970
        const left = await DBM.countEvents(c);
        return { afterDel: [afterDel.events, afterDel.snapshots], pOld, pNaN, byAge, left, rawLeft: await QAdb.raw() };
      });
      ok('deleteEvent removes event + snapshot together; missing id is a no-op', del.afterDel.join() === '4,2', del.afterDel.join());
      ok('pruneOlderThan(<=0 / NaN) keeps all, pruneOlderThan(1) deletes all 1970 events + snapshots', del.pOld === 0 && del.pNaN === 0 && del.byAge === 4 && del.left === 0 && del.rawLeft.snapshots === 0, JSON.stringify(del));
      const pr = await ev(async () => {
        const c = await DBM.openDB();
        for (let i = 1; i <= 6; i++) await DBM.saveEvent(c, QAdb.meta(i * 1000), await QAdb.jpeg(8, 8));
        const n = await DBM.pruneOldest(c, 2); const rest = (await DBM.listEvents(c)).map((e) => e.startedAt); const raw = await QAdb.raw();
        return { n, rest, snaps: raw.snapshots, z: await DBM.pruneOldest(c, 0), neg: await DBM.pruneOldest(c, -3), big: await DBM.pruneOldest(c, 100), left: await DBM.countEvents(c), snapsAfter: (await QAdb.raw()).snapshots };
      });
      ok('pruneOldest(2) deletes the two oldest + their snapshots; 0/negative = no-op; over-count deletes the rest', pr.n === 2 && pr.rest.join() === '6000,5000,4000,3000' && pr.snaps === 4 && pr.z === 0 && pr.neg === 0 && pr.big === 4 && pr.left === 0 && pr.snapsAfter === 0, JSON.stringify(pr));

      // settings
      const st = await ev(async () => {
        const c = await DBM.openDB();
        await DBM.setSetting(c, 'a', false); await DBM.setSetting(c, 'b', null); await DBM.setSetting(c, 'c', 0); await DBM.setSetting(c, 'roi', { x: 0.1, y: 0.2, w: 0.3, h: 0.4 }); await DBM.setSetting(c, 'a', true);
        return { all: await DBM.getAllSettings(c), fb: await DBM.getSetting(c, 'zzz', 'dflt'), nullKept: await DBM.getSetting(c, 'b', 'dflt'), zeroKept: await DBM.getSetting(c, 'c', 9) };
      });
      ok('settings: replace, falsy/null values kept, fallback only when never saved', st.all.a === true && st.all.b === null && st.all.c === 0 && st.fb === 'dflt' && st.nullKept === null && st.zeroKept === 0 && st.all.roi.h === 0.4, JSON.stringify(st));

      // same-millisecond paging with beforeId: 3 events with one startedAt, page size 2, all returned once
      const same = await ev(async () => { await DBM.deleteEverything(await DBM.openDB()); const c = await DBM.openDB(); const ids = []; for (let i = 0; i < 3; i++) ids.push(await DBM.saveEvent(c, QAdb.meta(5000), null));
        ids.push(await DBM.saveEvent(c, QAdb.meta(4000), null)); ids.push(await DBM.saveEvent(c, QAdb.meta(6000), null));
        const seen = []; let before = Infinity, beforeId; const pages = [];
        for (let i = 0; i < 6; i++) { const p = await DBM.listEvents(c, { limit: 2, before, beforeId }); if (!p.length) break; pages.push(p.map((e) => e.id)); seen.push(...p.map((e) => e.id)); const l = p[p.length - 1]; before = l.startedAt; beforeId = l.id; }
        const legacy = await DBM.listEvents(c, { limit: 2, before: 5000 });
        return { ids, pages, seen, legacy: legacy.map((e) => e.id) }; });
      ok('paging with beforeId: all 5 events once, order startedAt desc then id desc', same.seen.length === 5 && new Set(same.seen).size === 5 && same.seen.join() === '5,3,2,1,4', JSON.stringify(same));
      ok('without beforeId behaviour unchanged (same-ms events skipped, strictly older only)', same.legacy.join() === '4', JSON.stringify(same.legacy));
      const orph = await ev(async () => { const c = await DBM.openDB(); const id = await DBM.saveEvent(c, QAdb.meta(7000), await QAdb.jpeg(8, 8)); await DBM.deleteEverything(c); return id; });
      ok('getSnapshotURL returns null for a missing record', (await ev(async () => (await DBM.getSnapshotURL(await DBM.openDB(), 999)) === null)) === true);
      await ev(async () => { await DBM.deleteEverything(await DBM.openDB()); });

      // deleteEverything resolves, database really gone then fresh DB recreated by openDB()
      const de = await ev(async () => { const c = await DBM.openDB(); await DBM.saveEvent(c, QAdb.meta(1), await QAdb.jpeg(8, 8)); const t0 = performance.now(); await DBM.deleteEverything(c);
        const gone = !(await QAdb.exists()); const c2 = await DBM.openDB(); return { gone, ms: Math.round(performance.now() - t0), fresh: await DBM.countEvents(c2), v: c2.version, differentConn: c !== c2 }; });
      ok('deleteEverything: DB gone; openDB() afterwards gives a fresh empty v1 DB', de.gone && de.fresh === 0 && de.v === 1 && de.differentConn, JSON.stringify(de));

      // blocked delete: another tab holds a connection that ignores versionchange
      const page2 = await context.newPage(); await open(page2);
      await page2.evaluate(async () => { window.held = await new Promise((res) => { const r = indexedDB.open('motionguard'); r.onsuccess = () => res(r.result); }); window.held.onversionchange = () => {}; });
      await ev(() => { window.blockedInfo = []; DBM.onBlocked((i) => window.blockedInfo.push(i)); window.delDone = DBM.deleteEverything(); window.delDone.then(() => { window.delState = 'resolved'; }, (e) => { window.delState = 'rejected ' + e.code; }); });
      await until(() => ev(() => window.blockedInfo.length > 0), { timeout: 5000, what: 'onBlocked(delete)' }).catch(() => {});
      await sleep(500);
      const mid = await ev(() => ({ info: window.blockedInfo, state: window.delState || 'pending' }));
      ok('blocked deleteEverything: onBlocked({phase:"delete"}) fires, promise stays pending', mid.info[0]?.phase === 'delete' && mid.state === 'pending', JSON.stringify(mid));
      await page2.evaluate(() => window.held.close());
      await until(() => ev(() => window.delState), { timeout: 5000, what: 'delete resolves after other tab closes' }).catch(() => {});
      ok('...and resolves once the other connection closes', (await ev(() => window.delState)) === 'resolved');

      // finding 4: a pending open (queued behind another tab's blocked delete) must not stall deleteEverything()
      await page2.evaluate(() => { window.held = null; return new Promise((res) => { const r = indexedDB.open('motionguard'); r.onsuccess = () => { window.held = r.result; window.held.onversionchange = () => {}; res(); }; }); });
      await page2.evaluate(() => { window.rawDel = indexedDB.deleteDatabase('motionguard'); });   // pending: blocked by page2's own held connection
      await page.reload(); await page.waitForFunction(() => window.DBM);
      await ev(() => { window.blk = []; DBM.onBlocked((i) => window.blk.push(i.phase)); window.openRes = 'pending'; DBM.openDB().then(() => { window.openRes = 'opened'; }, (e) => { window.openRes = e.code; }); window.delRes = 'pending'; DBM.deleteEverything().then(() => { window.delRes = 'resolved'; }, (e) => { window.delRes = 'rejected ' + e.code; }); });
      await sleep(1500);
      const pend = await ev(() => ({ blk: window.blk, open: window.openRes, del: window.delRes }));
      await page2.evaluate(() => window.held.close());
      await until(() => ev(() => window.delRes !== 'pending'), { timeout: 8000, what: 'deleteEverything settles after blocker closes' }).catch(() => {});
      const fin = await ev(async () => ({ open: window.openRes, del: window.delRes, blk: window.blk, gone: !(await QAdb.exists()) }));
      probes.pendingOpenThenDelete = { whileBlocked: pend, afterClose: fin };
      ok('pending open + deleteEverything: delete resolves once the blocker closes, the stale open is rejected AbortError (not left holding a connection), DB gone', fin.del === 'resolved' && fin.open === 'AbortError' && fin.gone, JSON.stringify(probes.pendingOpenThenDelete));
      await ev(async () => { await DBM.openDB().then((c) => c.close(), () => {}); await DBM.deleteEverything().catch(() => {}); });

      // versionchange from another tab (upgrade to v2) -> this tab closes, callback fires, later use gives InvalidStateError, reopen gives VersionError
      await ev(async () => { await DBM.openDB(); window.vc = []; DBM.onVersionChange((i) => window.vc.push(i)); });
      await page2.evaluate(() => new Promise((res) => { const r = indexedDB.open('motionguard', 2); r.onupgradeneeded = () => r.transaction.objectStore('events').createIndex('by_peakRatio', 'peakRatio'); r.onsuccess = () => { r.result.close(); res(); }; }));
      const vc = await ev(async () => { const info = window.vc; const c = await DBM.openDB().catch((e) => ({ err: e.code })); return { info, reopen: c.err || 'opened v' + c.version }; });
      ok('another tab upgrades to v2: onVersionChange({newVersion:2}) fires and db.js closed its connection', vc.info.length === 1 && vc.info[0].newVersion === 2, JSON.stringify(vc));
      ok('openDB() against a newer stored version rejects with code VersionError', vc.reopen === 'VersionError', vc.reopen);
      const stale = await ev(async () => { return DBM.saveEvent(await new Promise((res, rej) => { const r = indexedDB.open('motionguard', 2); r.onsuccess = () => { const d = r.result; d.close(); res(d); }; r.onerror = () => rej(r.error); }), QAdb.meta(1), null).then(() => 'saved', (e) => e.code); });
      ok('using a closed connection rejects with DbError code InvalidStateError (not a hang)', stale === 'InvalidStateError', stale);
      await ev(async () => { try { await DBM.deleteEverything(); } catch { /* */ } });

      // quota: fresh context (a used or persisted origin ignored the override in earlier attempts), CDP quota override
      // -> saveEvent rejects with QuotaExceededError and writes nothing; pruneOldest then lets a retry succeed.
      await page2.close();
      {
        const qs = await newSession(browser, origin, { camera: false });
        await mountFixtures(qs.context, origin);
        await open(qs.page);
        const cdp = await qs.context.newCDPSession(qs.page);
        await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 700 * 1024 });
        const q = await qs.page.evaluate(async () => {
          const c = await DBM.openDB();
          const mk = () => { const big = new Uint8Array(300 * 1024); for (let j = 0; j < big.length; j += 4096) big[j] = (j / 4096 * 37 + 11) % 251; return { blob: new Blob([big], { type: 'image/jpeg' }), width: 1, height: 1 }; };
          const codes = [];
          for (let i = 1; i <= 4; i++) codes.push(await DBM.saveEvent(c, QAdb.meta(i * 1000), mk()).then(() => 'ok', (e) => e.code));
          const n = await DBM.countEvents(c);
          const pruned = await DBM.pruneOldest(c, 2);
          const retry = await DBM.saveEvent(c, QAdb.meta(9000), mk()).then(() => 'ok', (e) => e.code);
          return { codes, n, pruned, retry, finalCount: await DBM.countEvents(c), raw: await QAdb.raw() };
        });
        ok('quota exceeded: saveEvent rejects with DbError code QuotaExceededError, failed save writes nothing', q.codes.includes('QuotaExceededError') && q.n === q.codes.filter((x) => x === 'ok').length && q.raw.events === q.raw.snapshots, JSON.stringify(q));
        ok('after pruneOldest the retry succeeds (the app\'s saveEventWithRetry path)', q.pruned === 2 && q.retry === 'ok', JSON.stringify(q));
        await cdp.send('Storage.overrideQuotaForOrigin', { origin }).catch(() => {});
        await qs.context.close();
      }

      // (after the quota test: a granted persist() makes the origin exempt from the quota override)
      // storageReport / requestPersistence
      const sr = await ev(async () => ({ r: await DBM.storageReport(), p: typeof (await DBM.requestPersistence()) }));
      ok('storageReport has usage/quota numbers; requestPersistence returns a boolean', typeof sr.r.usage === 'number' && typeof sr.r.quota === 'number' && sr.p === 'boolean', JSON.stringify(sr));

      // privacy / errors
      const net = rec.requests.filter((r) => r.offOrigin || ['fetch', 'xhr', 'ping', 'websocket'].includes(r.type));
      ok('db.js made no network request', net.length === 0, net.map((r) => r.url).join());
      const errs = rec.pageErrors.concat(rec.consoleErrors).filter((t) => !/Failed to load resource/.test(t));
      probes.consoleErrors = errs;
    } finally { await browser.close(); }
    const failed = checks.filter((c) => !c.ok);
    const details = { checks: checks.length, probes };
    if (failed.length) return fail(failed.map((c) => `${c.name} => ${c.info ?? ''}`).join(' ;; '), details);
    return pass({ ...details, list: checks.map((c) => c.name) });
  },
};
if (require.main === module) require('../lib/standalone')(module.exports);
