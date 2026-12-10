/* tests/d1-bank-difference-one-helper.test.cjs — D-1 (walk round 4): the Bank Difference (statement against books) is worked out in ONE place, CBBankBand.reconDifference (bank-band.js); the band and the report of the demo both read it.
 * HAND-COMPUTED  closing statement 1,000.00, books before 975.50, difference_before 24.50: the bank shows 24.50 more (gap "A$24.50", words "The bank shows A$24.50 more"); reversed (books 1,010.00): "-10.00" written unsigned, "Your books show A$10.00 more"; equal: no words.
 * GUARD          no file under public/app subtracts closing_books_before except bank-band.js (a second computation fails here); the two demo readers call reconDifference.   CARD 16-finance/bank-reconciliation */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const dir = path.join(__dirname, '..', 'public', 'app');
const root = { esc: (s) => String(s), tx: (s) => s };
vm.runInNewContext(fs.readFileSync(path.join(dir, 'bank-band.js'), 'utf8'), { globalThis: root, window: root });
const band = root.CBBankBand;
const minorOf = (figure) => Math.round(Number(String(figure).replace(/[^0-9.-]/g, '')) * 100);
const amountText = (figure) => (figure < 0 ? '-' : '') + 'A$' + (Math.abs(figure) / 100).toFixed(2); /* the stand-in carries minor figures as numbers; minorOf reads them back */
const asMinor = (n) => n;
let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log('  ok   ' + name); };
ok('the bank shows more: the amount unsigned, the words say who', () => {
  const got = band.reconDifference({ closing_statement: 100000, closing_books_before: 97550, difference_before: 2450 }, asMinor, amountText);
  assert.strictEqual(got.amount, 'A$24.50');
  assert.strictEqual(got.words, 'The bank shows A$24.50 more');
});
ok('the books show more: a negative difference is written unsigned', () => {
  const got = band.reconDifference({ closing_statement: 100000, closing_books_before: 101000, difference_before: -1000 }, asMinor, amountText);
  assert.strictEqual(got.amount, 'A$10.00');
  assert.strictEqual(got.words, 'Your books show A$10.00 more');
});
ok('equal figures: no words', () => assert.strictEqual(band.reconDifference({ closing_statement: 5, closing_books_before: 5, difference_before: 0 }, asMinor, amountText).words, ''));
ok('GUARD: only bank-band.js subtracts the books figure; both demo readers call the helper', () => {
  const files = fs.readdirSync(dir).filter((name) => /\.js$/.test(name));
  const second = files.filter((name) => name !== 'bank-band.js' && /closing_statement[^;\n]*\)\s*-\s*[^;\n]*closing_books_before/.test(fs.readFileSync(path.join(dir, name), 'utf8')));
  assert.deepStrictEqual(second, [], 'a second statement-minus-books computation: ' + second.join(', '));
  ['bank-demo.js', 'bank-demo-report.js'].forEach((name) => assert.ok(/reconDifference\(/.test(fs.readFileSync(path.join(dir, name), 'utf8')), name + ' reads the one helper'));
});
console.log('\n' + pass + ' passed');
