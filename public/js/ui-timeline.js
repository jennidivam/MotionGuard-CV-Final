// Event library: newest first, lazy thumbnails (IntersectionObserver), review dialog, delete one, load more.
// Every object URL created here is revoked when its <img> goes away (lazy-thumbnails note). Owner: Uma.
import { COPY, fmt } from './copy.js';
import { drawReview } from './ui-overlay.js';

const PAGE = 20;

export function formatTime(ms) {
  const d = new Date(ms);
  const now = new Date();
  return d.toDateString() === now.toDateString() ? d.toLocaleTimeString() : d.toLocaleString();
}

/**
 * @param {{getConn:()=>Promise<IDBDatabase|null>, db:object, onDelete:(ev:object)=>Promise<boolean>,
 *          onCount:(n:number)=>void}} deps
 */
export function createTimeline({ getConn, db, onDelete, onCount }) {
  const list = document.getElementById('event-list');
  const emptyEl = document.getElementById('timeline-empty');
  const moreBtn = document.getElementById('btn-more');
  const heading = document.getElementById('timeline-title');
  const dlg = document.getElementById('dlg-review');
  const rTitle = document.getElementById('review-title') || document.getElementById('dlg-review-title');
  const rFrame = document.getElementById('review-frame');
  const rImg = document.getElementById('review-img');
  const rCanvas = document.getElementById('review-overlay');
  const rNoSnap = document.getElementById('review-nosnap');
  const rDetails = document.getElementById('review-details');
  const rDelete = document.getElementById('review-delete');
  const rClose = document.getElementById('review-close');
  rDelete.textContent = COPY.buttons.deleteEvent;
  rClose.textContent = COPY.buttons.close;

  const urls = new Map();     // id -> object URL shown in a card
  const events = new Map();   // id -> event record
  let oldest = null;          // startedAt of the last loaded event (paging cursor)
  let oldestId = null;        // id of that event (tie-break for same-millisecond events)
  let total = 0;
  let reviewUrl = null;
  let reviewEvent = null;
  let reviewOpener = null;

  const io = new IntersectionObserver(async (entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const li = e.target;
      io.unobserve(li);
      const id = Number(li.dataset.id);
      try {
        const conn = await getConn();
        const url = conn ? await db.getSnapshotURL(conn, id) : null;
        if (!url) continue;
        if (!li.isConnected) { URL.revokeObjectURL(url); continue; }
        urls.set(id, url);
        li.querySelector('img').src = url;
      } catch (err) { console.warn('thumbnail failed', err); }
    }
  }, { rootMargin: '200px 0px', threshold: 0 });

  const eventLabel = (ev) => fmt(COPY.timeline.eventLabel, { time: formatTime(ev.startedAt) });
  const durationText = (ev) => fmt(COPY.timeline.durationSec, { n: Math.max(1, Math.round((ev.endedAt - ev.startedAt) / 1000)) });
  const regions = (ev) => ev.boxCount ?? ev.boxes?.length ?? 0;

  function card(ev) {
    events.set(ev.id, ev);
    const li = document.createElement('li');
    li.className = 'event';
    li.dataset.id = ev.id;
    const thumb = document.createElement('button');
    thumb.type = 'button';
    thumb.className = 'thumb';
    if (ev.hasSnapshot) {
      const img = document.createElement('img');
      img.alt = fmt(COPY.timeline.thumbAlt, { time: formatTime(ev.startedAt), count: regions(ev) });
      img.width = 160; img.height = 90;
      thumb.append(img);
    } else {
      thumb.textContent = COPY.timeline.noSnapshot;
      thumb.setAttribute('aria-label', fmt(COPY.timeline.noSnapshotAlt, { time: formatTime(ev.startedAt) }));
      thumb.classList.add('no-snap');
    }
    thumb.addEventListener('click', () => openReview(ev.id, thumb));
    const body = document.createElement('div');
    body.className = 'event-body';
    const t = document.createElement('p');
    t.className = 'event-time';
    t.textContent = eventLabel(ev);
    const meta = document.createElement('p');
    meta.className = 'event-meta';
    meta.textContent = `${COPY.timeline.detailsRegions}: ${regions(ev)} · ${COPY.timeline.detailsDuration}: ${durationText(ev)}`;
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn small danger-outline';
    del.textContent = COPY.buttons.deleteEvent;
    del.setAttribute('aria-label', COPY.timeline.deleteLabel
      ? fmt(COPY.timeline.deleteLabel, { time: formatTime(ev.startedAt) })
      : `${COPY.buttons.deleteEvent} ${eventLabel(ev)}`);
    del.addEventListener('click', () => requestDelete(ev.id));
    body.append(t, meta, del);
    li.append(thumb, body);
    if (ev.hasSnapshot) io.observe(li);
    return li;
  }

  function syncEmpty() {
    const none = list.children.length === 0;
    emptyEl.hidden = !none;
    onCount(total);
  }

  function release(id) {
    const u = urls.get(id);
    if (u) { URL.revokeObjectURL(u); urls.delete(id); }
    events.delete(id);
  }

  function clear() {
    io.disconnect();
    for (const u of urls.values()) URL.revokeObjectURL(u);
    urls.clear();
    events.clear();
    list.replaceChildren();
    oldest = null; oldestId = null; total = 0;
    moreBtn.hidden = true;
    syncEmpty();
  }

  async function loadPage(first) {
    const conn = await getConn();
    if (!conn) { syncEmpty(); return; }
    const rows = await db.listEvents(conn, { limit: PAGE + 1, before: first ? Infinity : oldest, beforeId: first ? undefined : oldestId });
    const shown = rows.slice(0, PAGE);
    for (const ev of shown) list.append(card(ev));
    if (shown.length) {
      const last = shown[shown.length - 1];
      oldest = last.startedAt; oldestId = last.id;
    }
    moreBtn.hidden = rows.length <= PAGE;
    total = await db.countEvents(conn);
    syncEmpty();
  }

  async function load() { clear(); await loadPage(true); }
  moreBtn.addEventListener('click', () => loadPage(false).catch(console.error));

  /** A new event was saved: show it at the top without reloading. */
  async function addEvent(id) {
    const conn = await getConn();
    if (!conn) return;
    const ev = await db.getEvent(conn, id);
    if (!ev) return;
    list.prepend(card(ev));
    total = await db.countEvents(conn);
    syncEmpty();
  }

  async function requestDelete(id, { fromReview = false } = {}) {
    const ev = events.get(id);
    if (!ev) return;
    const li = list.querySelector(`li[data-id="${id}"]`);
    const next = li?.nextElementSibling ?? li?.previousElementSibling;
    if (!(await onDelete(ev))) {
      if (fromReview) reviewOpener?.focus();
      return;
    }
    if (li) { io.unobserve(li); li.remove(); }
    release(id);
    total = Math.max(0, total - 1);
    syncEmpty();
    const target = next?.querySelector('.event-body .btn') ?? heading;
    target.focus();
  }

  // ---- review dialog
  function drawReviewNow() {
    if (!reviewEvent || rImg.hidden) return;
    drawReview(rCanvas, rImg, reviewEvent.frameSize, reviewEvent);
  }
  new ResizeObserver(drawReviewNow).observe(rFrame);
  rImg.addEventListener('load', drawReviewNow);

  async function openReview(id, opener) {
    const ev = events.get(id);
    if (!ev) return;
    reviewEvent = ev;
    reviewOpener = opener;
    rTitle.textContent = fmt(COPY.timeline.reviewTitle, { time: formatTime(ev.startedAt) });
    rDetails.replaceChildren();
    const add = (k, v) => {
      const d = document.createElement('div');
      const dt = document.createElement('dt'); dt.textContent = k;
      const dd = document.createElement('dd'); dd.textContent = v;
      d.append(dt, dd); rDetails.append(d);
    };
    add(COPY.timeline.detailsTime, new Date(ev.startedAt).toLocaleString());
    add(COPY.timeline.detailsDuration, durationText(ev));
    add(COPY.timeline.detailsRegions, String(regions(ev)));
    add(COPY.timeline.detailsPeak, `${(ev.peakRatio * 100).toFixed(1)} %`);
    rImg.hidden = true;
    rImg.removeAttribute('src');
    rCanvas.hidden = true;
    rNoSnap.hidden = !!ev.hasSnapshot;
    rNoSnap.textContent = COPY.timeline.noSnapshot;
    dlg.showModal();
    rTitle.focus();
    if (ev.hasSnapshot) {
      try {
        const conn = await getConn();
        reviewUrl = conn ? await db.getSnapshotURL(conn, id) : null;
      } catch { reviewUrl = null; }
      if (reviewUrl && dlg.open) {
        rImg.alt = fmt(COPY.timeline.thumbAlt, { time: formatTime(ev.startedAt), count: regions(ev) });
        rImg.hidden = false;
        rCanvas.hidden = false;
        rImg.src = reviewUrl;
      } else rNoSnap.hidden = false;
    }
  }

  dlg.addEventListener('close', () => {
    if (reviewUrl) { URL.revokeObjectURL(reviewUrl); reviewUrl = null; }
    rImg.removeAttribute('src');
    reviewEvent = null;
    if (dlg.returnValue !== 'delete') reviewOpener?.focus?.();
  });
  rClose.addEventListener('click', () => dlg.close('close'));
  rDelete.addEventListener('click', () => {
    const id = reviewEvent?.id;
    dlg.close('delete');
    if (id != null) requestDelete(id, { fromReview: true });
  });

  return { load, clear, addEvent, get total() { return total; }, loadedThumbs: () => urls.size };
}
