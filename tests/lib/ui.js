'use strict';
// Selector map for the real app (Uma). ONE place to adjust. Preference: data-testid, then id, then role/name text.
// Filled from public/index.html when it exists; until then these are the agreed-by-convention guesses.
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./server');

const sel = {           // verified against public/index.html + public/js/ui-*.js (Uma), 2026-12-03
  start: '#btn-start', stop: '#btn-stop', demo: '#btn-demo',
  status: '#status', video: '#video', overlay: '#overlay',
  sensitivity: '#set-sensitivity', cooldown: '#set-cooldownSec', method: '#set-method',
  countSaved: '#count-saved', countSession: '#count-session',
  motion: '#motion', motionState: '#motion-state',
  eventItem: '#event-list li.event', timelineEmpty: '#timeline-empty',
  reset: '#btn-reset', confirmOk: '#dlg-confirm-ok',
  indicator: '#cam-indicator', perfMats: '#perf-mats', perfHeap: '#perf-heap', perfFps: '#perf-fps',
  bannerAlert: '#banner-alert', error: '#error',
};

function uiExists() {
  const f = path.join(ROOT, 'public', 'index.html');
  return fs.existsSync(f) && fs.existsSync(path.join(ROOT, 'public', 'js', 'app.js'));
}
const PENDING_UI = 'public/index.html + public/js/app.js not written yet (Uma, T-2xx); spec is written against the contracts';

module.exports = { sel, uiExists, PENDING_UI };
