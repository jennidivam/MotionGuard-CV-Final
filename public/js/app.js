// MotionGuard app: wires webcam/demo -> detector (worker) -> overlay + event recorder -> IndexedDB. Owner: Uma.
// Privacy: no network calls; the camera is only requested from the Start Camera click.
import { COPY, cameraError, storageError, fmt } from './copy.js';
import * as db from './db.js';
import { createDetector } from './detector.js';
import {
  startCamera, stopCamera, isActive, onTrackEnded, attach, grabFrame, captureSnapshot, frameLoop, cameraErrorCode,
} from './webcam.js';
import { startDemo, stopDemo } from './demo-source.js';
import { createEventRecorder, saveEventWithRetry } from './event-recorder.js';
import { DEFAULTS, ZONE_PRESETS, presetFor, sanitize, toPipelineSettings, createSettingsPanel } from './ui-settings.js';
import { createOverlay } from './ui-overlay.js';
import { createStatusUI } from './ui-status.js';
import { createTimeline } from './ui-timeline.js';
import { confirmDialog } from './ui-dialogs.js';
import './ui-pages.js'; // fills data-copy text, nav and footer

const $ = (id) => document.getElementById(id);
const ui = createStatusUI();
const btnStart = $('btn-start');
const btnDemo = $('btn-demo');
const btnStop = $('btn-stop');
const video = $('video');

let settings = { ...DEFAULTS };
let session = null;            // { kind:'camera'|'demo', cancelLoop, proc:{w,h} }
let starting = false;
let detectorReady = false;
let detectorFailed = false;
let sessionEvents = 0;
let snapshotPromise = null;
let statsTimer = 0;
let tickTimer = 0;
let storageUnavailable = false;
let seenReal = false;          // first non-warmup result of this session seen

const recorder = createEventRecorder();
const overlay = createOverlay({
  video,
  canvas: $('overlay'),
  onZone(roi) { settings.roi = roi; saveSetting('roi', roi); showZone(); ui.say(COPY.status.zoneSet, { replace: true }); },
});

// ---------------------------------------------------------------- storage
async function getConn() {
  try { return await db.openDB(); } catch (err) {
    if (!storageUnavailable) {
      storageUnavailable = true;
      ui.banner('status', err.code === 'IndexedDBUnavailable' || err.code === 'InvalidStateError'
        ? COPY.banner.storageUnavailable : storageError(err).message);
    }
    return null;
  }
}

async function saveSetting(key, value) {
  const conn = await getConn();
  if (!conn) return;
  try { await db.setSetting(conn, key, value); } catch (err) { ui.banner('status', storageError(err).message); }
}

db.onBlocked(() => ui.banner('alert', COPY.banner.storageBlocked));
db.onVersionChange(() => ui.banner('alert', COPY.banner.storageVersionChange, { reload: true }));

// ---------------------------------------------------------------- settings
const panel = createSettingsPanel($('settings-body'), settings, (key, value, commit) => {
  settings[key] = value;
  if (key === 'cooldownSec' || key === 'triggerFrames') recorder.setConfig(settings);
  if (commit) saveSetting(key, value);
});

const presetSel = $('roi-preset');
for (const k of ['full', ...Object.keys(ZONE_PRESETS), 'custom']) {
  const o = document.createElement('option');
  o.value = k;
  o.textContent = COPY.settings.roi.presets[k];
  if (k === 'custom') o.hidden = true;
  presetSel.append(o);
}
presetSel.addEventListener('change', () => {
  const k = presetSel.value;
  if (k === 'custom') return;
  settings.roi = k === 'full' ? null : { ...ZONE_PRESETS[k] };
  saveSetting('roi', settings.roi);
  showZone();
  ui.say(k === 'full' ? COPY.status.zoneCleared : fmt(COPY.status.zonePreset, { name: COPY.settings.roi.presets[k] }), { replace: true });
});

