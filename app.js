import { allPacks, putPack, delPack, check } from './packs.js';
import { makeQuiz } from './quiz.js';
import { render } from './fiches.js';
import { findRefs, findClauses, termMatcher, decorate, blockText, sectionOf, keysOf } from './link.js';

const $ = id => document.getElementById(id);
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const X = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const view = $('view'), panel = $('panel'), sheet = $('sheet'), sbody = $('sbody');

// ---------- Etat (reste sur le telephone) ----------
const KEY = 'mdr.state';
let st = { lang: 'fr', tabs: [], act: null, prev: null, favs: [], recent: [], theme: 'auto', fs: 17, marks: false, terms: true, defSort: 'az', tocTab: 'a' };
try { Object.assign(st, JSON.parse(localStorage.getItem(KEY)) || {}); } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };

// ---------- Donnees ----------
const DB = {}, MATCH = {};
const load = async l => {
  const r = await fetch(`data-${l}.json`); if (!r.ok) throw new Error('data ' + l);
  const d = DB[l] = await r.json();
  for (const k in d.docs) d.docs[k].keys = keysOf(d.docs[k].h);
  MATCH[l] = termMatcher(d.defs, l);
  d.order = [...d.toc.flatMap(c => c.g.flatMap(g => g.a)), ...d.annexes];
};
const D = () => DB[st.lang];
// Documents importes : { iso13485: {...} }
const PACKS = {};
const packOf = id => PACKS[id.split('_')[0]];
const packs = () => Object.values(PACKS);
function addPack(p) {
  p.where = new Map();
  for (const id of p.order) { const n = p.docs[id].n; if (/^\d/.test(n)) p.where.set(n, id); p.docs[id].s.forEach(([s]) => p.where.set(s, id)); }
  p.match = termMatcher(p.defs, p.lang); PACKS[p.key] = p;
}
// Fiches pratiques : fic_xxx (reglement) ou iso13485_f.xxx (document importe)
let FI = null; const FIC = new Map(), FDOC = new Map();
const isFic = id => FIC.has(id);
const fpack = id => id.startsWith('fic_') ? null : packOf(id);
function ficInit() {
  FIC.clear(); FDOC.clear(); cache.clear();
  if (FI) FI.f.forEach(f => FIC.set('fic_' + f.k, f));
  for (const p of packs()) p.fiches?.f.forEach(f => FIC.set(p.key + '_f.' + f.k, f));
}
const fset = id => fpack(id) ? fpack(id).fiches : FI;
const ficIds = p => [...FIC.keys()].filter(id => (fpack(id) || null) === (p || null));
function ficDoc(id) {
  const key = st.lang + id, f = FIC.get(id); if (!f) return; if (FDOC.has(key)) return FDOC.get(key);
  const L = st.lang === 'fr' ? 0 : 1, pk = fpack(id);
  const r = render(f.x.map(x => x[L]), raw => {
    let [r, label] = raw.split('^'), m, to, s = '';
    const a = (d, s, l) => `<a href="#" class="ref" data-doc="${esc(d)}"${s ? ` data-t="${esc(s)}"` : ''}>${label ? esc(label) : l}</a>`;
    if (r[0] === '>') { to = (pk ? pk.key + '_f.' : 'fic_') + r.slice(1); return FIC.has(to) ? a(to, '', esc(full(to))) : esc(label || ''); }
    if (pk && !r.startsWith('mdr ')) return pk.where.has(r) ? a(pk.where.get(r), r === pk.docs[pk.where.get(r)].n ? '' : r, esc(r)) : esc(label || r);
    r = r.replace(/^mdr /, ''); const mdr = pk ? 'MDR ' : '';
    if (m = /^d(\d+)$/.exec(r)) { const d = D().defs[m[1] - 1]; return d ? `<a href="#" class="term" data-def="${m[1]}">${esc(label || d.t[0])}</a>` : esc(label || ''); }
    if (m = /^R(\d+)$/.exec(r)) { const x = D().docs.anx_VIII.s.find(x => new RegExp('(?:Règle|Rule) ' + m[1] + '$').test(x[1])); return x ? a('anx_VIII', x[0], mdr + T('règle ', 'Rule ') + m[1]) : esc(label || r); }
    if (m = /^(\d+[a-f]?)(?:\((\w+)\))?$/.exec(r)) { to = 'art_' + m[1]; s = m[2] || ''; }
    else if (m = /^([IVX]+)(?: (\S+))?$/.exec(r)) { to = 'anx_' + m[1]; s = m[2] || ''; }
    if (!to || !D().docs[to]) return esc(label || r);
    return a(to, s, esc(mdr + (isAnx(to) ? T('annexe ', 'Annex ') : T('art. ', 'Art. ')) + D().docs[to].n + secLabel(to, s)));
  });
  const d = { n: f.n[L], t: f.t[L], h: r.h, s: r.s, keys: new Set() }; FDOC.set(key, d); return d;
}
const doc = id => D().docs[id] || ficDoc(id) || packOf(id)?.docs[id];
const T = (fr, en) => st.lang === 'fr' ? fr : en; // uniquement pour les libelles du reglement
const isAnx = id => id.startsWith('anx_');
const full = id => isFic(id) ? T('Fiche ', 'Guide ') + FIC.get(id).n[st.lang === 'fr' ? 0 : 1] : packOf(id) ? `${packOf(id).name.replace(/:\d{4}$/, '')} — ${doc(id).n}` : (isAnx(id) ? T('Annexe ', 'Annex ') : 'Article ') + doc(id).n;
const short = id => isFic(id) ? full(id) : packOf(id) ? packOf(id).short + ' · ' + doc(id).n : (isAnx(id) ? 'Ann. ' : 'Art. ') + doc(id).n;
const BIS = { a: 'bis', b: 'ter', c: 'quater', d: 'quinquies', e: 'sexies', f: 'septies', g: 'octies', h: 'nonies', i: 'decies' };
const secLabel = (id, s) => {
  if (!s || isFic(id)) return '';
  if (packOf(id)) return s === doc(id).n ? '' : ' › ' + s;
  if (!isAnx(id)) return st.lang === 'fr' ? ', § ' + s.replace(/^(\d+)([a-i])$/, (m, a, b) => a + ' ' + BIS[b]) : '(' + s + ')';
  const [c, n] = s.split(':'), part = /^[A-C]$/.test(c) ? T('partie ', 'Part ') : T('chapitre ', 'Chapter ');
  return ', ' + (n ? 'section ' + n : part + c);
};

