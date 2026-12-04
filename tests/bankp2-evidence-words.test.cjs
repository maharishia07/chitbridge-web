/**
 * bankp2-evidence-words.test.cjs - walk AU-R5 P1 (28 Nov 2026): the Trial balance bank line claims no more than its sign-off rested on.
 * Hand cases: (1) a legacy row (no recorded end, lines not counted) never says "nothing unexplained"; (2) signed_to (the earlier of period_to and the statement end) is the day said;
 * (3) a new row (end recorded, 0 open) keeps the clean words. Run: node tests/bankp2-evidence-words.test.cjs
 */
'use strict';
const path = require('path'), assert = require('assert');
const pub = (f) => path.join(__dirname, '..', 'public', f);
globalThis.window = globalThis; globalThis.esc = (v) => String(v);
require(pub('app/shop-time.js'));
require(pub('app/bank-tb-line.js'));
const Tb = globalThis.CBBankTbLine;
const options = { tx: (t) => t, txf: (t, o) => t.replace(/\{(\w+)\}/g, (m, k) => o[k]), day: (d) => d, money: (m, c) => c + ' ' + (m / 100).toFixed(2), codes: {}, account: () => '' };
const base = { account_id: 'a', code: '1500', name: 'Bank', currency: 'AUD', state: 'reconciled', period_to: '2026-11-28', statement_minor: 2121250, books_signed_minor: 2121250, unexplained_minor: 0, apart_minor: 0, moved_minor: 0 };
const words = (over) => Tb.html([Object.assign({}, base, over)], options);
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ok  ' + name); };
ok('1 a legacy row says what it did not record and never "nothing unexplained"', () => {
  const html = words({ statement_end: null, signed_to: '2026-11-28', open_lines: null, evidence_words: 'the last day of the statement was not recorded · lines still open were not counted' });
  assert.ok(/the last day of the statement was not recorded/.test(html) && /lines still open were not counted/.test(html) && /signed off, what was left out is not known/.test(html) && /amount left out not recorded/.test(html), html);
  assert.ok(!/difference nil|with exclusions/.test(html), 'V2-02: an unrecorded fact is not a proven exclusion, and never nil: ' + html);
  assert.ok(!/nothing unexplained/.test(html), html);
});
ok('2 the day said is signed_to, not a later period_to', () => {
  const html = words({ statement_end: '2026-10-25', signed_to: '2026-10-25', open_lines: 0, evidence_words: null });
  assert.ok(/Signed off to 2026-10-25/.test(html) && !/Signed off to 2026-11-28/.test(html), html);
});
ok('3 a new row (end recorded, 0 open) keeps the clean words', () => {
  assert.ok(/nothing unexplained/.test(words({ statement_end: '2026-11-28', signed_to: '2026-11-28', open_lines: 0, evidence_words: null })));
});
console.log('\n  ' + n + ' passed');
