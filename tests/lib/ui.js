'use strict';
// Selector map for the real app (Uma). ONE place to adjust. Preference: data-testid, then id, then role/name text.
// Filled from public/index.html when it exists; until then these are the agreed-by-convention guesses.
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./server');

const sel = {
  start: '[data-testid="start-camera"], #start-camera, #btn-start',
  stop: '[data-testid="stop-camera"], #stop-camera, #btn-stop',
  demo: '[data-testid="start-demo"], #start-demo, #btn-demo',
  status: '#status',
  video: 'video',
  overlay: '[data-testid="overlay"], canvas#overlay, canvas.overlay',
  sensitivity: '[data-testid="sensitivity"], #sensitivity',
  eventCount: '[data-testid="event-count"], #event-count',
  timelineItem: '[data-testid="timeline-item"], #timeline li, .timeline-item',
  resetData: '[data-testid="reset-data"], #reset-data, #btn-reset',
  resetConfirm: '[data-testid="reset-confirm"], #reset-confirm, dialog button[value="confirm"]',
  motionState: '[data-testid="motion-state"], #motion-state',
  stats: '[data-testid="stats"], #stats',
};

function uiExists() {
  const f = path.join(ROOT, 'public', 'index.html');
  return fs.existsSync(f) && fs.existsSync(path.join(ROOT, 'public', 'js', 'app.js'));
}
const PENDING_UI = 'public/index.html + public/js/app.js not written yet (Uma, T-2xx); spec is written against the contracts';

module.exports = { sel, uiExists, PENDING_UI };