function showZone() {
  const key = presetFor(settings.roi);
  presetSel.querySelector('option[value="custom"]').hidden = key !== 'custom';
  presetSel.value = key;
  overlay.setRoi(settings.roi);
  $('zone-state').textContent = settings.roi ? COPY.settings.roi.active : COPY.settings.roi.none;
  $('btn-clear-zone').setAttribute('aria-disabled', settings.roi ? 'false' : 'true');
}
$('btn-clear-zone').addEventListener('click', () => {
  if (!settings.roi) return;
  settings.roi = null;
  saveSetting('roi', null);
  showZone();
  ui.say(COPY.status.zoneCleared, { replace: true });
});

function applySettingsToUI() {
  panel.update(settings);
  recorder.setConfig(settings);
  showZone();
}

// ---------------------------------------------------------------- detector
const detector = createDetector({
  onReady() {
    if (detectorReady) return;
    detectorReady = true;
    $('load-progress').hidden = true;
    $('start-help').hidden = true;
    for (const b of [btnStart, btnDemo]) b.setAttribute('aria-disabled', 'false');
    ui.say(COPY.status.ready);
  },
  onResult: handleResult,
  onError(e) {
    console.warn('detector error', e);
    if (e.code === 'aborted') ui.say(COPY.status.workerRestarting);
    else if (e.code === 'start-failed') ui.showError({ message: COPY.errors.detectorFailed });
  },
  onFatal(f) {
    detectorFailed = true;
    $('load-progress').hidden = true;
    $('start-help').hidden = true;
    for (const b of [btnStart, btnDemo]) b.setAttribute('aria-disabled', 'true');
    if (session) stopSession('fatal');
    const loadStage = !detectorReady;
    ui.showError({ message: loadStage ? COPY.errors.detectorLoad : COPY.status.workerFailed },
      { code: `${f.stage}: ${f.message}`, retry: () => { ui.clearError(); detectorFailed = false; detector.restart(); } });
  },
  onStatus(s) {
    if (s === 'restarting') ui.say(COPY.status.workerRestarting);
    else if (s === 'restarted') {
      ui.say(COPY.status.workerRestarted);
      if (!session) for (const b of [btnStart, btnDemo]) b.setAttribute('aria-disabled', 'false');
    }
  },
});

// ---------------------------------------------------------------- frames and events
function pipelineSettings() { return toPipelineSettings(settings); }

function tickFrame() {
  if (!session || detector.busy) return;
  const img = grabFrame(video, settings.procWidth);
  if (!img) return;
  if (img.width !== session.proc.w || img.height !== session.proc.h) {
    session.proc = { w: img.width, h: img.height };
    detector.start(img.width, img.height, pipelineSettings());
  }
  detector.submit(img, pipelineSettings()); // false when busy: the frame is simply skipped
}

function handleResult(res) {
  if (!session) return;
  overlay.setBoxes(res.boxes, session.proc);
  const action = recorder.update({
    t: Date.now(), boxes: res.boxes, ratio: res.ratio, warmup: res.warmup, frameSize: session.proc,
  });
  if (action) handleAction(action);
  if (!res.warmup) seenReal = true;
  // warmup can also happen mid-run (lighting guard): only the very first one shows "learning"
  ui.setMotion(res.warmup && !seenReal ? 'warmup' : res.warmup ? 'watching' : (res.boxes.length || recorder.active) ? 'detected' : 'watching');
}

function handleAction(action) {
  if (action.type === 'start') {
    ui.say(COPY.status.motion);
    snapshotPromise = settings.saveSnapshots
      ? captureSnapshot(video, { maxWidth: 640, quality: 0.8 }).catch(() => null)
      : Promise.resolve(null);
  } else if (action.type === 'end') {
    const snap = snapshotPromise || Promise.resolve(null);
    snapshotPromise = null;
    persistEvent(action.event, snap);
  }
}

