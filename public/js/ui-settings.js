// Settings: defaults, validation, mapping to pipeline settings, and the settings panel. Owner: Uma.
import { COPY } from './copy.js';

/** Focus Zone presets (normalized rects). Order = order in the select. */
export const ZONE_PRESETS = {
  center: { x: 0.25, y: 0.25, w: 0.5, h: 0.5 },
  left: { x: 0, y: 0, w: 0.5, h: 1 },
  right: { x: 0.5, y: 0, w: 0.5, h: 1 },
  top: { x: 0, y: 0, w: 1, h: 0.5 },
  bottom: { x: 0, y: 0.5, w: 1, h: 0.5 },
};

/** Which preset key matches roi (within 0.005), 'full' for null, else 'custom'. */
export function presetFor(roi) {
  if (!roi) return 'full';
  const near = (a, b) => Math.abs(a - b) <= 0.005;
  for (const [k, r] of Object.entries(ZONE_PRESETS)) {
    if (near(roi.x, r.x) && near(roi.y, r.y) && near(roi.w, r.w) && near(roi.h, r.h)) return k;
  }
  return 'custom';
}

export const DEFAULTS = {
  sensitivity: 80, minAreaPct: 0.5, cooldownSec: 10, triggerFrames: 3, method: 'diff',
  roi: null, saveSnapshots: true, stopWhenHidden: true, procWidth: 320, fpsCap: 12,
};

/** key -> [min, max, step, unit text] */
const RANGES = {
  sensitivity: [1, 100, 1, ''],
  minAreaPct: [0.1, 10, 0.1, ' %'],
  cooldownSec: [0, 120, 1, ' s'],
  triggerFrames: [1, 10, 1, ''],
};

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

function cleanRoi(r) {
  if (!r || typeof r !== 'object') return null;
  const { x, y, w, h } = r;
  if (![x, y, w, h].every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const cx = clamp(x, 0, 1), cy = clamp(y, 0, 1);
  const cw = clamp(w, 0, 1 - cx), ch = clamp(h, 0, 1 - cy);
  return cw > 0.01 && ch > 0.01 ? { x: cx, y: cy, w: cw, h: ch } : null;
}

/** Merge saved values over defaults and force every value into its allowed range/type. */
export function sanitize(raw = {}) {
  const s = { ...DEFAULTS };
  for (const [k, [lo, hi]] of Object.entries(RANGES)) {
    const n = Number(raw[k]);
    if (raw[k] !== undefined && Number.isFinite(n)) s[k] = clamp(n, lo, hi);
  }
  s.triggerFrames = Math.round(s.triggerFrames);
  s.method = raw.method === 'mog2' ? 'mog2' : 'diff';
  s.roi = cleanRoi(raw.roi);
  if (typeof raw.saveSnapshots === 'boolean') s.saveSnapshots = raw.saveSnapshots;
  if (typeof raw.stopWhenHidden === 'boolean') s.stopWhenHidden = raw.stopWhenHidden;
  return s;
}

/** UI settings -> Contract A settings for the pipeline. */
export function toPipelineSettings(s) {
  return {
    method: s.method,
    threshold: clamp(105 - s.sensitivity, 5, 100),
    minAreaRatio: s.minAreaPct / 100,
    blurSize: 11,
    alpha: 0.05,
    dilateIterations: 2,
    roi: s.roi,
  };
}

function row(cls) { const d = document.createElement('div'); d.className = cls; return d; }
function help(id, text) { const p = document.createElement('p'); p.id = id; p.className = 'hint'; p.textContent = text; return p; }

/**
 * Build the controls into `container`.
 * @param {HTMLElement} container
 * @param {object} settings current values
 * @param {(key:string, value:*, commit:boolean)=>void} onChange commit=false while dragging a slider
 */
export function createSettingsPanel(container, settings, onChange) {
  const controls = {};
  const outs = {};
  let sensitivityWrap = null;
  const fmt = (k, v) => `${k === 'minAreaPct' ? Number(v).toFixed(1) : v}${RANGES[k][3]}`;

  for (const key of Object.keys(RANGES)) {
    const [min, max, step] = RANGES[key];
    const copy = COPY.settings[key];
    const wrap = row('setting');
    const head = row('setting-head');
    const label = document.createElement('label');
    label.htmlFor = `set-${key}`;
    label.textContent = copy.label;
    const out = document.createElement('output');
    out.htmlFor = `set-${key}`;
    out.id = `out-${key}`;
    const input = document.createElement('input');
    input.type = 'range';
    input.id = `set-${key}`;
    input.min = min; input.max = max; input.step = step;
    input.setAttribute('aria-describedby', `help-${key}`);
    input.addEventListener('input', () => {
      const v = Number(input.value);
      out.textContent = fmt(key, v);
      input.setAttribute('aria-valuetext', out.textContent);
      onChange(key, v, false);
    });
    input.addEventListener('change', () => onChange(key, Number(input.value), true));
    head.append(label, out);
    wrap.append(head, input, help(`help-${key}`, copy.help));
    if (key === 'sensitivity') {
      // MOG2 ignores sensitivity: show why.
      const note = help('note-sensitivity-mog2', COPY.settings.sensitivity.mog2Note ?? COPY.settings.method.help);
      note.hidden = true;
      note.classList.add('hint-strong');
      wrap.append(note);
      sensitivityWrap = wrap;
    }
    container.append(wrap);
    controls[key] = input;
    outs[key] = out;
  }

  // method
  {
    const copy = COPY.settings.method;
    const wrap = row('setting');
    const label = document.createElement('label');
    label.htmlFor = 'set-method';
    label.textContent = copy.label;
    const sel = document.createElement('select');
    sel.id = 'set-method';
    sel.setAttribute('aria-describedby', 'help-method');
    for (const v of ['diff', 'mog2']) {
      const o = document.createElement('option');
      o.value = v; o.textContent = copy[v];
      sel.append(o);
    }
    sel.addEventListener('change', () => { syncMethod(sel.value); onChange('method', sel.value, true); });
    wrap.append(label, sel, help('help-method', copy.help));
    container.append(wrap);
    controls.method = sel;
  }

  for (const key of ['saveSnapshots', 'stopWhenHidden']) {
    const copy = COPY.settings[key];
    const wrap = row('setting setting-check');
    const label = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.id = `set-${key}`;
    cb.setAttribute('aria-describedby', `help-${key}`);
    cb.addEventListener('change', () => onChange(key, cb.checked, true));
    const span = document.createElement('span');
    span.textContent = copy.label;
    label.append(cb, span);
    wrap.append(label, help(`help-${key}`, copy.help));
    container.append(wrap);
    controls[key] = cb;
  }

  function syncMethod(method) {
    const off = method === 'mog2';
    const input = controls.sensitivity;
    input.disabled = off;
    input.setAttribute('aria-disabled', String(off));
    input.setAttribute('aria-describedby', off ? 'help-sensitivity note-sensitivity-mog2' : 'help-sensitivity');
    sensitivityWrap.querySelector('#note-sensitivity-mog2').hidden = !off;
    sensitivityWrap.classList.toggle('is-disabled', off);
  }

  function update(s) {
    for (const key of Object.keys(RANGES)) {
      controls[key].value = s[key];
      outs[key].textContent = fmt(key, s[key]);
      controls[key].setAttribute('aria-valuetext', outs[key].textContent);
    }
    controls.method.value = s.method;
    syncMethod(s.method);
    controls.saveSnapshots.checked = s.saveSnapshots;
    controls.stopWhenHidden.checked = s.stopWhenHidden;
  }
  update(settings);
  return { update };
}
