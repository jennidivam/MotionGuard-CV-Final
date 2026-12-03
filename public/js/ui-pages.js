// Shared page helpers + the three content pages (How it works, Resources, Privacy). Owner: Uma.
// Every string comes from COPY and is set with textContent (never innerHTML).
import { COPY } from './copy.js';

// Strings Axel's copy.js does not have yet (reported as a request in the HANDOFF).
// COPY wins as soon as the key exists.
const EXTRA = {
  skip: COPY.nav?.skip ?? 'Skip to main content',
  livePreview: COPY.app?.livePreview ?? 'Live preview',
};
export const extra = (key) => EXTRA[key];

/** 'a.b.c' -> COPY.a.b.c (undefined if missing). */
export function copyAt(path) {
  return path.split('.').reduce((o, k) => (o == null ? o : o[k]), COPY);
}

/**
 * Fill elements from COPY:
 *   data-copy="group.key"        -> textContent
 *   data-copy-label="group.key"  -> aria-label  (or "extra:livePreview" for the two EXTRA strings)
 */
export function applyCopy(root = document) {
  for (const el of root.querySelectorAll('[data-copy]')) {
    let v = el.dataset.copy.startsWith('extra:') ? EXTRA[el.dataset.copy.slice(6)] : copyAt(el.dataset.copy);
    if (typeof v !== 'string' && el.dataset.copyFallback) v = copyAt(el.dataset.copyFallback);
    if (typeof v === 'string') el.textContent = v;
  }
  for (const el of root.querySelectorAll('[data-copy-label]')) {
    const key = el.dataset.copyLabel;
    const v = key.startsWith('extra:') ? EXTRA[key.slice(6)] : copyAt(key);
    if (typeof v === 'string') el.setAttribute('aria-label', v);
  }
}

/** Mark the nav link of the current page with aria-current="page". */
export function markCurrentNav() {
  const here = document.body.dataset.page || 'app';
  for (const a of document.querySelectorAll('.site-nav a[data-page]')) {
    if (a.dataset.page === here) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

/** Footer line + source link from COPY. */
export function fillFooter() {
  const link = document.getElementById('footer-source');
  if (link) {
    link.href = COPY.footer.sourceUrl;
    link.textContent = COPY.footer.source;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function sectionBlock(section) {
  const wrap = el('section', 'card prose');
  wrap.append(el('h2', null, section.heading));
  for (const p of section.paragraphs || []) wrap.append(el('p', null, p));
  if (section.list && section.list.length) {
    const ol = el('ol');
    for (const item of section.list) ol.append(el('li', null, item));
    wrap.append(ol);
  }
  return wrap;
}

function linkGroup(group, newTab) {
  const wrap = el('section', 'card prose');
  wrap.append(el('h2', null, group.heading));
  const ul = el('ul', 'link-list');
  for (const item of group.links) {
    const li = el('li');
    if (item.url) {
      const a = el('a', null, item.label);
      a.href = item.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      li.append(a, el('span', 'sr-only', ' ' + newTab));
    } else {
      li.append(el('span', 'plain-link', item.label)); // no public link: plain text
    }
    if (item.note) li.append(el('span', 'link-note', item.note));
    ul.append(li);
  }
  wrap.append(ul);
  return wrap;
}

/** Build the content of how-it-works / resources / privacy into #page-root. */
export function renderPage(name) {
  const data = COPY.pages[name];
  const root = document.getElementById('page-root');
  if (!data || !root) return;
  document.title = `${data.title} · ${COPY.app.title}`;
  const head = el('header', 'page-head');
  const h1 = el('h1', null, data.title);
  head.append(h1, el('p', 'lead', data.lead));
  root.replaceChildren(head);
  for (const s of data.sections || []) root.append(sectionBlock(s));
  for (const g of data.groups || []) root.append(linkGroup(g, data.newTab));
  if (data.externalNote) root.append(el('p', 'hint', data.externalNote));
}

function initShell() {
  applyCopy(document);
  markCurrentNav();
  fillFooter();
  const page = document.body.dataset.page;
  if (page && page !== 'app') renderPage(page);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initShell, { once: true });
else initShell();