// ---------- Construction d'un document avec ses liens ----------
const cache = new Map();
function built(id) {
  const k = [st.lang, id, st.terms].join();
  if (cache.has(k)) return cache.get(k);
  const el = document.createElement('article'), fi = isFic(id), pk = fi ? null : packOf(id);
  el.className = 'doc' + (isAnx(id) ? ' annex' : fi ? ' fiche' : ''); el.lang = pk ? pk.lang : st.lang; el.innerHTML = doc(id).h;
  if (!fi) el.querySelectorAll('p').forEach((p, i) => {
    p.dataset.i = i;
    const txt = blockText(p), s = sectionOf(p), refs = pk ? findClauses(txt, { doc: id, s }, pk.where) : findRefs(txt, st.lang, { doc: id, s }, D().docs), seen = new Set();
    let all = refs;
    if (st.terms) {
      // une seule occurrence par bloc ; dans l'article 2, on ne lie pas un terme a sa propre definition
      const own = id === 'art_2' ? D().defs.findLast(d => d.b <= i) : null;
      if (own) seen.add(own.n);
      if (pk) seen.add(s);
      const t = (pk && /^h\d$/.test(p.className) ? [] : (pk ? pk.match : MATCH[st.lang])(txt)).filter(m => !seen.has(m.def) && seen.add(m.def) && !refs.some(r => r.a < m.b && m.a < r.b));
      all = [...refs, ...t].sort((a, b) => a.a - b.a);
    }
    if (all.length) decorate(p, all, r => {
      const a = document.createElement('a'); a.href = '#';
      if (r.def) { a.className = 'term'; a.dataset.def = pk ? pk.key + ':' + r.def : r.def; }
      else { a.className = 'ref'; a.dataset.doc = r.to.doc; if (r.to.s) a.dataset.t = r.to.s; }
      return a;
    });
  });
  if (cache.size > 40) cache.delete(cache.keys().next().value);
  cache.set(k, el);
  return el;
}
const target = (root, s) => root.querySelector(`[data-s="${CSS.escape(s)}"]`);
const level = e => { const m = /\bh([2-6])\b/.exec(e.className || ''); return e.tagName === 'P' && m ? +m[1] : e.tagName === 'P' && e.className === 'ht' ? 6 : 0; };
// Extrait une section : l'element vise et ce qui le suit, jusqu'a la section suivante de meme rang
function extract(id, s) {
  const src = built(id), out = document.createElement('div'); out.className = src.className; out.lang = src.lang;
  const e = s && target(src, s);
  if (!e) { out.append(...src.cloneNode(true).childNodes); return out; }
  out.append(e.cloneNode(true));
  const lv = level(e); let n = e.nextElementSibling, first = true;
  while (n) {
    const l = level(n);
    if (lv ? (l && l <= lv && !(first && l === lv && !n.dataset.s)) : (n.dataset.s || l)) break;
    out.append(n.cloneNode(true)); n = n.nextElementSibling; first = false;
  }
  return out;
}

// ---------- Onglets et lecture ----------
const tab = () => st.tabs.find(t => t.id === st.act);
let shown = '';
function paint(goal) {
  const t = tab();
  $('secs').hidden = !t || !doc(t.doc).s?.length;
  $('star').hidden = !t;
  document.querySelectorAll('#lang i').forEach(i => i.classList.toggle('on', i.dataset.l === st.lang));
  document.documentElement.lang = st.lang;
  document.body.classList.toggle('marks', st.marks);
  if (!t) {
    $('ttl').innerHTML = '<b>MDR</b><span>' + T('Règlement (UE) 2017/745', 'Regulation (EU) 2017/745') + '</span>';
    view.innerHTML = '<div class="page"><p class="empty">Aucun onglet ouvert. Choisissez un article ou une annexe dans le sommaire.</p><button class="btn p" data-go="toc">Ouvrir le sommaire</button></div>'; shown = '';
  } else {
    const d = doc(t.doc), fi = isFic(t.doc), pk = fi ? null : packOf(t.doc), o = fi ? ficIds(fpack(t.doc)) : (pk || D()).order, i = o.indexOf(t.doc), pg = pk && pk.toc.find(g => g.a.includes(t.doc)), c = D().toc.find(c => c.g.some(g => g.a.includes(t.doc)));
    $('ttl').innerHTML = `<b>${esc(full(t.doc))}</b><span>${esc(d.t)}</span>`;
    const el = built(t.doc).cloneNode(true);
    el.insertAdjacentHTML('afterbegin', (fi ? `<div class="crumb">${T('Fiches pratiques', 'Practical guides')} — ${esc(fpack(t.doc) ? fpack(t.doc).name : 'MDR')}</div>` : pk ? `<div class="crumb">${esc(pk.name)}${pg.a.length > 1 ? ' — ' + esc(pg.n + ' ' + pg.t) : ''}</div>` : c ? `<div class="crumb">${T('Chapitre', 'Chapter')} ${c.n} — ${esc(c.t)}</div>` : '<div class="crumb">' + T('Annexes', 'Annexes') + '</div>') + `<h1><small>${esc(full(t.doc))}</small>${esc(d.t)}</h1>`);
    const step = (id, cl, w) => id ? `<button class="${cl}" data-here="${id}"><b>${w}${esc(short(id))}</b>${esc(doc(id).t.length > 60 ? doc(id).t.slice(0, 58) + '…' : doc(id).t)}</button>` : '';
    el.insertAdjacentHTML('beforeend', `<div class="steps">${step(o[i - 1], 'pv', '‹ ')}${step(o[i + 1], 'nx', '')}</div>`);
    view.replaceChildren(el); shown = t.doc;
    $('star').setAttribute('aria-pressed', st.favs.includes(t.doc));
    if (goal && goal.s != null && target(el, goal.s)) reveal(target(el, goal.s));
    else if (goal && goal.i != null) reveal(el.querySelector(`p[data-i="${goal.i}"]`));
    else restore(t);
  }
  strip(); save();
}
function reveal(e) {
  if (!e) return;
  view.scrollTop += e.getBoundingClientRect().top - view.getBoundingClientRect().top - 14;
  const f = e.matches('p') && e.closest('.li') && !e.dataset.s ? e : e; f.classList.add('flash'); setTimeout(() => f.classList.remove('flash'), 2700);
  keep();
}
function restore(t) {
  view.scrollTop = 0; if (!t.p) return;
  const e = view.querySelector(`p[data-i="${t.p}"]`); if (!e) return;
  const r = e.getBoundingClientRect();
  view.scrollTop += r.top + (t.o || 0) * r.height - view.getBoundingClientRect().top;
}
// Position = bloc de texte en haut de l'ecran + fraction : valable dans l'autre langue et a toute taille de texte
function keep() {
  const t = tab(); if (!t || shown !== t.doc) return;
  if (view.scrollTop < 8) { t.p = 0; t.o = 0; return save(); }
  const y = view.getBoundingClientRect().top;
  for (const p of view.querySelectorAll('p[data-i]')) {
    const r = p.getBoundingClientRect();
    if (r.height && r.bottom > y + 1) { t.p = +p.dataset.i; t.o = Math.max(-.5, (y - r.top) / r.height); if (t.p === 0 && t.o <= 0) t.p = 0; break; }
  }
  save();
}
let kt; view.addEventListener('scroll', () => { clearTimeout(kt); kt = setTimeout(keep, 150); }, { passive: true });

