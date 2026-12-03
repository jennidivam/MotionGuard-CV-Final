// Main thread: start the worker, show its status, never block the UI.
const status = document.getElementById('status');

function report(result) {
  status.textContent = JSON.stringify(result);
  window.__result = result; // read by the headless test runner
  window.__done = true;
}

const worker = new Worker('cv-worker.js'); // classic worker (importScripts needs it)

// Fallback timer: if neither `ready` nor `fatal` arrives, say so instead of spinning forever.
const timer = setTimeout(() => report({ type: 'fatal', stage: 'timeout', message: 'No answer from worker in 30 s' }), 30000);

worker.onmessage = (e) => {
  if (e.data.type === 'ready' || e.data.type === 'fatal') {
    clearTimeout(timer);
    report(e.data);
  }
};
// Fires when the worker script itself can't load (404, wrong MIME) or throws uncaught.
worker.onerror = (e) => { clearTimeout(timer); report({ type: 'fatal', stage: 'worker.onerror', message: e.message }); };
worker.onmessageerror = () => report({ type: 'fatal', stage: 'messageerror', message: 'Message could not be deserialized' });
