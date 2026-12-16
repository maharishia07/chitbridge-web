'use strict';
/* DUP-AUDIT 7 and 8 closed (16 Dec 2026, laneScreenCalcClose1216): one definition each, and a guard that fails if a second one comes back.
   7  "the months of the books" is bkBooksMonths (day-book-kind.js). The firm's Months list (books-grant-reports.js) and its "no month ended yet" note (books-grant-list.js) read it; no `period >= 1 && !before_books` test of their own.
   8  "is this a phone" is CBList.isPhone (list-ctl.js, 700 px, the standard's one breakpoint) and CBList.onPhoneChange for the change listener. The firm Day book (books-grant-view.js) and the owner's Day book view (cap-daybook-view.js) ask it; none writes `max-width: 700px` in script.
   HAND: periods 0 (opening), 1 Jul (before books), 2 Aug, 3 Sep -> the months of the books = Aug and Sep (2 rows); width 700 = phone, 701 = not.
   Run: node tests/books-dup-closure-1216.test.cjs */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const app = path.join(__dirname, '..', 'public', 'app');
const read = (f) => fs.readFileSync(path.join(app, f), 'utf8').replace(/\r\n/g, '\n');
const strip = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
let ran = 0; const ok = (what) => { ran++; console.log('ok  ' + what); };
const lift = (src, name) => { const at = src.indexOf('function ' + name + '('); assert.ok(at >= 0, name + ' found'); let depth = 0, i = src.indexOf('{', at); for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) break; } return src.slice(at, i + 1); };

/* 7 · one months-of-the-books reader */
const kind = read('day-book-kind.js');
const ctx = { Number }; vm.createContext(ctx); vm.runInContext(lift(kind, 'bkBooksMonths'), ctx);
const periods = [{ period: 0 }, { period: 1, before_books: true }, { period: 2 }, { period: 3 }];
assert.strictEqual(JSON.stringify(ctx.bkBooksMonths(periods).map((p) => p.period)), '[2,3]', 'opening period and before-books months are not months of the books');
assert.strictEqual(JSON.stringify(ctx.bkBooksMonths(undefined)), '[]', 'no periods, no months');
for (const f of ['books-grant-reports.js', 'books-grant-list.js']) {
  const code = strip(read(f));
  assert.ok(/root\.bkBooksMonths\(/.test(code), f + ' reads the months through bkBooksMonths');
  assert.ok(!/before_books/.test(code), f + ': no before_books test of its own');
}
ok('7: bkBooksMonths is the one reader (opening and before-books months out); the firm Months list and its note call it');

/* 8 · one phone width */
const listCtl = strip(read('list-ctl.js'));
assert.ok(/root\.CBList = \{[^}]*isPhone: isPhone[^}]*onPhoneChange: onPhoneChange/.test(listCtl), 'CBList exports isPhone and onPhoneChange');
assert.strictEqual((listCtl.match(/var PHONE_MAX = 700/g) || []).length, 1, 'the phone width is written once, in list-ctl.js');
const fakeRoot = (width) => ({ matchMedia: (q) => ({ matches: width <= Number((/max-width: (\d+)px/.exec(q) || [])[1]), addEventListener() {} }), innerWidth: width });
const lc = { root: fakeRoot(700), PHONE_MAX: 700 }; vm.createContext(lc);
vm.runInContext(lift(read('list-ctl.js'), 'isPhone').replace('function isPhone', 'var isPhone = function'), lc);
assert.strictEqual(lc.isPhone(), true, '700 px is a phone');
lc.root = fakeRoot(701); assert.strictEqual(lc.isPhone(), false, '701 px is not');
for (const f of ['books-grant-view.js', 'cap-daybook-view.js']) {
  const code = strip(read(f));
  assert.ok(/CBList\.isPhone\(\)/.test(code), f + ' asks CBList.isPhone');
  assert.ok(!/max-width:\s*700px/.test(code), f + ': does not write the phone width itself');
}
assert.ok(/CBList\.onPhoneChange\(/.test(strip(read('books-grant-view.js'))), 'the firm Day book repaints through CBList.onPhoneChange');
ok('8: CBList.isPhone / onPhoneChange are the one phone question; the firm and owner Day book views ask it, no second 700 px in their script');

console.log(ran + ' checks passed');
