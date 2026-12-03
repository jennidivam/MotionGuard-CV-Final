// MotionGuard detector (main-thread ES module, owner: Wren / wasm-worker-expert).
//
// Wraps the OpenCV worker (cv-worker.js) behind Contract B of the build brief:
//  - one worker, one frame in flight (back-pressure: submit() returns false while busy);
//  - the frame's pixel buffer is TRANSFERRED (zero-copy) and only when submit() returns true;
//  - watchdog: a frame unanswered for 5000 ms → terminate() + new worker (OpenCV reloads),
//    reported through onStatus('restarting') / onStatus('restarted');
//  - at most 3 automatic restarts per minute, then state 'failed' + onFatal;
//  - nothing here uses the network: the worker is a same-origin static file.

const WATCHDOG_MS = 5000;        // Contract B
const MAX_AUTO_RESTARTS = 3;     // Contract B: per RESTART_WINDOW_MS
const RESTART_WINDOW_MS = 60000;
const LOAD_TIMEOUT_MS = 30000;   // no ready/fatal from a new worker after this → handled like a hang
const STATS_TIMEOUT_MS = 2000;
const METRICS_WINDOW_MS = 2000;  // fps is measured over the results of the last 2 s
const METRICS_SAMPLES = 30;      // avgMs is the mean of the last 30 results

/**
 * @typedef {{x:number,y:number,w:number,h:number}} Box  in processing-size pixels
 * @typedef {{boxes:Box[], ratio:number, ms:number, t:number, warmup:boolean}} DetectorResult
 * @typedef {{stage:string, message:string}} DetectorFatal
 * @typedef {'loading'|'ready'|'running'|'restarting'|'failed'|'destroyed'} DetectorState
 */

/**
 * Creates the motion detector. The worker starts loading OpenCV at once.
 *
 * Callbacks (all optional, all called on the main thread, exceptions inside them are caught):
 *  - onReady({build, version, heapMB, loadMs, restarted})  each time a worker finished loading
 *    (also after a restart, with restarted:true).
 *  - onResult({boxes, ratio, ms, t, warmup})  one per accepted frame that succeeded.
 *  - onError({message, code, t?})  a frame failed (it was answered with an error instead of a
 *    result) or the worker reported a non-fatal problem. Detection keeps running.
 *  - onFatal({stage, message})  the detector is now 'failed' and will not recover by itself.
 *    stage: 'load' | 'init' (worker could not load OpenCV), 'worker' (cv-worker.js itself failed),
 *    'timeout' (no answer while loading), 'watchdog' (too many automatic restarts).
 *  - onStatus(status, detail)  every state change plus 'stopped' and 'restarted':
 *    'loading' | 'ready' | 'running' | 'stopped' | 'restarting' | 'restarted' | 'failed'.
 *    For 'restarting', detail = {reason:'watchdog'|'aborted'|'manual', message, restarts}.
 *
 * @param {object} options
 * @param {string|URL} [options.workerUrl]  URL of cv-worker.js (default: next to this module)
 * @param {(info:object)=>void} [options.onReady]
 * @param {(result:DetectorResult)=>void} [options.onResult]
 * @param {(error:{message:string, code?:string, t?:number})=>void} [options.onError]
 * @param {(fatal:DetectorFatal)=>void} [options.onFatal]
 * @param {(status:string, detail?:object)=>void} [options.onStatus]
 * @param {number} [options.watchdogMs]     tests only; production uses 5000
 * @param {number} [options.loadTimeoutMs]  tests only; production uses 30000
 */
