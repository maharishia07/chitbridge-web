/* tests/r6ux-phone-card-bank.test.cjs — AU R6 walk P2 15 + 16 (2026-11-28 sign-off).
 * HAND-COMPUTED  15: auditor Home, pipeline band keys name, checked, queries, bas, saved; cardMax 3; the card keeps the 3 lowest prio (ties by key order) = name, checked, bas (Due) — Saved (a bookmark) goes to the View chooser.
 *                16: "← Bank" never wraps (white-space:nowrap, flex:none) and the red "Right account?" line wraps (white-space:normal) instead of being cut.
 * OWNS the phone card choice in public/app/books-practice.js and the two CSS rules; R6UX_MUTATE=1 undoes the fix and must go red.   CARD 04-network/ACC-176-AUDITOR-GRANT */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8').split('\r\n').join('\n');
const mutate = process.env.R6UX_MUTATE === '1';
let practice = read('books-practice.js'), band = read('bank-band.css'), page = read('accounts-page.css');
if (mutate) { practice = practice.replace("{ hfilter: 'bas', prio: 1 }", "{ hfilter: 'bas' }").replace("{ prio: 3, keep: true })", '{ prio: 1, keep: true })'); band = band.replace('.bb-chk.bb-bad{white-space:normal', '.bb-chk.bb-bad{'); page = page.replace('.bkh-trail .bkh-back{flex:none;white-space:nowrap}', ''); }
const prioOf = (key) => { const line = practice.split('\n').find((l) => l.includes("num('" + key + "'") || l.includes("key: '" + key + "'")); const m = /prio: (\d)/.exec(line); return m ? +m[1] : 2; /* the num() default */ };
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };
ok('15: the phone card carries name, checked and Due; Saved is not on it', () => {
  const keys = ['name', 'checked', 'queries', 'bas', 'saved'];
  const keep = keys.map((k, i) => ({ k, i })).sort((a, b) => prioOf(a.k) - prioOf(b.k) || a.i - b.i).slice(0, 3).map((x) => x.k);
  assert.deepStrictEqual(keep, ['name', 'checked', 'bas']);
});
ok('16: the back button does not wrap', () => assert.ok(/\.bkh-trail \.bkh-back\{[^}]*white-space:nowrap/.test(page)));
ok('16: the red Right-account line wraps', () => assert.ok(/\.bb-chk\.bb-bad\{[^}]*white-space:normal/.test(band)));
console.log('\n' + n + ' checks');
