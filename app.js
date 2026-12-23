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
    try { const u = p.startsWith('blob:') ? p : await url(p); if (t !== turn) return; au.src = u; await au.play(); } catch {}
  }
  const src = c => c.audio && c.audio;
  const who = c => c.voice === 'teacher' ? 'Голос преподавателя, запись урока' : 'Синтез, хорватский голос: интонация приблизительная';
  let rec = null, mine = null, asking = false;
  const stopRec = () => { if (rec && rec.state !== 'inactive') rec.stop(); };
  function meter(btn, stream) { // бегущая полоска: высота = громкость, цвет = тембр (синий глуше, розовый звонче)
    btn.innerHTML = `<canvas aria-hidden="true"></canvas><i class="dot"></i><span>Идёт запись</span><span class="time">0:00</span><b>Стоп</b>`;
    btn.classList.add('rec'); btn.setAttribute('aria-label', 'Идёт запись. Остановить');
    const cv = btn.querySelector('canvas'), g = cv.getContext('2d'), time = btn.querySelector('.time'), k = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    cv.width = W * k; cv.height = H * k; g.scale(k, k);
    const t0 = performance.now(), STEP = 55, GAP = 5, max = Math.ceil(W / GAP) + 1, bars = [], idle = getComputedStyle(btn).color, light = matchMedia('(prefers-color-scheme:dark)').matches ? 70 : 48;
    let ctx, an, wave, spec, raf, n = 0, tone = .3;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)(); ctx.resume().catch(() => {});
      an = ctx.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = .3; wave = new Uint8Array(2048); spec = new Float32Array(1024);
      ctx.createMediaStreamSource(stream).connect(an);
    } catch { an = null; cv.hidden = true; }
    const sample = () => {
      an.getByteTimeDomainData(wave); let q = 0; for (const x of wave) q += (x - 128) ** 2;
      const loud = E.loud(Math.sqrt(q / wave.length) / 128);
      if (loud > .13) { an.getFloatFrequencyData(spec); tone += (E.timbre(spec, ctx.sampleRate / 2048) - tone) * .5; }
      return { h: loud, c: loud > .13 ? `hsl(${215 + 115 * tone} 85% ${light}%)` : idle };
    };
    const draw = () => {
      raf = requestAnimationFrame(draw); const t = performance.now() - t0; time.textContent = mmss(t / 1000); if (!an) return;
      const due = Math.floor(t / STEP); if (due > n) { const x = sample(); while (n < due) { bars.push(x); n++; if (bars.length > max) bars.shift(); } }
      const shift = (t % STEP) / STEP * GAP; g.clearRect(0, 0, W, H);
      bars.forEach((x, i) => { const h = Math.max(3, x.h * H); g.fillStyle = x.c; g.globalAlpha = x.h > .13 ? 1 : .4; g.fillRect(W - (bars.length - i) * GAP + GAP - shift, (H - h) / 2, 3, h); });
    };
    draw();
    return () => { cancelAnimationFrame(raf); if (ctx) ctx.close().catch(() => {}); };
  }
  async function record(btn) {
    if (rec) return stopRec(); if (asking) return;
    asking = true; ++turn; au.pause(); // образец не должен попасть в запись
    const at = S && S.q[S.i]; btn.textContent = 'Включаю микрофон…';
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true }), parts = [];
      if (!btn.isConnected) { s.getTracks().forEach(t => t.stop()); return; }
      const r = rec = new MediaRecorder(s), done = meter(btn, s);
      r.ondataavailable = e => parts.push(e.data);
      r.onstop = () => {
        s.getTracks().forEach(t => t.stop()); done(); rec = null;
        if (btn.isConnected) { btn.textContent = 'Записать заново'; btn.classList.remove('rec'); btn.removeAttribute('aria-label'); }
        if (at !== (S && S.q[S.i])) return;
        if (mine) URL.revokeObjectURL(mine); mine = URL.createObjectURL(new Blob(parts, { type: r.mimeType }));
        ['#mine', '#tip'].forEach(x => { if ($(x)) $(x).hidden = false; });
      };
      r.start();
    } catch { rec = null; btn.classList.remove('rec'); btn.textContent = 'Нет доступа к микрофону'; btn.disabled = true; }
    finally { asking = false; }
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
      <p class="mute"><small>Считаются карточки, которые вы вспомните и через неделю.</small></p>
      <h2>Последний урок</h2><p><a href="#lesson/${last.id}" style="color:inherit;font-weight:600">${esc(last.title)}</a></p><p class="mute">${esc(last.summary)}</p>${legend()}`;
  }
  const legend = () => `<div class="legend"><span><b class="soft">ћ ђ љ њ</b> мягкие</span><span><b class="hard">ч џ</b> твёрдые</span><span class="sr"><b class="st">а</b> ударение</span></div>`;

  /* домашка */
  const hwDone = id => load('sr.hw', {})[id];
  const hwWhen = h => new Date(h.due).toLocaleString('ru', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const hwNext = () => L.find(l => l.homework && !hwDone(l.id) && +new Date(l.homework.due) > now() - E.DAY);
  const hwLink = l => `<a class="panel hw" href="#hw/${l.id}"><h3>Домашка${hwDone(l.id) ? ': отправлена' : ''}</h3><span class="mute">Срок: ${hwWhen(l.homework)}</span></a>`;
  function homework(id) {
    const l = L.find(x => x.id === id), h = l && l.homework; if (!h) return lessons();
    if (mine) { URL.revokeObjectURL(mine); mine = null; }
    const cyr = s => `<span class="sr" lang="sr-Cyrl">${E.render(s, script === 'lat' ? 'lat' : 'cyr')}</span>`;
    main.innerHTML = `<h1>Домашка</h1><p>${esc(h.task)}</p><p class="mute">Срок: ${hwWhen(h)}</p>
      <h2>Слова</h2><p class="mute">Нажмите на слово, чтобы услышать его и увидеть перевод.</p>
      ${(h.groups || []).map((g, i) => `<div class="panel"><h3>${esc(g.title)}</h3><div class="words">${g.items.map((x, j) => `<button class="word" data-word="${i}.${j}" data-id="${l.id}">${cyr(x.sr)}</button>`).join('')}</div><p class="mute" id="w${i}" aria-live="polite">&nbsp;</p></div>`).join('')}
      <p class="mute"><small>Большинство слов читает хорватский синтез: ћ и ч, ђ и џ у него почти одинаковы. Ориентируйтесь на цвет: зелёные мягкие, оранжевые твёрдые.</small></p>
      ${h.text ? `<h2>Текст</h2><div class="panel">${h.text.map(x => `<div class="pair" style="margin-bottom:14px"><div class="read">${cyr(x.sr)}<br><small class="mute">${esc(x.ru)}</small></div>${playBtn(l, x)}</div>`).join('')}</div>` : ''}
      <h2>Репетиция</h2><p class="mute">Прочитайте всё подряд, послушайте себя, потом запишите голосовое в чат.</p>
      <div class="row" style="margin-bottom:20px"><button class="play" data-rec>Записать себя</button><button class="play" id="mine" data-mine hidden>▶ Моя запись</button></div>
      <p><a href="#lesson/${l.id}" style="color:inherit">Рассказ о себе, раздел в уроке</a></p>
      <button class="main" data-hw="${l.id}">${hwDone(l.id) ? 'Вернуть в работу' : 'Отправлено преподавателю'}</button>`;
  }
  function lessons() {
    main.innerHTML = `<h1>Уроки</h1><ul class="list">${L.map(l => `<li><a href="#lesson/${l.id}" style="color:inherit;text-decoration:none;display:block"><h3>${l.n}. ${esc(l.title)}</h3><span class="mute">${new Date(l.id.slice(0, 10) + 'T12:00').toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric' })}. ${esc(l.summary)}</span></a></li>`).join('')}</ul>`;
  }
  const playBtn = (l, x) => x.audio ? `<button class="play mini" data-src="${x.audio}" aria-label="Послушать">▶</button>` : '';
  const mistakeLi = (l, m) => `<li><div class="pair"><div>${m.said ? `<span class="said">${esc(m.said)}</span> ` : ''}<strong>${m.right ? sr(m.right, 'm' + m.right) : esc(m.title)}</strong></div>${l.video && m.t != null ? `<button class="play mini" data-seek="${m.t}" data-lesson="${l.id}">${mmss(m.t)}</button>` : ''}</div><p class="mute" style="margin:4px 0 0">${txt(m.why)}</p></li>`;
  function lesson(id) {
    const l = L.find(x => x.id === id); if (!l) return lessons();
    const dlg = d => `<div class="panel"><div class="pair" style="margin-bottom:12px"><h3>${esc(d.title)}</h3>${d.isNew ? '<span class="tag">новое</span>' : ''}</div><div class="dlg">${d.lines.map((x, i) => `<div class="pair ${(x.side ? x.side === 'b' : i % 2) ? 'me' : ''}"><div><p>${sr(x.sr, d.title)}</p><p class="mute"><small>${esc(x.ru)}</small></p></div>${playBtn(l, x)}</div>`).join('')}</div></div>`;
    main.innerHTML = `<h1>${esc(l.title)}</h1><p class="mute">${esc(l.summary)}</p>
      <button class="main" data-go="lesson" data-id="${l.id}">Пройти карточки урока (${l.cards.length})</button>${l.homework ? `<div style="margin-top:16px">${hwLink(l)}</div>` : ''}
      <h2>Что исправить</h2><ul class="list">${l.mistakes.map(m => mistakeLi(l, m)).join('')}</ul>
      <h2>Правила урока</h2>${l.rules.map(r => `<details><summary>${esc(r.title)}</summary><p>${txt(r.body)}</p><ul class="list">${r.examples.map(x => `<li class="pair"><span>${sr(x.sr)} <span class="mute">${esc(x.ru || '')}</span></span>${playBtn(l, x)}</li>`).join('')}</ul></details>`).join('')}
      <h2>Диалоги</h2>${l.dialogues.map(dlg).join('')}
      <h2>О себе</h2><p class="mute">Прочитайте вслух, потом закройте текст и расскажите сами.</p><div class="panel">${l.about.map(x => `<div class="pair" style="margin-bottom:10px"><div>${sr(x.sr, 'about')}<br><small class="mute">${esc(x.ru)}</small></div>${playBtn(l, x)}</div>`).join('')}</div>
      <h2>Спросить на следующем уроке</h2><ul>${l.ask.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      ${l.slides ? `<h2>Презентация</h2><p><a href="${esc(l.slides)}" target="_blank" rel="noopener" style="color:inherit">Открыть в Google Slides</a></p>` : ''}${l.video ? `<h2>Запись</h2><video id="v" controls preload="none" playsinline src="../${encodeURIComponent(l.video)}"></video><div>${l.chapters.map(c => `<button class="chap" data-seek="${c.t}"><span>${mmss(c.t)}</span>${esc(c.title)}</button>`).join('')}</div>` : ''}${legend()}`;
  }
  function mistakes() {
    main.innerHTML = `<h1>Мои ошибки</h1><p class="mute">Ошибка уходит вниз, когда её карточки держатся неделю.</p>` + (() => {
      const all = L.flatMap(l => l.mistakes.map(m => ({ l, m, ok: (() => { const c = CARDS.filter(c => c.lesson === l && c.mistake === m.id); return c.length && c.every(c => st[c.id] && st[c.id].s >= 7); })() })));
      const part = (t, a) => a.length ? `<h2>${t}</h2><ul class="list">${a.map(x => mistakeLi(x.l, x.m)).join('')}</ul>` : '';
      return part('В работе', all.filter(x => !x.ok)) + part('Уже держатся', all.filter(x => x.ok));
    })();
  }

  /* занятие */
  function start(list) { if (!list.length) return; document.body.classList.add('session'); S = { q: list, i: 0, total: list.length, miss: [], done: 0 }; card(); }
  const TASK = { say: 'Скажите вслух по-сербски', read: 'Прочитайте вслух, потом сравните', ear: 'Что вы слышите?', listen: 'Что вам сказали?', choice: 'Что подходит?', build: 'Соберите фразу', fix: 'Как сказать правильно?', talk: 'Ответьте вслух полным предложением' };
  const big = (html, raw) => `<p class="big ${E.plain(raw).length > 24 ? 'long' : ''}">${html}</p>`;
  const tiles = (w, k) => { S.words = shuffle(w); S.line = []; return `<div class="chips line" id="line"></div><div class="chips" id="bank">${S.words.map((w, i) => `<button class="chip" data-chip="${i}">${sr(w, k)}</button>`).join('')}</div>`; };
  const FORGOT_MSG = 'Карточка вернётся чуть позже', FORGOT = '<button class="sec" data-forgot>Не помню</button>', RECALL = ['say', 'talk', 'fix'];
  function help() { // не помню или не могу говорить: то же задание, но касаниями
    const c = S.q[S.i], h = E.help(c, CARDS); if (S.open || S.help) return; S.help = true; stopRec();
    if (h.options) { S.opts = shuffle(h.options); S.right = c.sr; }
    $('#ans').insertAdjacentHTML('beforebegin', `<div id="help">${h.options ? `<div class="opts">${S.opts.map((o, i) => `<button class="opt" data-opt="${i}">${sr(o, S.k)}</button>`).join('')}</div>` : tiles(h.words, S.k)}</div>`);
    $('.task').textContent = h.options ? 'Выберите ответ' : c.type === 'talk' ? 'Соберите ответ из слов' : 'Соберите фразу из слов';
    $('#foot').innerHTML = h.options ? `<div class="duo one">${FORGOT}</div>` : `<div class="duo">${FORGOT}<button class="main" data-check disabled>Проверить</button></div>`;
    $('#foot').scrollIntoView({ block: 'end' });
  }
  function card() {
    stopRec(); if (mine) { URL.revokeObjectURL(mine); mine = null; }
    const c = S.q[S.i]; if (!c) return finish();
    if (window.AUDIO) S.q.slice(S.i, S.i + 4).forEach(x => x.audio && Promise.resolve(url(src(x))).catch(() => {}));
    S.open = false; S.help = false; S.right = c.answer;
    const k = c.id + (st[c.id]?.n || 0);
    let body = '', foot = '';
    if (c.type === 'say') body = big(esc(c.ru), c.ru) + (c.hint ? `<p class="mute">${esc(c.hint)}</p>` : '');
    if (c.type === 'read') body = big(sr(c.sr, k), c.sr);
    if (c.type === 'talk') body = big(sr(c.q, k), c.q) + `<p class="mute">${esc(c.ru)}</p>`;
    if (c.type === 'fix') body = big(`<span class="said">${esc(c.said)}</span>`, c.said) + `<p class="mute">${esc(c.ru)}</p>`;
    if (c.type === 'ear') { S.opts = shuffle(c.pair); body = `<p><button class="play" data-src="${src(c)}">▶ Ещё раз</button></p><div class="opts two">${S.opts.map((o, i) => `<button class="opt" data-opt="${i}">${sr(o, k)}</button>`).join('')}</div>`; }
    if (c.type === 'listen') { S.opts = shuffle(c.options); body = `<p><button class="play" data-src="${src(c)}">▶ Ещё раз</button></p><div class="opts">${S.opts.map((o, i) => `<button class="opt" data-opt="${i}">${esc(o)}</button>`).join('')}</div>`; }
    if (c.type === 'choice') { S.opts = shuffle(c.options); body = big(sr(c.text, k).replace('___', '<span class="gap">&nbsp;</span>'), c.text) + `<p class="mute">${esc(c.ru)}</p><div class="opts">${S.opts.map((o, i) => `<button class="opt" data-opt="${i}">${sr(o, k)}</button>`).join('')}</div>`; }
    if (c.type === 'build') { body = big(esc(c.ru), c.ru) + tiles([...E.words(c.sr), ...(c.extra || [])], k); }
    const auto = ['ear', 'listen', 'choice', 'build'].includes(c.type);
    const recall = RECALL.includes(c.type);
    if (!auto) foot = `<p class="mute" id="tip" hidden>Записано. Откройте ответ и сравните себя с образцом.</p><div class="row" style="margin-bottom:12px"><button class="play" data-rec>Записать себя</button><button class="play" id="mine" data-mine hidden>▶ Моя запись</button>${recall ? `<button class="play" data-help>${E.words(c.sr).length < 3 ? 'Выбрать из вариантов' : 'Собрать из слов'}</button>` : ''}</div>`
      + (recall ? `<div class="duo">${FORGOT}<button class="main" data-show>Показать ответ</button></div>` : '<button class="main" data-show>Показать ответ</button>');
    if (c.type === 'build') foot = `<div class="duo">${FORGOT}<button class="main" data-check disabled>Проверить</button></div>`;
    main.innerHTML = `<div class="top"><button data-exit>Закрыть</button><div class="bar"><i style="width:${100 * S.done / S.total}%"></i></div><small class="mute">${Math.min(S.done + 1, S.total)} / ${S.total}</small></div>
      <div class="stage"><p class="task">${TASK[c.type]}${c.isNew ? ' <span class="tag">новое</span>' : ''}</p>${body}<div id="ans" aria-live="polite"></div></div><div id="foot">${foot}</div>`;
    if (c.type === 'ear' || c.type === 'listen') play(src(c));
    S.k = k;
  }
  function answer(ok, verdict) { // ok: null = оценивает себя сам
    const c = S.q[S.i]; if (S.open) return; S.open = true; stopRec();
    if ($('#bank')) $('#bank').hidden = true; if (verdict === FORGOT_MSG && $('#line')) $('#line').hidden = true;
    const full = big(sr(c.sr, S.k), c.sr);
    const manual = ok === null;
    $('#ans').innerHTML = `<div class="${manual ? 'ans' : ''}">${manual ? '' : `<p class="verdict ${ok ? 'ok' : verdict ? 'mute' : 'no'}">${verdict || (ok ? 'Верно' : 'Неверно')}</p>`}${full}
      ${['read'].includes(c.type) || (c.type === 'ear' && c.ru) ? `<p>${esc(c.ru)}</p>` : c.type === 'listen' ? `<p>${esc(c.answer)}</p>` : ''}${c.note ? `<p class="mute">${txt(c.note)}</p>` : ''}
      <div class="row">${c.audio ? `<button class="play" data-src="${src(c)}">▶ Образец</button>` : ''}<button class="play" id="mine" data-mine ${mine ? '' : 'hidden'}>▶ Моя запись</button></div>${c.audio ? `<p class="tts" style="margin-top:8px">${who(c)}</p><p id="tip" ${mine ? '' : 'hidden'}>Послушайте образец, потом свою запись. Звуки и ударение совпали?</p>` : ''}</div>`;
    const g = manual ? [[1, 'Нет', 'не вспомнил'], [2, 'С трудом', 'или с ошибкой'], [3, 'Да', 'уверенно']] : null;
    const recBtn = manual || RECALL.includes(c.type) ? '<div class="row" style="margin-bottom:12px"><button class="play" data-rec>Записать себя</button></div>' : '';
    $('#foot').innerHTML = manual ? recBtn + `<div class="grades">${g.map(([n, a, b]) => `<button data-grade="${n}">${a}<small>${b}</small></button>`).join('')}</div>` : recBtn + `<button class="main" data-grade="${ok ? (S.help ? 2 : 3) : 1}">Дальше</button>`;
    if (c.audio && c.type !== 'ear' && c.type !== 'listen') play(src(c));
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

  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if ('script' in d) { script = { mix: 'cyr', cyr: 'lat', lat: 'mix' }[script] || 'mix'; save('sr.script', script); const y = scrollY; route(); scrollTo(0, y); }
    else if (d.go) start(d.go === 'warm' ? E.warmup(CARDS, st, now()) : d.go === 'lesson' ? E.interleave(CARDS.filter(c => c.lesson.id === d.id)) : E.plan(CARDS, st, now()));
    else if (d.word) { const [i, j] = d.word.split('.'), x = L.find(l => l.id === d.id).homework.groups[i].items[j]; $('#w' + i).textContent = `${x.ru}. ${x.voice === 'teacher' ? 'Голос преподавателя' : 'Синтез'}`; play(x.audio); }
    else if (d.hw) { const o = load('sr.hw', {}); o[d.hw] ? delete o[d.hw] : o[d.hw] = now(); save('sr.hw', o); route(); }
    else if (d.src) play(d.src);
    else if ('mine' in d) { if (mine) play(mine); }
    else if ('rec' in d) record(b);
    else if ('show' in d) answer(null);
    else if ('help' in d) help();
    else if ('forgot' in d) { document.querySelectorAll('.opt').forEach(o => o.disabled = true); answer(false, FORGOT_MSG); }
    else if ('exit' in d) { S = null; stopRec(); route(); }
    else if ('home' in d) { location.hash === '#today' ? route() : location.hash = '#today'; }
    else if (d.grade) grade(+d.grade);
    else if (d.opt) { if (S.open) return; const v = S.opts[+d.opt], ok = v === S.right; document.querySelectorAll('.opt').forEach((o, i) => { o.disabled = true; if (S.opts[i] === S.right) o.classList.add('ok'); }); if (!ok) b.classList.add('no'); answer(ok); }
    else if (d.chip) { const i = +d.chip; if (S.open) return; if (S.line.includes(i)) S.line = S.line.filter(x => x !== i); else S.line.push(i);
      document.querySelectorAll('#bank .chip').forEach(x => x.classList.toggle('used', S.line.includes(+x.dataset.chip)));
      $('#line').innerHTML = S.line.map(j => `<button class="chip" data-chip="${j}">${sr(S.words[j], S.k)}</button>`).join(''); $('[data-check]').disabled = !S.line.length; }
    else if ('check' in d) { const r = E.check(S.q[S.i], S.line.map(j => S.words[j]).join(' ')); answer(r !== 'no', r === 'order' ? 'Слова верные, сравните порядок' : ''); }
    else if (d.seek) { const v = $('#v'), t = +d.seek; if (v && (!d.lesson || location.hash.includes(d.lesson))) seek(v, t); else { location.hash = '#lesson/' + d.lesson; setTimeout(() => $('#v') && seek($('#v'), t), 80); } }
  });
  function seek(v, t) { v.scrollIntoView({ block: 'center' }); const go = () => { v.currentTime = t; v.play().catch(() => {}); }; if (v.readyState) go(); else { v.addEventListener('loadedmetadata', go, { once: true }); v.load(); } }
  document.addEventListener('keydown', e => {
    if (!S || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^[1-4]$/.test(e.key)) { const b = S.open ? $(`#foot [data-grade="${e.key}"]`) : $(`.opt[data-opt="${e.key - 1}"]`); if (b) { e.preventDefault(); b.click(); } }
    if (e.key === ' ' && !S.open && $('[data-show]')) { e.preventDefault(); $('[data-show]').click(); }
    if (e.key.toLowerCase() === 'r' || e.key.toLowerCase() === 'к') { const p = $('.play[data-src]'); if (p) p.click(); }
  });
  const mark = () => { const b = $('.script'); b.textContent = { cyr: 'Ћ', lat: 'Ć', mix: 'Ћ/Ć' }[script]; b.title = b.ariaLabel = 'Письмо: ' + { cyr: 'кириллица', lat: 'латиница', mix: 'вперемешку' }[script]; };
  function route() {
    S = null; stopRec(); document.body.classList.remove('session'); const [p, id] = (location.hash.slice(1) || 'today').split('/');
    document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.hash === '#' + (p === 'lesson' || p === 'hw' ? 'lessons' : p)));
    mark(); ({ today, lessons, mistakes, lesson: () => lesson(id), hw: () => homework(id) }[p] || today)(); scrollTo(0, 0);
  }
  addEventListener('hashchange', route); route();
})();
