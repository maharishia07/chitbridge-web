'use strict';
// @type: unit
/**
 * bank-signoff-by-statement-1222.test.cjs - FW3-02 (Fable walk 22 Dec 2026): signed is said per STATEMENT, to a day, never per month name.
 * OWNS      the proof of the hand-computed December: S1 20 Oct to 2 Dec (signed), S2 5 to 18 Dec (kept, answered, NOT signed): December reads open, not Signed; signing S2 makes it Signed;
 *           a sign-off made month by month still signs the file it covers; a kept file the page cannot resolve never reads signed; the previous KEPT statement feeds the opening check;
 *           the "n of m" counts due months only; cap-bank.js keeps the kept file's own period for the books window; the sheet's open invoices are read per answer.
 * CALLED BY ci.yml (the unit checks)
 * FLOW      cap-bank-home.js (bkhFileSigned, bkhSignedIn, bkhKeptAsPrevious, bkhHeldCount) run over a stand-in BANK_HOME and BKST
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8').split('\r\n').join('\n');
const home = read('cap-bank-home.js');
const cut = (from, to) => { const a = home.indexOf(from), b = home.indexOf(to, a); assert.ok(a > 0 && b > a, from + ' is in cap-bank-home.js'); return home.slice(a, b); };
const src = [
  cut('const bkhCovers =', '/** a sign-off just made'),
  cut('/** a day text as a UTC moment', '/** ⭐ THE ONE ORDER OF SIGN-OFFS'),
  cut('const bkhCellOf =', '/** the days the sign-offs'),
  cut('/** FW3-02: only the months that are DUE', 'function bkhHeldCount') + cut('function bkhHeldCount', '\n}\n') + '\n}'
].join('\n');
const A = { account_id: 'a1' };
const sandbox = {
  BANK_HOME: { signed: {}, known: true },
  BKST: { data: {} },
  bkhThisMonth: () => '2026-12', bkhBeforeBooks: (m) => m < '2026-10', bkhBeforeAccount: () => false,
  bkhTally: (data, accounts) => { const out = { signed: 0, open: 0, unfiled: 0 }; accounts.forEach((a) => data.months.forEach((m) => { out[sandbox.bkhSignedIn(a, m) ? 'signed' : 'open'] += 1; })); return out; },
  bankHomeLapsed: () => false
};
vm.createContext(sandbox);
vm.runInContext(src + '; this.api = { bkhFileSigned, bkhSignedIn, bkhKeptAsPrevious, bkhHeldCount };', sandbox);
const { bkhFileSigned, bkhSignedIn, bkhKeptAsPrevious, bkhHeldCount } = sandbox.api;
const S1 = { id: 'f1', account_id: 'a1', period_from: '2026-10-20', period_to: '2026-12-02', closing_minor: 1114700, currency: 'AUD', by_name: 'Owner', added_at: '2026-12-20' };
const S2 = { id: 'f2', account_id: 'a1', period_from: '2026-12-05', period_to: '2026-12-18', closing_minor: 1167300, currency: 'AUD', by_name: 'Owner', added_at: '2026-12-21' };
const cells = (files) => ['2026-10', '2026-11', '2026-12'].map((month) => { const first = month + '-01', last = month + '-31'; const here = files.filter((f) => f.period_from <= last && f.period_to >= first); return { account_id: 'a1', month, missing: !here.length, file_ids: here.map((f) => f.id) }; });
const set = (files, signed) => { sandbox.BKST.data = { cells: cells(files), files, months: ['2026-10', '2026-11', '2026-12'] }; sandbox.BANK_HOME.signed = { a1: signed }; };
const SIGN1 = { period_from: '2026-10-20', period_to: '2026-12-02', seq: 1 };
const SIGN2 = { period_from: '2026-12-05', period_to: '2026-12-18', seq: 2 };

set([S1, S2], [SIGN1]);
assert.strictEqual(bkhSignedIn(A, '2026-10'), true, 'October is signed (S1)');
assert.strictEqual(bkhSignedIn(A, '2026-11'), true, 'November is signed (S1)');
assert.strictEqual(bkhSignedIn(A, '2026-12'), false, 'December is NOT signed while S2 is not (the walk said Signed)');
assert.strictEqual(bkhFileSigned(A, S2), false, 'S2 is not signed');
assert.strictEqual(bkhHeldCount(sandbox.BKST.data, A).held, 2, 'the count is 2 (Oct, Nov), December in progress is not counted');
console.log('ok  December with S2 unsigned reads open, the count is 2');

set([S1, S2], [SIGN2, SIGN1]);
assert.strictEqual(bkhSignedIn(A, '2026-12'), true, 'signing S2 makes December Signed');
assert.strictEqual(bkhHeldCount(sandbox.BKST.data, A).held, 2, 'and the count stays 2 of 2 (never 3 of 2)');
console.log('ok  S2 signed: December Signed, the count never passes the due months');

set([S1], [{ period_from: '2026-10-20', period_to: '2026-10-31', seq: 1 }, { period_from: '2026-11-01', period_to: '2026-12-02', seq: 2 }]);
assert.strictEqual(bkhFileSigned(A, S1), true, 'a file signed month by month (a union with no gap) is signed');
set([S1], [{ period_from: '2026-10-20', period_to: '2026-10-31', seq: 1 }, { period_from: '2026-11-05', period_to: '2026-12-02', seq: 2 }]);
assert.strictEqual(bkhFileSigned(A, S1), false, 'a gap of days leaves it unsigned');
console.log('ok  the union of sign-offs, both directions');

set([S1, S2], [SIGN1]);
sandbox.BKST.data.cells[2].file_ids = ['f1', 'f-not-on-the-page'];
assert.strictEqual(bkhSignedIn(A, '2026-12'), false, 'a kept file the page cannot resolve never reads signed');
console.log('ok  an unresolved file id fails toward open');

set([S1, S2], [SIGN1]);
const prev = bkhKeptAsPrevious(A, '2026-12-20');
assert.deepStrictEqual(prev.map((r) => [r.period_to, r.closing_bank_minor]), [['2026-12-18', 1167300]], 'the previous KEPT statement (S2) feeds the opening check; S1 is signed and already in the log');
assert.strictEqual(bkhKeptAsPrevious(A, '2026-12-05').length, 0, 'a file that does not end before the new statement starts is not offered');
set([S1, Object.assign({}, S2, { closing_minor: null })], [SIGN1]);
assert.strictEqual(bkhKeptAsPrevious(A, '2026-12-20').length, 0, 'a closing the api did not send is skipped (cannot tell)');
console.log('ok  the previous kept statement, both directions');

const bank = read('cap-bank.js'), sheet = read('cap-bank-sheet.js'), add = read('bank-add-page.js');
assert.ok(/BANK_PAGE\.keptPeriod \|\| \(BANK_PAGE\.fileId \? BANK_PAGE\.keptSpan : null\)/.test(bank), 'the books window falls back to the kept file\'s own period');
assert.ok(/BANK_PAGE\.keptSpan = BANK_PAGE\.keptPeriod =/.test(read("cap-bank-statements.js")), "keptSpan is set where the kept file is opened");
assert.ok(/'open_items', \{ enumerable: true, get: bkbOpenItems \}/.test(sheet), 'the sheet reads the open invoices per answer');
assert.ok(/bkhWithKept\(code, /.test(add) && /bkhWithKept\(bkshStatementAccount/.test(sheet), 'both feeders of the engine check read the one helper');
const routeAt = read('bank-hub-tabs.js').indexOf('function bankHubRoute()');
assert.ok(/bhtAutoRead\(\)/.test(read('bank-hub-tabs.js').slice(routeAt, routeAt + 900)), 'a reload on a lines tab reads the lines once');
console.log('ok  window, open items and both feeders are wired');
console.log('7 passed');
