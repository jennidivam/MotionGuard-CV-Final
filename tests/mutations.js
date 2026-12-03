#!/usr/bin/env node
'use strict';
// Mutation check ("every test must be able to fail"): copies public/ to a temp folder, breaks ONE thing, runs the spec that
// should notice it against the copy (MG_ROOT), and expects FAIL. Never touches public/.
//   node tests/mutations.js            all mutations
//   node tests/mutations.js M3 M5      selected
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ROOT } = require('./lib/server');

const MUTATIONS = [
  { id: 'M1', spec: '09', what: 'Stop no longer calls track.stop()', file: 'js/webcam.js', re: /t\.stop\(\);/g, to: '/* stop skipped */' },
  { id: 'M2', spec: '03', what: 'getUserMedia called on page load', file: 'js/app.js', re: /^const \$ = /m, to: 'navigator.mediaDevices.getUserMedia({ video: true }).catch(() => {});\nconst $ = ' },
  { id: 'M3', spec: '12', what: 'app sends a fetch() to an external host', file: 'js/app.js', re: /^const \$ = /m, to: "fetch('https://example.com/collect', { method: 'POST', body: 'x' }).catch(() => {});\nconst $ = " },
  { id: 'M4', spec: '08', what: 'Reset no longer deletes the database', file: 'js/app.js', re: /await db\.deleteEverything\(await getConn\(\)\.catch\(\(\) => null\)\);/, to: '' },
  { id: 'M5', spec: '11b', what: 'pipeline leaks the contour Mat (c.delete removed)', file: 'js/cv-pipeline.js', re: /finally \{ c\.delete\(\); frameMats--; \}/, to: 'finally { frameMats--; }' },
  { id: 'M6', spec: '06', what: 'snapshot never written but hasSnapshot stays true', file: 'js/db.js', re: /tx\.objectStore\('snapshots'\)\.put\(\{/, to: 'void ({' },
  { id: 'M7', spec: '05', what: 'sensitivity ignored (threshold fixed)', file: 'js/ui-settings.js', re: /threshold: clamp\(105 - s\.sensitivity, 5, 100\)/, to: 'threshold: 25' },
  { id: 'M8', spec: '14', what: 'recorder ends events after 500 ms instead of 1500 ms', file: 'js/event-recorder.js', re: /export const END_GAP_MS = 1500;/, to: 'export const END_GAP_MS = 500;' },
  { id: 'M9', spec: '13', what: 'db.saveEvent swallows a snapshot DataCloneError (no rollback)', file: 'js/db.js', re: /fail\(e\); \/\/ e\.g\. DataCloneError[^\n]*/, to: '/* swallowed */' },
  { id: 'M10', spec: '01', what: 'app logs console.error on load', file: 'js/app.js', re: /^const \$ = /m, to: "console.error('boom');\nconst $ = " },
  { id: 'M11', spec: '10', what: 'main thread blocked 150 ms per frame', file: 'js/app.js', re: /function tickFrame\(\) \{/, to: 'function tickFrame() { const t0 = performance.now(); while (performance.now() - t0 < 150) { }' },
  { id: 'M12', spec: '07', what: 'timeline is not restored at startup', file: 'js/app.js', re: /      await timeline\.load\(\);\n    \} catch/, to: '    } catch' },
  { id: 'M13', spec: '04', what: 'overlay never draws boxes', file: 'js/app.js', re: /overlay\.setBoxes\(res\.boxes, session\.proc\);/, to: '' },
  { id: 'M15', spec: '02', what: 'worker reports another OpenCV version', file: 'js/cv-worker.js', re: /build: 'OpenCV\.js ' \+ \(version \|\| 'unknown version'\),\n\s*version,/, to: "build: 'OpenCV.js 4.12.0', version: '4.12.0'," },
  { id: 'M14', spec: '11', what: 'worker leaks a Mat every frame (liveMats grows)', file: 'js/cv-pipeline.js', re: /L\.src\.data\.set\(imageData\.data\);/, to: 'L.src.data.set(imageData.data); (root.__leak = root.__leak || []).push(new cv.Mat(8, 8, cv.CV_8UC1)); L["leak" + root.__leak.length] = root.__leak[root.__leak.length - 1];' },
];

const want = new Set(process.argv.slice(2));
let bad = 0;
for (const m of MUTATIONS.filter((x) => !want.size || want.has(x.id))) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-mut-'));
  fs.cpSync(path.join(ROOT, 'public'), dir, { recursive: true });
  const f = path.join(dir, m.file);
  const src = fs.readFileSync(f, 'utf8');
  if (!m.re.test(src)) { console.log(`${m.id} SKIP (pattern not found in ${m.file}: product code changed?)`); continue; }
  fs.writeFileSync(f, src.replace(m.re, m.to));
  const spec = fs.readdirSync(path.join(__dirname, 'specs')).find((n) => n.startsWith(m.spec + '-'));
  const env = { ...process.env, MG_ROOT: dir, SOAK_SECONDS: '60' };
  const r = spawnSync('node', [path.join(__dirname, 'specs', spec)], { env, encoding: 'utf8', timeout: 240000 });
  const line = (r.stdout.match(/^(PASS|FAIL|PENDING).*$/m) || [r.stdout.slice(0, 80)])[0];
  const reason = (r.stdout.match(/reason: (.*)/) || [])[1] || '';
  const caught = /^FAIL/.test(line);
  if (!caught) bad++;
  console.log(`${m.id} ${caught ? 'CAUGHT' : 'MISSED'} spec ${m.spec} · ${m.what}\n    ${line}\n    ${reason.slice(0, 220)}`);
  fs.rmSync(dir, { recursive: true, force: true });
}
process.exitCode = bad ? 1 : 0;
