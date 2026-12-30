// Quiz : questions redigees (quiz.json) + questions tirees du texte lui-meme (definitions de l'article 2, numeros d'articles).
// Un document importe peut apporter ses propres questions : leurs cles sont prefixees par « cle: ».
import { sectionOf } from './link.js';

const KEY = 'mdr.quiz';
const OK = '<svg viewBox="0 0 24 24"><path d="m5 12.500 4.500 4.500L19 7.500"/></svg>', KO = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// api : { esc, lang(), D(), doc(id), full(id), built(id), secLabel(id, s), pack(cle), redraw(), toast(...) }
export function makeQuiz(api) {
  const { esc } = api;
  // r : derniere reponse par question { id: [juste ? 1 : 0, jour] } ; off : themes decoches ; run : serie en cours
  let z = { r: {}, off: ['loc'], n: 10, run: null }, Q = new Map(), themes = [], groups = [];
  try { Object.assign(z, JSON.parse(localStorage.getItem(KEY)) || {}); } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(z)); } catch {} };
  const L = p => p[api.lang() === 'fr' ? 0 : 1];
  const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;

  function init(data, packs = []) {
    const D = api.D();
    themes = [...data.themes, ['defs', 'Définitions (article 2)', 'Definitions (Article 2)'], ['loc', 'Repérage : quel article, quelle annexe ?', 'Finding the right article or annex']];
    Q = new Map(data.q.map(q => [q.k, q]));
    for (const d of D.defs) Q.set('d' + d.n, { k: 'd' + d.n, h: 'defs', d: 'art_2', def: d.n });
    // Les dispositions finales (articles 114 et suivants) ne valent pas une question de reperage
    for (const id of D.order) if (id.startsWith('anx_') || parseInt(id.slice(4)) < 114) Q.set('l' + id, { k: 'l' + id, h: 'loc', d: id });
    groups = [['MDR', themes]];
    for (const p of packs) {
      const x = p.key + ':', t = (p.quiz?.themes || []).map(([k, a, b]) => [x + k, a, b]);
      for (const q of p.quiz?.q || []) Q.set(x + q.k, { ...q, k: x + q.k, h: x + q.h, p: p.key });
      if (p.defs.length >= 4) { t.push([x + 'defs', 'Définitions', 'Definitions']); for (const d of p.defs) Q.set(x + 'd' + d.n, { k: x + 'd' + d.n, h: x + 'defs', d: d.d, def: x + d.n, p: p.key }); }
      if (t.length) { groups.push([p.name, t]); themes = [...themes, ...t]; }
    }
    z.off = z.off.filter(k => themes.some(t => t[0] === k));
    if (z.run && !z.run.q.every(x => Q.has(x.k))) z.run = null;
  }

  // Trois mauvaises reponses voisines (memes notions, numeros proches) ; pour les questions redigees, l'ordre des quatre reponses
  function options(q) {
    if (q.a) return shuffle([0, 1, 2, 3]);
    const list = q.p ? api.pack(q.p).defs.map(d => q.p + ':' + d.n) : q.def ?api.D().defs.map(d => d.n) : api.D().order.filter(id => id.startsWith('anx_') === q.d.startsWith('anx_') && Q.has('l' + id));
    const me = q.def || q.d, i = list.indexOf(me), a = Math.max(0, Math.min(i - 4, list.length - 9));
    return shuffle([me, ...shuffle(list.slice(a, a + 9).filter(x => x !== me)).slice(0, 3)]);
  }
  const good = q => q.a ? 0 : q.def || q.d;
  const packDef = o => { const [k, n] = o.split(':'); return api.pack(k).defs.find(d => d.n === n); };
  const tongue = q => q.p && !q.a ? api.pack(q.p).lang : api.lang(); // langue des reponses et de la definition
  const label = (q, o) => q.a ? L(q.a[o]) : q.p ? packDef(o).t.join(' / ') : q.def ? api.D().defs[o - 1].t.join(' / ') : api.full(o);
  const fr = () => api.lang() === 'fr';
  function ask(q) {
    if (q.a) return `<h1 class="qq" lang="${api.lang()}">${esc(L(q.q))}</h1>`;
    if (q.p) return `<h1 class="qq" lang="${api.lang()}">${fr() ? `Quel terme de l'${esc(api.pack(q.p).name)} correspond à cette définition ?` : `Which ${esc(api.pack(q.p).name)} term matches this definition?`}</h1><blockquote class="qt" lang="${tongue(q)}">${defText(q.def)}</blockquote>`;
    if (q.def) return `<h1 class="qq" lang="${api.lang()}">${fr() ? 'Quel terme de l\'article 2 correspond à cette définition ?' : 'Which Article 2 term matches this definition?'}</h1><blockquote class="qt" lang="${api.lang()}">${defText(q.def)}</blockquote>`;
    const anx = q.d.startsWith('anx_');
    return `<h1 class="qq" lang="${api.lang()}">${fr() ? (anx ? 'Quelle annexe porte ce titre ?' : 'Quel article porte ce titre ?') : (anx ? 'Which Annex has this title?' : 'Which Article has this title?')}</h1><blockquote class="qt" lang="${api.lang()}">${esc(api.doc(q.d).t)}</blockquote>`;
  }
  // La definition sans le terme qu'elle definit
  function defText(n) {
    if (typeof n === 'string') { // document importe : du titre du terme jusqu'aux notes
      const d = packDef(n), rows = []; let e = api.built(d.d).querySelector(`[data-s="${d.n}"]`);
      while ((e = e.nextElementSibling) && !e.dataset.s && !/^(Note \d|\[SOURCE)/.test(e.textContent)) rows.push(e.textContent.replace(/\s+/g, ' ').replace(/^—\s*/, '— ').trim());
      return hide(rows.map(esc).join('<br>'), d.t);
    }
    const d = api.D().defs[n - 1], c = api.built('art_2').querySelector(`p[data-i="${d.b}"]`).closest('.c').cloneNode(true);
    c.querySelectorAll('.mod,.modl').forEach(e => e.remove());
    const rows = [...c.querySelectorAll('p')].map(p => { const m = p.parentElement.closest('.li') && p.parentElement.closest('.li').querySelector('.m'); return (m && c.contains(m) ? m.textContent.trim() + ' ' : '') + p.textContent.replace(/\s+/g, ' ').trim(); });
    // « terme » en francais, ‘term’ en anglais (l'apostrophe d'un mot ne ferme pas le terme)
    rows[0] = rows[0].replace(fr() ? /^«[^»]*»(?:\s*(?:\([^)]*\)|ou\s+«[^»]*»))*/ : /^‘.*?’(?=[\s,])(?:\s*(?:\([^)]*\)|or\s+‘.*?’(?=[\s,])))*/, '').replace(/^[\s,:]+/, '').replace(/^(means|is)\s+/, '');
    return hide(rows.map(esc).join('<br>'), d.t);
  }
  function hide(t, terms) {
    for (const w of terms) t =t.replace(new RegExp('[«‘]?' + esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’]/g, "['’]").replace(/ /g, '\\s') + '[»’]?', 'gi'), '<b>[…]</b>');
    return t;
  }

  // ---------- Serie ----------
  const pool = () => [...Q.values()].filter(q => !z.off.includes(q.h));
  const missed = () => [...Q.values()].filter(q => z.r[q.k] && !z.r[q.k][0]);
  // D'abord les questions jamais vues, puis celles ratees, puis les plus anciennes reussies
  const rank = q => { const r = z.r[q.k]; return !r ? 0 : !r[0] ? 1 : 2 + r[1]; };
  function begin(list, n) {
    const s = shuffle(list).sort((a, b) => rank(a) - rank(b)).slice(0, n || list.length);
    if (!s.length) return;
    z.run = { i: 0, q: shuffle(s).map(q => ({ k: q.k, o: options(q), c: null })) }; save(); api.redraw(true);
  }
  const right = x => x.c != null && x.o[x.c] === good(Q.get(x.k));

  // ---------- Ecrans ----------
  function draw(el) {
    if (!Q.size) return el.innerHTML = '<p class="empty">Les questions n\'ont pas pu être chargées. Rouvrez l\'application avec du réseau.</p>';
    if (!z.run) return home(el);
    z.run.i < z.run.q.length ? question(el) : result(el);
  }
  function home(el) {
    const p = pool(), m = missed(), all = [...Q.values()], done = all.filter(q => z.r[q.k]).length, sure = all.filter(q => z.r[q.k]?.[0]).length;
    el.innerHTML = `<div class="bar"><div class="seg" role="group" aria-label="Nombre de questions">${[[10, '10 questions'], [20, '20 questions'], [0, 'Toutes']].map(([n, t]) => `<button data-qn="${n}" aria-pressed="${z.n === n}">${t}</button>`).join('')}</div></div>
      <button class="btn p" data-qstart${p.length ? '' : ' disabled'}>${p.length ? `Commencer (${plural(z.n ? Math.min(z.n, p.length) : p.length, 'question')})` : 'Choisissez au moins un thème'}</button>
      ${m.length ? `<button class="btn" data-qmiss>Revoir mes erreurs (${m.length})</button>` : ''}
      ${groups.map(([g, list], gi) => `<h2>${groups.length > 1 ? esc(g) : 'Thèmes'}</h2>${list.map(([k, a, b]) => { const q = all.filter(x => x.h === k), v = q.filter(x => z.r[x.k]?.[0]).length; return `<label class="set"><span>${esc(L([a, b]))}<small>${v ? v + ' sur ' : ''}${plural(q.length, 'question')}${v ? ' réussie' + (v > 1 ? 's' : '') : ''}</small></span><input type="checkbox" data-qt="${k}"${z.off.includes(k) ? '' : ' checked'}></label>`; }).join('')}
      <button class="btn" data-qall="${gi}">${(list.some(t => z.off.includes(t[0])) ? 'Tout cocher' : 'Tout décocher') + (groups.length > 1 ? ' : ' + esc(g) : '')}</button>`).join('')}
      <div class="legal"><h2>Progression</h2><p>${done ? `${sure} réussies et ${done - sure} à revoir, sur ${all.length} questions.` : `Aucune question vue sur ${all.length}.`} Vos réponses restent sur cet appareil.</p>
      <p>Les questions ont été rédigées par une IA à partir des textes, sans relecture par un expert. En cas de doute, le passage affiché après la réponse fait référence.</p>
      ${done ? '<button class="lk" data-qreset>Effacer ma progression</button>' : ''}</div>`;
  }
  // Passage officiel dans la langue affichee ; une phrase d'introduction est suivie de sa liste
  function passage(q) {
    const box = document.createElement('div'); box.className = 'doc qp'; box.lang = q.p ? api.pack(q.p).lang : api.lang();
    const p = api.built(q.d).querySelector(`p[data-i="${q.i}"]`); if (!p) return box;
    box.append(p.cloneNode(true));
    if (/:\s*$/.test(p.textContent)) for (let n = p.nextElementSibling; n && n.matches('.li,.modl'); n = n.nextElementSibling) box.append(n.cloneNode(true));
    return box;
  }
  const place = q => { const p = q.a && api.built(q.d).querySelector(`p[data-i="${q.i}"]`); return p ? sectionOf(p) : ''; };
  const link = q => q.def ? `<button class="btn" data-def="${q.def}">Voir la définition ${String(q.def).split(':').pop()}</button>`
    : `<button class="btn" data-peek="${q.d}" data-t="${esc(place(q) || '')}">Voir ${esc(((s) => /^A/.test(s) ? 'l\'' + s[0].toLowerCase() + s.slice(1) : s)(api.full(q.d) + api.secLabel(q.d, place(q))))}</button>`;
  function question(el) {
    const { i, q: list } = z.run, x = list[i], q = Q.get(x.k), done = x.c != null, th = themes.find(t => t[0] === q.h), score = list.filter(right).length;
    el.innerHTML = `<div class="bar qbar"><div><span>Question ${i + 1} sur ${list.length}</span><span>${plural(score, 'bonne')} réponse${score > 1 ? 's' : ''}</span><button class="lk" data-qquit>Quitter</button></div><progress max="${list.length}" value="${i + (done ? 1 : 0)}" aria-label="Avancement"></progress></div>
      <p class="qh">${esc((groups.length > 1 ? groups.find(g => g[1].includes(th))[0] + ' · ' : '') + L([th[1], th[2]]))}</p>${ask(q)}
      <div class="qa">${x.o.map((o, k) => { const g = o === good(q), c = !done ? '' : g ? ' ok' : k === x.c ? ' ko' : ' no'; return `<button class="opt${c}" data-qa="${k}"${done ? ' disabled' : ''} lang="${tongue(q)}"><span>${esc(label(q, o))}</span>${done && g ? `<em>${OK}Bonne réponse</em>` : c === ' ko' ? `<em>${KO}Votre réponse</em>` : ''}</button>`; }).join('')}</div>
      <div id="qres" role="status">${done ? `<p class="${right(x) ? 'yes' : 'nope'}">${right(x) ? 'Exact' : 'Ce n\'est pas la bonne réponse'}</p>` : ''}</div>`;
    if (!done) return;
    if (q.a) { el.insertAdjacentHTML('beforeend', `<h2>${q.p ? 'Texte de la norme' : 'Texte officiel'}</h2>`); el.append(passage(q)); }
    el.insertAdjacentHTML('beforeend', link(q) + `<div class="qnext"><button class="btn p" data-qnext>${i + 1 < list.length ? 'Question suivante' : 'Voir le résultat'}</button></div>`);
  }
  function result(el) {
    const list = z.run.q, n = list.filter(right).length, bad = list.filter(x => !right(x));
    el.innerHTML = `<div class="qscore"><b>${n} sur ${list.length}</b><span>${Math.round(100 * n / list.length)} % de bonnes réponses</span></div>
      ${bad.length ? `<button class="btn p" data-qagain>Refaire ${bad.length > 1 ? `ces ${bad.length} questions` : 'cette question'}</button>` : ''}<button class="btn${bad.length ? '' : ' p'}" data-qhome>Nouvelle série</button>
      ${bad.length ? '<h2>À revoir</h2>' + bad.map(x => { const q = Q.get(x.k); return `<details><summary><span>${q.a ? esc(L(q.q)) : q.def ? defText(q.def) : esc(api.doc(q.d).t)}</span></summary><p class="qg" lang="${tongue(q)}">${esc(label(q, good(q)))}</p>${link(q)}</details>`; }).join('') : ''}`;
  }

  // ---------- Gestes (renvoie vrai si le geste concerne le quiz) ----------
  function click(d) {
    if (d.qa != null) {
      const x = z.run.q[z.run.i]; if (x.c != null) return true;
      x.c = +d.qa; z.r[x.k] = [right(x) ? 1 : 0, Math.floor(Date.now() / 864e5)]; save(); api.redraw(); return true;
    }
    if (d.qnext != null) { z.run.i++; save(); api.redraw(true); return true; }
    if (d.qstart != null) { begin(pool(), z.n); return true; }
    if (d.qmiss != null) { begin(missed()); return true; }
    if (d.qagain != null) { begin(z.run.q.filter(x => !right(x)).map(x => Q.get(x.k))); return true; }
    if (d.qhome != null) { z.run = null; save(); api.redraw(true); return true; }
    if (d.qquit != null) { z.run = null; save(); api.redraw(true); return true; }
    if (d.qn != null) { z.n = +d.qn; save(); api.redraw(); return true; }
    if (d.qall != null) { const ks = groups[+d.qall][1].map(t => t[0]), some = ks.some(k => z.off.includes(k)); z.off = [...z.off.filter(k => !ks.includes(k)), ...(some ? [] : ks)]; save(); api.redraw(); return true; }
    if (d.qreset != null) { api.toast('Effacer toute la progression du quiz ?', 'Effacer', () => { z.r = {}; save(); api.redraw(true); }, 6000); return true; }
    return false;
  }
  const change = (k, on) => { z.off = on ? z.off.filter(x => x !== k) : [...z.off, k]; save(); api.redraw(); };
  return { init, draw, click, change };
}
