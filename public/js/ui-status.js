// Status line, error box, banners, toast, camera indicator, motion indicator. Owner: Uma.
// Rules (knowledge/ux-accessibility-designer/flows.md §2, §5): one polite status region, one alert region,
// textContent only, identical messages are re-announced by clearing first.
import { COPY } from './copy.js';

const $ = (id) => document.getElementById(id);

export function createStatusUI() {
  const statusEl = $('status');
  const errorEl = $('error');
  const bannerAlert = $('banner-alert');
  const bannerStatus = $('banner-status');
  const toastEl = $('toast');
  const indicator = $('cam-indicator');
  const indicatorText = $('cam-indicator-text');
  const stagePill = $('stage-pill');
  const motionEl = $('motion');
  const motionText = $('motion-state');
  const baseTitle = COPY.app.title;
  let toastTimer = 0;

  // Status queue: each message stays ~700 ms so a quick follow-up ("Event saved") does not overwrite
  // the one before it ("Camera off."). Nothing is written while an alert is showing (WCAG 4.1.3).
  const queue = [];
  let showing = false;
  function pump() {
    const text = queue.shift();
    if (text === undefined) { showing = false; return; }
    showing = true;
    statusEl.textContent = '';
    setTimeout(() => {
      statusEl.textContent = text;
      setTimeout(pump, 700);
    }, 60);
  }
  /** @param {string} text @param {{replace?:boolean}} [opts] replace = drop queued stale messages first */
  function say(text, { replace = false } = {}) {
    if (replace) queue.length = 0;
    if (errorEl.childElementCount > 0 || bannerAlert.childElementCount > 0) return;
    if (queue[queue.length - 1] === text) return;
    if (queue.length >= 3) queue.splice(0, queue.length - 2); // never fall far behind real time
    queue.push(text);
    if (!showing) pump();
  }

  function clearError() { errorEl.replaceChildren(); }

  /**
   * Blocking error (role=alert).
   * @param {{message:string, fix?:string[]}} info
   * @param {{code?:string, reload?:boolean, retry?:Function}} [opts] technical code goes into a <details>
   */
  function showError(info, { code, reload = false, retry = null } = {}) {
    const nodes = [];
    const p = document.createElement('p');
    p.textContent = info.message;
    nodes.push(p);
    if (info.fix && info.fix.length) {
      const ul = document.createElement('ul');
      for (const line of info.fix) {
        const li = document.createElement('li');
        li.textContent = line;
        ul.append(li);
      }
      nodes.push(ul);
    }
    if (code) {
      const d = document.createElement('details');
      const s = document.createElement('summary');
      s.textContent = COPY.errors.technicalDetails;
      const c = document.createElement('code');
      c.textContent = String(code);
      d.append(s, c);
      nodes.push(d);
    }
    if (reload) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn small';
      b.textContent = COPY.buttons.reload;
      b.addEventListener('click', () => location.reload());
      nodes.push(b);
    }
    if (retry) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn small';
      b.textContent = COPY.buttons.retry;
      b.addEventListener('click', retry);
      nodes.push(b);
    }
    errorEl.replaceChildren();
    setTimeout(() => errorEl.replaceChildren(...nodes), 30); // new node after clear: always announced
  }

  /**
   * Persistent banner. kind 'alert' (blocks something) or 'status' (FYI).
   * @param {'alert'|'status'} kind
   * @param {string|null} text null clears
   * @param {{reload?:boolean}} [opts]
   */
  function banner(kind, text, { reload = false } = {}) {
    const el = kind === 'alert' ? bannerAlert : bannerStatus;
    if (text == null) { el.replaceChildren(); return; }
    const p = document.createElement('p');
    p.textContent = text;
    const nodes = [p];
    if (reload) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn small';
      b.textContent = COPY.buttons.reload;
      b.addEventListener('click', () => location.reload());
      nodes.push(b);
    }
    el.replaceChildren(...nodes);
  }

  /** Visual-only confirmation (aria-hidden): the live region carries the announcement. */
  function toast(text) {
    toastEl.textContent = text;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 3200);
  }

  /**
   * Camera indicator: dot + text in the header and a pill on the video, plus the title prefix.
   * @param {null|'camera'|'demo'} mode
   */
  function setIndicator(mode) {
    if (!mode) {
      indicator.hidden = true;
      stagePill.hidden = true;
      indicator.dataset.mode = '';
      document.title = baseTitle;
      return;
    }
    const text = mode === 'camera' ? COPY.indicator.cameraOnLong : COPY.indicator.demoOn;
    indicator.dataset.mode = mode;
    indicatorText.textContent = text;
    indicator.hidden = false;
    stagePill.dataset.mode = mode;
    stagePill.textContent = (mode === 'camera' ? COPY.indicator.titlePrefix : '') + (mode === 'camera' ? COPY.indicator.cameraOn : COPY.indicator.demoOn);
    stagePill.hidden = false;
    document.title = (mode === 'camera' ? COPY.indicator.titlePrefix : '') + baseTitle;
  }

  /** @param {'idle'|'watching'|'warmup'|'detected'} state */
  function setMotion(state) {
    if (motionEl.dataset.state === state && motionText.textContent) return;
    motionEl.dataset.state = state;
    const fallback = { detected: COPY.motion.detected, watching: COPY.motion.watching, warmup: COPY.motion.warmup, idle: COPY.motion.idle };
    motionText.textContent = COPY.motion.values?.[state] ?? fallback[state];
  }

  return { say, showError, clearError, banner, toast, setIndicator, setMotion };
}
