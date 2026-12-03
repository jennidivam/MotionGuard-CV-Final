// Frame grab loop with back-pressure, and JPEG snapshots (a sketch for public/js/webcam.js).
// consume(imageData) stands in for "post to the CV worker and wait for its result".

export function startFrameLoop(video, { fps = 10, width = 320, consume }) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height: 0 });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const minGap = 1000 / fps;
  const stats = { grabbed: 0, skippedBusy: 0, maxInFlight: 0, usedRVFC: false };
  let inFlight = 0, last = -Infinity, running = true, handle = null;
  const hasRVFC = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
  stats.usedRVFC = hasRVFC;

  const schedule = () => {
    if (!running) return;
    handle = hasRVFC ? video.requestVideoFrameCallback(onFrame) : setTimeout(() => onFrame(performance.now()), minGap);
  };

  function onFrame(now) {
    schedule();                                   // rVFC is one-shot: re-register first
    if (now - last < minGap) return;              // throttle to target fps
    if (inFlight > 0) { stats.skippedBusy++; return; }   // one frame in flight: drop, never queue
    if (!video.videoWidth) return;
    last = now;
    canvas.height = Math.round(width * video.videoHeight / video.videoWidth);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
    inFlight++; stats.grabbed++; stats.maxInFlight = Math.max(stats.maxInFlight, inFlight);
    Promise.resolve(consume(frame)).finally(() => { inFlight--; });
  }

  schedule();
  return {
    stats,
    stop() {
      running = false;
      if (handle !== null) (hasRVFC ? video.cancelVideoFrameCallback(handle) : clearTimeout(handle));
    },
  };
}

// Full-size JPEG of the current frame. Resolves to a Blob, rejects if the browser gives null.
export function snapshotJPEG(video, quality = 0.8) {
  const canvas = Object.assign(document.createElement('canvas'), { width: video.videoWidth, height: video.videoHeight });
  canvas.getContext('2d').drawImage(video, 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob returned null'))), 'image/jpeg', quality));
}
