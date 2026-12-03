// Runs the clean pipeline (3 Start/Stop cycles) and then a deliberately leaky one,
// each in its own worker, and shows live-object counts and Wasm heap size.
const out = document.getElementById('out');

function run(opts) {
  return new Promise((resolve) => {
    const w = new Worker('worker.js');
    w.onmessage = (e) => { w.terminate(); resolve(e.data); }; // terminate() frees the worker's whole heap
    w.onerror = (e) => { w.terminate(); resolve({ error: e.message }); };
    w.postMessage({ type: 'run', ...opts });
  });
}

const result = {
  clean: await run({ cycles: 3, frames: 200, leaky: false }),
  leaky: await run({ cycles: 1, frames: 600, leaky: true }),
};
out.textContent = JSON.stringify(result, null, 2);
window.__result = result; window.__done = true;