function strip() {
  $('tabs').innerHTML = st.tabs.map(t => `<div class="tab${t.id === st.act ? ' on' : ''}"><button data-tab="${t.id}"${t.id === st.act ? ' aria-current="true"' : ''}>${esc(short(t.doc))}</button>${t.id === st.act ? `<button class="x" data-close="${t.id}" aria-label="Fermer ${esc(short(t.doc))}">${X}</button>` : ''}</div>`).join('');
  $('count').firstElementChild.textContent = st.tabs.length;
  $('swap').disabled = !st.tabs.some(t => t.id === st.prev && t.id !== st.act);
  const on = $('tabs').querySelector('.on'); if (on) { const b = $('tabs'); const l = on.offsetLeft - b.offsetLeft; if (l < b.scrollLeft || l + on.offsetWidth > b.scrollLeft + b.clientWidth) b.scrollLeft = l - 40; }
}

// ---------- Historique : le bouton retour d'Android ferme l'apercu, puis le panneau, puis revient en arriere ----------
let ui = { panel: null, sheet: false };
const snap = o => ({ mdr: 1, tab: st.act, doc: tab() ? tab().doc : null, panel: ui.panel, sheet: ui.sheet, ...o });
const push = () => history.pushState(snap(), '');
const swapState = () => history.replaceState(snap(), '');
addEventListener('popstate', e => {
  const s = e.state; if (!s || !s.mdr) return;
  if (ui.sheet) hideSheet();
  if (ui.panel !== s.panel) s.panel ? showPanel(s.panel) : hidePanel();
  if (s.sheet) { history.replaceState({ ...s, sheet: false }, ''); }
  const cur = tab();
  if (s.doc && (!cur || cur.id !== s.tab || cur.doc !== s.doc)) {
    keep();
    let t = st.tabs.find(t => t.id === s.tab);
    if (!t) { t = { id: s.tab, doc: s.doc }; st.tabs.push(t); } // onglet ferme entre-temps : on le rouvre
    if (t.doc !== s.doc) { t.doc = s.doc; t.p = s.p || 0; t.o = s.o || 0; }
    activate(t.id); paint();
  }
});
function activate(id) { if (st.act !== id) { st.prev = st.act; st.act = id; } const t = tab(); if (t) st.recent = [t.doc, ...st.recent.filter(d => d !== t.doc)].slice(0, 15); }
const newId = () => Math.max(0, ...st.tabs.map(t => t.id)) + 1 + (Date.now() % 1e6) * 1000;

// Ouvre un document. mode 'tab' : reutilise l'onglet deja ouvert sur ce document, sinon en cree un. 'here' : remplace.
function open(id, goal, mode = 'tab') {
  if (!doc(id)) return;
  keep();
  const overlay = ui.panel || ui.sheet;
  // memorise la position de lecture dans l'entree d'historique que l'on quitte
  const cur = tab(), from = cur && { p: cur.p, o: cur.o };
  if (!overlay) history.replaceState(snap(from), '');
  let t = st.tabs.find(t => t.doc === id && (mode === 'tab' || t.id === st.act));
  if (!t && mode === 'here' && cur) { cur.doc = id; cur.p = 0; cur.o = 0; t = cur; }
  if (!t) { t = { id: newId(), doc: id, p: 0, o: 0 }; const i = st.tabs.findIndex(x => x.id === st.act); st.tabs.splice(i + 1, 0, t); }
  activate(t.id);
  hideSheet(); hidePanel();
  overlay ? swapState() : push();
  paint(goal);
}
function closeTab(id) {
  const i = st.tabs.findIndex(t => t.id === id); if (i < 0) return;
  keep(); st.tabs.splice(i, 1);
  if (st.act === id) { const n = st.tabs.find(t => t.id === st.prev) || st.tabs[i] || st.tabs[i - 1]; st.act = n ? n.id : null; st.prev = null; paint(); }
  else { if (st.prev === id) st.prev = null; strip(); save(); }
  swapState();
}

// ---------- Apercu (bas de l'ecran) ----------
let stack = [], back = null;
function hideSheet() { if (!ui.sheet) return; ui.sheet = false; stack = []; sheet.hidden = $('scrim').hidden = true; if (back && back.isConnected) back.focus({ preventScroll: true }); back = null; }
function closeSheet() { if (ui.sheet) history.back(); }
function showSheet(item) {
  if (!ui.sheet) { back = document.activeElement; ui.sheet = true; push(); sheet.hidden = $('scrim').hidden = false; }
  else if (stack.length) stack[stack.length - 1].y = sbody.scrollTop;
  stack.push(item); drawSheet(); sbody.focus({ preventScroll: true });
}
function drawSheet() {
  const it = stack[stack.length - 1]; $('sback').hidden = stack.length < 2;
  const [title, body, foot] = it.draw();
  $('stitle').innerHTML = title; typeof body === 'string' ? sbody.innerHTML = body : sbody.replaceChildren(body);
  $('sfoot').innerHTML = foot || ''; $('sfoot').hidden = !foot; sbody.scrollTop = it.y || 0;
}
const peekRef = (id, s) => showSheet({ draw: () => [
  `${esc(full(id) + secLabel(id, s))}<small>${esc(doc(id).t)}</small>`, extract(id, s),
  `<button class="btn p" data-open="${id}" data-t="${s || ''}">Nouvel onglet</button><button class="btn" data-here="${id}" data-t="${s || ''}">Ouvrir ici</button>`] });
const peekDef = n => showSheet({ draw: () => {
  const d = D().defs.find(x => x.n === n), o = DB[st.lang === 'fr' ? 'en' : 'fr'].defs.find(x => x.n === n), el = document.createElement('div');
  el.className = 'doc'; el.lang = st.lang;
  const src = built('art_2').querySelector(`p[data-i="${d.b}"]`).closest('.c'); el.append(...src.cloneNode(true).childNodes);
  return [`${esc(d.t.join(' / '))}<small lang="${st.lang === 'fr' ? 'en' : 'fr'}">${st.lang === 'fr' ? 'EN' : 'FR'} : ${esc(o.t.join(' / '))} · art. 2(${n})</small>`, el, `<button class="btn" data-open="art_2" data-i="${d.b}">Voir dans l'article 2</button>`];
} });
const peekPackDef = (k, n) => showSheet({ draw: () => {
  const p = PACKS[k], d = p.defs.find(x => x.n === n), el = extract(d.d, n); el.firstChild.remove();
  return [`${esc(d.t.join(' / '))}<small>${esc(p.name)} · ${n}</small>`, el, `<button class="btn" data-open="${d.d}" data-t="${n}">Voir dans la clause 3</button>`];
} });
const peekNote = id => { const n = (packOf(tab()?.doc || '') || {}).notes?.[id] || D().notes[id] || ''; showSheet({ draw: () => ['Note de bas de page', `<p>${esc(n)}</p>`] }); };
const peekSecs = () => { const id = tab().doc; showSheet({ draw: () => {
  const c = sectionAt();
  return [`${esc(full(id))}<small>${esc(doc(id).t)}</small>`, doc(id).s.length ? doc(id).s.map(([s, t, d]) => `<button class="row ${d ? 'd' + d : 'ch'}${s === c ? ' cur' : ''}" data-jump="${esc(s)}"><span class="g">${esc(t)}</span></button>`).join('') : '<p class="empty">Cette annexe n\'a pas de sections.</p>'];
} }); const e = sbody.querySelector('.cur'); if (e) e.scrollIntoView({ block: 'center' }); };
function sectionAt() { const y = view.getBoundingClientRect().top + 30, ks = new Set(doc(tab().doc).s.map(s => s[0])); let c = ''; for (const e of view.querySelectorAll('[data-s]')) { if (e.getBoundingClientRect().top > y) break; if (ks.has(e.dataset.s)) c = e.dataset.s; } return c; }

