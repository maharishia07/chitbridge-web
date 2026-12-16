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
assert.ok(/layout: typeof blLayoutOf/.test(src('cap-bank-statements-add.js')) && /bankLayoutPreset\(\)/.test(src('cap-bank.js')));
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
console.log(ran + ' checks passed');
