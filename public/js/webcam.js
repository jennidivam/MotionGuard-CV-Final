// webcam.js: camera lifecycle, frame grab, snapshots (Contract D, owner: Camila).
// No user-facing strings here: callers map `cameraErrorCode(err)` to copy.js text.
// Rules: video only, start only from a user click (caller's job), stop releases EVERY track.

const ERROR_CODES = new Set([
  'NotAllowedError', 'NotFoundError', 'NotReadableError', 'OverconstrainedError',
  'SecurityError', 'AbortError', 'NotSupportedError', 'TypeError',
  'InsecureContext', 'Unknown',
]);

let stream = null;          // active camera stream (null when idle)
let pending = null;         // in-flight startCamera() promise (double-start guard)
let attachedVideo = null;   // last <video> given to attach()
const endedListeners = new Set();

/**
 * Map any error to one stable code: NotAllowedError | NotFoundError | NotReadableError |
 * OverconstrainedError | SecurityError | AbortError | NotSupportedError | TypeError |
 * InsecureContext | Unknown.
 * @param {unknown} err
 * @returns {string}
 */
export function cameraErrorCode(err) {
  const raw = err && (typeof err.code === 'string' ? err.code : err.name);
  return ERROR_CODES.has(raw) ? raw : 'Unknown';
}

function fail(code, cause) {
  const e = new Error(code);        // DOMException.code is a read-only number, so we wrap
  e.name = code;
  e.code = code;
  if (cause) e.cause = cause;
  return e;
}

/** @returns {boolean} true while a camera stream is live. */
export function isActive() {
  return !!stream && stream.getTracks().some((t) => t.readyState === 'live');
}

/**
 * Ask for the camera. Call ONLY from a user click handler. Video only (never audio).
 * Resolves to the MediaStream; rejects with an Error whose `.code`/`.name` is a cameraErrorCode.
 * A second call while starting returns the same promise; while active returns the live stream.
 * @param {{deviceId?: string}} [opts]
 * @returns {Promise<MediaStream>}
 */
export function startCamera({ deviceId } = {}) {
  if (isActive()) return Promise.resolve(stream);
  if (pending) return pending;
  pending = (async () => {
    if (!window.isSecureContext) throw fail('InsecureContext');
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      throw fail('NotSupportedError');
    }
    const video = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 15, max: 30 } };
    if (deviceId) video.deviceId = { exact: deviceId };
    let s;
    try {
      s = await navigator.mediaDevices.getUserMedia({ audio: false, video });
    } catch (err) {
      if (err && err.name === 'OverconstrainedError') {
        try {
          s = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
        } catch (err2) {
          throw fail(cameraErrorCode(err2), err2);
        }
      } else {
        throw fail(cameraErrorCode(err), err);
      }
    }
    stream = s;
    for (const t of s.getVideoTracks()) t.addEventListener('ended', handleEnded);
    return s;
  })().finally(() => { pending = null; });
  return pending;
}

function handleEnded() {      // fired for unplug / revoked permission, NOT for track.stop()
  const hadStream = !!stream;
  stopCamera();
  if (hadStream) for (const fn of [...endedListeners]) { try { fn(); } catch (e) { console.error(e); } }
}

/**
 * Subscribe to "camera lost" (device unplugged or permission revoked). Cleanup is already done
 * when fn runs. Returns an unsubscribe function.
 * @param {() => void} fn
 */
export function onTrackEnded(fn) {
  endedListeners.add(fn);
  return () => endedListeners.delete(fn);
}

/** Stop every track, clear video.srcObject. Safe to call repeatedly. */
export function stopCamera() {
  const s = stream;
  stream = null;
  if (s) for (const t of s.getTracks()) { t.removeEventListener('ended', handleEnded); t.stop(); }
  if (attachedVideo) {
    const src = attachedVideo.srcObject;
    if (src && src !== s && typeof src.getTracks === 'function') {
      for (const t of src.getTracks()) { t.removeEventListener('ended', handleEnded); t.stop(); }
    }
    attachedVideo.pause();
    attachedVideo.srcObject = null;
  }
}

