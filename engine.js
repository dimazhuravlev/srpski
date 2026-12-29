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
  function render(s, script) { // -> HTML: ударный звук подчёркнут
    let out = '';
    const a = [...s];
    for (let i = 0; i < a.length; i++) {
      if (a[i] === "'") continue;
      let t = a[i];
      if (script === 'lat') {
        const rest = a.slice(i + 1).find(c => c !== "'") || '';
        t = toLatin(a[i] + rest); t = t.slice(0, t.length - toLatin(rest).length);
      }
      out += a[i + 1] === "'" ? `<b class="st">${esc(t)}</b>` : esc(t);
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
    const nw = cards.filter(c => !st[c.id]).slice(0, Math.max(0, Math.min(fresh - doneNew, size - due.length)));
    return interleave([...due, ...nw]);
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
  function warmup(cards, st, now, size = 8) { // перед уроком: самые шаткие из уже виденных
    return interleave(cards.filter(c => st[c.id]).sort((a, b) => (st[b.id].bad - st[a.id].bad) || (st[a.id].s - st[b.id].s)).slice(0, size));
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
  const fill = (text, gaps) => { let i = 0; return text.replace(/___/g, () => gaps[i++]); };

  // Перенос прогресса: по каждой карточке остаётся запись, где повторений больше (при равенстве более свежая).
  function merge(a, b) {
    const out = { ...a }, good = x => x && ['s', 'd', 'last', 'due', 'n'].every(k => Number.isFinite(x[k]));
    for (const [k, x] of Object.entries(b || {})) if (good(x) && (!good(out[k]) || x.n > out[k].n || (x.n === out[k].n && x.last > out[k].last))) out[k] = x;
    return out;
  }

  const api = { typed, hint, fill, isCyr, merge, words, norm, help, check, toLatin, plain, render, esc, review, recall, plan, warmup, interleave, dayStart, DAY };
  if (typeof module !== 'undefined') module.exports = api; else root.E = api;
})(this);
