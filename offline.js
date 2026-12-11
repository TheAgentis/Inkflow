/* Each completed chapter owns its cache so removal never affects other downloads. */
const AilisOffline = (() => {
  const key = 'ailis_downloads_v1';
  const list = () => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } };
  const chapterId = (manga, chapter) => manga.id + '|' + chapter.src + ':' + chapter.rawId;
  let busy = false;
  async function save(manga, chapter, chapters, urls, progress) {
    if (busy) throw new Error('A download is already running.');
    if (!('caches' in window) || !window.isSecureContext) throw new Error('Downloads require the HTTPS site.');
    const id = chapterId(manga, chapter);
    if (list().some(x => x.id === id)) return;
    if (!urls.length || urls.some(u => u.startsWith('blob:'))) throw new Error('Load the online chapter first.');
    busy = true;
    const name = 'ailis-chapter-' + encodeURIComponent(id);
    try {
      const cache = await caches.open(name);
      for (let i = 0; i < urls.length; i++) {
        const response = await fetch(urls[i], { signal: AbortSignal.timeout(30000) });
        if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw new Error('Page ' + (i + 1) + ' did not download.');
        await cache.put(urls[i], response);
        progress(i + 1, urls.length);
      }
      const rows = list();
      rows.push({ id, name, manga, chapter, chapters, urls, saved: Date.now() });
      localStorage.setItem(key, JSON.stringify(rows));
    } catch (error) { await caches.delete(name); throw error; }
    finally { busy = false; }
  }
  async function remove(id) {
    const row = list().find(x => x.id === id);
    if (!row) return;
    await caches.delete(row.name);
    localStorage.setItem(key, JSON.stringify(list().filter(x => x.id !== id)));
  }
  async function pages(row) {
    const cache = await caches.open(row.name), result = [];
    try {
      for (const url of row.urls) {
        const response = await cache.match(url);
        if (!response) throw new Error('Saved pages were removed by the browser. Download the chapter again.');
        result.push(URL.createObjectURL(await response.blob()));
      }
      return result;
    } catch (error) { result.forEach(URL.revokeObjectURL); throw error; }
  }
  return { list, save, remove, pages, chapterId };
})();
