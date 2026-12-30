// Fiches pratiques. La source est du texte simple : tout est echappe ici, un document importe ne peut donc rien injecter.
// # titre   * puce   1) etape   [] case   ! attention   > a retenir   | tableau   $ source ; adresse
// ~flow ... ~ : schema vertical   ~time ... ~ : frise   ~bar ... ~ : barres a l'echelle
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function render(lines, ref) {
  let i = 0, h = 0, out = '', diag = null, rows = [], table = false; const secs = [];
  const inl = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\{([^{}]+)\}/g, (m, r) => ref(r.replace(/&gt;/g, '>').replace(/&amp;/g, '&')));
  const p = (s, c = '') => `<p data-i="${i++}"${c ? ` class="${c}"` : ''}>${inl(s)}</p>`;
  const endTable = () => { if (table) { out += '</tbody></table></div>'; table = false; } };
  const cut = (s, sep) => s.split(sep).map(x => x.trim());
  function draw(kind, L) {
    if (kind === 'time') return '<div class="dg time">' + L.map(l => { const [a, b] = cut(l, ' ; '); return `<div>${p(a, 'dl')}${p(b)}</div>`; }).join('') + '</div>';
    if (kind === 'bar') {
      const R = L.map(l => cut(l, ' ; ')), max = Math.max(...R.map(r => +r[1])) || 1;
      return '<div class="dg bars">' + R.map(([a, v, t]) => `<div>${p(a, 'dl')}<svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect class="b0" width="100" height="10"/><rect class="b1" width="${100 * v / max}" height="10"/></svg>${p(t)}</div>`).join('') + '</div>';
    }
    let o = '<div class="dg flow">', next = '';
    L.forEach((l, n) => {
      const c = l[0], t = l.slice(1).trim();
      if (n) o += `<div class="ar">${next ? p(next) : ''}</div>`; next = '';
      if (c === '?') { const [q, yes, no] = cut(t, ' => '); o += `<div class="q">${p(q, 'bx')}<div class="ex">${p(yes)}</div></div>`; next = no || ''; }
      else if (c === '&') { const a = cut(t, ' & '); o += `<div class="par n${Math.min(4, a.length)}">${a.map(x => p(x, 'bx')).join('')}</div>`; }
      else if (c === '=') o += p(t, 'bx end');
      else if (c === '@') o = o.replace(/<div class="ar"><\/div>$/, '') + p('↺ ' + t, 'loop');
      else o += p(l, 'bx');
    });
    return o + '</div>';
  }
  for (const l of lines) {
    if (diag) { if (l === '~') { out += draw(diag, rows); diag = null; } else rows.push(l); continue; }
    const m = /^(#|\*(?= )|\d+\)|\[\]|!|>|\||\$|~)\s*(.*)$/.exec(l), k = m ? m[1] : '', t = m ? m[2] : l;
    if (k !== '|') endTable();
    if (k === '~') { diag = t; rows = []; }
    else if (k === '#') { const s = 'h' + ++h; secs.push([s, t.replace(/\*\*/g, ''), 1]); out += `<p class="h2" data-i="${i++}" data-s="${s}">${inl(t)}</p>`; }
    else if (k === '*' || k === '[]') out += `<div class="li"><div class="m">${k === '*' ? '•' : '☐'}</div><div class="c">${p(t)}</div></div>`;
    else if (/\d/.test(k)) out += `<div class="li"><div class="m num">${k.slice(0, -1)}</div><div class="c">${p(t)}</div></div>`;
    else if (k === '!' || k === '>') out += p(t, k === '!' ? 'warn' : 'tip');
    else if (k === '|') { const c = cut(t, ' | '); if (!table) out += '<div class="tw ft"><table><tbody>'; table = true; out += '<tr>' + c.map(x => `<td>${p(x)}</td>`).join('') + '</tr>'; }
    else if (k === '$') { const [a, u] = cut(t, ' ; '); out += /^https:\/\/[^\s"<>]+$/.test(u) ? `<p class="src" data-i="${i++}"><a target="_blank" rel="noopener" href="${esc(u)}">${esc(a)}</a></p>` : p(a, 'src'); }
    else out += p(t);
  }
  endTable();
  return { h: out, s: secs };
}
