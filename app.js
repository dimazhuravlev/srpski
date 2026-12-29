(() => {
  const L = (window.LESSONS || []).slice().sort((a, b) => a.id < b.id ? 1 : -1); // свежие сверху
  const CARDS = L.flatMap(l => l.cards.map(c => ({ ...c, id: l.id + '/' + c.id, lesson: l })));
  const $ = s => document.querySelector(s), main = $('#main');
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  let st = load('sr.state', {}), script = load('sr.script', 'mix'), S = null;
  const now = () => Date.now();
  const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);
  const scr = key => script === 'mix' ? ((hash(key || '') & 1) ? 'lat' : 'cyr') : script;
  const sr = (s, key) => `<span class="sr" lang="${scr(key || s) === 'lat' ? 'sr-Latn' : 'sr-Cyrl'}">${E.render(s, scr(key || s))}</span>`;
  const txt = s => E.esc(s).replace(/(.)'/g, '<u>$1</u>'); // пояснения: ударение подчёркнуто
  const esc = E.esc, mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const pl = (n, a, b, c) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? a : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? b : c}`;
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

  /* звук */
  // Один элемент на всё: iOS разрешает звук только элементу, который хоть раз запустили касанием.
  const au = new Audio(); let turn = 0, unlocked = false;
  const url = p => window.AUDIO ? window.AUDIO(p) : p; // на сайте озвучка зашифрована, см. boot.js
  const silence = () => { const b = new Uint8Array(844), v = new DataView(b.buffer), w = (o, t) => [...t].forEach((c, i) => b[o + i] = c.charCodeAt(0)); w(0, 'RIFF'); v.setUint32(4, 836, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, 800, true); b.fill(128, 44); return URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); };
  addEventListener('click', () => { if (unlocked || !window.AUDIO) return; unlocked = true; au.src = silence(); au.play().catch(() => { unlocked = false; }); }, true);
  async function play(p) {
    const t = ++turn; au.pause();
    try { const u = await url(p); if (t !== turn) return; au.src = u; await au.play(); } catch {}
  }
  const src = c => c.audio && c.audio;

  /* отклик на касание: Android вибрирует, iPhone даёт один щелчок системного переключателя */
  const SWITCH = 'switch' in HTMLInputElement.prototype;
  const buzz = p => { try { if (navigator.vibrate) navigator.vibrate(p); } catch {} };
  const TAP = 10, GOOD = [14, 70, 22], WRONG = 70;
  if (SWITCH) {
    document.body.insertAdjacentHTML('beforeend', '<input id="hp" type="checkbox" switch tabindex="-1" aria-hidden="true">');
    const wrap = () => document.querySelectorAll('button').forEach(b => { if (!b.querySelector('.hp')) b.insertAdjacentHTML('beforeend', '<label class="hp" for="hp" aria-hidden="true"></label>'); });
    new MutationObserver(wrap).observe(document.body, { childList: true, subtree: true }); wrap();
  }

  /* экраны */
  function today() {
    const p = E.plan(CARDS, st, now()), seen = CARDS.filter(c => st[c.id]), warm = E.warmup(CARDS, st, now());
    const due = p.filter(c => st[c.id]).length, nw = p.length - due;
    const last = L[0];
    if (!last) { main.innerHTML = '<h1>Уроков пока нет</h1>'; return; }
    const next = seen.length && Math.min(...seen.map(c => st[c.id].due));
    const tags = {}; CARDS.forEach(c => { const t = tags[c.tag] ||= { n: 0, ok: 0 }; t.n++; const x = st[c.id]; if (x && x.s >= 7) t.ok++; });
    main.innerHTML = p.length
      ? `<h1>${pl(p.length, 'карточка', 'карточки', 'карточек')} на сегодня</h1>
         <p class="mute">${[due && pl(due, 'повторение', 'повторения', 'повторений'), nw && `${nw} ${nw % 10 === 1 && nw % 100 !== 11 ? 'новая' : 'новых'}`].filter(Boolean).join(' и ')}. Примерно ${Math.max(2, Math.round(p.length * .4))} мин.</p>
         <button class="main" data-go="plan">Начать</button>`
      : `<h1>На сегодня всё</h1><p class="mute">Следующее повторение ${new Date(next || now()).toLocaleDateString('ru', { weekday: 'long', day: 'numeric', month: 'long' })}.</p>`;
    const hw = hwNext(); main.innerHTML += (hw ? `<div style="margin-top:16px">${hwLink(hw)}</div>` : '') + (warm.length >= 4 ? `<p style="margin-top:12px"><button class="sec" data-go="warm">Разминка перед уроком, 3 мин</button></p>` : '')
      + `<h2>Что уже держится</h2><div>${Object.entries(tags).map(([t, x]) => `<div class="skill"><span>${esc(t)}</span><div class="bar"><i style="width:${100 * x.ok / x.n}%"></i></div><small class="mute">${x.ok} из ${x.n}</small></div>`).join('')}</div>
      <h2>Последний урок</h2><p><a href="#lesson/${last.id}" style="color:inherit">${esc(last.title)}</a></p><p class="mute">${esc(last.summary)}</p>`;
  }
  const legend = () => `<div class="legend"><span><b class="soft">ћ ђ љ њ</b> мягкие</span><span><b class="hard">ч џ</b> твёрдые</span><span class="sr"><b class="st">а</b> ударение</span></div>`;

  /* домашка */
  const hwDone = id => load('sr.hw', {})[id];
  const hwWhen = h => new Date(h.due).toLocaleString('ru', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const hwNext = () => L.find(l => l.homework && !hwDone(l.id) && +new Date(l.homework.due) > now() - E.DAY);
  const hwLink = l => `<a class="panel hw" href="#hw/${l.id}"><h3>Домашка${hwDone(l.id) ? ': отправлена' : ''}</h3><span class="mute">Срок: ${hwWhen(l.homework)}</span></a>`;
  function homework(id) {
    const l = L.find(x => x.id === id), h = l && l.homework; if (!h) return lessons();
    const cyr = s => `<span class="sr" lang="sr-Cyrl">${E.render(s, script === 'lat' ? 'lat' : 'cyr')}</span>`;
    main.innerHTML = `<h1>Домашка</h1><p>${esc(h.task)}</p><p class="mute">Срок: ${hwWhen(h)}</p>
      <h2>Слова</h2>
      ${(h.groups || []).map((g, i) => `<div class="panel"><h3>${esc(g.title)}</h3><div class="words">${g.items.map((x, j) => `<button class="word" data-word="${i}.${j}" data-id="${l.id}">${cyr(x.sr)}</button>`).join('')}</div><p class="mute" id="w${i}" aria-live="polite">&nbsp;</p></div>`).join('')}
      ${legend()}
      ${h.text ? `<h2>Текст</h2><div class="panel">${h.text.map(x => `<div class="pair" style="margin-bottom:14px"><div>${cyr(x.sr)}<br><small class="mute">${esc(x.ru)}</small></div>${playBtn(l, x)}</div>`).join('')}</div>` : ''}
      <p><a href="#lesson/${l.id}" style="color:inherit">Рассказ о себе, раздел в уроке</a></p>
      <button class="main" data-hw="${l.id}">${hwDone(l.id) ? 'Вернуть в работу' : 'Отправлено преподавателю'}</button>`;
  }
  function lessons() {
    main.innerHTML = `<h1>Уроки</h1><ul class="list">${L.map(l => `<li><a href="#lesson/${l.id}" style="color:inherit;text-decoration:none;display:block"><h3>${l.n}. ${esc(l.title)}</h3><span class="mute">${new Date(l.id.slice(0, 10) + 'T12:00').toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric' })} ${esc(l.summary)}</span></a></li>`).join('')}</ul>
      <h2>Прогресс</h2><div class="row"><button class="sec" data-copy>Скопировать</button><button class="sec" data-paste>Вставить</button></div><p class="mute" id="moved" aria-live="polite" style="margin-top:12px"></p>`;
  }
  /* перенос прогресса в другую установку: текстом через буфер обмена */
  const moved = t => { const p = $('#moved'); if (p) p.textContent = t; };
  const count = o => CARDS.filter(c => o[c.id]).length;
  async function copyProgress() {
    const n = count(st); if (!n) return moved('Копировать пока нечего');
    const t = JSON.stringify({ srpski: 1, state: st, hw: load('sr.hw', {}), script });
    try { await navigator.clipboard.writeText(t); moved(`Скопировано: ${pl(n, 'карточка', 'карточки', 'карточек')}`); }
    catch { prompt('Скопируйте этот текст', t); }
  }
  async function pasteProgress() {
    let t = ''; try { t = await navigator.clipboard.readText(); } catch { t = prompt('Вставьте скопированный текст') || ''; }
    if (!t) return;
    let o; try { o = JSON.parse(t); } catch {}
    if (!o || o.srpski !== 1 || !o.state || typeof o.state !== 'object') return moved('Это не прогресс. Сначала нажмите «Скопировать» в старом приложении');
    st = E.merge(st, o.state); save('sr.state', st); save('sr.hw', { ...o.hw, ...load('sr.hw', {}) });
    if (['mix', 'cyr', 'lat'].includes(o.script)) { script = o.script; save('sr.script', script); mark(); }
    moved(`Готово, в прогрессе ${pl(count(st), 'карточка', 'карточки', 'карточек')}`);
  }
  const playBtn = (l, x) => x.audio ? `<button class="play mini" data-src="${x.audio}" aria-label="Послушать">▶</button>` : '';
  const mistakeLi = (l, m) => `<li><div class="pair"><div>${m.said ? `<span class="said">${esc(script === 'lat' ? E.toLatin(m.said) : m.said)}</span> ` : ''}<strong>${m.right ? sr(m.right, 'm' + m.right) : esc(m.title)}</strong></div>${l.video && m.t != null ? `<button class="play mini" data-seek="${m.t}" data-lesson="${l.id}">${mmss(m.t)}</button>` : ''}</div><p class="mute" style="margin:4px 0 0">${txt(m.why)}</p></li>`;
  function lesson(id) {
    const l = L.find(x => x.id === id); if (!l) return lessons();
    const dlg = d => `<div class="panel"><div class="pair" style="margin-bottom:12px"><h3>${esc(d.title)}</h3>${d.isNew ? '<span class="tag">новое</span>' : ''}</div><div class="dlg">${d.lines.map((x, i) => `<div class="pair ${(x.side ? x.side === 'b' : i % 2) ? 'me' : ''}"><div><p>${sr(x.sr, d.title)}</p><p class="mute"><small>${esc(x.ru)}</small></p></div>${playBtn(l, x)}</div>`).join('')}</div></div>`;
    main.innerHTML = `<h1>${esc(l.title)}</h1><p class="mute">${esc(l.summary)}</p>
      <button class="main" data-go="lesson" data-id="${l.id}">Пройти карточки урока (${l.cards.length})</button>${l.homework ? `<div style="margin-top:16px">${hwLink(l)}</div>` : ''}
      <h2>Что исправить</h2><ul class="list">${l.mistakes.map(m => mistakeLi(l, m)).join('')}</ul>
      <h2>Правила урока</h2>${l.rules.map(r => `<details><summary>${esc(r.title)}</summary>${r.body.split('\n\n').map(p => `<p>${txt(p)}</p>`).join('')}<ul class="list">${r.examples.map(x => `<li class="pair"><span>${sr(x.sr)} <span class="mute">${esc(x.ru || '')}</span></span>${playBtn(l, x)}</li>`).join('')}</ul></details>`).join('')}
      ${l.words && l.words.length ? `<h2>Слова</h2><details><summary>Слова урока (${l.words.length})</summary><ul class="list">${l.words.map(x => `<li class="pair"><span>${sr(x.sr, 'word')} <span class="mute">${esc(x.ru)}</span></span>${playBtn(l, x)}</li>`).join('')}</ul></details>` : ''}
      <h2>Диалоги</h2>${l.dialogues.map(dlg).join('')}
      <h2>О себе</h2><div class="panel">${l.about.map(x => `<div class="pair" style="margin-bottom:10px"><div>${sr(x.sr, 'about')}<br><small class="mute">${esc(x.ru)}</small></div>${playBtn(l, x)}</div>`).join('')}</div>
      <h2>Спросить на следующем уроке</h2><ul>${l.ask.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      ${l.slides ? `<h2>Презентация</h2><p><a href="${esc(l.slides)}" target="_blank" rel="noopener" style="color:inherit">Открыть в Google Slides</a></p>` : ''}${l.video ? `<h2>Запись</h2><video id="v" controls preload="none" playsinline src="../${encodeURIComponent(l.video)}"></video><div>${l.chapters.map(c => `<button class="chap" data-seek="${c.t}"><span>${mmss(c.t)}</span>${esc(c.title)}</button>`).join('')}</div>` : ''}${legend()}`;
  }
  function mistakes() {
    main.innerHTML = `<h1>Мои ошибки</h1>` + (() => {
      const all = L.flatMap(l => l.mistakes.map(m => ({ l, m, ok: (() => { const c = CARDS.filter(c => c.lesson === l && c.mistake === m.id); return c.length && c.every(c => st[c.id] && st[c.id].s >= 7); })() })));
      const part = (t, a) => a.length ? `<h2>${t}</h2><ul class="list">${a.map(x => mistakeLi(x.l, x.m)).join('')}</ul>` : '';
      return part('В работе', all.filter(x => !x.ok)) + part('Уже держатся', all.filter(x => x.ok));
    })();
  }

  /* занятие */
  function start(list) { if (!list.length) return; document.body.classList.add('session'); S = { q: list, i: 0, total: list.length, miss: [], done: 0 }; card(); }
  const TASK = { say: 'Как это по-сербски?', ear: 'Что вы слышите?', listen: 'Что вам сказали?', choice: 'Что подходит?', build: 'Соберите фразу', fix: 'Как сказать правильно?', talk: 'Как вы ответите?' };
  const big = (html, raw) => `<p class="big">${html}</p>`;
  const tiles = (w, k) => { S.words = shuffle(w); S.line = []; return `<div class="chips line" id="line"></div><div class="chips" id="bank">${S.words.map((w, i) => `<button class="chip" data-chip="${i}">${sr(w, k)}</button>`).join('')}</div>`; };
  const FORGOT_MSG = 'Карточка вернётся чуть позже', FORGOT = '<button class="sec" data-forgot>Не помню</button>', RECALL = ['say', 'talk', 'fix'];
  function help() { // не помню или не могу говорить: то же задание, но касаниями
    const c = S.q[S.i], h = E.help(c, CARDS); if (S.open || S.help) return; S.help = true;
    if (h.options) { S.opts = shuffle(h.options); S.right = c.sr; }
    $('#ans').insertAdjacentHTML('beforebegin', `<div id="help">${h.options ? `<div class="opts">${S.opts.map((o, i) => `<button class="opt" data-opt="${i}">${sr(o, S.k)}</button>`).join('')}</div>` : tiles(h.words, S.k)}</div>`);
    $('.task').textContent = h.options ? 'Выберите ответ' : c.type === 'talk' ? 'Соберите ответ из слов' : 'Соберите фразу из слов';
    $('#foot').innerHTML = h.options ? `<div class="duo one">${FORGOT}</div>` : `<div class="duo">${FORGOT}<button class="main" data-check disabled>Проверить</button></div>`;
    $('#foot').scrollIntoView({ block: 'end' });
  }
  function card() {
    const c = S.q[S.i]; if (!c) return finish();
    if (window.AUDIO) S.q.slice(S.i, S.i + 4).forEach(x => x.audio && Promise.resolve(url(src(x))).catch(() => {}));
    S.open = false; S.help = false; S.right = c.answer;
    const k = c.id + (st[c.id]?.n || 0);
    let body = '', foot = '';
    if (c.type === 'say') body = big(esc(c.ru), c.ru) + (c.hint ? `<p class="mute">${esc(c.hint)}</p>` : '');
    if (c.type === 'talk') body = big(sr(c.q, k), c.q) + `<p class="mute">${esc(c.ru)}</p>`;
    if (c.type === 'fix') body = big(`<span class="said">${esc(c.said)}</span>`, c.said) + `<p class="mute">${esc(c.ru)}</p>`;
    if (c.type === 'ear') { S.opts = shuffle(c.pair); body = `<p><button class="play" data-src="${src(c)}">▶ Ещё раз</button></p><div class="opts two">${S.opts.map((o, i) => `<button class="opt" data-opt="${i}">${sr(o, k)}</button>`).join('')}</div>`; }
    if (c.type === 'listen') { S.opts = shuffle(c.options); body = `<p><button class="play" data-src="${src(c)}">▶ Ещё раз</button></p><div class="opts">${S.opts.map((o, i) => `<button class="opt" data-opt="${i}">${esc(o)}</button>`).join('')}</div>`; }
    if (c.type === 'choice') { S.opts = shuffle(c.options); body = big(sr(c.text, k).replace('___', '<span class="gap">&nbsp;</span>'), c.text) + `<p class="mute">${esc(c.ru)}</p><div class="opts">${S.opts.map((o, i) => `<button class="opt" data-opt="${i}">${sr(o, k)}</button>`).join('')}</div>`; }
    if (c.type === 'build') { body = big(esc(c.ru), c.ru) + tiles([...E.words(c.sr), ...(c.extra || [])], k); }
    if (RECALL.includes(c.type)) foot = `<div class="row" style="margin-bottom:12px"><button class="play" data-help>${E.words(c.sr).length < 3 ? 'Выбрать из вариантов' : 'Собрать из слов'}</button></div><div class="duo">${FORGOT}<button class="main" data-show>Показать ответ</button></div>`;
    if (c.type === 'build') foot = `<div class="duo">${FORGOT}<button class="main" data-check disabled>Проверить</button></div>`;
    main.innerHTML = `<div class="top"><button data-exit>Закрыть</button><div class="bar"><i style="width:${100 * S.done / S.total}%"></i></div><small class="mute">${Math.min(S.done + 1, S.total)} / ${S.total}</small></div>
      <div class="stage"><p class="task">${TASK[c.type]}${c.isNew ? ' <span class="tag">новое</span>' : ''}</p>${body}<div id="ans" aria-live="polite"></div></div><div id="foot">${foot}</div>`;
    if (c.type === 'ear' || c.type === 'listen') play(src(c));
    S.k = k;
  }
  const icon = (c, d) => `<svg class="${c}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12"/><path d="${d}"/></svg>`;
  const YES = icon('yes', 'M7 12.5l3.4 3.4L17 9'), NO = icon('nope', 'M8 8l8 8M16 8l-8 8');
  function answer(ok, verdict) { // ok: null = оценивает себя сам
    const c = S.q[S.i]; if (S.open) return; S.open = true;
    if ($('#bank')) $('#bank').hidden = true; if (verdict === FORGOT_MSG && $('#line')) $('#line').hidden = true;
    const full = big(sr(c.sr, S.k), c.sr);
    const heard = c.type === 'ear' || c.type === 'listen'; // у заданий на слух кнопка уже есть сверху
    const manual = ok === null; if (!manual && verdict !== FORGOT_MSG) buzz(ok ? GOOD : WRONG);
    $('#ans').innerHTML = `<div class="${manual ? 'ans' : ''}">${manual ? '' : `<p class="verdict ${ok ? 'ok' : verdict ? 'mute' : 'no'}">${ok ? YES : verdict ? '' : NO}<span>${verdict || (ok ? 'Верно' : 'Неверно')}</span></p>`}${full}
      ${c.type === 'ear' && c.ru ? `<p>${esc(c.ru)}</p>` : c.type === 'listen' ? `<p>${esc(c.answer)}</p>` : ''}${c.note ? `<p class="mute">${txt(c.note)}</p>` : ''}
      ${c.audio && !heard ? `<div class="row"><button class="play" data-src="${src(c)}">▶ Послушать</button></div>` : ''}</div>`;
    const g = manual ? [[1, 'Нет'], [2, 'С трудом'], [3, 'Да']] : null;
    $('#foot').innerHTML = manual ? `<p class="mute" style="margin-bottom:8px">Вспомнили?</p><div class="grades">${g.map(([n, a]) => `<button data-grade="${n}">${a}</button>`).join('')}</div>` : `<button class="main" data-grade="${ok ? (S.help ? 2 : 3) : 1}">Дальше</button>`;
    if (c.audio && !heard) play(src(c));
    (manual ? $('#foot .grades button:last-child') : $('#foot .main')).focus({ preventScroll: true });
    $('#foot').scrollIntoView({ block: 'end' });
  }
  function grade(g) {
    const c = S.q[S.i], { lesson, ...x } = c, prev = st[c.id];
    if (!c.again) st[c.id] = { ...E.review(prev, g, now()), first: prev?.first || now() };
    save('sr.state', st);
    if (g === 1) { if (!S.miss.some(m => m.id === c.id)) S.miss.push(c); S.q.splice(Math.min(S.q.length, S.i + 5), 0, { ...c, again: true }); } // вернуть в этом же занятии
    else S.done++;
    S.i++; card();
  }
  function finish() {
    const m = S.miss; S = null; document.body.classList.remove('session');
    const tomorrow = CARDS.filter(c => st[c.id] && st[c.id].due <= E.dayStart(now()) + 2 * E.DAY - 1).length;
    main.innerHTML = `<h1>Готово</h1><p class="mute">${tomorrow ? `Завтра вернутся ${pl(tomorrow, 'карточка', 'карточки', 'карточек')}.` : 'Завтра повторений нет.'}</p>
      ${m.length ? `<h2>Не далось сегодня</h2><ul class="list">${m.map(c => `<li class="pair"><span>${sr(c.sr)}<br><small class="mute">${esc(c.ru || c.answer || '')}</small></span>${c.audio ? `<button class="play mini" data-src="${src(c)}" aria-label="Послушать">▶</button>` : ''}</li>`).join('')}</ul>` : ''}
      <p style="margin-top:24px"><button class="main" data-home>На главную</button></p>`;
  }

  /* сжатие под пальцем: короткое касание тоже успевает сыграть, а если экран сменился, возврат доигрывает новая кнопка на том же месте */
  const PRESS = 'button,nav a,.hw,.list a,summary'; let held = null;
  document.addEventListener('pointerdown', e => {
    const el = e.button ? null : e.target.closest(PRESS); if (!el || el.disabled) return;
    letGo(); el.classList.add('press'); held = { el, t: e.timeStamp, x: e.clientX, y: e.clientY };
  });
  function letGo(e) {
    const h = held; if (!h) return; held = null;
    setTimeout(() => {
      if (!h.el.isConnected && h.el.matches('.main')) {
        const n = document.elementFromPoint(h.x, h.y)?.closest('button.main');
        if (n) { n.style.transition = 'none'; n.classList.add('press'); n.offsetWidth; n.style.transition = ''; n.classList.remove('press'); }
      }
      if (held?.el !== h.el) h.el.classList.remove('press');
    }, e ? Math.max(40, 110 - (e.timeStamp - h.t)) : 0);
  }
  ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, letGo)); addEventListener('blur', () => letGo());

  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (!('opt' in b.dataset || 'check' in b.dataset)) buzz(TAP); // на ответ отклик свой, см. answer
    if ('copy' in b.dataset) return copyProgress(); if ('paste' in b.dataset) return pasteProgress(); // буфер доступен только сразу после касания
    if (SWITCH && e.isTrusted) setTimeout(() => b.isConnected && press(b)); else press(b); // щелчок пропадёт, если перерисовать экран сразу
  });
  function press(b) {
    const d = b.dataset;
    if ('script' in d) { script = { mix: 'cyr', cyr: 'lat', lat: 'mix' }[script] || 'mix'; save('sr.script', script); const y = scrollY; route(); scrollTo(0, y); }
    else if (d.go) start(d.go === 'warm' ? E.warmup(CARDS, st, now()) : d.go === 'lesson' ? E.interleave(CARDS.filter(c => c.lesson.id === d.id)) : E.plan(CARDS, st, now()));
    else if (d.word) { const [i, j] = d.word.split('.'), x = L.find(l => l.id === d.id).homework.groups[i].items[j]; $('#w' + i).textContent = x.ru; play(x.audio); }
    else if (d.hw) { const o = load('sr.hw', {}); o[d.hw] ? delete o[d.hw] : o[d.hw] = now(); save('sr.hw', o); route(); }
    else if (d.src) play(d.src);
    else if ('show' in d) answer(null);
    else if ('help' in d) help();
    else if ('forgot' in d) { document.querySelectorAll('.opt').forEach(o => o.disabled = true); answer(false, FORGOT_MSG); }
    else if ('exit' in d) { S = null; route(); }
    else if ('home' in d) { location.hash === '#today' ? route() : location.hash = '#today'; }
    else if (d.grade) grade(+d.grade);
    else if (d.opt) { if (S.open) return; const v = S.opts[+d.opt], ok = v === S.right; document.querySelectorAll('.opt').forEach((o, i) => { o.disabled = true; if (S.opts[i] === S.right) o.classList.add('ok'); }); if (!ok) b.classList.add('no'); answer(ok); }
    else if (d.chip) { const i = +d.chip; if (S.open) return; if (S.line.includes(i)) S.line = S.line.filter(x => x !== i); else S.line.push(i);
      document.querySelectorAll('#bank .chip').forEach(x => x.classList.toggle('used', S.line.includes(+x.dataset.chip)));
      $('#line').innerHTML = S.line.map(j => `<button class="chip" data-chip="${j}">${sr(S.words[j], S.k)}</button>`).join(''); $('[data-check]').disabled = !S.line.length; }
    else if ('check' in d) { const r = E.check(S.q[S.i], S.line.map(j => S.words[j]).join(' ')); answer(r !== 'no', r === 'order' ? 'Слова верные, сравните порядок' : ''); }
    else if (d.seek) { const v = $('#v'), t = +d.seek; if (v && (!d.lesson || location.hash.includes(d.lesson))) seek(v, t); else { location.hash = '#lesson/' + d.lesson; setTimeout(() => $('#v') && seek($('#v'), t), 80); } }
  }
  function seek(v, t) { v.scrollIntoView({ block: 'center' }); const go = () => { v.currentTime = t; v.play().catch(() => {}); }; if (v.readyState) go(); else { v.addEventListener('loadedmetadata', go, { once: true }); v.load(); } }
  document.addEventListener('keydown', e => {
    if (!S || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^[1-4]$/.test(e.key)) { const b = S.open ? $(`#foot [data-grade="${e.key}"]`) : $(`.opt[data-opt="${e.key - 1}"]`); if (b) { e.preventDefault(); b.click(); } }
    if (e.key === ' ' && !S.open && $('[data-show]')) { e.preventDefault(); $('[data-show]').click(); }
    if (e.key.toLowerCase() === 'r' || e.key.toLowerCase() === 'к') { const p = $('.play[data-src]'); if (p) p.click(); }
  });
  const mark = () => { const b = $('.script'); b.textContent = { cyr: 'Ћ', lat: 'Ć', mix: 'Ћ/Ć' }[script]; b.title = b.ariaLabel = 'Письмо: ' + { cyr: 'кириллица', lat: 'латиница', mix: 'вперемешку' }[script]; };
  function route() {
    S = null; document.body.classList.remove('session'); const [p, id] = (location.hash.slice(1) || 'today').split('/');
    document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.hash === '#' + (p === 'lesson' || p === 'hw' ? 'lessons' : p)));
    mark(); ({ today, lessons, mistakes, lesson: () => lesson(id), hw: () => homework(id) }[p] || today)(); scrollTo(0, 0);
  }
  addEventListener('hashchange', route); route();
})();