// ---------- Panneaux ----------
function hidePanel() { ui.panel = null; panel.hidden = true; panel.replaceChildren(); nav(); }
const nav = () => document.querySelectorAll('#nav button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === ui.panel));
function showPanel(p) { ui.panel = p; panel.hidden = false; panel.innerHTML = '<div class="page"></div>'; panel.scrollTop = 0; nav(); PANELS[p](panel.firstChild); }
function openPanel(p) {
  if (ui.panel === p) { if (tab()) history.back(); return; }
  const had = ui.panel; keep(); if (!had) history.replaceState(snap(tab() && { p: tab().p, o: tab().o }), '');
  showPanel(p); had ? swapState() : push();
}
const row = (id, extra = '') => `<button class="row" data-open="${id}"${extra}><span class="n">${doc(id).n}</span><span class="g">${esc(doc(id).t)}</span></button>`;
const listRow = id => `<button class="row" data-open="${id}"><span class="g">${esc(full(id))}<small>${esc(doc(id).t)}</small></span></button>`;
const PANELS = {
  toc(el) {
    const cur = tab() && tab().doc, pk = PACKS[st.tocTab], a = !pk && st.tocTab !== 'x', x = !pk && !a;
    el.innerHTML = `<div class="bar"><div class="seg"><button data-toc="a" aria-pressed="${a}">Articles</button><button data-toc="x" aria-pressed="${x}">Annexes</button>${packs().map(p => `<button data-toc="${p.key}" aria-pressed="${p === pk}">${esc(p.name.replace(/:\d{4}$/, ''))}</button>`).join('')}</div></div>` + (pk
      ? pk.toc.map(g => { const one = g.a.length === 1 && doc(g.a[0]).t === g.t; const secs = id => doc(id).s.map(([k, t, d]) => `<button class="row d${d + (one ? 0 : 1)}" data-open="${id}" data-t="${esc(k)}"><span class="g">${esc(t)}</span></button>`).join('');
        if (one && !doc(g.a[0]).s.length) return `<button class="row" data-open="${g.a[0]}"><span class="n">${/^[1-9]/.test(g.n) ? g.n : ''}</span><span class="g">${esc(g.t)}</span></button>`;
        return `<details${g.a.includes(cur) ? ' open' : ''}><summary><span class="n">${/^[1-9]/.test(g.n) ? g.n : ''}</span><span>${esc(g.t)}</span></summary>${one ? `<button class="row ch" data-open="${g.a[0]}"><span class="g">Tout ouvrir</span></button>` + secs(g.a[0]) : g.a.map(id => `<button class="row ch" data-open="${id}"><span class="g">${esc(doc(id).n + ' ' + doc(id).t)}</span></button>` + secs(id)).join('')}</details>`; }).join('') + (pk.notice ? `<p class="empty">${esc(pk.notice)}</p>` : '')
      : a
      ? D().toc.map(c => `<details${c.g.some(g => g.a.includes(cur)) ? ' open' : ''}><summary><span class="n">${c.n}</span><span><small class="sec">${T('art.', 'Art.')} ${doc(c.g[0].a[0]).n}–${doc(c.g.at(-1).a.at(-1)).n}</small>${esc(c.t)}</span></summary>${c.g.map(g => (g.t ? `<div class="sec">${esc(g.t)}</div>` : '') + g.a.map(id => row(id)).join('')).join('')}</details>`).join('')
      : D().annexes.map(id => { const s = doc(id).s; return s.length ? `<details${id === cur ? ' open' : ''}><summary><span class="n">${doc(id).n}</span><span>${esc(doc(id).t)}</span></summary><button class="row ch" data-open="${id}"><span class="g">Ouvrir l'annexe ${doc(id).n}</span></button>${s.map(([k, t, d]) => `<button class="row ${d ? 'd' + d : 'ch'}" data-open="${id}" data-t="${esc(k)}"><span class="g">${esc(t)}</span></button>`).join('')}</details>` : row(id); }).join(''));
  },
  defs(el) {
    el.innerHTML = `<div class="bar"><input id="dq" type="search" placeholder="Filtrer les définitions (FR ou EN)" aria-label="Filtrer les définitions" autocomplete="off"><div class="seg"><button data-sort="az" aria-pressed="${st.defSort === 'az'}">A–Z</button><button data-sort="n" aria-pressed="${st.defSort !== 'az'}">N° de l'article 2</button></div></div><div id="dl"></div>`;
    const draw = () => { const q = norm($('dq').value.trim()); const own = defList(q).map(defRow).join(''), ext = packs().map(p => { const r = packDefs(p, q); return r.length ? `<h2>${esc(p.name)}</h2>` + r.map(d => packDefRow(p, d)).join('') : ''; }).join(''); $('dl').innerHTML = (own && ext ? '<h2>MDR, article 2</h2>' : '') + own + ext || '<p class="empty">Aucune définition ne correspond.</p>'; };
    $('dq').addEventListener('input', draw); draw();
  },
  find(el) {
    el.innerHTML = `<div class="bar"><input id="q" type="search" enterkeyhint="search" placeholder="61 · 10(9) · annexe XIV · un mot" aria-label="Aller à ou chercher" autocomplete="off" autocapitalize="off">${packs().length ? `<div class="seg">${[['all', 'Tout'], ['mdr', 'MDR'], ...packs().map(p => [p.key, p.name.replace(/:\d{4}$/, '')])].map(([k, t]) => `<button data-scope="${k}" aria-pressed="${scope() === k}">${esc(t)}</button>`).join('')}</div>` : ''}</div><div id="res"></div>`;
    const q = $('q'); q.value = lastQ; let to;
    q.addEventListener('input', () => { clearTimeout(to); to = setTimeout(() => { lastQ = q.value; limit = 40; search(); }, 140); });
    q.addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(to); lastQ = q.value; search(); const g = $('res').querySelector('[data-goto]'); g ? g.click() : q.blur(); } });
    search(); q.focus(); q.select();
  },
  fic(el) {
    const L = st.lang === 'fr' ? 0 : 1, has = packs().filter(p => p.fiches), pk = has.find(p => p.key === st.ficTab) || null, F = pk ? pk.fiches : FI, cur = tab() && tab().doc;
    el.innerHTML = (has.length ? `<div class="bar"><div class="seg"><button data-fic="mdr" aria-pressed="${!pk}">MDR</button>${has.map(p => `<button data-fic="${p.key}" aria-pressed="${p === pk}">${esc(p.name.replace(/:\d{4}$/, ''))}</button>`).join('')}</div></div>` : '')
      + (F ? F.groups.map(g => `<h2>${esc(g[1 + L])}</h2>` + ficIds(pk).filter(id => FIC.get(id).g === g[0]).map(id => { const f = FIC.get(id); return `<button class="row${id === cur ? ' cur' : ''}" data-open="${id}"><span class="g"><b>${esc(f.t[L])}</b><small>${esc(f.d[L])}</small></span></button>`; }).join('')).join('') : '<p class="empty">Les fiches n\'ont pas pu être chargées. Rouvrez l\'application avec du réseau.</p>')
      + '<p class="empty">Aide-mémoire rédigés pour cette application, sans valeur officielle. En cas de doute, seul le texte lié fait foi.</p>';
  },
  favs(el) {
    const rec = st.recent.filter(d => !st.favs.includes(d));
    el.innerHTML = `<h2>Favoris</h2>${st.favs.length ? st.favs.map(id => `<div class="rowx">${listRow(id)}<button class="x" data-unfav="${id}" aria-label="Retirer ${esc(full(id))} des favoris">${X}</button></div>`).join('') : '<p class="empty">Touchez l\'étoile en haut d\'un article pour le retrouver ici.</p>'}${rec.length ? `<h2>Consultés récemment</h2>${rec.map(listRow).join('')}` : ''}`;
  },
  tabs(el) {
    el.innerHTML = `<h2>${st.tabs.length} onglet${st.tabs.length > 1 ? 's' : ''} ouvert${st.tabs.length > 1 ? 's' : ''}</h2>` + st.tabs.map(t => `<div class="rowx"><button class="row${t.id === st.act ? ' cur' : ''}" data-tab="${t.id}"><span class="g">${esc(full(t.doc))}<small>${esc(doc(t.doc).t)}</small></span></button><button class="x" data-close="${t.id}" aria-label="Fermer ${esc(full(t.doc))}">${X}</button></div>`).join('') + (st.tabs.length > 1 ? '<button class="btn" data-closeall>Fermer tous les onglets sauf celui affiché</button>' : '');
  }
};
const quiz = makeQuiz({ esc, full, built, secLabel, doc: id => doc(id), D: () => D(), pack: k => PACKS[k], lang: () => st.lang, toast: (...a) => toast(...a),
  redraw(top) { if (ui.panel !== 'quiz') return; const y = top ? 0 : panel.scrollTop; quiz.draw(panel.firstChild); panel.scrollTop = y; const n = panel.querySelector('[data-qnext]'); if (n) n.focus({ preventScroll: true });
    // Apres une reponse : descend juste assez pour montrer le texte officiel, sans cacher les reponses
    const qp = !top && n && panel.querySelector('.qp'); if (qp) panel.scrollTop += Math.max(0, Math.min(qp.getBoundingClientRect().bottom + 12 - n.parentElement.getBoundingClientRect().top, panel.querySelector('.opt').getBoundingClientRect().top - panel.querySelector('.bar').getBoundingClientRect().bottom - 8)); } });