async function persistEvent(event, snapP) {
  const snapshot = await snapP;
  const meta = {
    ...event,
    settingsSnapshot: {
      sensitivity: settings.sensitivity, minAreaPct: settings.minAreaPct, cooldownSec: settings.cooldownSec,
      triggerFrames: settings.triggerFrames, method: settings.method, roi: settings.roi,
    },
    note: '',
  };
  sessionEvents += 1;
  $('count-session').textContent = String(sessionEvents);
  const conn = await getConn();
  if (!conn) return;
  try {
    const { id, pruned } = await saveEventWithRetry(db, conn, meta, snapshot);
    if (pruned) ui.banner('status', COPY.banner.storageFull);
    ui.say(snapshot || !settings.saveSnapshots ? COPY.status.eventSaved : COPY.status.eventSavedNoSnapshot);
    ui.toast(COPY.toast.eventSaved);
    await timeline.addEvent(id);
  } catch (err) {
    const msg = err.code === 'QuotaExceededError' ? COPY.banner.storageFull : storageError(err).message;
    ui.banner('status', msg);
  }
}

// ---------------------------------------------------------------- start / stop
function setIdleUI() {
  btnStop.hidden = true;
  btnStart.hidden = false;
  btnDemo.hidden = false;
  const ok = detectorReady && !detectorFailed;
  for (const b of [btnStart, btnDemo]) b.setAttribute('aria-disabled', ok ? 'false' : 'true');
  $('stage-empty').hidden = false;
  $('notice').hidden = false;
  overlay.setEditable(false);
}

async function startSession(kind) {
  if (session || starting || !detectorReady || detectorFailed) return;
  starting = true;
  ui.clearError();
  btnStart.setAttribute('aria-disabled', 'true');
  btnDemo.setAttribute('aria-disabled', 'true');
  ui.say(COPY.status.cameraStarting);
  try {
    let stream;
    if (kind === 'camera') {
      $('permission-hint').hidden = false;
      try { stream = await startCamera(); } finally { $('permission-hint').hidden = true; }
    } else {
      stream = startDemo();
    }
    await attach(video, stream);
    const img = grabFrame(video, settings.procWidth) || { width: settings.procWidth, height: Math.round(settings.procWidth * 9 / 16) };
    const proc = { w: img.width, h: img.height };
    recorder.reset();
    recorder.setConfig(settings);
    seenReal = false;
    sessionEvents = 0;
    $('count-session').textContent = '0';
    session = { kind, proc, cancelLoop: null };
    detector.start(proc.w, proc.h, pipelineSettings());
    session.cancelLoop = frameLoop(video, tickFrame, settings.fpsCap);
    $('stage-empty').hidden = true;
    overlay.setEditable(true);
    $('notice').hidden = true;
    btnStart.hidden = true;
    btnDemo.hidden = true;
    btnStop.hidden = false;
    btnStop.textContent = kind === 'camera' ? COPY.buttons.stop : COPY.buttons.stopDemo;
    ui.setIndicator(kind);
    ui.setMotion('warmup');
    ui.say(kind === 'camera' ? COPY.status.cameraOn : COPY.status.demoOn);
    btnStop.focus();
    statsTimer = setInterval(pollStats, 1000);
    tickTimer = setInterval(() => { const a = recorder.tick(Date.now()); if (a) handleAction(a); }, 500);
  } catch (err) {
    stopCamera();
    stopDemo();
    const code = cameraErrorCode(err);
    ui.showError(cameraError(code), { code: `${code}${err && err.message && err.message !== code ? ': ' + err.message : ''}` });
    ui.say(COPY.status.cameraOff);
    setIdleUI();
  } finally {
    starting = false;
  }
}