/**
 * Show a stream (camera or demo) in a <video>. Resolves once playing.
 * @param {HTMLVideoElement} video
 * @param {MediaStream} s
 */
export async function attach(video, s) {
  attachedVideo = video;
  video.muted = true;
  video.playsInline = true;
  video.autoplay = true;
  video.srcObject = s;
  if (video.readyState < 1) {
    await new Promise((res) => video.addEventListener('loadedmetadata', res, { once: true }));
  }
  await video.play();
}

let grabCanvas = null;
let grabCtx = null;

/**
 * Downscaled copy of the current frame (aspect kept) or null if no frame is ready.
 * @param {HTMLVideoElement} video
 * @param {number} [procWidth=320]
 * @returns {ImageData|null}
 */
export function grabFrame(video, procWidth = 320) {
  if (!video || video.readyState < 2 || !video.videoWidth) return null;
  const h = Math.max(1, Math.round(procWidth * video.videoHeight / video.videoWidth));
  if (!grabCanvas) {
    grabCanvas = document.createElement('canvas');
    grabCtx = grabCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (grabCanvas.width !== procWidth || grabCanvas.height !== h) {
    grabCanvas.width = procWidth;
    grabCanvas.height = h;
  }
  grabCtx.drawImage(video, 0, 0, procWidth, h);
  return grabCtx.getImageData(0, 0, procWidth, h);
}

/**
 * JPEG of the current frame, scaled down to maxWidth (never up). Boxes are NOT drawn.
 * @param {HTMLVideoElement} video
 * @param {{maxWidth?: number, quality?: number}} [opts]
 * @returns {Promise<{blob: Blob, width: number, height: number}>}
 */
export function captureSnapshot(video, { maxWidth = 640, quality = 0.8 } = {}) {
  if (!video || video.readyState < 2 || !video.videoWidth) {
    return Promise.reject(new Error('NoFrame'));
  }
  const scale = Math.min(1, maxWidth / video.videoWidth);
  const width = Math.round(video.videoWidth * scale);
  const height = Math.round(video.videoHeight * scale);
  const c = document.createElement('canvas');      // one-off: snapshots are rare
  c.width = width;
  c.height = height;
  c.getContext('2d').drawImage(video, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    c.toBlob((blob) => (blob ? resolve({ blob, width, height }) : reject(new Error('toBlob returned null'))),
      'image/jpeg', quality);
  });
}

/**
 * Call cb(now, metadata) for new video frames, at most fpsCap per second. Returns cancel().
 * Uses requestVideoFrameCallback, falling back to setTimeout. The caller owns back-pressure
 * (skip work while a frame is in flight); cb is not awaited.
 * @param {HTMLVideoElement} video
 * @param {(now: number, metadata?: object) => void} cb
 * @param {number} [fpsCap=12]
 * @returns {() => void}
 */
export function frameLoop(video, cb, fpsCap = 12) {
  const minGap = 1000 / fpsCap;
  const hasRVFC = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
  let running = true;
  let handle = null;
  let last = -Infinity;

  const schedule = () => {
    if (!running) return;
    handle = hasRVFC
      ? video.requestVideoFrameCallback(tick)
      : setTimeout(() => tick(performance.now()), minGap);
  };
  function tick(now, metadata) {
    if (!running) return;
    schedule();                          // rVFC is one-shot: re-register first
    if (now - last < minGap - 1) return; // 1 ms slack for timer jitter
    last = now;
    try { cb(now, metadata); } catch (e) { console.error(e); }
  }
  schedule();
  return () => {
    running = false;
    if (handle !== null) {
      if (hasRVFC) video.cancelVideoFrameCallback(handle); else clearTimeout(handle);
      handle = null;
    }
  };
}

// Release the camera if the page goes away (pagehide, not unload: keeps the bfcache usable).
addEventListener('pagehide', () => stopCamera());
