'use strict';
// @type: unit
/**
 * bank-finish-1217.test.cjs - bank flow v2 finish (17 Dec 2026), web half: layout remembered per account, overlap keeps only new lines, links out and back with a return place, controls a (no double entry), b (transfer once) and c (running balance break named).
 *
 * OWNS      the proof for pieces 1 to 4 of lane bank-finish-1217: each check below fails when its piece is undone.
 * HAND FIGURES  layout: preset 'cba' then a map {date:0, narration:1}; overlap: earlier file holds coffee 4.50 (3 Nov) once and rent 800.00 (1 Nov); the new file holds rent, coffee, coffee, fuel 60.00 -> drops rent and ONE coffee, keeps coffee + fuel (dropped 2, kept 2);
 *               a file starting mid-day with 2 equal lines whose earlier file holds only one -> drops 1, keeps 1 (counts, not refs); control a: hand entry 45.00 on 2 Nov, statement line 45.00 on 5 Nov (+3 matches), on 6 Nov (+4 is left to "may already be in your books", never a new line);
 *               control b: transfer 500.00 posted as a contra on 3 Nov, the other account's line of 500.00 on 4 Nov matches that entry; control c: balances 1000.00, 950.00, then 900.00 where 875.00 is expected -> the break is at line 3.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert'), fs = require('fs');
const app = (name) => require(path.join(__dirname, '..', 'public', 'app', name));
const eng = (name) => require(path.join(__dirname, '..', 'public', 'engine', name));
const src = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

/* 1 · layout */
const L = app('bank-layout.js');
assert.deepStrictEqual(L.blLayoutOf('cba', { date: 0, narration: 1, junk: 5, debit: 'x'.repeat(41) }), { preset: 'cba', columns: { date: 0, narration: 1 } });
assert.strictEqual(L.blLayoutOf('', {}), null);
const data = { accounts: [{ code: '1100', layout: { preset: 'cba' } }, { code: '1200', layout: { columns: { date: 0, narration: 1 } } }, { code: '1300', layout: null }] };
assert.strictEqual(L.blPresetFor({}, data, '1100'), 'cba');
assert.strictEqual(L.blPresetFor({ preset: 'nab' }, data, '1100'), 'nab');
assert.strictEqual(L.blPresetFor({}, data, '1300'), undefined);
assert.deepStrictEqual(L.blMappingFor({}, data, '1200'), { date: 0, narration: 1 });
assert.strictEqual(L.blMappingFor({ preset: 'nab' }, data, '1200'), undefined);
assert.deepStrictEqual(L.blMappingFor({ mapUsed: { date: 'Date' }, mapUsedFor: '1300' }, data, '1300'), { date: 'Date' });
assert.strictEqual(L.blMappingFor({ mapUsed: { date: 'Date' }, mapUsedFor: '1100' }, data, '1300'), undefined);
assert.ok(/layout: blLayoutOf\(/.test(src('cap-bank-statements-add.js')) && /bankLayoutPreset\(\)/.test(src('cap-bank.js')));
ok('layout: the keep carries the preset and columns in the reader fields; the next file of the account reads with them, a choice on the page wins, another account is not touched');

/* 2 · overlap */
const O = app('bank-overlap.js');
const line = (date, narration, minor) => ({ date, narration, debit_minor: minor });
const fp = (l) => l.date + '|' + l.narration + '|' + l.debit_minor;
const earlier = [[line('2026-11-01', 'rent', 80000), line('2026-11-03', 'coffee', 450)]];
const fresh = [line('2026-11-01', 'rent', 80000), line('2026-11-03', 'coffee', 450), line('2026-11-03', 'coffee', 450), line('2026-11-05', 'fuel', 6000)];
let got = O.boNewOnly(fresh, earlier, fp);
assert.deepStrictEqual([got.dropped, got.kept], [2, 2]);
assert.deepStrictEqual(got.lines.map((l) => l.narration), ['coffee', 'fuel']);
assert.strictEqual(O.boWords(got), '2 lines are already in an earlier statement and not listed again; 2 new lines are listed.');
ok('overlap: rent and ONE of two equal coffees are dropped, the second coffee and fuel are kept, and the page says 2 and 2');
const mid = [line('2026-11-03', 'coffee', 450), line('2026-11-03', 'coffee', 450)];
got = O.boNewOnly(mid, [[line('2026-11-03', 'coffee', 450)]], fp);
assert.deepStrictEqual([got.dropped, got.kept], [1, 1]);
ok('overlap: two equal lines against an earlier file holding one drop ONE (counts of the fingerprint, not the per-file numbers)');
got = O.boNewOnly(fresh, [], fp);
assert.deepStrictEqual([got.dropped, got.kept], [0, 4]);
assert.strictEqual(O.boWords(got), '');
ok('overlap: nothing earlier drops nothing and says nothing');
got = O.boNewOnly(mid, [[line('2026-11-03', 'coffee', 450)], [line('2026-11-03', 'coffee', 450)]], fp);
assert.strictEqual(got.dropped, 1);
ok('overlap: two earlier files that both hold the same coffee count it once');
const files = [{ name: 'a.csv', account_id: 'x', period_from: '2026-10-01', period_to: '2026-11-10', added_at: '2026-11-11' }, { name: 'b.csv', account_id: 'x', period_from: '2026-11-01', period_to: '2026-11-30', added_at: '2026-12-01' }, { name: 'c.csv', account_id: 'y', period_from: '2026-11-01', period_to: '2026-11-30', added_at: '2026-11-01' }];
assert.deepStrictEqual(O.boEarlierFiles(files, 'x', { name: 'b.csv', from: '2026-11-01', to: '2026-11-30' }).map((f) => f.name), ['a.csv']);
ok('overlap: only this account files that cross the period and were added before this one count as earlier');
assert.ok(/bankOverlapApply\(parsed, name\)/.test(src('cap-bank.js')));
ok('overlap: bankTake asks for the new lines only after the file is read');

/* 3 · links */
const K = app('bank-hub-links.js');
assert.deepStrictEqual(K.bhlPlaceOf({ acct: '1100', tab: 'needs', month: '2026-10' }), { acct: '1100', tab: 'needs', month: '2026-10' });
assert.strictEqual(K.bhlPlaceOf({ acct: null }), null);
assert.deepStrictEqual(Object.keys(K.BHL_VIEWS), ['rcv', 'pay', 'cheques']);
assert.deepStrictEqual([K.BHL_VIEWS.rcv.tab, K.BHL_VIEWS.pay.tab, K.BHL_VIEWS.cheques.tab], ['dues', 'dues', 'cheques']);
globalThis.tx = (t) => t;
globalThis.bkstE = String;
const bar = K.bhlBarHtml({ acct: '1100', tab: 'needs', month: '' }, () => 'Everyday', { needs: 'Needs you' });
assert.ok(/Back to Bank · Everyday · Needs you/.test(bar), bar);
assert.strictEqual(K.bhlBarHtml(null, String, {}), '');
ok('links: three views (Receivables and Payables open Dues on their side, Cheques opens Cheques); the bar names the account and the tab you left');
assert.ok(/bkTabOwn\(tabName, silent\)/.test(src('bank-hub-links.js')) && /bkDues\(target, side\)/.test(src('bank-hub-links.js')) && /bhlLinksHtml/.test(src('bank-hub-tabs.js')));
ok('links: the Ledger bkTab is wrapped to paint the bar and Dues opens on the side asked, and the account page draws the links');

/* controls */
const Match = eng('bank-recon-match.js');
const hand = [{ id: 'L1', date: '2026-11-02', dr_minor: 0, cr_minor: 4500, narration: 'Till cash payment fuel', entry_no: 'J-7' }];
const stmt = (date) => [{ date, debit_minor: 4500, credit_minor: 0, narration: 'FUEL STATION' }];
let found = Match.match(stmt('2026-11-05'), hand, { window_days: 3 });
assert.strictEqual(found.matched.length, 1);
ok('control a: a line equal to a hand-entered entry 3 days apart is MATCHED to it (never offered as new)');
found = Match.match(stmt('2026-11-06'), hand, { window_days: 3 });
assert.strictEqual(found.matched.length, 0);
const open = found.unmatched_stmt.map((l, i) => Object.assign({ i }, l));
const near = Match.nearMatches(open, found.unmatched_ledger, {});
assert.strictEqual(near[0][0].entry_no, 'J-7');
assert.strictEqual(near[0][0].gap_days, 4);
assert.ok(/recon\.nearMatches \? recon\.nearMatches\(open, free, \{\}\)/.test(src('bank-preview.js')));
ok('control a: 4 days apart it is not matched but named as "may already be in your books" (J-7, 4 days); the page booksPass reads it so the line is never ready');
const contra = [{ id: 'C1', date: '2026-11-03', dr_minor: 50000, cr_minor: 0, narration: 'Transfer from Everyday', entry_no: 'C-1' }];
found = Match.match([{ date: '2026-11-04', debit_minor: 0, credit_minor: 50000, narration: 'TRANSFER FROM 1234' }], contra, { window_days: 3 });
assert.strictEqual(found.matched.length, 1);
ok('control b: the contra posted from the first statement (500.00 on 3 Nov) is the entry the other account line (500.00 on 4 Nov) matches: one transfer, not two');
const accounts = [{ code: '1100', name: 'Everyday', last4: '1234' }, { code: '1200', name: 'Business savings', last4: '9876' }];
const hints = O.boTransferHints([{ narration: 'Transfer to 9876' }, { narration: 'Transfer to Business Savings' }, { narration: 'Payment to 9876' }, { narration: 'Transfer to 1234' }, { narration: 'Transfer 19876' }], accounts, '1100');
assert.deepStrictEqual(hints.map((h) => h.i), [0, 1]);
assert.strictEqual(hints[0].account, 'Business savings');
ok('control b: a "transfer" line naming ANOTHER own account (last four or name) is hinted; a payment, our own number and a longer number are not');
const Band = app('bank-band.js');
const warn = (n, date, want) => 'line ' + n + ' (row ' + (n + 1) + ') ' + date + ': the balance 90000 does not follow from the line before (expected ' + want + ' cents) — a line may be missing or altered';
const parsed = { lines: [{ balance_minor: 100000 }, { balance_minor: 95000 }, { balance_minor: 90000 }], warnings: [warn(3, '2026-11-03', 87500)] };
assert.deepStrictEqual(Band.firstBreak(parsed), { line: 3, date: '2026-11-03' });
const base = { check: null, fmt: String, currency: 'AUD', statementCurrency: 'AUD', accountNumber: '', previous: null, skipOpening: true };
const running = Band.rightAccount(Object.assign({ parsed }, base)).filter((f) => f.id === 'running')[0];
assert.ok(running.state === 'bad' && /first at line 3 \(2026-11-03\)/.test(running.text), running.text);
assert.strictEqual(Band.firstBreak({ warnings: [] }), null);
const clean = Band.rightAccount(Object.assign({ parsed: { lines: [{ balance_minor: 1 }], warnings: [] } }, base)).filter((f) => f.id === 'running')[0];
assert.strictEqual(clean.state, 'ok');
ok('control c: the running balance break is NAMED where it happens (line 3, 3 Nov) and a clean file stays ok');
const withMore = Band.rightAccount(Object.assign({ parsed: Object.assign({}, parsed, { overlap_dropped: 2 }), transferHints: hints }, base));
assert.ok(withMore.some((f) => f.id === 'overlap' && /^2 lines are already/.test(f.text)) && withMore.some((f) => f.id === 'transfer' && /^2 lines look like transfers with Business savings/.test(f.text)));
ok('band: the overlap count and the transfer hint are two facts of the "Right account?" list');

/* finish 2 · the Months row says why, the hub reads with the account's layout, the right-account answer is kept, the statement sits beside the line, a locked line offers nothing */
const W = app('bank-signoff-why.js');
assert.strictEqual(W.bswRemember('1100', '2026-10-31', { code: 'BANK_SIGNOFF_SUSPENSE', message: '1 line is parked in Suspense for this month (50.00, oldest 2026-10-12), so it cannot be signed off.' }), true);
assert.strictEqual(W.bswRemember('1100', '2026-10-31', { code: 'BANK_SIGNOFF_DIFFERENCE', message: 'x' }), false);
assert.ok(/1 line is parked in Suspense/.test(W.bswWhy('1100', '2026-10')) && W.bswWhy('1200', '2026-10') === '' && W.bswWhy('1100', '2026-11') === '');
assert.ok(/data-testid="bank-hub-month-why-2026-10"[^>]*>1 line is parked/.test(W.bswHtml('1100', '2026-10', String)));
W.bswForget('1100', '2026-10-31');
assert.strictEqual(W.bswHtml('1100', '2026-10', String), '');
assert.ok(/bswRemember\(body\.account, body\.period_to, failure\)/.test(src('cap-bank-store.js')) && /bswHtml\(account\.code, row\.month/.test(src('bank-hub-tabs.js')));
ok('months: the api words of a Suspense refusal sit under that account and month, other months and refusals say nothing, a signed month forgets them; the sign-off press and the Months row are wired');
assert.ok(/function bhdParse\(text\)/.test(src('bank-hub-add.js')) && /bhdRemembered\(\)/.test(src('bank-hub-add.js')) && /bhdParse\(text\)/.test(src('bank-add-page.js').split('async function bkaRead')[1]));
ok('hub add: the file is read with the page preset, then each remembered layout of the accounts, until one reads it; the keep re-reads with the chosen account\'s own');
const R = app('bank-right.js');
assert.strictEqual(R.brKey('1100', 'abc'), 'right:1100:abc');
assert.deepStrictEqual(R.brOpeningCodes(['future_dated_lines', { code: 'opening_not_books' }, 'opening_not_last_closing']), ['opening_not_books', 'opening_not_last_closing']);
assert.deepStrictEqual(R.brOpeningCodes(['future_dated_lines']), []);
assert.strictEqual(R.brApart(2149100, 2141600), 7500);
assert.ok(/The difference is \{d\}\./.test(src('cap-bank.js')) && /apart: bkbFig\(brApart\(/.test(src('cap-bank.js')));
assert.ok(/onclick="bankRightAnswer\(\)"/.test(src('cap-bank.js')) && /bankRightRestore\(\)/.test(src('cap-bank.js')) && /bankRightApply\(\)/.test(src('cap-bank-opening.js')));
ok('right account: the answer is kept per account and file, and ticks only the check\'s own twin question (a future-dated line still asks)');
const B = app('bank-line-beside.js');
const rows = [{ id: 'a', date: '2026-11-01', narration: 'RENT', amount_minor: 80000, out: true, status: 'in' }, { id: 'b', date: '2026-11-03', narration: 'COFFEE', amount_minor: 450, out: true, status: 'need' }, { id: 'c', date: '2026-11-03', narration: 'Expense', amount_minor: 9900, out: true, status: 'books' }];
const html = B.blbHtml(rows, 'b', (c) => ({ in: 'In your books', need: 'Needs you', books: 'Not on the statement' }[c] || c), (m) => (m / 100).toFixed(2), String);
assert.ok(/data-testid="bank-beside-b" aria-current="true"/.test(html) && !/data-testid="bank-beside-a" aria-current/.test(html), html);
assert.ok(/✓ In your books/.test(html) && /Needs you/.test(html) && /an entry in your books, not on the statement/.test(html), html);
assert.ok(/-800\.00/.test(html));
assert.ok(/bankLineBesideHtml\(\)/.test(src('cap-bank-opening.js')) && /booksOnly: bkbBooksOnlyCount\(\)/.test(src('cap-bank.js')) && /in your books, not on the statement/.test(src('bank-band.js')));
ok('beside: the statement is listed next to the open line (marked), statuses are words with a tick for done, an entry of the books not on the statement is said in words, the heading counts it');
assert.ok(/item\.state === 'closed' \? closedPartyBox\(item, escapeHtml\)/.test(src('bank-preview-ui-parts.js')) && /bankLineClosedWhy\(\)/.test(src('cap-bank-opening.js')) && /Month closed/.test(src('cap-bank-opening.js')));
ok('locked month: a closed line offers no party to add and its Add button says Month closed, disabled');
console.log(ran + ' checks passed');
