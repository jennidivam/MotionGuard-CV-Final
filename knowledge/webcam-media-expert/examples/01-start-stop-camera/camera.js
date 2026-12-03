// Sketch of MotionGuard's camera lifecycle (not the real public/js/webcam.js).
// Rules: start only from a click, video only, stop EVERY track, srcObject = null.

export const MESSAGES = {   // draft copy; final wording belongs to ux-accessibility-designer
  NotAllowedError: 'Camera access was blocked. Allow the camera in your browser’s site settings, then press Start Camera again.',
  NotFoundError: 'No camera was found. Connect a camera and try again.',
  NotReadableError: 'The camera is busy or unavailable. Close other apps using it and try again.',
  OverconstrainedError: 'No camera was found. Connect a camera and try again.',
  AbortError: 'The camera could not start. Try again.',
  SecurityError: 'This browser has disabled camera access for this page.',
  InsecureContext: 'MotionGuard needs a secure page (https or localhost) and a browser with camera support.',
  Ended: 'The camera stopped (it may have been unplugged or access was removed).',
  Unknown: 'The camera could not start. Try again.',
};

export function createCamera(video, { onState = () => {}, onMessage = () => {} } = {}) {
  let stream = null;
  let state = 'idle';               // idle | requesting | live
  const set = (s) => { state = s; onState(s); };

  async function request(deviceId) {
    const video = { width: { ideal: 640 }, height: { ideal: 480 } };
    if (deviceId) video.deviceId = { exact: deviceId };       // mandatory → may be OverconstrainedError
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: false, video });
    } catch (err) {
      if (err.name !== 'OverconstrainedError') throw err;
      console.warn(`OverconstrainedError on "${err.constraint}", retrying with video:true`);
      return navigator.mediaDevices.getUserMedia({ audio: false, video: true });
    }
  }

  async function start({ deviceId } = {}) {
    if (state !== 'idle') return;                              // no second stream from double clicks
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      onMessage(MESSAGES.InsecureContext, 'InsecureContext'); return;
    }
    set('requesting');
    try {
      stream = await request(deviceId);
    } catch (err) {
      set('idle');
      if (err.name === 'InvalidStateError') return;             // document not fully active
      console.error(`getUserMedia failed: ${err.name}`);
      onMessage(MESSAGES[err.name] ?? MESSAGES.Unknown, err.name); return;
    }
    for (const t of stream.getTracks()) t.addEventListener('ended', onTrackEnded);
    video.srcObject = stream;
    await new Promise((r) => (video.readyState >= 1 ? r() : video.addEventListener('loadedmetadata', r, { once: true })));
    await video.play();
    set('live');
    onMessage('Camera on.', 'live');
  }

  function onTrackEnded() {                // device unplugged / permission revoked (not fired by stop())
    stop();
    onMessage(MESSAGES.Ended, 'Ended');
  }

  function stop() {
    if (!stream) return;
    for (const t of stream.getTracks()) { t.removeEventListener('ended', onTrackEnded); t.stop(); }
    video.srcObject = null;
    stream = null;
    set('idle');
  }

  addEventListener('pagehide', stop);        // bfcache-friendly; never 'unload'

  return {
    start, stop,
    get state() { return state; },
    get stream() { return stream; },
    settings: () => stream?.getVideoTracks()[0]?.getSettings() ?? null,
  };
}

// Hint text only. Never starts the camera.
export async function cameraPermissionState() {
  try { return (await navigator.permissions.query({ name: 'camera' })).state; }
  catch { return 'prompt'; }                  // TypeError: name not supported
}
