// Documents importes par l'utilisateur. Ils restent dans la base locale du navigateur : rien n'est envoye.
const open = () => new Promise((ok, ko) => {
  const r = indexedDB.open('mdr-docs', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('packs', { keyPath: 'key' });
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
});
const run = async (mode, f) => {
  const db = await open();
  try { return await new Promise((ok, ko) => { const t = db.transaction('packs', mode), q = f(t.objectStore('packs')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => ko(t.error); }); } finally { db.close(); }
};
export const allPacks = () => run('readonly', s => s.getAll());
export const putPack = p => run('readwrite', s => s.put(p));
export const delPack = k => run('readwrite', s => s.delete(k));

const TAGS = new Set(['P', 'DIV', 'B', 'I', 'SUP', 'SUB', 'BR', 'TABLE', 'TBODY', 'TR', 'TD', 'A']);
const ATTR = new Set(['class', 'data-s', 'data-fn']);
function clean(html) { // le fichier vient de l'exterieur : on ne garde que du texte mis en forme
  const d = new DOMParser().parseFromString(html, 'text/html');
  for (const e of [...d.body.querySelectorAll('*')]) {
    if (!TAGS.has(e.tagName)) { e.remove(); continue; }
    for (const a of [...e.attributes]) if (!ATTR.has(a.name)) e.removeAttribute(a.name);
  }
  return d.body.innerHTML;
}
const str = (x, n = 400) => { if (typeof x !== 'string' || x.length > n) throw new Error('champ invalide'); return x; };
export function check(raw) {
  const p = JSON.parse(raw);
  if (!p || p.format !== 'mdr-doc' || p.v !== 1) throw new Error('format');
  if (!/^[a-z0-9]{2,20}$/.test(p.key) || p.key === 'art' || p.key === 'anx') throw new Error('cle');
  const id = i => { if (!new RegExp('^' + p.key + '_[a-z0-9.]{1,12}$').test(i)) throw new Error('identifiant'); return i; };
  const docs = {};
  for (const i in p.docs) { const d = p.docs[i]; docs[id(i)] = { k: 'c', n: str(d.n, 20), t: str(d.t), h: clean(str(d.h, 3e6)), s: d.s.map(([a, b, c]) => [str(a, 30), str(b), Math.min(4, Math.max(1, c | 0))]) }; }
  const has = i => { if (!docs[id(i)]) throw new Error('rubrique absente'); return i; };
  const notes = {}; for (const n in p.notes) if (/^n\d+$/.test(n)) notes[n] = str(p.notes[n], 1000);
  // Questions de quiz jointes au document (facultatif)
  let quiz = null;
  if (p.quiz) {
    const two = (a, n) => { if (!Array.isArray(a) || a.length !== 2) throw new Error('quiz'); return a.map(x => str(x, n)); };
    const themes = p.quiz.themes.map(([k, ...t]) => { if (!/^[a-z]{1,12}$/.test(k)) throw new Error('theme'); return [k, ...two(t, 120)]; });
    quiz = { themes, q: p.quiz.q.map(q => {
      if (!/^[0-9a-f]{8}$/.test(q.k) || !themes.some(t => t[0] === q.h) || q.a.length !== 4) throw new Error('question');
      return { k: q.k, h: q.h, d: has(q.d), i: q.i | 0, q: two(q.q, 800), a: q.a.map(a => two(a, 500)) };
    }) };
  }
  // Fiches pratiques jointes au document (facultatif) : du texte simple, mis en forme par fiches.js
  let fiches = null;
  if (p.fiches) {
    const two = (a, n) => { if (!Array.isArray(a) || a.length !== 2) throw new Error('fiche'); return a.map(x => str(x, n)); }, key = k => { if (!/^[a-z0-9]{1,10}$/.test(k)) throw new Error('fiche'); return k; };
    const groups = p.fiches.groups.map(([k, ...t]) => [key(k), ...two(t, 120)]);
    fiches = { groups, f: p.fiches.f.map(f => { if (!groups.some(g => g[0] === f.g)) throw new Error('groupe'); return { k: key(f.k), g: f.g, n: two(f.n, 30), t: two(f.t, 160), d: two(f.d, 300), x: f.x.map(l => two(l, 1600)) }; }) };
  }
  return {
    fiches, quiz, format: p.format, v: 1, key: p.key, name: str(p.name, 60), short: str(p.short, 12), lang: p.lang === 'fr' ? 'fr' : 'en', docs, notes,
    order: p.order.map(has), toc: p.toc.map(g => ({ n: str(g.n, 10), t: str(g.t), a: g.a.map(has) })),
    defs: p.defs.map(d => ({ n: str(d.n, 12), t: d.t.map(x => str(x, 120)), d: has(d.d), b: d.b | 0 })), notice: str(p.notice || '', 600)
  };
}
