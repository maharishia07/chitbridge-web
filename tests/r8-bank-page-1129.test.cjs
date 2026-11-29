'use strict';
/* R8-14 (P-I), FIG-r02/r03 (P-O), S1-sheet390 (P-J): the Bank page. Each check FAILS when its fix is undone. Run: node tests/r8-bank-page-1129.test.cjs */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const cut = (src, from, to) => { const a = src.indexOf(from); assert(a >= 0, 'missing ' + from); const b = src.indexOf(to, a + from.length); assert(b > a, 'missing end ' + to); return src.slice(a, b); };

/* R8-14 (P-I): the auditor reads the books, not "your books" */
const band = { document: undefined }; band.globalThis = band;
const Band = (() => { const ctx = { module: { exports: {} }, esc: (x) => x }; ctx.globalThis = ctx; vm.runInNewContext(read('public/app/bank-band.js'), ctx); return ctx.CBBankBand; })();
ok(Band.seatWords('In your books') === 'In the books' && Band.seatWords('2 of 8 in your books') === '2 of 8 in the books', '"in your books" becomes "in the books"');
ok(!/your books|that need you/i.test(Band.seatWords('Ask the party which bill, or add it in your books.') + Band.seatWords('No line is ready to add yet: answer the lines that need you first.')), 'the owner-only asks are dropped for a reader');
ok(/CBBankBand\.watchSeat\(bkbReadOnly\(\)/.test(read('public/app/cap-bank.js')) && /function watchSeat\(readOnly, el\) \{\s*if \(readOnly\) watch\(el\)/.test(read('public/app/bank-band.js')), 'the Bank page says the words for a read-only seat (the one sweep)');

/* FIG-r02/r03 (P-O): the statement's own money in and out are on the band */
const bank = read('public/app/cap-bank.js');
const tot = Band.totalsLine({ lines: [{ credit_minor: 100000, debit_minor: 0 }, { credit_minor: 12100, debit_minor: 0 }, { credit_minor: 0, debit_minor: 45250 }] }, (m) => (m / 100).toLocaleString('en-AU', { minimumFractionDigits: 2 }), (x) => x);
ok(tot === 'Money in 1,121.00 · Money out 452.50', 'the band says money in 1,121.00 and money out 452.50: ' + tot);
ok(/totalsLine: CBBankBand\.totalsLine\(parsed/.test(bank) && /fact\.totalsLine/.test(read('public/app/bank-band.js')), 'the band is handed the totals line');

/* S1-sheet390 */
ok(/function keepInside/.test(read('public/app/bank-band.js')) && /CBBankBand\.keepInside\(pop\)/.test(bank), 'the More menu is slid inside the page box when it opens');
console.log(n + ' checks passed');
