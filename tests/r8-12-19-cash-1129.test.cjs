'use strict';
/* R8-12 (P-H) and R8-19 (P-J): Finance Cash. Each check FAILS when its fix is undone. Run: node tests/r8-12-19-cash-1129.test.cjs */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const cut = (src, from, to) => { const a = src.indexOf(from); assert(a >= 0, 'missing ' + from); const b = src.indexOf(to, a + from.length); assert(b > a, 'missing end ' + to); return src.slice(a, b); };

/* R8-12 / R8-19: Cash names its opening and keeps the server sentence on top at every width */
const cash = read('public/app/cap-finance-cash.js');
ok(/esc\(tx\('Opening'\)\)/.test(cash), 'Cash names the opening row');
ok(/fcWordsHtml\(\) \+/.test(cash) && !/chips\.push\(\{ tid: 'fc-words'/.test(cash), 'the sentence is a line on top, not a chip a phone folds away');

console.log(n + ' checks passed');
