/* tests/no-window-lexical-globals-1218.test.cjs - a SOURCE GUARD (walk bank-fable-1217 row 17, 18 Dec 2026).
 * A name a page declares with top-level `const` or `let` (CFG, SESS, ...) is in scope for every script, but it is NOT a property of window: `window.CFG`, `root.SESS`, `globalThis.CFG` read undefined and throw on the real page,
 * while a vm test that sets the property passes. bank-waiting.js did exactly that and the month tag said "Not known" for ever.
 * RULE: no file under public/ reads `<window|root|self|globalThis>.NAME` for a NAME a page declares at column 0 with const/let, unless some file also assigns that property (`window.NAME =`), which makes it a real property.
 * HAND-COMPUTED: the scan finds 0 reads after the bank-waiting.js fix; the self-check below proves the scan would catch the old line.
 * OWNS the guard.   CARD 16-finance/bank-reconciliation */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'public');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const files = walk(root).filter((f) => /\.(js|html)$/.test(f) && !/[\\/]engine[\\/]/.test(f));
const read = (f) => fs.readFileSync(f, 'utf8');
const lexicalNames = (pageSources) => {
  const names = new Set();
  pageSources.forEach((src) => src.replace(/^(?:const|let)\s+([A-Za-z_$][\w$]*)\s*(?:=|,|;)/gm, (m, name) => names.add(name)));
  return names;
};
const readsOf = (names, sources) => {
  const hits = [];
  sources.forEach(({ file, src }) => names.forEach((name) => {
    const asProperty = new RegExp('\\b(?:window|self|globalThis)\\.' + name + '\\s*=(?!=)'), reading = new RegExp('\\b(?:root|window|self|globalThis)\\.' + name + '\\b');
    if (!reading.test(src)) return;
    if (sources.some((other) => asProperty.test(other.src))) return; /* some file really makes it a property */
    hits.push(path.relative(root, file) + ' reads .' + name);
  }));
  return hits;
};
/* reads found on 18 Dec 2026 outside the bank area, NOT triaged here (each is a possible latent bug of the same kind, or reads a name the page really puts on window): the list may only shrink; a NEW read fails. Owners: cb-books-focus/cap-books-focus.js, cb-crm cap-crm-privacy.js, cap-mark/cap-quotes (orders), cap-workforce (people), rail-bell-rows (rail), app.html (shell). */
const UNTRIAGED = new Set(['app/cap-books-focus.js reads .CB_BUILD', 'app/cap-crm-privacy.js reads .SESSION', 'app/cap-mark.js reads .EP', 'app/cap-quotes.js reads .EP', 'app/cap-quotes.js reads .confirmAsk', 'app/cap-workforce.js reads .UI', 'app/rail-bell-rows.js reads .EP', 'app.html reads .UI']);
const sources = files.map((file) => ({ file, src: read(file) }));
const names = lexicalNames(sources.filter((s) => /\.html$/.test(s.file)).map((s) => s.src));
let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log('  ok   ' + name); };
ok('the pages declare CFG and SESS with const/let (the guard knows the names)', () => assert.ok(names.has('CFG') || names.has('SESS'), 'declared lexical names: ' + [...names].slice(0, 8).join(', ')));
ok('the scan would catch the old bank-waiting.js line', () => {
  const fake = [{ file: path.join(root, 'app', 'x.js'), src: 'var call = root.CBBooksActing.grantCall(root.CFG.API_BASE, root.SESS.token);' }];
  assert.deepStrictEqual(readsOf(new Set(['CFG', 'SESS']), fake).sort(), ['app\\x.js reads .CFG', 'app\\x.js reads .SESS'].map((s) => s.replace('\\', path.sep)).sort());
});
ok('no file reads a page const/let global as a property of window/root/self/globalThis', () => {
  const hits = readsOf(names, sources).map((h) => h.split(path.sep).join('/')).filter((h) => !UNTRIAGED.has(h));
  assert.deepStrictEqual(hits, [], 'read the global by its own name (guard with typeof): ' + hits.join('; '));
});
console.log('\n' + pass + ' passed');
