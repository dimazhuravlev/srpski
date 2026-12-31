/* Чистая логика без DOM: письмо, расписание повторений, состав занятия. Работает и в браузере, и в node (тесты). */
(function (root) {
  const C2L = { а:'a',б:'b',в:'v',г:'g',д:'d',ђ:'đ',е:'e',ж:'ž',з:'z',и:'i',ј:'j',к:'k',л:'l',љ:'lj',м:'m',н:'n',њ:'nj',о:'o',п:'p',р:'r',с:'s',т:'t',ћ:'ć',у:'u',ф:'f',х:'h',ц:'c',ч:'č',џ:'dž',ш:'š' };
  // В данных сербский всегда кириллицей; апостроф после буквы = ударение.
  function toLatin(s) {
    return [...s].map((ch, i, a) => {
      const lo = ch.toLowerCase(), m = C2L[lo];
      if (!m) return ch;
      if (ch === lo) return m;
      const next = a.slice(i + 1).find(c => c !== "'");
      const caps = next && C2L[next.toLowerCase()] && next !== next.toLowerCase();
      return caps ? m.toUpperCase() : m[0].toUpperCase() + m.slice(1);
    }).join('');
  }
  const plain = s => s.replace(/'/g, '');
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
  // короткий текст без точки в конце; «?», «!», «...» и длинные рассказы как есть
  const bare = s => typeof s !== 'string' ? s : s.includes('\n') ? (s.split('\n').every(x => /^—/.test(x)) ? s.replace(/([^.])\.[ \t]*$/gm, '$1') : s) : s.length > 220 ? s : s.replace(/([^.])\.\s*$/, '$1');
  function render(s, script) { // -> HTML; знак ударения в данных есть, на экране не показывается
    let out = '';
    const a = [...s];
    for (let i = 0; i < a.length; i++) {
      if (a[i] === "'") continue;
      let t = a[i];
      if (script === 'lat') {
        const rest = a.slice(i + 1).find(c => c !== "'") || '';
        t = toLatin(a[i] + rest); t = t.slice(0, t.length - toLatin(rest).length);
      }
      out += esc(t);
    }
    return out;
  }

  // FSRS-4.5, веса по умолчанию, целевая вероятность вспомнить 90 %.
  const w = [0.4872,1.4003,3.7145,13.8206,5.1618,1.2298,0.8975,0.031,1.6474,0.1367,1.0461,2.1072,0.0793,0.3246,1.587,0.2272,2.8755];
  const DAY = 864e5, F = 19 / 81, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const dayStart = t => { const d = new Date(t); d.setHours(4, 0, 0, 0); if (d > t) d.setDate(d.getDate() - 1); return +d; };
  const recall = (s, days) => Math.pow(1 + F * days / s, -0.5);
  function review(c, g, now) { // g: 1 не вспомнил, 2 с трудом, 3 вспомнил, 4 легко
    let s, d;
    if (!c || !c.s) { s = w[g - 1]; d = clamp(w[4] - (g - 3) * w[5], 1, 10); }
    else {
      const R = recall(c.s, Math.max(0, (now - c.last) / DAY));
      d = clamp(w[7] * w[4] + (1 - w[7]) * (c.d - w[6] * (g - 3)), 1, 10);
      s = g === 1
        ? Math.min(c.s, w[11] * Math.pow(c.d, -w[12]) * (Math.pow(c.s + 1, w[13]) - 1) * Math.exp(w[14] * (1 - R)))
        : c.s * (1 + Math.exp(w[8]) * (11 - c.d) * Math.pow(c.s, -w[9]) * (Math.exp(w[10] * (1 - R)) - 1) * (g === 2 ? w[15] : g === 4 ? w[16] : 1));
    }
    const days = clamp(Math.round(s), 1, 180);
    const due = new Date(dayStart(now)); due.setDate(due.getDate() + days);
    return { s, d, last: now, due: +due, n: (c && c.n || 0) + 1, bad: (c && c.bad || 0) + (g === 1 ? 1 : 0) };
  }

  // Занятие: сначала то, что пора повторить (слабое вперёд), затем новое; форматы и темы чередуются.
  function plan(cards, st, now, { size = 24, fresh = 12 } = {}) {
    const due = cards.filter(c => st[c.id] && st[c.id].due <= now)
      .sort((a, b) => recall(st[a.id].s, (now - st[a.id].last) / DAY) - recall(st[b.id].s, (now - st[b.id].last) / DAY)).slice(0, size);
    const doneNew = Object.values(st).filter(x => x.first >= dayStart(now)).length;
    const nw = variety(cards.filter(c => !st[c.id]).slice(0, 48)).slice(0, Math.max(0, Math.min(fresh - doneNew, size - due.length)));
    return interleave([...due, ...nw]);
  }
  // Новые карточки: по одной каждого типа по кругу, чтобы за день встретились разные задания.
  function variety(list) {
    const by = {}; list.forEach(c => (by[c.type] ||= []).push(c)); const out = [], q = Object.values(by);
    while (out.length < list.length) q.forEach(a => a.length && out.push(a.shift()));
    return out;
  }
  function interleave(list) {
    const left = [...list], out = [];
    while (left.length) {
      const p = out[out.length - 1];
      let i = p ? left.findIndex(c => c.type !== p.type && c.tag !== p.tag) : 0;
      if (i < 0) i = left.findIndex(c => c.type !== p.type);
      out.push(left.splice(Math.max(0, i), 1)[0]);
    }
    return out;
  }
  // Перед уроком: из 30 самых шатких каждый раз другие 8, сначала те, что сегодня ещё не попадались.
  function warmup(cards, st, now, size = 8, rnd = Math.random) {
    const weak = cards.filter(c => st[c.id]).sort((a, b) => (st[b.id].bad - st[a.id].bad) || (st[a.id].s - st[b.id].s)).slice(0, 30);
    return interleave(weak.map(c => [st[c.id].last >= dayStart(now) ? 1 : 0, rnd(), c]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, size).map(x => x[2]));
  }
  // Помощь в карточках «скажите вслух»: длинную фразу собрать из слов, короткую выбрать из трёх.
  const words = s => s.replace(/[.,!?:;«»„“"—]/g, ' ').split(/\s+/).filter(Boolean);
  const norm = s => words(plain(s)).join(' ').toLowerCase();
  const bag = s => norm(s).split(' ').sort().join(' ');
  function help(c, cards) {
    const own = words(c.sr), has = new Set(own.map(norm)), uniq = a => a.filter((x, i) => a.findIndex(y => norm(y) === norm(x)) === i);
    const others = cards.filter(x => x.id !== c.id && x.type !== 'ear' && x.sr);
    if (own.length < 3) {
      const near = x => (x.tag === c.tag ? 0 : 2) + (words(x.sr).length === own.length ? 0 : 1);
      const pool = others.filter(x => words(x.sr).length < 3 && norm(x.sr) !== norm(c.sr)).sort((a, b) => near(a) - near(b));
      return { options: [c.sr, ...uniq(pool.map(x => x.sr)).slice(0, 2)] };
    }
    const pool = others.filter(x => x.tag !== c.tag).flatMap(x => words(x.sr)).filter(w => w === w.toLowerCase());
    const at = pool.length && [...c.id].reduce((h, x) => (h * 31 + x.charCodeAt(0)) >>> 0, 7) % pool.length; // у каждой карточки свои лишние слова
    const extra = uniq([...(c.extra || []), ...pool.slice(at), ...pool.slice(0, at)].filter(w => !has.has(norm(w)))).slice(0, 2);
    return { words: [...own, ...extra] };
  }
  // 'ok' точно, 'order' все слова верные, но порядок другой (в сербском он часто свободный), 'no'
  const check = (c, got) => { const all = [c.sr, ...(c.also || [])]; return all.some(x => norm(x) === norm(got)) ? 'ok' : all.some(x => bag(x) === bag(got)) ? 'order' : 'no'; };
  /* Ввод с клавиатуры: любая азбука, русская раскладка (й, нь, ль), латиница без значков */
  const isCyr = s => /[а-яёђјљњћџ]/i.test(s);
  const low = s => norm(toLatin(plain(s).replace(/нь/gi, 'њ').replace(/ль/gi, 'љ').replace(/й/gi, 'ј'))).replace(/đ/g, 'dj');
  const BASE = { č: 'c', ć: 'c', š: 's', ž: 'z' }, base = s => s.replace(/[čćšž]/g, c => BASE[c]);
  function dist(a, b) {
    let p = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; }
    return p[b.length];
  }
  // 'ok', 'marks' (нет значков над буквами), 'near' (перепутаны č и ć или одна опечатка в длинной фразе), 'no'; diff: слова, где ошибка
  function typed(targets, got, loose) {
    let best = { r: 'no', diff: [] }; const rank = ['no', 'near', 'marks', 'ok'];
    for (const t0 of targets) {
      const t = low(t0), g = low(got), gd = low(got).replace(/dj/g, 'd'), td = t.replace(/dj/g, 'd');
      let r = 'no';
      if (t === g) r = 'ok';
      else if (base(td) === base(gd)) r = [...gd].every((c, i) => c === td[i] || c === BASE[td[i]]) ? 'marks' : 'near';
      else if (loose && words(t0).length > 2 && dist(t, g) === 1) r = 'near';
      const a = words(plain(t0)), b = g.split(' ');
      const diff = r === 'near' && a.length === b.length ? a.filter((w, i) => low(w) !== b[i]) : [];
      if (rank.indexOf(r) > rank.indexOf(best.r)) best = { r, diff };
    }
    return best;
  }
  // Подсказка: верное начало остаётся, к нему добавляется следующая буква. Письмо то же, каким пишет ученик.
  function hint(target, got, script) {
    const lat = /\p{L}/u.test(got) ? !isCyr(got) : script === 'lat';
    const p = words(plain(target)).join(' '), t = lat ? toLatin(p) : p, g = words(plain(got)).join(' ');
    const same = (a, b) => { a = a.toLowerCase(); b = (b || '').toLowerCase(); return a === b || BASE[a] === b || (a === 'đ' && b === 'd') || (a === 'ј' && b === 'й'); };
    let i = 0; while (i < t.length && same(t[i], g[i])) i++;
    if (t[i] === ' ') i++; if (i < t.length) i++; if (t[i] === ' ') i++;
    return t.slice(0, i);
  }
  // Что должно стоять в каждом поле ввода: список верных вариантов, первый основной.
  const targets = c => c.type === 'gap' || c.type === 'form' ? c.gaps.map(g => g.split('|')) : c.type === 'forms' ? c.rows.filter((_, i) => !(c.open || []).includes(i)).map(r => r[1].split('|')) : [[c.sr, ...(c.also || [])]];
  const digits = s => String(s).replace(/\D/g, '').replace(/^0+(?=\d)/, ''); // 08:30 и 8.30 одно и то же
  const reordered = (c, got) => { const b = s => low(s).split(' ').sort().join(' '); return [c.sr, ...(c.also || [])].some(x => b(x) === b(got)); };
  const fill = (text, gaps) => { let i = 0; return text.replace(/___/g, () => gaps[i++]); };

  // Набор от Claude -> карточки: всё, что не по форме, отбрасывается.
  const SRP = /^[абвгдђежзијклљмнњопрстћуфхцчџш\d\s.,!?:;…«»„“”()—–-]+$/i;
  function fresh(items, stamp, avoid = []) {
    const seen = new Set(avoid.map(norm)), out = [], t = x => typeof x === 'string' ? x.trim() : '';
    const srp = (s, max = 90) => s.length > 1 && s.length <= max && SRP.test(s) && /[а-џ]/i.test(s), rus = s => s.length > 1 && s.length < 320 && !/[<>"]/.test(s);
    const one = s => srp(s, 40) || /^[аиоуксј]$/i.test(s), uniq = a => new Set(a.map(norm)).size === a.length;
    const says = s => s.length > 1 && s.length < 260 && !/[<>"ёйщъыьэюя]/i.test(s) && /[а-џ]/i.test(s); // пояснение по-сербски
    const three = (o, a, ok) => o.length === 3 && uniq(o) && o.includes(a) && o.every(ok);
    for (const x of Array.isArray(items) ? items : []) {
      if (!x || typeof x !== 'object') continue;
      const type = x.type, c = { type, tag: 'Новые задания', gen: true, ru: t(x.ru), sr: t(x.sr) }, list = (k, o = x) => (Array.isArray(o[k]) ? o[k] : []).map(t).filter(Boolean);
      for (const k of ['note', 'title', 'to']) { if (rus(t(x[k]))) c[k] = t(x[k]); if (c[k] && says(t(x[k + 'Sr']))) c[k + 'Sr'] = t(x[k + 'Sr']); }
      let key = '';
      if (type === 'pairs') {
        c.left = list('left'); c.right = list('right'); c.rightRu = x.rightRu === true;
        if (!c.title || c.left.length < 4 || c.left.length > 6 || c.right.length !== c.left.length || !uniq(c.left) || !uniq(c.right) || !c.left.every(one) || !c.right.every(c.rightRu ? rus : one)) continue;
        delete c.sr; delete c.ru; key = 'пары ' + c.left.join(' ');
      } else if (type === 'sort') {
        c.cols = list('cols'); c.colsRu = x.colsRu === true; if (c.colsRu && Array.isArray(x.colsSr) && x.colsSr.length === c.cols.length) c.colsSr = list('colsSr'); const w = list('left'), into = list('right'), tr = list('lines_ru');
        if (!c.title || c.cols.length < 2 || c.cols.length > 3 || !uniq(c.cols) || !c.cols.every(c.colsRu ? rus : one) || w.length < 5 || w.length > 9 || into.length !== w.length || !uniq(w) || !w.every(one) || !into.every(y => c.cols.includes(y)) || !c.cols.every(y => into.includes(y))) continue;
        c.items = w.map((y, i) => [y, into[i], tr.length === w.length && rus(tr[i]) ? tr[i] : '']); delete c.sr; delete c.ru; key = 'группы ' + w.join(' ');
      } else if (type === 'chat') {
        c.steps = (Array.isArray(x.steps) ? x.steps : []).map(y => y && typeof y === 'object' ? { sr: t(y.say), ru: t(y.say_ru), reply: { sr: t(y.reply), ru: t(y.reply_ru) }, wrong: list('wrong', y) } : {});
        if (!c.title || c.steps.length < 2 || c.steps.length > 4 || !c.steps.every(y => srp(y.sr || '') && rus(y.ru) && srp(y.reply.sr) && rus(y.reply.ru) && y.wrong.length === 2 && uniq([y.reply.sr, ...y.wrong]) && y.wrong.every(o => srp(o)))) continue;
        delete c.sr; delete c.ru; key = c.steps.map(y => y.sr).join(' ');
      } else {
        if (type === 'order') {
          const a = list('lines'), b = list('lines_ru'); if (!c.title || a.length < 3 || a.length > 6 || b.length !== a.length || !uniq(a) || !a.every(y => srp(y)) || !b.every(rus)) continue;
          c.sr = a.join('\n'); c.ru = b.join('\n');
        }
        if (!rus(c.ru)) continue;
        if (type === 'gap' || type === 'choice' || type === 'form') {
          c.text = t(x.text).replace(/_{2,}/g, '___'); const n = c.text.split('___').length - 1; c.gaps = list('gaps');
          if (type === 'choice') { c.options = list('options'); c.answer = t(x.answer); if (n !== 1 || !three(c.options, c.answer, o => srp(o, 30))) continue; c.gaps = [c.answer]; }
          if (!n || n > 4 || c.gaps.length !== n || !c.gaps.every(g => g.split('|').every(y => srp(y, 24) || /^[аиоуксј]$/i.test(y)))) continue;
          if (type === 'form') { c.base = list('base'); if (c.base.length !== n || !c.base.every(y => srp(y, 24))) continue; }
          c.sr = fill(c.text, c.gaps.map(g => g.split('|')[0])); if (type === 'choice') delete c.gaps;
        }
        if (!srp(c.sr, ['gap', 'form', 'story', 'order'].includes(type) ? 320 : 90)) continue;
        if (type === 'listen') { c.options = list('options'); c.answer = t(x.answer); if (c.options.length !== 3 || new Set(c.options).size !== 3 || !c.options.includes(c.answer) || !c.options.every(rus)) continue; }
        else if (type === 'talk') { c.q = t(x.q); c.tr = t(x.tr); if (!srp(c.q) || !rus(c.tr)) continue; }
        else if (type === 'build') { const has = new Set(words(c.sr).map(norm)); if (has.size < 3) continue; c.extra = list('extra').filter(w => srp(w, 24) && words(w).length === 1 && !has.has(norm(w))).slice(0, 2); }
        else if (type === 'turn') { c.text = t(x.text); c.to = t(x.to); c.tr = t(x.tr); if (!srp(c.text) || !rus(c.to) || c.to.length > 60 || !rus(c.tr) || norm(c.text) === norm(c.sr)) continue; }
        else if (type === 'num') { c.num = t(x.num); if (!/^\d{1,7}$/.test(c.num) || /\d/.test(c.sr)) continue; }
        else if (type === 'story') { c.qs = (Array.isArray(x.qs) ? x.qs : []).map(y => ({ q: t(y && y.q), ...(says(t(y && y.qSr)) ? { qSr: t(y.qSr) } : {}), options: list('options', y || {}), answer: t(y && y.answer) })); if (!c.title || c.qs.length < 2 || c.qs.length > 3 || !c.qs.every(y => rus(y.q) && y.options.length === 3 && new Set(y.options).size === 3 && y.options.includes(y.answer) && y.options.every(rus))) continue; }
        else if (!['gap', 'choice', 'dict', 'form', 'order'].includes(type)) continue;
        key = c.q || c.sr;
      }
      key = norm(key); if (seen.has(key)) continue; seen.add(key);
      c.id = `gen/${stamp}-${out.length}`; out.push(c);
    }
    return out;
  }

  // Перенос прогресса: по каждой карточке остаётся запись, где повторений больше (при равенстве более свежая).
  function merge(a, b) {
    const out = { ...a }, good = x => x && ['s', 'd', 'last', 'due', 'n'].every(k => Number.isFinite(x[k]));
    for (const [k, x] of Object.entries(b || {})) if (good(x) && (!good(out[k]) || x.n > out[k].n || (x.n === out[k].n && x.last > out[k].last))) out[k] = x;
    return out;
  }

  // Карточки слов на сегодня: что пора повторить (слабое вперёд) и новые из нескольких тем дня, знакомые с урока вперемешку со смежными.
  // more: сколько новых добавить сверх дневной нормы; в одной теме, когда всё пройдено, повторяются самые шаткие.
  function deal(list, st, now, { fresh = 10, size = 20, more = 0, theme = null } = {}) {
    const day = dayStart(now), h = s => [...s + day].reduce((x, c) => Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261), pool = theme === null ? list : list.filter(x => x.theme === theme);
    const due = pool.filter(x => st[x.id] && st[x.id].due <= now).sort((a, b) => recall(st[a.id].s, (now - st[a.id].last) / DAY) - recall(st[b.id].s, (now - st[b.id].last) / DAY)).slice(0, size);
    const want = more || (theme !== null ? fresh : Math.max(0, fresh - list.filter(x => st[x.id] && st[x.id].first >= day).length)), by = {};
    pool.filter(x => !st[x.id]).sort((a, b) => h(a.id) - h(b.id)).forEach(x => ((by[x.theme] ||= [[], []])[x.plus ? 1 : 0]).push(x));
    const nw = []; for (const t of Object.keys(by).sort((a, b) => h(a) - h(b))) for (let i = 0; i < (theme === null ? 4 : want) && nw.length < want; i++) { const [a, b] = by[t], x = (i % 3 === 2 ? b.shift() || a.shift() : a.shift() || b.shift()); if (x) nw.push(x); }
    if (!due.length && !nw.length && theme !== null) return pool.slice().sort((a, b) => st[a.id].s - st[b.id].s).slice(0, fresh);
    const out = [...(more ? [] : due)]; nw.forEach((x, i) => out.splice(Math.min(out.length, i * 2 + 1), 0, x)); return out;
  }

  const api = { bare, deal, reordered, fresh, variety, targets, digits, typed, hint, fill, isCyr, merge, words, norm, help, check, toLatin, plain, render, esc, review, recall, plan, warmup, interleave, dayStart, DAY };
  if (typeof module !== 'undefined') module.exports = api; else root.E = api;
})(this);