PANELS.quiz = el => quiz.draw(el);
let QZ = null; const quizInit = () => { if (QZ) quiz.init(QZ, packs()); };
const other = () => DB[st.lang === 'fr' ? 'en' : 'fr'];
const defList = q => {
  const w = q.split(' ').filter(Boolean), hit = (d, i) => { const s = norm(d.t.join(' ') + ' ' + other().defs[i].t.join(' ')); return w.every(x => s.includes(x)) || q === String(d.n); };
  const r = D().defs.filter(hit); return st.defSort === 'az' ? r.sort((a, b) => a.t[0].localeCompare(b.t[0], st.lang)) : r;
};
const packDefs = (p, q) => { const w = q.split(' ').filter(Boolean), r = p.defs.filter(d => w.every(x => norm(d.t.join(' ')).includes(x)) || q === d.n); return st.defSort === 'az' ? r.sort((a, b) => a.t[0].localeCompare(b.t[0], p.lang)) : r; };
const packDefRow = (p, d) => `<button class="row" data-def="${p.key}:${d.n}"><span class="n">${d.n}</span><span class="g">${esc(d.t.join(' / '))}<small>${esc(p.name)}</small></span></button>`;
const defRow = d => `<button class="row" data-def="${d.n}"><span class="n">${d.n}</span><span class="g">${esc(d.t.join(' / '))}<small>${esc(other().defs[d.n - 1].t.join(' / '))}</small></span></button>`;

