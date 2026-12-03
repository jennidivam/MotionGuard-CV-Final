/* MotionGuard CV worker (classic worker, owner: Wren / wasm-worker-expert).
 *
 * Loads the self-hosted OpenCV.js 4.13.0 and Iris's cv-pipeline.js, then speaks
 * worker protocol v1.1 (knowledge/orchestrator/build-brief.md, Contract B):
 *
 *   main → worker   {type:'start', width, height, settings}
 *                   {type:'frame', image: ImageData, settings, t}   (buffer transferred)
 *                   {type:'stop'}
 *                   {type:'debug'}
 *   worker → main   {type:'ready', build}                (once per worker; + version, heapMB, loadMs)
 *                   {type:'fatal', stage:'load'|'init', message}
 *                   {type:'result', boxes, ratio, ms, t, warmup}
 *                   {type:'error', message}              (+ code, and t when it answers a frame)
 *                   {type:'stopped'}
 *                   {type:'debug', liveMats, heapMB}
 *
 * Guarantees:
 *  - Every `frame` is answered with EXACTLY ONE `result` or `error` carrying the frame's `t`,
 *    including frames that arrive before `ready`, before `start`, or after a fatal load error
 *    (answered with `error`, so the main thread's in-flight flag always clears).
 *  - Only plain data is posted. A cv.Mat never crosses the boundary.
 *  - OpenCV is loaded once per worker. Recovery from a hang is the main thread's job
 *    (detector.js: terminate + new worker).
 *
 * Nothing here touches the network after the two importScripts below (same-origin static files).
 */
'use strict';

const T_LOAD = performance.now();
const OPENCV_URL = '../vendor/opencv-4.13.0/opencv.js'; // relative to THIS script (public/js/)
const PIPELINE_URL = 'cv-pipeline.js';
const PIPELINE_API = ['initMats', 'processFrame', 'freeMats', 'pipelineStats']; // Contract A

let phase = 'loading';   // 'loading' → 'ready' | 'fatal'
let fatalMessage = '';
let started = false;     // true between `start` and `stop`
let runtimeDead = false; // set by Module.onAbort: every later OpenCV call would fail
let procW = 0;
let procH = 0;

/** Posts `fatal` once and switches the worker into "answer every frame with an error" mode. */
function fail(stage, err) {
  if (phase === 'fatal') return;
  phase = 'fatal';
  fatalMessage = describeError(err);
  postMessage({ type: 'fatal', stage, message: fatalMessage });
}

/** Turns anything that can be thrown here into readable text.
 *  OpenCV C++ exceptions arrive as NUMBERS (pointers into the Wasm heap) in the 4.13.0 build;
 *  cv.exceptionFromPtr(ptr).msg gives the real message
 *  (knowledge/wasm-worker-expert/docs/02-web-workers-and-lifecycle.md §3). */
function describeError(err) {
  try {
    if (typeof err === 'number') {
      if (typeof cv !== 'undefined' && cv && typeof cv.exceptionFromPtr === 'function') {
        try {
          const ex = cv.exceptionFromPtr(err);
          if (ex && typeof ex.msg === 'string' && ex.msg) return ex.msg.trim();
        } catch (_) { /* fall through to the generic text */ }
      }
      return 'OpenCV exception (pointer ' + err + ', could not be decoded)';
    }
    if (err && typeof err === 'object') {
      if (typeof err.message === 'string' && err.message) {
        return (err.name ? err.name + ': ' : '') + err.message;
      }
      if (typeof err.msg === 'string' && err.msg) return err.msg; // an already-decoded cv::Exception
    }
    return String(err);
  } catch (_) {
    return 'Unknown error';
  }
}

/** True when the Wasm runtime itself died (abort / out of memory / trap). After that every
 *  OpenCV call fails, so the main thread should replace the worker instead of retrying. */
