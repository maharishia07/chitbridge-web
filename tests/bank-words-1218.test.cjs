/* tests/bank-words-1218.test.cjs - walk bank-fable-1217 row 35 (18 Dec 2026): one line open is "1 statement line still needs you" and "1 line still unmatched", never "1 statement lines" / "1 lines";
 * many lines keep the plural. Same words for the sign-off sheet (cap-bank.js bkbSheetGap). HAND-COMPUTED: 1 open -> singular, 2 open -> plural, 0 open -> ''.
 * OWNS the proof of bankStoreOpenWords, bankStoreUnmatchedWords (cap-bank-store.js) and bkbSheetGap (cap-bank.js).   CARD 16-finance/bank-reconciliation */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const store = app('cap-bank-store.js'), bank = app('cap-bank.js');
const slice = (src, from, to) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));
const code = slice(store, 'function bankStoreOpenWords', '/** W4-11') + ';' + slice(store, 'function bankStoreUnmatchedWords', '}\n', ) + '}\n;' + slice(bank, 'function bkbSheetGap', '/** the page when there is no reconciliation');
const words = (open) => {
  const ctx = { tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => o[k]), bksE: (s) => String(s), bkhLegacyWords: () => 'legacy', bankStoreOpenLines: () => open };
  vm.createContext(ctx);
  vm.runInContext(code + ';this.api = { bankStoreOpenWords, bankStoreUnmatchedWords, bkbSheetGap };', ctx);
  return ctx.api;
};
let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log('  ok   ' + name); };
ok('one open line says "line ... needs", never "1 statement lines"', () => {
  const api = words(1);
  assert.strictEqual(api.bankStoreOpenWords({ open_lines: 1 }), ' · 1 statement line is not in your books yet');
  assert.strictEqual(api.bankStoreUnmatchedWords(1), ' · 1 line still unmatched');
  assert.strictEqual(api.bkbSheetGap(null, 1), '1 statement line still needs you: it is not explained.');
});
ok('two open lines keep the plural', () => {
  const api = words(2);
  assert.strictEqual(api.bankStoreOpenWords({ open_lines: 2 }), ' · 2 statement lines are not in your books yet');
  assert.strictEqual(api.bankStoreUnmatchedWords(2), ' · 2 lines still unmatched');
  assert.strictEqual(api.bkbSheetGap(null, 2), '2 statement lines still need you: they are not explained.');
});
ok('no open line says nothing', () => {
  const api = words(0);
  assert.strictEqual(api.bankStoreUnmatchedWords(0), '');
  assert.strictEqual(api.bkbSheetGap(null, 0), '');
});
console.log('\n' + pass + ' passed');
