/* tests/aud-drill-one-path.test.cjs — AUDDRILL (Fable cold walk AU R4, auditor lens, 28 Nov 2026, P1-2): a statement figure leads the AUDITOR to its entries on the owner's own route.
 * Root cause: the auditor's menu (CBBooksActing AUDITOR_TABS) lacked Day book and Ledgers, so the address #ledgers that "Open all N entries" writes was dropped by hashchange (NAV has no such tab): no request, page stays put.
 * HAND: the auditor seat keeps daybook + ledgers in its menu (the server's grant read list decides what they read); drill-all still reaches bkOpenLedgerIn; each inline line is a button to the same place.
 * GUARD: AUDDRILL_MUTATE=tabs removes the two tabs and the test goes red. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
let acting = read('public/app/books-acting.js');
if (process.env.AUDDRILL_MUTATE === 'tabs') acting = acting.replace("['daybook', 'ledgers', 'bank'", "['bank'");
const sb = { tx: (s) => s, esc: String, CBBooksGrantApi: { HEADER: 'X-Books-For', ROLE_HEADER: 'X-Books-Role' } };
sb.window = sb; vm.createContext(sb); vm.runInContext(acting, sb);
const A = sb.CBBooksActing;
const all = ['todo', 'daybook', 'ledgers', 'tb', 'pl', 'bs', 'bank', 'lock', 'gstclose', 'returns', 'packs'];
function menuFor(role) { A.enter({ id: 's1', name: 'One' }, role); const menu = all.map((k) => [k, k]); const groups = [['G', all.slice()]]; A.keepTabs(menu, groups); return { menu: menu.map((m) => m[0]), groups }; }
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };
ok('the auditor seat keeps Day book and Ledgers (so #ledgers from "Open all N entries" is a page, not dropped)', () => {
  const m = menuFor('auditor');
  assert.ok(m.menu.includes('ledgers') && m.menu.includes('daybook'), m.menu.join());
  assert.ok(m.groups[0][1].includes('ledgers') && m.groups[0][1].includes('daybook'));
});
ok('the auditor still has no owner-only screens (returns, packs, todo)', () => { const m = menuFor('auditor'); assert.ok(!['returns', 'packs', 'todo'].some((k) => m.menu.includes(k))); });
ok('the adviser keeps both too (unchanged)', () => { const m = menuFor('adviser'); assert.ok(m.menu.includes('ledgers') && m.menu.includes('daybook')); });
const cap = read('public/app/cap-books.js') + '\n' + read('public/app/cap-books-drill.js'); /* the drill body moved to cap-books-drill.js (ACC-497b) */
ok('drill-all and every inline line open the same ledger through bkOpenLedgerIn', () => {
  assert.ok(/data-testid="drill-all-' \+ esc\(code\) \+ '" onclick="bkOpenLedgerIn\(/.test(cap));
  assert.ok(/data-testid="drill-line-' \+ esc\(code\) \+ '-' \+ position \+ '"[^]*?onclick="bkOpenLedgerIn\(/.test(cap));
  assert.ok(/function bkOpenLedger\(code\) \{[^]*?location\.hash = 'ledgers'/.test(cap));
});
console.log(n + ' passed');
