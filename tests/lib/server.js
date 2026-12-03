'use strict';
// Starts scripts/serve-local.py (public/ + netlify.toml headers, so the REAL CSP is under test).
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const PORT_MIN = 8261, PORT_MAX = 8269; // the only ports QA may use

function portFree(port) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once('error', () => resolve(false));
    s.once('listening', () => s.close(() => resolve(true)));
    s.listen(port, '127.0.0.1');
  });
}

async function startServer(port) {
  if (!port) {
    for (let p = PORT_MIN; p <= PORT_MAX && !port; p++) if (await portFree(p)) port = p;
    if (!port) throw new Error('no free port in 8261-8269');
  }
  if (port < PORT_MIN || port > PORT_MAX) throw new Error(`port ${port} outside 8261-8269`);
  const child = spawn('python3', ['-I', path.join(ROOT, 'scripts', 'serve-local.py'), String(port), ...(process.env.MG_ROOT ? ['--root', process.env.MG_ROOT] : [])], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  const origin = `http://127.0.0.1:${port}`;
  const t0 = Date.now();
  for (;;) {
    if (child.exitCode !== null) throw new Error('serve-local.py exited: ' + log);
    try { await fetch(origin + '/__probe__'); break; } catch { /* not up yet */ }
    if (Date.now() - t0 > 10000) { child.kill(); throw new Error('server did not start: ' + log); }
    await new Promise((r) => setTimeout(r, 100));
  }
  return {
    port, origin, child,
    stop() { try { child.kill('SIGTERM'); } catch { /* gone */ } },
  };
}

module.exports = { startServer, ROOT };
