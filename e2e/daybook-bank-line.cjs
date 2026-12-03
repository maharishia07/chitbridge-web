#!/usr/bin/env node
/**
 * e2e/daybook-bank-line.cjs — R7-07: a Day book entry posted from a bank line says so, links to that account's month in Bank, and says when the ledger took it.
 * Offline: cuts bkBankLineHTML out of public/app/cap-books.js and runs it with small stand-ins (no browser). Fails when the helper is removed or the cell stops calling it.
 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books.js'), 'utf8');
const cut = [(/function bkBankLineRecorded\(e\) \{[\s\S]*?\n\}\r?\n/.exec(src) || [''])[0] + (/function bkBankLineHTML\(e\) \{[\s\S]*?\n\}\r?\n/.exec(src) || [''])[0]];
assert.ok(cut, 'bkBankLineHTML exists in cap-books.js');
const ctx = {
  esc: (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
  txf: (t, o) => t.replace(/\{(\w+)\}/g, (m, k) => o[k]),
  bkTime: () => '12:30 pm', bkRecordedHTML: () => '', bkQuiet: () => '', CBLocale: { date: () => '29 Nov' }, tx: (t) => t, bkDate: (d) => ({ '2026-10-30': '30 Oct' }[d] || d), BKB_HOW: { 'amount+date': 'the same amount and date' }
};
vm.createContext(ctx);
/* the ONE wording lives in books-acting.js (CBBooksActing.bankLineWords), shared with the practice door's entry panel: run the real file */
const root = { document: { getElementById() { return null; } }, sessionStorage: { setItem() {} }, tx: ctx.tx, BKB_HOW: ctx.BKB_HOW };
root.window = root;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-acting.js'), 'utf8'), root);
ctx.CBBooksActing = root.CBBooksActing;
vm.runInContext(cut[0], ctx);
const fn = ctx.bkBankLineHTML;
let pass = 0; const ok = (n, f) => { f(); pass++; console.log('  ok   ' + n); };
ok('an entry from a bank line names its line, links to its account month, and says when it was recorded', () => {
  const html = fn({ entry_no: 'MJ/2026-27/000006', posting_date: '2026-10-21', recorded_at: '2026-11-29T02:30:00Z', bank_line: { via: 'posted', file_name: null, place: 6, date: null, how: null, account_code: '1100' } });
  assert.ok(/From bank line 6/.test(html) && /href="#bank\/1100\/2026-10"/.test(html) && /recorded 29 Nov, 12:30 pm/.test(html), html);
});
ok('with no account code the line is words only, never a broken link', () => {
  const html = fn({ entry_no: 'X', posting_date: '2026-10-21', bank_line: { via: 'posted', file_name: null, place: 3, date: null, how: null, account_code: null } });
  assert.ok(/From bank line 3/.test(html) && !/<a /.test(html), html);
});
ok('R8-04: an entry accepted against a statement line names the file, the line, how it was matched and its date, and opens that month', () => {
  const html = fn({ entry_no: 'MJ/2026-27/000006', posting_date: '2026-10-30', bank_line: { via: 'accepted', file_name: 'cafe-oct-2026-circle.csv', line_no: 7, date: '2026-10-30', how: 'amount+date', account_code: '1500' } });
  assert.ok(/On bank statement cafe-oct-2026-circle.csv, line 7 · matched by the same amount and date · 30 Oct/.test(html) && /href="#bank\/1500\/2026-10"/.test(html), html);
});
ok('R8-04: an accepted link with parts the api could not read says only what it knows', () => {
  const html = fn({ entry_no: 'X', posting_date: '2026-10-30', bank_line: { via: 'accepted', file_name: null, line_no: null, date: null, how: null, account_code: null } });
  assert.ok(/On a bank statement/.test(html) && !/line|matched|null/.test(html), html);
});
ok('an entry from anywhere else says nothing', () => assert.strictEqual(fn({ entry_no: 'X', bank_line: null }), ''));
ok('the Bill cell calls it on both of its branches', () => {
  assert.strictEqual((src.match(/bkPostedByHTML\(e\) \+ bkBankLineHTML\(e\)/g) || []).length, 2);
});
console.log('\n  ' + pass + ' passed');
ok('R8-04: the practice door entry panel names the line with the SAME words and reads the entry it already holds (no second fetch)', () => {
  const drill = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-grant-drill.js'), 'utf8');
  const part = /function bankLineLine\(entry\) \{[\s\S]*?\n  \}\r?\n/.exec(drill);
  assert.ok(part && /CBBooksActing\.bankLineWords\(entry\.bank_line/.test(part[0]), 'the panel uses the shared words');
  assert.ok(!/read\(|api\(/.test(part[0]), 'and fetches nothing');
  assert.ok(/bankLineLine\(entry\)/.test(drill.slice(drill.indexOf('function openEntry'))), 'openEntry draws it');
  assert.strictEqual((src.match(/function bkBankLineWords|function bankLineWords/g) || []).length, 0, 'cap-books keeps no wording of its own');
});