// ---------- Recherche ----------
// Conserve la longueur du texte, pour pouvoir surligner
const norm = s => s.toLowerCase().replace(/[\u00a0\u202f\t\n]/g, ' ').replace(/[’‘]/g, "'").replace(/[‑–]/g, '-').replace(/[à-ÿ]/g, c => c.normalize('NFD')[0]);
const INDEX = {}; let lastQ = '', limit = 40;
function index(l) {
  if (INDEX[l]) return INDEX[l];
  if (l.startsWith('f:')) { // fiches, dans la langue affichee
    const out = [], box = document.createElement('template');
    for (const id of ficIds(PACKS[l.split(':')[1]])) { box.innerHTML = ficDoc(id).h; box.content.querySelectorAll('p').forEach((p, i) => { const t = p.textContent; out.push({ id, i, t, n: norm(t), s: '' }); }); }
    return INDEX[l] = out;
  }
  const out = [], box = document.createElement('template'), src = DB[l] || PACKS[l];
  for (const id of src.order) {
    box.innerHTML = `<div class="doc">${src.docs[id].h}</div>`;
    box.content.querySelectorAll('p').forEach((p, i) => { const t = blockText(p); out.push({ id, i, t, n: norm(t), s: sectionOf(p) }); });
  }
  return INDEX[l] = out;
}
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII'];
function goTo(q) {
  const out = []; let m; q = q.toLowerCase().trim();
  for (const p of packs()) { // « 7.3.4 », « iso 7 », « 13485 8.5.2 », « clause 7.3 »
    const m = new RegExp('^(iso\\s*' + p.short + '|' + p.short + '|iso|clause)?[\\s:,]*(\\d(?:\\.\\d{1,2}){0,3})$').exec(q); if (!m || (!m[1] && !m[2].includes('.'))) continue;
    if (p.where.has(m[2])) { const id = p.where.get(m[2]); out.push([id, m[2] === doc(id).n ? '' : m[2]]); }
    else p.toc.find(g => g.n === m[2])?.a.forEach(id => out.push([id, '']));
  }
  const suf = { bis: 'a', ter: 'b', quater: 'c', quinquies: 'd', sexies: 'e', septies: 'f' };
  if ((m = /^(?:art(?:icle)?s?\.?\s*)?(\d{1,3})(?:er)?\s?(bis|ter|quater|quinquies|[a-f](?![a-z]))?(?:\s*(?:\(|§|,|\.|-|\s)\s*(?:§|par(?:agraphe|agraph)?\.?)?\s*(\d{1,2})\s?(bis|ter|quater|quinquies|sexies|septies|[a-f])?\)?)?$/.exec(q))) {
    const id = 'art_' + m[1] + (m[2] ? suf[m[2]] || m[2] : ''), s = m[3] ? m[3] + (m[4] ? suf[m[4]] || m[4] : '') : '';
    if (doc(id)) { if (s && doc(id).keys.has(s)) out.push([id, s]); else out.push([id, '']); if (!m[2] && !s && doc(id + 'a')) out.push([id + 'a', '']); }
  }
  if ((m = /^(?:(annexe?s?|anx|ann?\.?)\s*)?([ivx]+|\d{1,2})(?:[\s,.:-]+(?:(chapitre|chapter|chap\.?|partie|part|section|sect?\.?|point|§)\s*)?([\d.]+|[ivx]+|[abc]))?$/.exec(q)) && (m[1] || /^[ivx]/.test(m[2]))) {
    const id = 'anx_' + (/\d/.test(m[2]) ? ROMAN[+m[2]] : m[2].toUpperCase());
    if (doc(id)) {
      const w = m[4] && m[4].replace(/\.$/, ''), ks = [...doc(id).keys];
      const hits = !w ? [] : /\d/.test(w) ? ks.filter(k => k.split(':')[1] === w) : ks.filter(k => k === w.toUpperCase() + ':');
      hits.length ? hits.forEach(k => out.push([id, k])) : out.push([id, '']);
    }
  }
  if ((m = /^(?:r[èe]gle|rule)\s*(\d+)$/.exec(q))) { const s = doc('anx_VIII').s.find(x => new RegExp('(?:Règle|Rule) ' + m[1] + '$').test(x[1])); if (s) out.push(['anx_VIII', s[0], s[1].replace(/^[\d.]+\s*/, '')]); }
  return out;
}
const mark = (t, n, words) => { // extrait autour du premier mot trouve
  const at = Math.min(...words.map(w => n.indexOf(w)).filter(x => x >= 0)), a = at < 70 ? 0 : t.lastIndexOf(' ', at - 45) + 1, b = Math.min(t.length, a + 210);
  let o = '', p = a; const hit = [];
  for (const w of words) { let i = n.indexOf(w, a); while (i >= 0 && i < b) { hit.push([i, i + w.length]); i = n.indexOf(w, i + w.length); } }
  hit.sort((x, y) => x[0] - y[0]);
  for (const [x, y] of hit) { if (x < p) continue; o += esc(t.slice(p, x)) + '<mark>' + esc(t.slice(x, y)) + '</mark>'; p = y; }
  return (a ? '… ' : '') + o + esc(t.slice(p, Math.max(p, b))) + (b < t.length ? ' …' : '');
};
function lookup(l, q) {
  const w = q.split(' ').filter(Boolean), ph = [], all = [];
  for (const x of index(l)) { if (x.n.includes(q)) ph.push(x); else if (w.length > 1 && w.every(y => x.n.includes(y))) all.push(x); }
  return { ph, all, w };
}
const scope = () => st.scope === 'mdr' || PACKS[st.scope] ? st.scope : 'all';
function search() {
  const res = $('res'); if (!res) return;
  const q = norm(lastQ.trim()).replace(/ +/g, ' ');
  if (!q) { res.innerHTML = '<p class="empty">Tapez un numéro (61, 10(9), 10 bis), une annexe (annexe I 23.4), une règle (règle 11) ou des mots du texte.</p>'; return; }
  const sc = scope(), inMdr = sc !== PACKS[sc]?.key, pks = sc === 'all' ? packs() : packs().filter(p => p.key === sc);
  const gt = goTo(lastQ).filter(([id]) => packOf(id) ? pks.includes(packOf(id)) : inMdr); let h = '';
  if (gt.length) h += '<h2>Aller à</h2>' + gt.map(([id, s, x]) => `<button class="row" data-goto data-open="${id}" data-t="${s}"><span class="g">${esc(full(id) + secLabel(id, s) + (x ? ' — ' + x : ''))}<small>${esc(doc(id).t)}</small></span></button>`).join('');
  if (q.length > 1 && !/^\d+$/.test(q)) {
    const w = q.split(' '), ds = [...(inMdr ? defList(q).slice(0, 6).map(defRow) : []), ...pks.flatMap(p => packDefs(p, q).slice(0, 4).map(d => packDefRow(p, d)))], ti = [...(inMdr ? ficIds() : []), ...pks.flatMap(ficIds), ...(inMdr ? D().order : []), ...pks.flatMap(p => p.order)].filter(id => { const t = norm(doc(id).t); return w.every(x => t.includes(x)); }).slice(0, 8);
    if (ds.length) h += '<h2>Définitions</h2>' + ds.join('');
    if (ti.length) h += '<h2>Titres</h2>' + ti.map(listRow).join('');
  }
  if (q.length > 2 || (q.length > 1 && !gt.length)) {
    const fh = [...(inMdr && FI ? ['mdr'] : []), ...pks.filter(p => p.fiches).map(p => p.key)].flatMap(k => { const { ph, all, w } = lookup('f:' + k + ':' + st.lang, q); return [...ph.map(x => [x, [q]]), ...all.map(x => [x, w])]; });
    const byF = new Map(); fh.forEach(([x, w]) => byF.has(x.id) || byF.set(x.id, [x, w])); // un seul passage par fiche
    if (byF.size) h += '<h2>Fiches pratiques</h2>' + [...byF.values()].slice(0, 6).map(([x, ws]) => `<button class="row" data-open="${x.id}" data-i="${x.i}"><span class="g"><b>${esc(full(x.id))}</b><small>${mark(x.t, x.n, ws)}</small></span></button>`).join('');
    let total = 0; const max = pks.length && inMdr ? Math.max(10, limit - 30) : limit;
    for (const [l, name] of [...(inMdr ? [[st.lang, packs().length ? 'le MDR' : 'le texte']] : []), ...pks.map(p => [p.key, p.name])]) {
    const { ph, all, w } = lookup(l, q), n = ph.length + all.length, L = [...ph.map(x => [x, [q]]), ...all.map(x => [x, w])]; total += n;
    if (n) h += `<h2>${n} passage${n > 1 ? 's' : ''} dans ${esc(name)}</h2>` + L.slice(0, max).map(([x, ws]) => `<button class="row" data-open="${x.id}" data-i="${x.i}"><span class="g"><b>${esc(full(x.id) + secLabel(x.id, x.s))}</b><small>${mark(x.t, x.n, ws)}</small></span></button>`).join('') + (n > max ? '<button class="btn" data-more>Afficher plus de passages</button>' : '');
    }
    if (!total && !inMdr && !h) h = '<p class="empty">Aucun résultat dans ce document. Il est en anglais : essayez le terme anglais.</p>';
    else if (!total && !gt.length && inMdr) {
      const o = lookup(st.lang === 'fr' ? 'en' : 'fr', q), k = o.ph.length + o.all.length;
      h += k ? `<p class="empty">Aucun passage en ${T('français', 'anglais')}.</p><button class="btn" data-flip>Voir ${k} passage${k > 1 ? 's' : ''} en ${T('anglais', 'français')}</button>` : (h ? '' : '<p class="empty">Aucun résultat, ni en français ni en anglais.</p>');
    }
  }
  res.innerHTML = h || '<p class="empty">Aucun article ni annexe à ce numéro.</p>';
}

