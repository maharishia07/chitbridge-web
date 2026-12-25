/**
 * reports-money-1219.test.cjs - FW2-06 (walk 19 Dec 2026): Finance > Reports (Measures) counted chits and showed no money.
 * The tab now reads the SAME dues answer as Pictures and the Dues tab (booksDues aged_totals) and says it in one line; each check fails when the fix is undone.
 * Source-read and vm, no browser. Run: node e2e/reports-money-1219.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-mis.js'), 'utf8').replace(/\r\n/g, '\n');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ok  ' : '  FAIL ') + m); if (!c) bad++; };
const grab = (name) => {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) return '';
  let depth = 0, j = src.indexOf('{', i);
  for (; j < src.length; j++) { if (src[j] === '{') depth++; else if (src[j] === '}' && --depth === 0) break; }
  return src.slice(i, j + 1);
};
ok(/api\('booksDues',\s*\{\s*query:\s*\{\s*limit:\s*'1'/.test(src), 'the tab asks the dues read for money (one row: aged_totals are the whole set\'s)');
ok(/fmMoneyLine\(\)/.test(grab('fmHead')) && /fm-money/.test(grab('fmHead')), 'the page head carries the money line');
const fn = grab('fmMoneyLine');
ok(!!fn, 'fmMoneyLine exists');
ok(!/reduce\(|\+=/.test(fn), 'no sum is made here: the server\'s balance_minor only');
if (fn) {
  const run = (dues) => {
    const ctx = { MIS_TAB: { dues }, tx: (w) => w, bkMoney: (m, c) => c + ' ' + (m / 100).toFixed(2), Math, Number };
    vm.createContext(ctx);
    vm.runInContext(fn + '\nthis.out = fmMoneyLine();', ctx);
    return ctx.out;
  };
  ok(run({ currency: 'AUD', aged_totals: { customer: { balance_minor: 165000 }, supplier: { balance_minor: -66000 } } }) === 'Owed to you AUD 1650.00 · You owe suppliers AUD 660.00', 'owed to you and you owe, the supplier side painted as an amount');
  ok(run({ currency: 'AUD', aged_totals: { customer: { balance_minor: 0 }, supplier: null } }) === 'Owed to you AUD 0.00', 'a true zero is said; a side the server did not send is left out');
  ok(run({ currency: 'AUD', aged_totals: { customer: { balance_minor: 5 }, supplier: { balance_minor: null } } }) === 'Owed to you AUD 0.05', 'a hidden figure (null) is never shown as 0');
  ok(run(null) === '', 'a seat refused the read (403) or no books: no strip, no error');
}
console.log(bad ? bad + ' FAILED' : 'all ok');
process.exit(bad ? 1 : 0);