function isRuntimeDead(err, text) {
  if (runtimeDead) return true;
  if (typeof WebAssembly !== 'undefined' && err instanceof WebAssembly.RuntimeError) return true;
  // `abort(...)` / `Aborted(...)` are Emscripten's abort texts; '(-4:Insufficient memory)' and
  // OutOfMemoryError are OpenCV's failed allocations. Ordinary pipeline errors do not match.
  return /\babort(ed)?\(|\bOOM\b|out of memory|Insufficient memory|OutOfMemoryError|Cannot enlarge memory/i.test(text);
}

function heapMB() {
  try {
    return cv && cv.HEAPU8 ? Math.round((cv.HEAPU8.length / 1048576) * 10) / 10 : 0;
  } catch (_) {
    return 0;
  }
}

function liveMats() {
  try {
    const s = pipelineStats();
    return s && Number.isFinite(s.liveMats) ? s.liveMats : -1;
  } catch (_) {
    return -1;
  }
}

function replyError(message, code, t) {
  const msg = { type: 'error', message, code };
  if (t !== undefined) msg.t = t;
  postMessage(msg);
}

// Anything that escapes the try/catch blocks below. Before `ready` it means the engine cannot
// start (for example a CSP EvalError thrown asynchronously by Embind) → fatal. After `ready`
// it is reported as a non-frame error; an unanswered frame is then caught by the watchdog.
self.addEventListener('error', (e) => {
  if (phase === 'loading') fail('init', e.error !== undefined && e.error !== null ? e.error : e.message);
  else if (phase === 'ready') replyError(describeError(e.error || e.message), 'uncaught');
});
self.addEventListener('unhandledrejection', (e) => {
  if (phase === 'loading') fail('init', e.reason);
  else if (phase === 'ready') replyError(describeError(e.reason), 'uncaught');
});

// `Module` MUST exist before importScripts: the UMD wrapper of opencv.js calls cv(Module), and
// onRuntimeInitialized is the only reliable readiness signal. NEVER `await cv`: in 4.13.0 `cv`
// is a thenable that resolves to itself, so awaiting it never settles
// (knowledge/wasm-worker-expert/docs/01-loading-opencv-js.md, "Pitfall").
var Module = {
  onRuntimeInitialized: onRuntimeReady,
  // Emscripten calls onAbort and then THROWS a RuntimeError. While loading that is fatal (the
  // engine never started). After `ready` the throw reaches the try/catch of the message being
  // handled and is answered with code 'aborted', so detector.js replaces the worker.
  onAbort(what) {
    runtimeDead = true;
    if (phase === 'loading') fail('init', 'OpenCV runtime aborted: ' + what);
  },
};

// The handler is installed BEFORE the (slow, synchronous) importScripts so that messages queued
// during loading are answered as soon as the script finishes, instead of being lost.
self.onmessage = onMessage;

try {
  importScripts(OPENCV_URL, PIPELINE_URL);
  // importScripts is synchronous. If the runtime happened to initialise synchronously too
  // (it does not in the official build, which instantiates Wasm asynchronously), finish here.
  if (phase === 'loading' && typeof cv !== 'undefined' && cv && cv.Mat) onRuntimeReady();
} catch (e) {
  // NetworkError (404 / wrong path / blocked), SyntaxError, or a CSP EvalError.
  fail('load', e);
}

function onRuntimeReady() {
  if (phase !== 'loading') return;
  try {
    // `typeof name` (not self[name]) so that top-level const/let definitions count too.
    const found = {
      initMats: typeof initMats, processFrame: typeof processFrame,
      freeMats: typeof freeMats, pipelineStats: typeof pipelineStats,
    };
    const missing = PIPELINE_API.filter((name) => found[name] !== 'function');
    if (missing.length) {
      throw new Error('cv-pipeline.js does not define: ' + missing.join(', '));
    }
    // Smoke test: the runtime can allocate and free a Mat.
    const m = new cv.Mat(2, 2, cv.CV_8UC1);
    const ok = m.rows === 2 && m.cols === 2;
    m.delete();
    if (!ok) throw new Error('OpenCV smoke test failed (Mat has the wrong size)');

    let version = '';
    try {
      // getBuildInformation() is exported (modules/js/src/core_bindings.cpp).
      const m2 = /General configuration for OpenCV ([\w.\-]+)/.exec(cv.getBuildInformation());
      if (m2) version = m2[1];
    } catch (_) { /* the version is informational only */ }

    phase = 'ready';
    postMessage({
      type: 'ready',
      build: 'OpenCV.js ' + (version || 'unknown version'),
      version,
      heapMB: heapMB(),
      loadMs: Math.round(performance.now() - T_LOAD),
    });
  } catch (e) {
    fail('init', e);
  }
}

/** Processing sizes the pipeline accepts (cv-pipeline.js: 16..4096 px per side). */
function validDimension(n) {
  return Number.isInteger(n) && n >= 16 && n <= 4096;
}

function handleStart(msg) {
  if (!validDimension(msg.width) || !validDimension(msg.height)) {
    replyError('start: width and height must be integers from 16 to 4096', 'bad-start');
    return;
  }
  // `started` stays true even if initMats throws: the main thread already considers detection
  // running, so the next frame retries initMats (procW/procH = 0 never match a frame) and is
  // answered with a result or with the real error, instead of 'not-started' forever.
  started = true;
  procW = procH = 0;
  try {
    initMats(msg.width, msg.height); // frees any previous Mats first (Contract A)
    procW = msg.width;
    procH = msg.height;
  } catch (err) {
    const text = describeError(err);
    replyError('start failed: ' + text, isRuntimeDead(err, text) ? 'aborted' : 'start-failed');
  }
}

function handleFrame(msg) {
  const t = msg.t;
  if (!started) {
    replyError('Frame received before start; frame dropped.', 'not-started', t);
    return;
  }
  const image = msg.image;
  if (!image || !image.data || !validDimension(image.width) || !validDimension(image.height) ||
      image.data.length !== image.width * image.height * 4) {
    replyError('Frame has no usable ImageData; frame dropped.', 'bad-frame', t);
    return;
  }
  const t0 = performance.now();
  try {
    if (image.width !== procW || image.height !== procH) {
      // The processing size changed without a new `start` (e.g. the camera rotated).
      // Contract A: call initMats again; this also resets the background model.
      initMats(image.width, image.height);
      procW = image.width;
      procH = image.height;
    }
    const res = processFrame(image, msg.settings) || {};
    // Rebuild the reply from plain values so nothing un-cloneable can slip through.
    const boxes = [];
    const list = Array.isArray(res.boxes) ? res.boxes : [];
    for (let i = 0; i < list.length && i < 20; i++) {
      const b = list[i];
      boxes.push({ x: +b.x, y: +b.y, w: +b.w, h: +b.h });
    }
    postMessage({
      type: 'result',
      boxes,
      ratio: Number.isFinite(res.ratio) ? res.ratio : 0,
      ms: performance.now() - t0,
      t,
      warmup: res.warmup === true,
    });
  } catch (err) {
    const text = describeError(err);
    replyError(text, isRuntimeDead(err, text) ? 'aborted' : 'pipeline', t);
  }
}

function handleStop() {
  started = false;
  procW = procH = 0;
  try {
    freeMats(); // idempotent (Contract A)
  } catch (err) {
    replyError('stop: freeMats failed: ' + describeError(err), 'stop-failed');
  }
  postMessage({ type: 'stopped' });
}

function onMessage(e) {
  const msg = e.data;
  if (!msg || typeof msg.type !== 'string') return;

  if (phase !== 'ready') {
    // Not usable (still loading, or failed to load). Frames are still answered, so the main
    // thread never waits for a reply that cannot come. Other messages are ignored.
    if (msg.type === 'frame') {
      if (phase === 'fatal') replyError('Motion engine failed to load: ' + fatalMessage, 'fatal', msg.t);
      else replyError('Frame received before the engine was ready; frame dropped.', 'not-ready', msg.t);
    } else if (msg.type === 'debug') {
      postMessage({ type: 'debug', liveMats: 0, heapMB: 0, ready: false });
    }
    return;
  }

  switch (msg.type) {
    case 'start': handleStart(msg); break;
    case 'frame': handleFrame(msg); break;
    case 'stop': handleStop(); break;
    case 'debug':
      postMessage({ type: 'debug', liveMats: liveMats(), heapMB: heapMB(), ready: true });
      break;
    default:
      replyError('Unknown message type: ' + msg.type, 'bad-message');
  }
}