// ---------- Reglages ----------
let off = 'Vérification…', installEvt = null;
const showSettings = () => showSheet({ settings: 1, draw: () => ['Réglages et informations', `
  <div class="set"><span>Hors connexion<small>${off}</small></span></div>
  ${installEvt ? '<button class="btn p" data-install>Installer l\'application</button>' : ''}
  <div class="set"><span>Thème</span><div class="seg">${[['auto', 'Auto'], ['light', 'Clair'], ['dark', 'Sombre']].map(([k, t]) => `<button data-theme="${k}" aria-pressed="${st.theme === k}">${t}</button>`).join('')}</div></div>
  <div class="set"><span>Taille du texte</span><div class="seg"><button data-fs="-1" aria-label="Réduire">A−</button><button data-fs="1" aria-label="Agrandir">A+</button></div></div>
  <label class="set"><span>Souligner les termes définis<small>Un appui affiche la définition de l'article 2</small></span><input type="checkbox" data-opt="terms"${st.terms ? ' checked' : ''}></label>
  <label class="set"><span>Afficher les marques de modification<small>▼M7, ►C1… : actes qui ont modifié ou corrigé le texte</small></span><input type="checkbox" data-opt="marks"${st.marks ? ' checked' : ''}></label>
  <div class="page"><h2>Mes documents</h2>${packs().map(p => `<div class="set"><span>${esc(p.name)}<small>Sur cet appareil uniquement</small></span><button class="lk" data-drop="${p.key}">Retirer</button></div>`).join('') || '<p class="empty">Ajoutez une norme convertie pour cette application (fichier .json). Elle reste sur cet appareil.</p>'}<button class="btn" data-import>Importer un document</button></div>
  <div class="legal"><h2>Texte du MDR</h2>
  <p>Version consolidée du ${D().date.split('-').reverse().join('/')} (${D().celex}). Source : EUR-Lex, © Union européenne. Les renvois et les termes cliquables sont ajoutés automatiquement par l'application ; les considérants n'y figurent pas.</p>
  <p><b>Les textes consolidés n'ont pas de valeur juridique.</b> Seules les versions publiées au Journal officiel de l'Union européenne font foi. Application non officielle.</p>
  <p><a target="_blank" rel="noopener" href="https://eur-lex.europa.eu/legal-content/${st.lang.toUpperCase()}/TXT/?uri=CELEX:${D().celex}">Voir cette version sur EUR-Lex</a><br><a target="_blank" rel="noopener" href="https://eur-lex.europa.eu/eli/reg/2017/745">Vérifier s'il existe une version plus récente</a></p>
  <h2>Actes modificatifs et rectificatifs</h2><ul>${D().fam.map(f => `<li><a target="_blank" rel="noopener" href="${esc(f.u)}">${f.c}</a> — ${esc(f.t)}</li>`).join('')}</ul></div>`] });
function look() {
  const r = document.documentElement; st.theme === 'auto' ? delete r.dataset.theme : r.dataset.theme = st.theme; r.style.setProperty('--fs', st.fs + 'px');
}
function importDoc() {
  const i = document.createElement('input'); i.type = 'file';
  i.onchange = async () => {
    const f = i.files[0]; if (!f) return;
    let p; try { if (f.size > 2e7) throw new Error('taille'); p = check(await f.text()); } catch (e) { console.warn(e); return toast('Ce fichier n\'est pas un document valide pour cette application.', 'Fermer', () => {}); }
    try { await putPack(p); } catch (e) { console.warn(e); return toast('Le document n\'a pas pu être enregistré sur cet appareil.', 'Fermer', () => {}); }
    addPack(p); ficInit(); delete INDEX[p.key]; for (const k in INDEX) if (k.startsWith('f:')) delete INDEX[k]; quizInit(); st.tocTab = p.key; save(); paint();
    const go = () => { hideSheet(); showPanel('toc'); swapState(); }; go();
    toast(p.name + ' importé' + (p.quiz ? `, avec ${p.quiz.q.length} questions de quiz` : '') + (p.fiches ? `${p.quiz ? ' et' : ', avec'} ${p.fiches.f.length} fiches` : ''), null, null, 4500);
  };
  i.click();
}
async function dropDoc(k) {
  const p = PACKS[k]; await delPack(k); keep();
  st.tabs = st.tabs.filter(t => packOf(t.doc) !== p); st.favs = st.favs.filter(d => packOf(d) !== p); st.recent = st.recent.filter(d => packOf(d) !== p);
  delete PACKS[k]; delete INDEX[k]; ficInit(); quizInit(); if (st.tocTab === k) st.tocTab = 'a';
  if (!tab()) { st.act = st.tabs[0]?.id ?? null; } st.prev = null; paint(); if (ui.panel) showPanel(ui.panel); again(); swapState(); toast(p.name + ' retiré', null, null, 2500);
}
const again = () => { if (ui.sheet) { const y = sbody.scrollTop; drawSheet(); sbody.scrollTop = y; } };
function flip() {
  keep(); st.lang = st.lang === 'fr' ? 'en' : 'fr'; paint();
  if (ui.panel) { const y = panel.scrollTop, f = $('dq') && $('dq').value; showPanel(ui.panel); if (f) { $('dq').value = f; $('dq').dispatchEvent(new Event('input')); } panel.scrollTop = y; }
  again();
}
function toast(msg, act, fn, ms) { const t = $('toast'); t.innerHTML = `<span>${esc(msg)}</span>${act ? `<button>${esc(act)}</button>` : ''}`; t.hidden = false; if (act) t.querySelector('button').onclick = () => { t.hidden = true; fn(); }; clearTimeout(toast.t); if (ms) toast.t = setTimeout(() => t.hidden = true, ms); }