/** @param {'user'|'hidden'|'ended'|'fatal'|'pagehide'} reason */
function stopSession(reason) {
  if (!session) return;
  const kind = session.kind;
  session.cancelLoop?.();
  session = null;
  clearInterval(statsTimer);
  clearInterval(tickTimer);
  const last = recorder.flush();
  if (last) handleAction(last);
  detector.stop();
  stopCamera();
  stopDemo();
  overlay.clearBoxes();
  ui.setIndicator(null);
  ui.setMotion('idle');
  for (const id of ['perf-fps', 'perf-ms', 'perf-heap', 'perf-mats']) $(id).textContent = '–';
  setIdleUI();
  if (reason === 'hidden') ui.say(COPY.status.stoppedHidden);
  else if (reason === 'ended') { /* trackEnded alert is shown by the caller */ }
  else if (reason !== 'fatal') ui.say(kind === 'demo' ? COPY.status.demoOff : COPY.status.cameraOff, { replace: true });
  if (reason === 'user') btnStart.focus();
}

function guarded(btn, fn) {
  btn.addEventListener('click', () => { if (btn.getAttribute('aria-disabled') === 'true') return; fn(); });
}
guarded(btnStart, () => startSession('camera'));
guarded(btnDemo, () => startSession('demo'));
btnStop.addEventListener('click', () => stopSession('user'));

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !session) return;
  if (document.querySelector('dialog[open]')) return; // Esc closes the dialog only
  stopSession('user');
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && session && settings.stopWhenHidden) stopSession('hidden');
});
onTrackEnded(() => {
  if (!session) return;
  stopSession('ended');
  ui.showError({ message: COPY.status.trackEnded });
});
addEventListener('pagehide', () => {
  if (session) stopSession('pagehide');
  detector.destroy();
});

// ---------------------------------------------------------------- performance panel
async function pollStats() {
  if (!session) return;
  const m = detector.metrics;
  $('perf-fps').textContent = m.fps.toFixed(1);
  $('perf-ms').textContent = m.avgMs.toFixed(1);
  try {
    const s = await detector.requestStats();
    if (!session) return;
    $('perf-heap').textContent = String(Math.round(s.heapMB));
    $('perf-mats').textContent = String(s.liveMats);
  } catch { /* not ready or slow: try again next second */ }
}

// ---------------------------------------------------------------- timeline, delete, reset
const timeline = createTimeline({
  db,
  getConn,
  onCount(n) { $('count-saved').textContent = String(n); },
  async onDelete(ev) {
    if (!(await confirmDialog(COPY.dialogs.deleteEvent))) return false;
    const conn = await getConn();
    try {
      await db.deleteEvent(conn, ev.id);
    } catch (err) {
      ui.showError(storageError(err), { code: err.code });
      return false;
    }
    ui.say(COPY.status.eventDeleted);
    ui.toast(COPY.toast.eventDeleted);
    return true;
  },
});

$('btn-reset').addEventListener('click', async () => {
  if (!(await confirmDialog(COPY.dialogs.reset))) { $('btn-reset').focus(); return; }
  try {
    await db.deleteEverything(await getConn().catch(() => null));
    storageUnavailable = false;
    ui.banner('alert', null);
    settings = { ...DEFAULTS };
    applySettingsToUI();
    timeline.clear();
    await getConn();
    await timeline.load();
    ui.say(COPY.status.allDeleted);
    ui.toast(COPY.toast.allDeleted);
  } catch (err) {
    ui.showError(storageError(err), { code: err.code });
  }
  $('btn-reset').focus();
});

$('btn-persist').addEventListener('click', async () => {
  const ok = await db.requestPersistence();
  ui.say(ok ? COPY.status.storagePersistGranted : COPY.status.storagePersistDenied);
});

// ---------------------------------------------------------------- startup
(async function init() {
  ui.say(COPY.status.loading);
  ui.setMotion('idle');
  setIdleUI();
  showZone();
  const conn = await getConn();
  if (conn) {
    try {
      settings = sanitize({ ...DEFAULTS, ...(await db.getAllSettings(conn)) });
      applySettingsToUI();
      await timeline.load();
    } catch (err) { ui.banner('status', storageError(err).message); }
  } else {
    await timeline.load();
  }
})();

// Test hook: read-only view for headless tests (no data leaves the page).
window.__motionguard = { get settings() { return settings; }, get state() { return { session: !!session, detector: detector.state }; } };
