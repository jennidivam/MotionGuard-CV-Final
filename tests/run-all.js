#!/usr/bin/env node
'use strict';
// Runs every spec against scripts/serve-local.py (netlify.toml headers) and prints a PASS/FAIL table.
//   node tests/run-all.js                 all specs
//   node tests/run-all.js 04 05           only these spec ids
//   node tests/run-all.js --skip 11       skip the 65 s soak
//   node tests/run-all.js --verbose       print each spec's details
// Env: SOAK_SECONDS (default 60, minimum 60), STRICT=1 (PENDING counts as failure), PORT (8261-8269).
// Exit code: 0 = no FAIL (and no PENDING if STRICT=1), 1 otherwise.
const fs = require('node:fs');
const path = require('node:path');
const { startServer } = require('./lib/server');

const args = process.argv.slice(2);
const verbose = args.includes('--verbose');
const skipIdx = args.indexOf('--skip');
const skip = new Set(skipIdx >= 0 ? args.slice(skipIdx + 1).filter((a) => !a.startsWith('--')) : []);
const only = new Set(args.filter((a, i) => !a.startsWith('--') && !(skipIdx >= 0 && i > skipIdx)));

const specDir = path.join(__dirname, 'specs');
const specs = fs.readdirSync(specDir).filter((f) => /^\d.*\.js$/.test(f)).sort().map((f) => require(path.join(specDir, f)))
  .filter((s) => (only.size ? only.has(s.id) : true) && !skip.has(s.id));

(async () => {
  const server = await startServer(process.env.PORT ? Number(process.env.PORT) : undefined);
  const ctx = { origin: server.origin, port: server.port, soakSeconds: Number(process.env.SOAK_SECONDS || 60) };
  console.log(`MotionGuard QA · server ${server.origin} · ${specs.length} spec(s) · node ${process.version}\n`);
  const rows = [];
  const cleanup = () => server.stop();
  process.on('SIGINT', () => { cleanup(); process.exit(130); });
  try {
    for (const spec of specs) {
      const t0 = Date.now();
      process.stdout.write(`running ${spec.id} ${spec.title} ... `);
      let res;
      try { res = await spec.run(ctx); } catch (e) { res = { status: 'FAIL', reason: 'exception: ' + (e && e.stack || e) }; }
      const sec = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(`${res.status} (${sec}s)`);
      rows.push({ id: spec.id, title: spec.title, criterion: spec.criterion, status: res.status, reason: res.reason, details: res.details, sec });
      if (verbose && res.details) console.log(JSON.stringify(res.details, null, 1).slice(0, 3000));
    }
  } finally { cleanup(); }

  const w = Math.max(...rows.map((r) => r.title.length), 10);
  console.log('\n' + 'ID'.padEnd(5) + 'Crit'.padEnd(8) + 'Spec'.padEnd(w + 2) + 'Result'.padEnd(9) + 'Time');
  console.log('-'.repeat(w + 30));
  for (const r of rows) console.log(String(r.id).padEnd(5) + String(r.criterion).padEnd(8) + r.title.padEnd(w + 2) + r.status.padEnd(9) + r.sec + 's');
  const n = (s) => rows.filter((r) => r.status === s).length;
  console.log('-'.repeat(w + 30));
  console.log(`PASS ${n('PASS')} · FAIL ${n('FAIL')} · PENDING ${n('PENDING')}`);
  for (const r of rows.filter((x) => x.status !== 'PASS')) console.log(`\n${r.status} ${r.id} ${r.title}\n  ${r.reason}`);
  const bad = n('FAIL') > 0 || (process.env.STRICT === '1' && n('PENDING') > 0);
  console.log(`\nVERDICT: ${bad ? (n('FAIL') ? 'FAIL' : 'BLOCKED (pending specs)') : n('PENDING') ? 'PASS with pending specs' : 'PASS'}`);
  process.exitCode = bad ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(2); });
