// Main-thread wrapper around the CV worker (ES module).
// - one frame in flight (back-pressure), - ImageData buffer transferred (zero-copy),
// - watchdog: a frame unanswered for `watchdogMs` => terminate() + recreate.

export class Detector extends EventTarget {
  constructor(workerUrl, { watchdogMs = 5000 } = {}) {
    super();
    this.workerUrl = workerUrl;
    this.watchdogMs = watchdogMs;
    this.restarts = 0;
    this._start();
    this._timer = setInterval(() => this._checkWatchdog(), 250);
  }

  _start() {
    this.ready = false;
    this.inFlight = false;
    this.worker = new Worker(this.workerUrl); // classic worker
    this.readyPromise = new Promise((resolve, reject) => {
      this.worker.onmessage = (e) => {
        const msg = e.data;
        if (msg.type === 'ready') { this.ready = true; resolve(msg); }
        else if (msg.type === 'fatal') reject(new Error(`${msg.stage}: ${msg.message}`));
        else if (msg.type === 'result' || msg.type === 'error') {
          this.inFlight = false;               // always cleared, even on error
          this.dispatchEvent(new CustomEvent(msg.type, { detail: msg }));
        }
      };
    });
    this.worker.onerror = (e) => this.dispatchEvent(new CustomEvent('error', { detail: { message: e.message } }));
    this.worker.onmessageerror = () => this.dispatchEvent(new CustomEvent('error', { detail: { message: 'messageerror' } }));
  }

  /** Returns false (frame skipped) if not ready or a frame is still being processed. */
  sendFrame(imageData, settings) {
    if (!this.ready || this.inFlight) return false;
    this.inFlight = true;
    this.sentAt = performance.now();
    // Transfer list: the pixel buffer moves to the worker; imageData.data is detached here afterwards.
    this.worker.postMessage({ type: 'frame', image: imageData, settings, t: this.sentAt }, [imageData.data.buffer]);
    return true;
  }

  /** Test hook: ask the worker to block forever, to exercise the watchdog. */
  simulateHang() { this.inFlight = true; this.sentAt = performance.now(); this.worker.postMessage({ type: 'hang' }); }

  _checkWatchdog() {
    if (this.inFlight && performance.now() - this.sentAt > this.watchdogMs) {
      this.worker.terminate();                  // stops it at once; its Wasm heap is released
      this.restarts++;
      this._start();
      this.dispatchEvent(new CustomEvent('restarted', { detail: { restarts: this.restarts } }));
    }
  }

  dispose() { clearInterval(this._timer); this.worker.terminate(); }
}
