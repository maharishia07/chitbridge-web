'use strict';
/* walk 2 Dec W-32: Country setup's money confirm shows "Money looks like" and "Dates look like" as two rows (was one "Looks like" line with money · date).
   Runs the real csuMoneyConfirmHTML in a vm, red when the split is undone. CI only; not on the laptop. */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-country.js'), 'utf8');
const fn = (s, head) => { const i = s.indexOf(head); assert.ok(i >= 0, head); let d = 0; const j = s.indexOf('{', i); for (let k = j; k < s.length; k++) { if (s[k] === '{') d++; if (s[k] === '}' && --d === 0) return s.slice(i, k + 1); } };
const html = (code) => { const cx = vm.createContext({ tx: (s) => s, esc: (s) => String(s), csuMoneyExamples: () => ({ number: 'A$1,234.50', date: '02/12/2026', symbol: 'A$' }), csuSel() { return ''; }, CSU_WORDS: [] }); vm.runInContext(fn(code, 'function csuExampleLine(') + '\n' + fn(code, 'function csuMoneyConfirmHTML('), cx); return cx.csuMoneyConfirmHTML({ currency: 'AUD', words: 'pack' }); };
let bad = 0; const ok = (n, f) => { try { f(); console.log('  ok  ', n); } catch (e) { bad++; console.log('  FAIL', n, e.message); } };
ok('two rows: Money looks like (A$1,234.50) and Dates look like (02/12/2026)', () => { const h = html(src); assert.ok(/Money looks like[^]*A\$1,234\.50/.test(h) && /Dates look like[^]*02\/12\/2026/.test(h)); assert.ok(!/>Looks like</.test(h)); assert.ok(/data-testid="cs-money-looks"/.test(h) && /data-testid="cs-money-dates"/.test(h)); });
ok('MUTATION: the old one-line form is red', () => { const h = html(src.replace("csuExampleLine(tx('Money looks like'), looks, 'looks')", "csuExampleLine(tx('Looks like'), looks, 'looks')")); assert.ok(!/Money looks like/.test(h)); });
console.log('2 checks, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
