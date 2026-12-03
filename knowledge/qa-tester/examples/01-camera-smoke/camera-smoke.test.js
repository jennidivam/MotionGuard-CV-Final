// Camera smoke test: no getUserMedia before Start; Start gives a live video track; Stop ends every track.
// Run:  BASE_URL=http://127.0.0.1:8080/ node camera-smoke.test.js
// Needs: Node + the `playwright` package with Chromium (preinstalled in Claude Code cloud sessions).
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:8080/';

(async () => {
  // Chromium switches (content_switches.cc / media_switches.cc):
  //   --use-fake-device-for-media-stream  replaces the real camera with a synthetic one
  //   --use-fake-ui-for-media-stream      skips the permission prompt by selecting the default device
  const browser = await chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  const context = await browser.newContext();
  await context.grantPermissions(['camera'], { origin: new URL(BASE_URL).origin });
  const page = await context.newPage();

  // Count getUserMedia calls from the very first script on the page.
  await page.addInitScript(() => {
    window.__gumCalls = 0;
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = (c) => { window.__gumCalls++; return original(c); };
  });

  try {
    await page.goto(BASE_URL);
    assert.equal(await page.evaluate(() => window.__gumCalls), 0, 'getUserMedia must not run before Start');

    await page.getByRole('button', { name: 'Start Camera' }).click();
    await page.getByRole('status').filter({ hasText: 'Camera on' }).waitFor();
    const live = await page.evaluate(() =>
      window.__lastStream.getVideoTracks().map(t => t.readyState));
    assert.deepEqual(live, ['live'], 'one live video track after Start');
    assert.equal(await page.evaluate(() => window.__lastStream.getAudioTracks().length), 0, 'no audio track');

    await page.getByRole('button', { name: 'Stop Camera' }).click();
    await page.getByRole('status').filter({ hasText: 'Camera off' }).waitFor();
    const ended = await page.evaluate(() => window.__lastStream.getTracks().map(t => t.readyState));
    assert.ok(ended.every(s => s === 'ended'), `all tracks ended after Stop, got ${ended}`);
    assert.equal(await page.evaluate(() => document.getElementById('video').srcObject), null, 'srcObject cleared');

    console.log('PASS camera-smoke');
  } catch (err) {
    console.error('FAIL camera-smoke:', err.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
