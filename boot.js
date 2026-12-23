/* Сайт: берёт ключ из личной ссылки (#k=...), расшифровывает уроки и запускает приложение. Ключ на сервер не уходит. */
(() => {
  const get = () => { try { return localStorage.getItem('sr.key'); } catch { return null; } };
  const put = k => { try { localStorage.setItem('sr.key', k); } catch {} };
  const find = s => (String(s).match(/k=([A-Za-z0-9_-]{22})/) || String(s).trim().match(/^([A-Za-z0-9_-]{22})$/) || [])[1];
  const bytes = k => Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/') + '=='), c => c.charCodeAt(0));
  const main = document.getElementById('main');
  let aes, code;
  const open = async u => { const r = await fetch(u); if (!r.ok) throw new Error('net'); const b = new Uint8Array(await r.arrayBuffer()); return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, aes, b.subarray(12)); };
  const cache = new Map();
  window.AUDIO = p => { if (!cache.has(p)) cache.set(p, open(p).then(b => URL.createObjectURL(new Blob([b], { type: 'audio/mp4' }))).catch(e => { cache.delete(p); throw e; })); return cache.get(p); };
  // Ключ остаётся в адресе, чтобы ярлык на домашнем экране открывался сразу.
  window.KEEP_KEY = () => { const h = location.hash.replace(/\/?k=[A-Za-z0-9_-]{22}/, '').replace(/^#?/, '') || 'today'; history.replaceState(null, '', `#${h}/k=${code}`); };
  const script = u => new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = no; document.body.append(s); });
  function ask(msg) {
    document.body.classList.add('session'); // меню до входа не нужно
    main.innerHTML = `<h1>Личная страница</h1><p class="mute">${msg}</p><form><p><input name="k" aria-label="Личная ссылка или код" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Личная ссылка или код"></p><button class="main">Открыть</button></form>`;
    main.querySelector('form').onsubmit = e => { e.preventDefault(); const k = find(e.target.k.value); k ? start(k) : ask('Код не подошёл. Вставьте ссылку целиком.'); };
  }
  async function start(k) {
    try {
      code = k; aes = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', bytes(k)), 'AES-GCM', false, ['decrypt']);
      window.LESSONS = JSON.parse(new TextDecoder().decode(await open('lessons.bin')));
    } catch (e) { return ask(e.message === 'net' || e instanceof TypeError ? 'Не удалось загрузить уроки. Проверьте интернет и попробуйте ещё раз.' : 'Код не подошёл. Вставьте ссылку целиком.'); }
    put(k); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    await script('app.js');
    // озвучка трёх последних уроков заранее, чтобы работало без сети
    const all = [...new Set(JSON.stringify(window.LESSONS.slice(-3)).match(/a\/[0-9a-f]{20}\.bin/g) || [])];
    for (const u of all) await fetch(u).catch(() => {});
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const k = find(location.hash) || get(); k ? start(k) : ask('Откройте её по своей личной ссылке или вставьте ссылку сюда.');
})();
