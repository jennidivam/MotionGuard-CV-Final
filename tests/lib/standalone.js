'use strict';
// Lets any spec run on its own:  node tests/specs/02-wasm-ready.js
const { startServer } = require('./server');
module.exports = async function standalone(spec) {
  const server = await startServer();
  let res;
  try { res = await spec.run({ origin: server.origin, port: server.port, soakSeconds: Number(process.env.SOAK_SECONDS || 60) }); }
  catch (e) { res = { status: 'FAIL', reason: 'exception: ' + (e && e.stack || e) }; }
  finally { server.stop(); }
  console.log(`${res.status} ${spec.id} ${spec.title}`);
  if (res.reason) console.log('  reason:', res.reason);
  console.log('  details:', JSON.stringify(res.details || {}, null, 1).slice(0, 4000));
  process.exitCode = res.status === 'FAIL' ? 1 : 0;
};
