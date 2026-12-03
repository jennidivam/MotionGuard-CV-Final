// Usage: node test.js http://localhost:8103/ux-accessibility-designer/examples/status-indicator-demo/
// Runs four scenarios in headless Chromium: camera granted (fake device), no permission UI, NotAllowedError (stubbed), no camera device.
const { chromium } = require('playwright');
const url = process.argv[2];
const results = [];
const check = (name, pass, detail) => results.push({ name, pass: !!pass, detail });

(async () => {
  // Scenario 1: camera allowed (fake device).
  let browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  let ctx = await browser.newContext({ permissions: ['camera'] });
  let page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(url);

  const status = page.locator('#status');
  check('status region empty at load', (await status.textContent()) === '', await status.textContent());
  check('status region attributes', (await status.getAttribute('role')) === 'status' && (await status.getAttribute('aria-live')) === 'polite');
  check('indicator hidden at load', await page.locator('#cam-indicator').isHidden());
  check('no camera requested on load', (await page.evaluate(() => document.getElementById('video').srcObject)) === null);

  // Keyboard only: Tab to Start, press Enter.
  await page.keyboard.press('Tab');
  check('Tab reaches Start Camera first', (await page.evaluate(() => document.activeElement.id)) === 'start');
  const box = await page.locator('#start').boundingBox();
  check('Start target >= 44x44', box.width >= 44 && box.height >= 44, box);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('status').textContent.startsWith('Camera on'));
  check('status announces camera on', true, await status.textContent());
  check('indicator visible with text', (await page.locator('#cam-indicator').isVisible()) &&
        (await page.locator('#cam-indicator').innerText()).includes('Camera ON, detecting motion locally'));
  check('title prefixed with ●', (await page.title()).startsWith('● '), await page.title());
  check('focus moved to Stop Camera', (await page.evaluate(() => document.activeElement.id)) === 'stop');
  const focusOutline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  check('focused Stop has visible outline', focusOutline === 'solid', focusOutline);
  const live = await page.evaluate(() => document.getElementById('video').srcObject?.getVideoTracks()[0]?.readyState);
  check('video track live', live === 'live', live);

  // Esc stops.
  await page.keyboard.press('Escape');
  check('Esc: status says camera off', (await status.textContent()) === 'Camera off.', await status.textContent());
  check('Esc: all tracks ended', (await page.evaluate(() => window.__stoppedTracks)).every(s => s === 'ended'),
        await page.evaluate(() => window.__stoppedTracks));
  check('Esc: srcObject cleared', (await page.evaluate(() => document.getElementById('video').srcObject)) === null);
  check('Esc: indicator hidden, title restored', (await page.locator('#cam-indicator').isHidden()) && !(await page.title()).startsWith('●'));
  check('Esc: focus back on Start', (await page.evaluate(() => document.activeElement.id)) === 'start');

  // Reduced motion removes the pulse.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const anim = await page.evaluate(() => getComputedStyle(document.querySelector('.dot')).animationName);
  check('reduced motion: no pulse animation', anim === 'none', anim);
  check('no page errors (granted run)', errors.length === 0, errors);
  await browser.close();

  // Failure scenarios.
  //  no-permission-ui: fake camera present, no permission granted, no fake prompt (headless cannot show one).
  //  denied-stubbed:  getUserMedia replaced by a stub that rejects with NotAllowedError (tests the message mapping only;
  //                   a real permission denial could not be produced in headless Chromium, see README).
  //  no-device:       no camera device at all.
  const failCases = [
    { label: 'no-permission-ui', args: ['--use-fake-device-for-media-stream'], expect: /could not start/ },
    { label: 'denied-stubbed', args: [], expect: /turned off for this site/, stub: 'NotAllowedError' },
    { label: 'no-device', args: [], expect: /No camera was found/ },
  ];
  for (const fc of failCases) {
    browser = await chromium.launch({ args: fc.args });
    ctx = await browser.newContext();        // no camera permission granted
    if (fc.stub) await ctx.addInitScript(name => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('stub', name));
    }, fc.stub);
    page = await ctx.newPage();
    await page.goto(url);
    await page.click('#start');
    await page.waitForFunction(() => document.getElementById('error').textContent !== '', null, { timeout: 15000 })
      .catch(() => {});
    const errText = await page.locator('#error').textContent();
    const errName = await page.evaluate(() => window.__lastErrorName);
    check(`${fc.label}: error shown in role=alert`, (await page.locator('#error').getAttribute('role')) === 'alert' && errText.length > 0,
          { errName, errText });
    check(`${fc.label}: expected message`, fc.expect.test(errText), errName);
    check(`${fc.label}: plain language, no exception name in text`, !/Error\b|getUserMedia/.test(errText), errText);
    check(`${fc.label}: Start still usable, indicator hidden`,
          (await page.locator('#start').isEnabled()) && (await page.locator('#cam-indicator').isHidden()));
    await browser.close();
  }

  const passed = results.filter(r => r.pass).length;
  console.log(JSON.stringify({ passed, total: results.length, results }, null, 2));
  process.exit(passed === results.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
