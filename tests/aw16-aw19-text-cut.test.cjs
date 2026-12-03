/* tests/aw16-aw19-text-cut.test.cjs — the "text cut at narrow width" rows of the walk of 3 Dec 2026 (sit-au, the walk docked at 75%):
 * AW-16 BAS › Period: the select read "due 28 Feb 2027 · ope"; AW-19 CRM › Parties: the search hint read "Name, ID, phor".
 * Fixed in the SHARED pieces, never per screen: the page's one select (cap-period peSel) carries its chosen option whole as its title; the one list search box
 * (list-ctl) ends a long hint in "…" (list-ctl-css text-overflow) and carries it whole as its title.
 * GUARD: drop the title from peSel or the list search, or the ellipsis from the CSS, and this goes red.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };

ok('AW-16: the BAS period select says the chosen period whole on hover', () => {
  const src = read('app/cap-period.js');
  const from = src.indexOf('const peSelTitle'), to = src.indexOf('\nconst ', src.indexOf('const peSel ='));
  const sb = { tx: (s) => s, esc: (s) => String(s).replace(/"/g, '&quot;') };
  vm.createContext(sb);
  vm.runInContext(src.slice(from, to) + '\nthis.peSel = peSel;', sb);
  const label = 'Jan – Mar 2027 (Q3) · due 28 Feb 2027 · open';
  const html = sb.peSel('pr_p', [['2026-Q2', 'Oct – Dec 2026'], ['2027-Q3', label]], '2027-Q3');
  assert.ok(html.indexOf('title="' + label + '"') > 0, html);
  assert.ok(!/title=/.test(sb.peSel('pr_f', [['quarterly', 'Quarterly']], 'nothing')), 'no chosen option: no title');
});
ok('AW-19: the one list search box ends a long hint in "…" and says it whole on hover', () => {
  const ctl = read('app/list-ctl.js'), css = read('app/list-ctl-css.js');
  const box = ctl.slice(ctl.indexOf('<div class="cbl-search">'), ctl.indexOf("'\"></div>');", ctl.indexOf('<div class="cbl-search">')));
  assert.ok(/'" title="' \+\s*esc\(ctx\.o\.searchHint \|\| T\(list, 'Search'\)\)/.test(box), 'the search input carries its hint as title');
  assert.ok(/\.cbl \.cbl-search input\{text-overflow:ellipsis/.test(css), 'the search input ends a cut hint in …');
});
console.log(n + ' passed');
