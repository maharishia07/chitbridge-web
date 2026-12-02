'use strict';
// @type: unit
/**
 * list-cut-not-paged.test.cjs — a cut list is never silent (REQ-1133b, lanePage, 2 Dec 2026): the real unwrap / cbCutOf / cbCutNote of public/app/core.js, run in a sandbox.
 * WHY       api() collapsed compound answers and dropped page meta five times (truncated, status_counts, counts, ...). The siblings now ride on the array (carrySiblings); this holds that for the PAGE meta
 *           (truncated · next · next_after · next_before · total · page · limit · capped · cap_note) on every collapse key, and adds the net: a list that says it was cut, read by a caller that asked no page, is
 *           recorded as LIST_CUT_NOT_PAGED with its route and screen and a visible note is drawn.
 * HAND CASES {items:[1,2], truncated:true, total:9, page:1, limit:2, next:'c'} → the array of 2 with every page key readable, none enumerable; no query + truncated → a cut (shown 2, total 9);
 *           query {limit:2} or {page:1} or {after:'c'} → not a cut (the caller pages); no query + a whole list (total = rows, no next) → nothing; non-list answers → nothing; the note is drawn once per route.
 * CALLED BY .github/workflows/ci.yml (web unit steps)
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/paged-reads
 * Run: node e2e/list-cut-not-paged.test.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'core.js'), 'utf8');
function functionSource(name) {
  const start = src.indexOf('\nfunction ' + name + '(') + 1;
  if (start < 1) throw new Error('core.js has no top-level function ' + name);
  return src.slice(start, src.indexOf('\n}\n', start) + 3);
}
const drawn = [], quiet = [];
const sandbox = {
  apiErrorWords: (j) => String(j && j.error), noteShopZone: () => {}, keepIncluded: () => {},
  cbQuiet: (where, e) => quiet.push(where + ' | ' + e.message), navScreenKey: () => 'books',
  document: { body: { firstChild: null, insertBefore: (n) => drawn.push(n) }, createElement: () => ({ style: {}, setAttribute(k, v) { this[k] = v; } }) },
};
vm.createContext(sandbox);
vm.runInContext('var CBDROP = {};\n' + functionSource('cbDropNote') + functionSource('carrySiblings') + functionSource('unwrap') + 'var CBCUT = {};\n' + functionSource('cbCutOf') + functionSource('cbCutLog') + functionSource('cbCutNote') + functionSource('cbCutShow'), sandbox);
const run = (code) => vm.runInContext(code, sandbox);
const unwrap = (j, key) => run('unwrap')(j, key), cutOf = (q, o) => run('cbCutOf')(q, o), cutNote = (k, q, o) => run('cbCutNote')(k, q, o);
let pass = 0, fail = 0;
const t = (name, ok, info) => { if (ok) pass++; else fail++; console.log((ok ? '  ok   ' : '  FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); };

const META = { truncated: true, total: 9, page: 1, limit: 2, next: 'c', next_after: 'd', next_before: 'e', capped: true, cap_note: 'Showing 2 of 9.' };
for (const k of ['chits', 'messages', 'connections', 'requests', 'suppliers', 'items', 'results', 'actors']) {
  const r = unwrap(Object.assign({ [k]: [1, 2] }, META), 'probe');
  t(k + ' | page meta readable on the collapsed array', Array.isArray(r) && Object.keys(META).every((m) => r[m] === META[m]), Object.keys(META).filter((m) => r[m] !== META[m]));
  t(k + ' | and not enumerable', JSON.stringify(r) === '[1,2]' && Object.keys(r).join() === '0,1');
}
const cut = unwrap({ items: [1, 2], truncated: true, total: 9 }, 'probe');
t('no query + truncated is a cut (shown 2 of 9)', JSON.stringify(cutOf({}, cut)) === '{"shown":2,"total":9}', cutOf({}, cut));
t('no query at all is a cut too', !!cutOf(undefined, cut));
for (const q of [{ limit: 2 }, { page: 1 }, { after: 'c' }, { before: 'c' }, { offset: 0 }]) t('a caller that asks ' + JSON.stringify(q) + ' is paging: not raised', cutOf(q, cut) === null);
t('a whole list (total = rows, no next) is not a cut', cutOf({}, unwrap({ items: [1, 2], total: 2 }, 'p')) === null);
t('a next cursor with no total is a cut', !!cutOf({}, unwrap({ items: [1], next: 'x' }, 'p')));
t('an object answer with truncated is a cut', !!cutOf({}, { truncated: true }));
t('null, a string and an empty object are not', cutOf({}, null) === null && cutOf({}, 'x') === null && cutOf({}, {}) === null);
cutNote('prodList', {}, cut); cutNote('prodList', {}, cut); cutNote('other', { limit: 5 }, cut);
t('raised once per call with the code, route and screen', quiet.length === 2 && /^LIST_CUT_NOT_PAGED \| LIST_CUT_NOT_PAGED prodList @books: showing 2 of 9/.test(quiet[0]), quiet);
t('the visible note is drawn once per route, and says how many are shown', drawn.length === 1 && /first 2 of 9/.test(drawn[0].textContent) && drawn[0]['data-testid'] === 'list-cut-note', drawn.map((d) => d.textContent));
t('a paging caller raised nothing', !quiet.some((q) => /other/.test(q)));
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
