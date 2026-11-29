#!/usr/bin/env node
/**
 * e2e/daybook-bank-line.cjs — R7-07: a Day book entry posted from a bank line says so, links to that account's month in Bank, and says when the ledger took it.
 * Offline: cuts bkBankLineHTML out of public/app/cap-books.js and runs it with small stand-ins (no browser). Fails when the helper is removed or the cell stops calling it.
 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books.js'), 'utf8');
const cut = /function bkBankLineHTML\(e\) \{[\s\S]*?\n\}\n/.exec(src);
assert.ok(cut, 'bkBankLineHTML exists in cap-books.js');
const ctx = {
  esc: (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
  txf: (t, o) => t.replace(/\{(\w+)\}/g, (m, k) => o[k]),
  bkTime: () => '12:30 pm', bkQuiet: () => '', CBLocale: { date: () => '29 Nov' }
};
vm.createContext(ctx); vm.runInContext(cut[0], ctx);
const fn = ctx.bkBankLineHTML;
let pass = 0; const ok = (n, f) => { f(); pass++; console.log('  ok   ' + n); };
ok('an entry from a bank line names its line, links to its account month, and says when it was recorded', () => {
  const html = fn({ entry_no: 'MJ/2026-27/000006', posting_date: '2026-10-21', recorded_at: '2026-11-29T02:30:00Z', bank_line: { fingerprint: 'a'.repeat(24), place: 6, account_code: '1100' } });
  assert.ok(/From bank line 6/.test(html) && /href="#bank\/1100\/2026-10"/.test(html) && /recorded 29 Nov, 12:30 pm/.test(html), html);
});
ok('with no account code the line is words only, never a broken link', () => {
  const html = fn({ entry_no: 'X', posting_date: '2026-10-21', bank_line: { file_hash: 'h', line_no: 3 } });
  assert.ok(/From bank line 3/.test(html) && !/<a /.test(html), html);
});
ok('an entry from anywhere else says nothing', () => assert.strictEqual(fn({ entry_no: 'X', bank_line: null }), ''));
ok('the Bill cell calls it on both of its branches', () => {
  assert.strictEqual((src.match(/bkPostedByHTML\(e\) \+ bkBankLineHTML\(e\)/g) || []).length, 2);
});
console.log('\n  ' + pass + ' passed');