// ---------- Gestes ----------
document.addEventListener('click', e => {
  const b = e.target.closest('a,button'); if (!b) { if (e.target.id === 'scrim') closeSheet(); return; }
  const d = b.dataset, goal = d.t ? { s: d.t } : d.i ? { i: +d.i } : null;
  if (b.getAttribute('href') === '#') e.preventDefault();
  if (b.matches('a.ref')) return peekRef(d.doc, d.t);
  if (d.def) return d.def.includes(':') ? peekPackDef(...d.def.split(':')) : peekDef(+d.def);
  if (d.peek) return peekRef(d.peek, d.t);
  if (quiz.click(d)) return;
  if (d.scope) { st.scope = d.scope; save(); document.querySelectorAll('[data-scope]').forEach(x => x.setAttribute('aria-pressed', x === b)); limit = 40; return search(); }
  if (d.import != null) return importDoc();
  if (d.drop) return toast(`Retirer ${PACKS[d.drop].name} de cet appareil ?`, 'Retirer', () => dropDoc(d.drop), 6000);
  if (d.fn) { e.preventDefault(); return peekNote(d.fn); }
  if (d.open) return open(d.open, goal);
  if (d.here) return open(d.here, goal, 'here');
  if (d.jump) { hideSheet(); history.replaceState(snap(), ''); return reveal(target(view, d.jump)); }
  if (d.close) { closeTab(+d.close); if (ui.panel === 'tabs') st.tabs.length ? showPanel('tabs') : (hidePanel(), swapState()); return; }
  if (d.closeall != null) { st.tabs = st.tabs.filter(t => t.id === st.act); st.prev = null; strip(); save(); return showPanel('tabs'); }
  if (d.tab) {
    const id = +d.tab; if (id === st.act) { if (ui.panel) history.back(); return; }
    keep(); const ov = !!ui.panel; if (!ov) history.replaceState(snap({ p: tab()?.p, o: tab()?.o }), '');
    activate(id); hidePanel(); ov ? swapState() : push(); return paint();
  }
  if (d.p) return openPanel(d.p);
  if (d.go) return openPanel(d.go);
  if (d.fic) { st.ficTab = d.fic; save(); return showPanel('fic'); }
  if (d.toc) { st.tocTab = d.toc; save(); return showPanel('toc'); }
  if (d.sort) { st.defSort = d.sort; save(); const v = $('dq').value; showPanel('defs'); $('dq').value = v; return $('dq').dispatchEvent(new Event('input')); }
  if (d.unfav) { st.favs = st.favs.filter(x => x !== d.unfav); save(); paint(); return showPanel('favs'); }
  if (d.more != null) { limit += 60; return search(); }
  if (d.flip != null) return flip();
  if (d.theme) { st.theme = d.theme; look(); save(); return again(); }
  if (d.fs) { keep(); st.fs = Math.min(26, Math.max(14, st.fs + +d.fs)); look(); if (tab()) restore(tab()); return save(); }
  if (d.install != null) { installEvt.prompt(); installEvt = null; return again(); }
  switch (b.id) {
    case 'lang': return flip();
    case 'more': return showSettings();
    case 'secs': if (ui.panel) hidePanel(); return peekSecs();
    case 'sclose': return closeSheet();
    case 'sback': stack.pop(); return drawSheet();
    case 'count': return openPanel('tabs');
    case 'swap': { const id = st.prev; if (!st.tabs.some(t => t.id === id)) return; keep(); const ov = !!ui.panel; if (!ov) history.replaceState(snap({ p: tab().p, o: tab().o }), ''); activate(id); hidePanel(); ov ? swapState() : push(); return paint(); }
    case 'star': { const id = tab().doc; st.favs = st.favs.includes(id) ? st.favs.filter(x => x !== id) : [...st.favs, id]; b.setAttribute('aria-pressed', st.favs.includes(id)); save(); if (ui.panel === 'favs') showPanel('favs'); return toast(st.favs.includes(id) ? 'Ajouté aux favoris' : 'Retiré des favoris', null, null, 1600); }
  }
});
document.addEventListener('change', e => { if (e.target.dataset?.qt) return quiz.change(e.target.dataset.qt, e.target.checked); const o = e.target.dataset && e.target.dataset.opt; if (o) { keep(); st[o] = e.target.checked; paint(); } });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (ui.sheet) closeSheet(); else if (ui.panel && tab()) history.back(); }
  if (e.key === 'Tab' && ui.sheet) { // garde le focus dans l'apercu
    const f = [...sheet.querySelectorAll('button:not([hidden]),a,input')].filter(x => x.offsetParent); if (!f.length) return;
    if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === sbody)) { e.preventDefault(); f.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
  }
});
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (ui.sheet && stack.at(-1).settings) again(); });
addEventListener('pagehide', keep);
addEventListener('resize', () => { if (tab() && document.activeElement.tagName !== 'INPUT') restore(tab()); });

// ---------- Hors connexion ----------
async function offline() {
  const set = t => { off = t; if (ui.sheet && stack.at(-1).settings) again(); };
  if (!('serviceWorker' in navigator)) return set('Indisponible dans ce navigateur (une adresse HTTPS est nécessaire)');
  try {
    const had = !!navigator.serviceWorker.controller, reg = await navigator.serviceWorker.register('sw.js');
    const ask = w => toast('Une nouvelle version est disponible', 'Mettre à jour', () => { navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true }); w.postMessage('update'); });
    if (reg.waiting && had) ask(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ask(w); }); });
    await navigator.serviceWorker.ready;
    const ok = await caches.match('data-fr.json') && await caches.match('data-en.json') && await caches.match('app.js') && await caches.match('quiz.json') && await caches.match('fiches.json');
    set(ok ? '✓ Disponible hors ligne : tout le texte FR et EN est sur cet appareil' : 'Téléchargement incomplet : rouvrez l\'application avec du réseau');
    if (ok && !had) toast('Disponible hors ligne', null, null, 3500);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  } catch { set('Non activé : rouvrez l\'application avec du réseau'); }
}

// ---------- Demarrage ----------
look();
try {
  const [, , qz, fi] = await Promise.all([load('fr'), load('en'), fetch('quiz.json').then(r => r.json()).catch(e => console.warn('quiz', e)), fetch('fiches.json').then(r => r.json()).catch(e => console.warn('fiches', e)), allPacks().then(l => l.forEach(addPack)).catch(e => console.warn('documents', e))]);
  QZ = qz; quizInit(); FI = fi; ficInit();
  st.tabs = st.tabs.filter(t => doc(t.doc)); st.favs = st.favs.filter(doc); st.recent = st.recent.filter(doc);
  if (!tab()) st.act = st.tabs.length ? st.tabs[0].id : null;
  history.replaceState(snap(), ''); paint();
  if (!tab()) showPanel('toc'), swapState();
  offline();
} catch (e) {
  console.error(e);
  view.innerHTML = '<div class="page"><p class="empty">Le texte n\'a pas pu être chargé. Vérifiez votre connexion, puis réessayez.</p><button class="btn p" id="retry">Réessayer</button></div>';
  $('retry').onclick = () => location.reload();
}
