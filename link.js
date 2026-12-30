// Detection des renvois internes et des termes definis. N'ajoute que des liens : le texte n'est jamais modifie.
const SUF = { bis: 'a', ter: 'b', quater: 'c', quinquies: 'd', sexies: 'e', septies: 'f', octies: 'g', nonies: 'h', decies: 'i' };
const ROM = '(?:XVII|XVI|XIV|XV|XIII|XII|XI|IX|X|VIII|VII|VI|IV|V|III|II|I)';
const num = s => s.replace(/^(?:1er|premier)$/i, '1').replace(/^(\d+)\s?([a-z]+)$/, (m, a, b) => a + (SUF[b] || b));

const L = {
  en: {
    art: /\bArticles? /g, artItem: /^(\d+[a-z]?)(?:\((\d+[a-z]?)\))?(?![\d/])/, 
    anx: /\bAnnex(?:es)? /g,
    sec: /\bSections? /g, chap: /\b(?:Chapters?|Parts?) /g,
    sep: /^(?:\([0-9a-z]+\))*(?:, (?:and |or )?| and | or | to | and\/or )(?=[\dIVX(A-C])/,
    qual: /^(?:[\s,]+|\([0-9a-z]+\)|\d+[a-z]?(?=[,\s(])|(?:points?|paragraphs?|subparagraphs?|sentences?|indents?|the|first|second|third|fourth|fifth|last|and|or|Sections?|Chapters?|Parts?|Annex(?:es)?|Articles?|to)(?=[\s,(]))+/,
    ext: /^\s*(?:of|to|in)\s+(?:the\s+)?(?:(?:Council|Commission|Delegated|Implementing)\s+)*(?:Regulations?|Directives?|Decisions?|Treaty|Charter|Statute|Recommendation|Protocol|TFEU|TEU|that (?:Directive|Regulation|Decision)|those (?:Directives|Regulations))\b/,
    self: /^\s*(?:of|to|in)\s+Regulation \(EU\) 2017\/745/,
    ofAnx: new RegExp('^(?:[\\s,]|\\d+(?:\\.\\d+)*\\.?|\\([0-9a-z]+\\)|\\b(?:and|or|to|in|of|the|first|second|third|fourth|fifth|last|subparagraphs?|paragraphs?|indents?|points?|sentences?|Sections?)\\b)*?\\bof (?:(?:Chapter|Part) ([IVX]+|[A-C]) of )?Annex (' + ROM + ')\\b')
  },
  fr: {
    art: /\b[Aa]rticles? /g, artItem: /^(1er|premier|\d+(?: (?:bis|ter|quater|quinquies|sexies|septies|octies|nonies|decies))?)(?![\d/\w])(?:, paragraphes? (1er|\d+(?: (?:bis|ter|quater|quinquies|sexies|septies|octies|nonies|decies))?)(?!\w))?/,
    anx: /\b[Aa]nnexes? /g,
    sec: /\b[Ss]ections? /g, chap: /\b(?:[Cc]hapitres?|[Pp]arties?) /g,
    sep: /^(?:, | et | ou | à | et\/ou |, et |, ou )(?=[\dIVXA-C])/,
    qual: /^(?:[\s,]+|[0-9]+(?:er)?\)?(?=[,\s])|[a-z]\)|(?:points?|paragraphes?|alinéas?|phrases?|tirets?|premier|première|deuxième|second|troisième|quatrième|cinquième|dernier|dernière|et|ou|à|sous|sections?|chapitres?|parties?|annexes?|articles?|bis|ter|quater)(?=[\s,])|(?:à |de |et )?l['’](?=a))+/i,
    ext: /^\s*(?:(?:du|de la|de l['’]|des|de|au|à la|à)\s*)?(?:(?:dudit|ladite|ledit|lesdites|desdites|cette|ce|ces)\s+)?(?:règlements?|directives?|décisions?|traité|charte|statut|recommandation (?=\(|\d)|protocole|TFUE)(?![a-zé])/i,
    self: /^\s*(?:du|au)\s+règlement \(UE\) 2017\/745/,
    ofAnx: new RegExp("^(?:[\\s,]|\\d+(?:\\.\\d+)*|[a-z]\\)|(?:et|ou|à|de|du|la|le|premier|deuxième|troisième|alinéas?|tirets?|points?|sections?|chapitre [IVX]+|partie [A-C])(?=[\\s,]))*?(?:de |à )l['’]annexe (" + ROM + ')\\b')
  }
};

const flat = s => s.replace(/[\u00a0\u202f\u2007\u2009]/g, ' ');
// Mots admis entre « annexe X » et la section qui la suit
const FILL = /^(?:,|[a-z]\),?|\d+\),?|(?:premier|première|deuxième|second|troisième|quatrième|cinquième|dernier|alinéas?|phrases?|tirets?|points?|et|ou|à|de|du|des|la|le|les|aux?),?|)$/;

// Renvoie [{a, b, to: {doc, s?}}...] pour un texte donne
export function findRefs(text, lang, here, docs) {
  if (/^art_11[789]$/.test(here.doc) || here.doc === 'anx_XVII') return []; // modifications d'autres actes / table de correspondance
  const t = flat(text), G = L[lang], ex = [];
  const comito = t.includes('182/2011'); // « article 8 du reglement 182/2011, en liaison avec l'article 4 ou 5 »
  const inAnx = here.doc.startsWith('anx_');
  const list = (from, item) => { // enumerations : « Articles 10, 11 and 13 »
    const items = []; let p = from;
    for (;;) {
      const m = item.exec(t.slice(p)); if (!m) break;
      items.push({ a: p, b: p + m[0].length, m }); p += m[0].length;
      if (/paragraphes /.test(m[0])) break; // « article 22, paragraphes 1 et 3 » : 3 n'est pas un article
      const s = G.sep.exec(t.slice(p)); if (!s) break;
      if (!item.exec(t.slice(p + s[0].length))) break;
      p += s[0].length;
    }
    return items;
  };
  const scan = (re, kind, item) => { re.lastIndex = 0; let m; while ((m = re.exec(t))) { const plural = /s $/.test(m[0]); let it = list(m.index + m[0].length, item);
      // au singulier, une suite n'est admise que si elle ressemble bien a une enumeration (pas « Article 5 and 26 May »)
      if (!plural) { let k = 1; while (k < it.length && /^(?:[.,;)]|$| (?:and|or|to|of|et|ou|à|de|du|thereof)\b)/.test(t.slice(it[k].b))) k++; it = it.slice(0, k); }
      if (it.length) ex.push({ kind, a: m.index, b: it[it.length - 1].b, it }); } };
  const secItem = /^(\d+(?:\.\d+)*)(?![\d/%]| ?%)(?:\.(?=,| [a-z(]))?/;
  scan(G.art, 'art', G.artItem);
  scan(G.anx, 'anx', new RegExp('^(' + ROM + ')(?![A-Za-z\\d])'));
  scan(G.sec, 'sec', secItem);
  scan(G.chap, 'chap', /^([IVX]+|[A-C])(?![A-Za-z\d'’])/);
  ex.sort((x, y) => x.a - y.a);

  // Renvois vers d'autres actes : on lit de droite a gauche, une expression accolee herite de la suivante
  for (let i = ex.length - 1; i >= 0; i--) {
    const e = ex[i], rest = t.slice(e.b), q = (G.qual.exec(rest) || [''])[0];
    const tails = [rest, rest.slice(q.length), rest.slice(q.replace(/(?:to|à|de|,|\s)+$/, '').length)];
    if (comito && e.kind === 'art' && /^[458]$/.test(e.it[0].m[1])) { e.ext = true; continue; }
    if (tails.some(x => G.self.test(x))) continue;
    if (tails.some(x => G.ext.test(x)) || (lang === 'en' && tails.some(x => /^\s*thereof/.test(x)))) { e.ext = true; continue; }
    const n = ex[i + 1];
    if (n && n.ext) {
      const gap = t.slice(e.b, n.a) + ' ';
      const g = gap.replace(lang === 'en' ? /\b(?:of|in|under|with|from)\b/g : /\b(?:de|du|des|au|aux|à|dans)\b|\bl['’]/g, ' ');
      const left = g.replace(G.qual, '');
      if (!left.trim()) e.ext = true;
    }
  }

  const out = [];
  const chapHere = (here.s || '').split(':')[0];
  const resolve = (doc, chap, n) => { // section -> ancre exacte
    const keys = docs[doc] && docs[doc].keys; if (!keys) return null;
    if (chap != null && keys.has(chap + ':' + n)) return chap + ':' + n;
    if (chap != null && chap !== '' && n && doc !== here.doc) return null;
    const hit = [...keys].filter(k => k.split(':')[1] === n && n);
    return hit.length === 1 ? hit[0] : null;
  };
  ex.forEach((e, i) => {
    if (e.ext) return;
    const push = (x, first, to) => out.push({ a: first ? e.a : x.a, b: x.b, to });
    if (e.kind === 'art') e.it.forEach((x, j) => {
      const id = 'art_' + num(x.m[1]); if (!docs[id] || (id === here.doc && !x.m[2])) return;
      const s = x.m[2] ? num(x.m[2]) : ''; push(x, !j, s && docs[id].keys.has(s) ? { doc: id, s } : { doc: id });
    });
    else if (e.kind === 'anx') e.it.forEach((x, j) => { const id = 'anx_' + x.m[1]; if (docs[id] && id !== here.doc) push(x, !j, { doc: id }); });
    else {
      // rattachement d'une section / d'un chapitre a son annexe
      let doc = null, chap = null;
      if (lang === 'en') {
        const m = G.ofAnx.exec(t.slice(e.b));
        const thatAnx = /^(?:[^.;]{0,50}?)\bof (?:that|those) Annex/.exec(t.slice(e.b));
        if (m) { doc = 'anx_' + m[2]; chap = m[1] || null; }
        else if (thatAnx) { const p = ex.slice(0, i).reverse().find(y => y.kind === 'anx'); if (p && !p.ext && p.it.length === 1) doc = 'anx_' + p.it[0].m[1]; else return; }
      } else {
        // « annexe IX, chapitre II, section 4.3 »
        const own = /^[^.;]{0,30}?\bde la présente annexe/.test(t.slice(e.b));
        for (let j = i - 1, edge = e.a; j >= 0 && !own; j--) {
          const y = ex[j], gap = t.slice(y.b, edge);
          if (!gap.split(' ').every(w => FILL.test(w))) break;
          if (y.ext) return;
          if (y.kind === 'anx') { doc = 'anx_' + y.it[y.it.length - 1].m[1]; break; }
          if (y.kind === 'art') break;
          if (y.kind === 'chap' && e.kind === 'sec' && chap == null) chap = y.it[y.it.length - 1].m[1];
          edge = y.a;
        }
        if (!doc) { const m = G.ofAnx.exec(t.slice(e.b)); if (m) doc = 'anx_' + m[1]; }
        if (!doc && /^(?:[^.;]{0,50}?)\bde (?:ladite|cette) annexe/.test(t.slice(e.b))) { const p = ex.slice(0, i).reverse().find(y => y.kind === 'anx'); if (p && !p.ext && p.it.length === 1) doc = 'anx_' + p.it[0].m[1]; else return; }
      }
      if (!doc) {
        if (!inAnx) return;
        if (lang === 'en') { const c = /^[^.;]{0,30}?\bof (?:Chapter|Part) ([IVX]+|[A-C])\b/.exec(t.slice(e.b)); if (c && e.kind === 'sec') chap = c[1]; }
        else if (e.kind === 'sec') { const c = /^[^.;]{0,30}?\b(?:du chapitre|de la partie) ([IVX]+|[A-C])\b/.exec(t.slice(e.b)); if (c) chap = c[1]; }
        doc = here.doc; if (chap == null) chap = chapHere;
      }
      if (!docs[doc]) return;
      e.it.forEach((x, j) => {
        const s = e.kind === 'sec' ? resolve(doc, chap, x.m[1]) : docs[doc].keys.has(x.m[1] + ':') ? x.m[1] + ':' : null;
        if (s) { if (doc !== here.doc || s !== here.s) push(x, !j, { doc, s }); }
        else if (doc !== here.doc) push(x, !j, { doc });
      });
    }
  });
  return out.sort((x, y) => x.a - y.a);
}

// Renvois d'un document importe a ses propres clauses (« see 4.2.5 », « Clauses 6, 7 or 8 »)
// where : numero de clause -> identifiant du document qui la contient
export function findClauses(text, here, where) {
  const t = flat(text), out = [];
  if (/^\[SOURCE/.test(t)) return out;
  const add = (a, b, n) => { if (where.has(n) && n !== here.s && !out.some(r => r.a < b && a < r.b)) out.push({ a, b, to: { doc: where.get(n), s: n } }); };
  // un numero precede d'une autre reference normative ne designe pas ce document
  for (const m of t.matchAll(/(?<![\d.\/:-])\d(?:\.\d{1,2}){1,3}(?![\d%]|\.\d)/g)) if (!/(?:ISO|IEC|GHTF)[^;()]{0,30}$/.test(t.slice(0, m.index))) add(m.index, m.index + m[0].length, m[0]);
  for (const m of t.matchAll(/\bClauses? (\d)(?!\.?\d)((?:(?:, | or | and | to )\d(?!\.?\d))*)/g)) {
    for (const x of m[0].matchAll(/\d/g)) add(m.index + (x.index === 7 && !m[2] ? 0 : x.index), m.index + x.index + 1, x[0]);
  }
  return out.sort((x, y) => x.a - y.a);
}

// ---- Termes definis (article 2) ----
// Certains mots ont un sens courant frequent : on ne les lie que dans le contexte qui correspond a la definition.
const SPECIAL = {
  en: {
    11: ['systems?(?= (?:and|or) procedure packs?)'],
    16: ['non-viable'],
    21: ['aggregates(?= or)', 'aggregate(?= or)'],
    22: ['performances?'],
    27: ['(?:making|made|make|makes) (?:a device |devices |it |them )?available on the(?: Union)? market'],
    28: ['(?:placing|placed|place|places) (?:a device |devices |it |them |such devices )?on the(?: Union)? market'],
    29: ['(?:putting|put|puts) (?:a device |devices |it |them |such devices )?into service'],
    31: ['full(?:y)? refurbish(?:ing|ment|ed|es)?'],
    39: ['reprocessing'],
    50: ['(?<!data |-)subjects(?! to| of| cov| matter)', '(?<=(?:the|a|each|that|any|incapacitated|minor) )subject(?! to|-| matter| of| cov)'],
    63: ['withdrawal(?! of (?:the |a |any |his |her |informed |such )?(?:designation|certificate|consent|application|informed))'],
    71: ['common specifications?', 'CS']
  },
  fr: {
    2: ['accessoires? de dispositifs? m[ée]dica(?:l|ux)', "accessoires? d['’]un dispositif médical"],
    10: ['(?<=systèmes? (?:et|ou) (?:de |les |des |le |du |aux |un )?)nécessaires?'],
    11: ['systèmes?(?= (?:et|ou) (?:de |les |des |le |du |aux |un )?nécessaires?)'],
    12: ['destinations?(?! de)'],
    15: ['identifiants? uniques? des dispositifs?', 'IUD'],
    22: ['performances?'],
    27: ['(?:mis(?:es?)?|mettre|mettent|met|mettant) à disposition sur le marché'],
    28: ['(?:mis(?:es?)?|mettre|mettent|met|mettant) sur le marché(?: de l[\'’]Union)?'],
    29: ['(?:mis(?:es?)?|mettre|mettent|met|mettant) en service'],
    31: ['remis(?:es?)? à neuf'],
    46: ["dispositifs? faisant l['’]objet d['’]une investigation(?: clinique)?"],
    47: ["protocoles? d['’]investigation clinique"],
    59: ["défectuosités? d['’](?:un|une|des)? ?dispositifs?"],
    63: ["retraits?(?! (?:du|de la|de son|de l['’]) ?(?:consentement|désignation|certificat|demande))"],
    35: ['opérateurs? économiques?']
  }
};
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const plural = (w, lang) => {
  if (lang === 'en') return /[^aeiou]y$/.test(w) ? reEsc(w.slice(0, -1)) + '(?:y|ies)' : /[sx]$/.test(w) ? reEsc(w) : reEsc(w) + 's?';
  return w.split(' ').map(x => /^(?:de|du|des|la|le|à|sur|en|pour|après|ou|et|l['’].*|CE|public)$/.test(x) || /[sxz]$/.test(x) ? reEsc(x).replace(/['’]/g, "['’]") : /al$/.test(x) ? reEsc(x.slice(0, -2)) + '(?:al|aux)' : /eau$/.test(x) ? reEsc(x) + 'x?' : reEsc(x).replace(/['’]/g, "['’]") + 's?').join(' ');
};
export function termMatcher(defs, lang) {
  const alts = [];
  for (const d of defs) {
    const sp = SPECIAL[lang][d.n];
    const f = sp ? sp.slice() : d.t.map(t => plural(t, lang));
    f.forEach(x => alts.push([x, d.n]));
  }
  alts.sort((a, b) => b[0].replace(/\(\?<?[=!].*?\)/g, '').length - a[0].replace(/\(\?<?[=!].*?\)/g, '').length);
  const W = "[\\p{L}\\p{N}]";
  // casse ignoree sur l'initiale seulement (CS, UDI restent stricts)
  const cap = x => /^[a-zà-ÿ]/.test(x) ? `[${x[0]}${x[0].toUpperCase()}]` + x.slice(1) : x;
  const re = new RegExp(`(?<!${W}|-)(?:` + alts.map(a => `(${cap(a[0])})`).join('|') + `)(?!${W}|-${W})`, 'gu');
  return text => {
    const t = flat(text), out = []; re.lastIndex = 0; let m;
    while ((m = re.exec(t))) { let i = 1; while (m[i] === undefined) i++; out.push({ a: m.index, b: m.index + m[0].length, def: alts[i - 1][1] }); }
    return out;
  };
}

// Pose les liens dans un bloc <p> deja present dans le DOM
export function decorate(p, ranges, make) {
  const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT), nodes = []; let n, pos = 0;
  while ((n = w.nextNode())) { if (n.parentElement.closest('.mod,.fnr')) continue; nodes.push([n, pos]); pos += n.data.length; }
  for (let i = ranges.length - 1; i >= 0; i--) {
    const r = ranges[i];
    for (let j = nodes.length - 1; j >= 0; j--) {
      const [node, st] = nodes[j], a = Math.max(r.a, st), b = Math.min(r.b, st + node.data.length);
      if (a >= b) continue;
      if (b - st < node.data.length) node.splitText(b - st);
      const mid = a - st > 0 ? node.splitText(a - st) : node;
      const el = make(r); mid.replaceWith(el); el.append(mid);
      if (mid === node) nodes[j] = [document.createTextNode(''), st];
    }
  }
}
export const blockText = p => { const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); let n, s = ''; while ((n = w.nextNode())) if (!n.parentElement.closest('.mod,.fnr')) s += n.data; return s; };
export const sectionOf = p => { const e = p.closest('[data-s]'); if (e) return e.dataset.s; let x = p; while (x) { let y = x.previousElementSibling; while (y) { if (y.dataset.s) return y.dataset.s; y = y.previousElementSibling; } x = x.parentElement; if (!x || x.matches('.doc')) break; } return ''; };
export const keysOf = html => new Set([...html.matchAll(/data-s="([^"]*)"/g)].map(m => m[1]));