export function createDetector({
  workerUrl = new URL('./cv-worker.js', import.meta.url),
  onReady,
  onResult,
  onError,
  onFatal,
  onStatus,
  watchdogMs = WATCHDOG_MS,
  loadTimeoutMs = LOAD_TIMEOUT_MS,
} = {}) {
  /** @type {DetectorState} */
  let state = 'loading';
  /** @type {Worker|null} */
  let worker = null;
  let inFlightT = null;          // `t` of the frame being processed, or null
  let lastT = 0;                 // `t` of the last frame sent
  let session = 0;               // +1 on every start()/stop()/worker restart
  let inFlightSession = 0;       // session the in-flight frame was submitted in
  let watchdogTimer = 0;
  let loadTimer = 0;
  let lastStart = null;          // {width, height, settings} while detection should be running
  let reloadReason = null;       // null on first load, else why the worker was recreated
  let autoRestarts = [];         // performance.now() of automatic restarts (last minute)
  let restartCount = 0;          // all restarts since creation (for the UI)
  let pendingStats = [];         // [{resolve, reject, timer}] FIFO, one per `debug` sent

  // metrics
  let resultTimes = [];
  let msSamples = [];
  let dropped = 0;

  function emit(fn, ...args) {
    if (typeof fn !== 'function') return;
    try {
      fn(...args);
    } catch (err) {
      console.error('[detector] callback threw:', err);
    }
  }

  function setState(next, detail) {
    if (state === 'destroyed' || state === next) return;
    state = next;
    emit(onStatus, next, detail);
  }

  function clearInFlight() {
    inFlightT = null;
    clearTimeout(watchdogTimer);
    watchdogTimer = 0;
  }

  function resetRate() {
    resultTimes = [];
    msSamples = [];
  }

  function rejectPendingStats(message) {
    const list = pendingStats;
    pendingStats = [];
    for (const p of list) {
      clearTimeout(p.timer);
      p.reject(new Error(message));
    }
  }

  /** Stops the current worker at once. Its whole Wasm heap is released by the browser. */
  function killWorker() {
    clearInFlight();
    clearTimeout(loadTimer);
    loadTimer = 0;
    if (worker) {
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      worker.terminate();
      worker = null;
    }
    rejectPendingStats('The motion engine was stopped before it answered.');
  }

  function spawn() {
    let w;
    try {
      w = new Worker(workerUrl); // classic worker: opencv.js is loaded with importScripts
    } catch (err) {
      fatal('worker', 'Could not create the worker: ' + (err && err.message ? err.message : err));
      return;
    }
    worker = w;
    // Messages from a worker that was replaced meanwhile are ignored (w !== worker).
    w.onmessage = (e) => { if (w === worker) handleMessage(e.data); };
    w.onerror = (e) => {
      if (w !== worker) return;
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      const where = e && e.filename ? ' (' + e.filename + ':' + e.lineno + ')' : '';
      const message = (e && e.message ? e.message : 'The worker script failed to load or crashed') + where;
      // Before `ready` the engine cannot work at all (cv-worker.js missing, wrong MIME type,
      // blocked by CSP…). Afterwards the worker is still alive: report it and let the watchdog
      // deal with a frame that never gets its answer.
      if (state === 'loading' || state === 'restarting') fatal('worker', message);
      else emit(onError, { message, code: 'worker-error' });
    };
    w.onmessageerror = () => {
      if (w === worker) emit(onError, { message: 'A worker message could not be deserialized', code: 'messageerror' });
    };
    clearTimeout(loadTimer);
    loadTimer = setTimeout(() => {
      if (w !== worker || (state !== 'loading' && state !== 'restarting')) return;
      autoRestart('watchdog', 'The motion engine did not finish loading within ' + loadTimeoutMs + ' ms');
    }, loadTimeoutMs);
  }

  function fatal(stage, message) {
    if (state === 'destroyed' || state === 'failed') return;
    killWorker();
    lastStart = null;
    resetRate();
    const info = { stage, message };
    setState('failed', info);
    emit(onFatal, info);
  }

  /** Watchdog / dead-runtime path: replace the worker, unless the restart budget is used up. */
  function autoRestart(reason, message) {
    if (state === 'destroyed' || state === 'failed') return;
    const now = performance.now();
    autoRestarts = autoRestarts.filter((ts) => now - ts < RESTART_WINDOW_MS);
    if (autoRestarts.length >= MAX_AUTO_RESTARTS) {
      fatal('watchdog', message + '. Gave up after ' + MAX_AUTO_RESTARTS + ' automatic restarts in one minute.');
      return;
    }
    autoRestarts.push(now);
    recreate(reason, message);
  }

  function recreate(reason, message) {
    killWorker();
    resetRate();
    restartCount += 1;
    reloadReason = reason;
    const detail = { reason, message, restarts: restartCount };
    if (state === 'restarting') emit(onStatus, 'restarting', detail); // a restart of a restart
    else setState('restarting', detail);
    spawn();
  }

  function onWatchdog(t) {
    if (inFlightT !== t) return;
    // Give messages that are already queued one more turn of the event loop: if the MAIN thread
    // was the one that stalled, the answer may be waiting right behind this timer.
    watchdogTimer = setTimeout(() => {
      if (inFlightT !== t) return;
      autoRestart('watchdog', 'A frame was not answered within ' + watchdogMs + ' ms');
    }, 0);
  }

  function handleMessage(msg) {
    if (!msg || typeof msg.type !== 'string') return;
    switch (msg.type) {
      case 'ready': {
        if (state !== 'loading' && state !== 'restarting') return;
        clearTimeout(loadTimer);
        loadTimer = 0;
        const restarted = reloadReason !== null;
        const info = {
          build: msg.build, version: msg.version, heapMB: msg.heapMB, loadMs: msg.loadMs, restarted,
        };
        setState('ready', info);
        emit(onReady, info);
        if (restarted) emit(onStatus, 'restarted', { reason: reloadReason, restarts: restartCount, build: msg.build });
        if (lastStart && state === 'ready') {
          // Detection was running (or start() was called while loading): resume it. The new
          // worker has an empty background model, so the first result(s) are `warmup`.
          session += 1;
          worker.postMessage({ type: 'start', ...lastStart });
          setState('running');
        }
        break;
      }
      case 'fatal':
        fatal(msg.stage || 'load', msg.message || 'The motion engine failed to load');
        break;
      case 'result': {
        if (msg.t !== inFlightT) return; // not the frame we are waiting for (stale)
        const sameSession = inFlightSession === session;
        clearInFlight();
        // Free the slot but deliver nothing when the frame belongs to an earlier session:
        // answered after stop(), or after stop()+start() / a re-start() for a new size.
        if (state !== 'running' || !sameSession) return;
        const now = performance.now();
        resultTimes.push(now);
        while (resultTimes.length > 2 && now - resultTimes[0] > METRICS_WINDOW_MS) resultTimes.shift();
        msSamples.push(msg.ms);
        if (msSamples.length > METRICS_SAMPLES) msSamples.shift();
        emit(onResult, { boxes: msg.boxes, ratio: msg.ratio, ms: msg.ms, t: msg.t, warmup: msg.warmup === true });
        break;
      }
      case 'error': {
        const info = { message: msg.message, code: msg.code };
        if (msg.t !== undefined) {
          if (msg.t !== inFlightT) return; // stale frame answer
          info.t = msg.t;
          if (inFlightSession !== session && msg.code !== 'aborted') { clearInFlight(); return; }
          clearInFlight();
        }
        if (msg.code === 'aborted') {
          // The Wasm runtime died (abort / out of memory): every later call would fail too.
          emit(onError, info);
          autoRestart('aborted', 'The OpenCV runtime stopped: ' + msg.message);
        } else if (msg.t === undefined || state === 'running') {
          emit(onError, info);
        }
        break;
      }
      case 'stopped':
        emit(onStatus, 'stopped');
        break;
      case 'debug': {
        const p = pendingStats.shift();
        if (!p) return;
        clearTimeout(p.timer);
        p.resolve({ liveMats: msg.liveMats, heapMB: msg.heapMB });
        break;
      }
      default:
        break;
    }
  }

  spawn();

  return {
    /**
     * Starts (or re-configures) detection for frames of width × height processing pixels.
     * If the engine is still loading or restarting, the start is remembered and applied as soon
     * as it is ready. Calling it again while running resets the background model; the result of
     * a frame submitted before that call is not delivered. width/height: integers 16..4096.
     * @returns {boolean} false if the detector is failed/destroyed or the arguments are invalid
     */
    start(width, height, settings) {
      if (state === 'failed' || state === 'destroyed') return false;
      if (!Number.isInteger(width) || !Number.isInteger(height) ||
          width < 16 || height < 16 || width > 4096 || height > 4096) return false; // pipeline limits
      session += 1;
      lastStart = { width, height, settings };
      resetRate();
      if (state === 'ready' || state === 'running') {
        worker.postMessage({ type: 'start', width, height, settings });
        setState('running');
      }
      return true;
    },

    /**
     * Offers one frame. Returns true if it was accepted: only then is `imageData.data.buffer`
     * transferred to the worker (afterwards imageData.data.byteLength === 0 here, so build a
     * fresh ImageData for every frame). Returns false, leaving the ImageData untouched, when the
     * detector is not running or the previous frame is still being processed: skip the frame,
     * never queue it. Every accepted frame produces exactly one onResult or onError.
     * @param {ImageData} imageData
     * @param {object} settings  pipeline settings (Contract A)
     * @returns {boolean}
     */
    submit(imageData, settings) {
      if (state !== 'running') return false;
      if (inFlightT !== null) { dropped += 1; return false; }
      if (!imageData || !imageData.data || imageData.data.byteLength === 0) return false;
      let t = performance.now();
      if (t <= lastT) t = lastT + 0.001; // `t` identifies the frame, so it must be unique
      lastT = t;
      try {
        worker.postMessage({ type: 'frame', image: imageData, settings, t }, [imageData.data.buffer]);
      } catch (err) {
        // DataCloneError: settings contained something that cannot be cloned. Nothing was sent
        // and nothing was transferred.
        emit(onError, { message: 'Frame could not be sent: ' + (err && err.message ? err.message : err), code: 'send-failed' });
        return false;
      }
      inFlightT = t;
      inFlightSession = session;
      watchdogTimer = setTimeout(onWatchdog, watchdogMs, t);
      return true;
    },

    /**
     * Stops detection: the worker frees its Mats (onStatus('stopped') confirms) and stays loaded,
     * so start() is instant. A frame still in flight is answered but not delivered to onResult.
     */
    stop() {
      session += 1;
      lastStart = null;
      resetRate();
      if (state === 'running') {
        worker.postMessage({ type: 'stop' });
        setState('ready');
      }
    },

    /**
     * Asks the worker for its memory numbers. Rejects if the engine is not loaded or does not
     * answer within 2 s (it answers after the frame it is working on).
     * @returns {Promise<{liveMats:number, heapMB:number}>}
     */
    requestStats() {
      if ((state !== 'ready' && state !== 'running') || !worker) {
        return Promise.reject(new Error('The motion engine is not ready (state: ' + state + ').'));
      }
      return new Promise((resolve, reject) => {
        const entry = { resolve, reject, timer: 0 };
        entry.timer = setTimeout(() => {
          // Keep the entry in the FIFO (the late reply must still be paired with it) but settle it.
          entry.resolve = entry.reject = () => {};
          reject(new Error('The motion engine did not answer the stats request within ' + STATS_TIMEOUT_MS + ' ms.'));
        }, STATS_TIMEOUT_MS);
        pendingStats.push(entry);
        worker.postMessage({ type: 'debug' });
      });
    },

    /**
     * Manual restart (e.g. a "Try again" button): terminates the worker and loads a new one.
     * Works from any state except destroyed, clears the automatic-restart budget, and resumes
     * detection if it was running.
     */
    restart() {
      if (state === 'destroyed') return;
      autoRestarts = [];
      if (state === 'failed') state = 'loading'; // leave 'failed' silently; 'restarting' follows
      recreate('manual', 'Restart requested');
    },

    /** Terminates the worker and clears every timer. The detector cannot be used afterwards. */
    destroy() {
      if (state === 'destroyed') return;
      killWorker();
      lastStart = null;
      state = 'destroyed';
    },

    /** @returns {DetectorState} */
    get state() { return state; },

    /** True while a frame is being processed (submit() would return false). */
    get busy() { return inFlightT !== null; },

    /**
     * Numbers for the UI panel: `fps` = results per second over the last 2 s, `avgMs` = mean
     * worker processing time of the last 30 frames, `dropped` = frames refused because the
     * worker was busy, `restarts` = worker restarts since creation.
     * @returns {{fps:number, avgMs:number, dropped:number, restarts:number}}
     */
    get metrics() {
      const now = performance.now();
      let fps = 0;
      const n = resultTimes.length;
      if (n >= 2 && now - resultTimes[n - 1] < METRICS_WINDOW_MS) {
        const span = resultTimes[n - 1] - resultTimes[0];
        if (span > 0) fps = ((n - 1) * 1000) / span;
      }
      let avgMs = 0;
      if (msSamples.length) avgMs = msSamples.reduce((a, b) => a + b, 0) / msSamples.length;
      return {
        fps: Math.round(fps * 10) / 10,
        avgMs: Math.round(avgMs * 100) / 100,
        dropped,
        restarts: restartCount,
      };
    },
  };
}
