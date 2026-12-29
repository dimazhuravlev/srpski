/* Сайт: загружает уроки и запускает приложение. Файлы уроков запакованы, чтобы их не находил поиск по репозиторию;
   ключ лежит здесь же, поэтому это не защита: сайт открывается всем, у кого есть адрес. */
(() => {
  const K = 'V_LNi0NdtCJuDVLM4c_3zQ', main = document.getElementById('main');
  const bytes = k => Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/') + '=='), c => c.charCodeAt(0));
  let aes;
  const open = async (u, o) => { const r = await fetch(u, o); if (!r.ok) throw new Error('net'); const b = new Uint8Array(await r.arrayBuffer()); return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, aes, b.subarray(12)); };
  const cache = new Map();
  window.AUDIO = p => { if (!cache.has(p)) cache.set(p, open(p).then(b => URL.createObjectURL(new Blob([b], { type: 'audio/mp4' }))).catch(e => { cache.delete(p); throw e; })); return cache.get(p); };
  const script = u => new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = no; document.body.append(s); });
  async function start() {
    try {
      aes = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', bytes(K)), 'AES-GCM', false, ['decrypt']);
      window.LESSONS = JSON.parse(new TextDecoder().decode(await open('lessons.bin', { cache: 'no-cache' })));
    } catch {
      main.innerHTML = '<h1>Уроки не загрузились</h1><p class="mute">Проверьте интернет и попробуйте ещё раз.</p><button class="main">Обновить</button>';
      main.querySelector('button').onclick = () => location.reload(); return;
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    await script('app.js');
    // озвучка трёх последних уроков заранее, чтобы работало без сети
    const all = [...new Set(JSON.stringify(window.LESSONS.filter(l => l.cards).slice(-3)).match(/a\/[0-9a-f]{20}\.bin/g) || [])];
    for (const u of all) await fetch(u).catch(() => {});
  }
  // старые ссылки с кодом продолжают работать
  if (/k=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.hash.replace(/\/?k=[A-Za-z0-9_-]*/, ''));
  try { localStorage.removeItem('sr.key'); } catch {}
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  start();
})();
