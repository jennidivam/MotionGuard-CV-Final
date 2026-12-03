// Lazy thumbnail list: load a snapshot only when its card scrolls into view,
// and revoke every object URL when its <img> goes away.

export function createThumbList(listEl, { getBlob, rootMargin = '100px 0px' } = {}) {
  const urls = new Map();            // id -> object URL currently shown
  const io = new IntersectionObserver(onIntersect, { root: listEl, rootMargin, threshold: 0 });

  async function onIntersect(entries) {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const li = entry.target; io.unobserve(li);
      const id = li.dataset.id;
      const blob = await getBlob(id);          // e.g. read snapshot from IndexedDB
      if (!li.isConnected || !blob) continue;  // removed while loading
      const url = URL.createObjectURL(blob);
      urls.set(id, url);
      li.querySelector('img').src = url;
    }
  }

  function render(items) {                    // items: [{ id, label }]
    clear();
    for (const it of items) {
      const li = document.createElement('li');
      li.dataset.id = it.id;
      const img = document.createElement('img');
      img.width = 160; img.height = 120;       // fixed size: no layout shift
      img.alt = it.label;
      li.append(img);
      listEl.append(li);
      io.observe(li);
    }
  }

  function remove(id) {
    const li = listEl.querySelector(`li[data-id="${CSS.escape(String(id))}"]`);
    if (li) { io.unobserve(li); li.remove(); }
    const url = urls.get(id);
    if (url) { URL.revokeObjectURL(url); urls.delete(id); }
  }

  function clear() {
    for (const url of urls.values()) URL.revokeObjectURL(url);
    urls.clear();
    io.disconnect();
    listEl.replaceChildren();
  }

  return { render, remove, clear, loadedCount: () => urls.size };
}
