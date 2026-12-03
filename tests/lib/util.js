'use strict';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, { timeout = 15000, every = 100, what = 'condition' } = {}) {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t0 > timeout) throw new Error(`timeout (${timeout} ms) waiting for ${what}`);
    await sleep(every);
  }
}
/** Result helpers: a spec returns one of these. */
const pass = (details = {}) => ({ status: 'PASS', details });
const fail = (reason, details = {}) => ({ status: 'FAIL', reason, details });
const pending = (reason, details = {}) => ({ status: 'PENDING', reason, details });
module.exports = { sleep, until, pass, fail, pending };
