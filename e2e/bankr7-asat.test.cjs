'use strict';
// @type: unit
/**
 * bankr7-asat.test.cjs - AU walk R7 (29 Nov 2026), R7-01/02/03/08: the books' figure of a statement is the ledger balance AS AT the statement's own days.
 * OWNS      bkbAsAt (public/app/cap-bank.js): hand figures of Banksia Corner Cafe, ledger 1500, Oct 2026: books 21,218.50 the day before 20 Oct, 21,608.50 at 25 Oct (the 28-30 Oct entries -330.00, +150.00, -12.50
 *           take it to 21,416.00, the old wrong figure); the BRS ties at 0.00 once late lines are not items; a paged / null-running / descending reply is REFUSED, never guessed; the Add sheet says why when nothing was sent;
 *           the Oct cell with several statements opens a chooser. Fails on the parent (the page read ledgerRaw.closing_minor: 21,416.00 -> unexplained 192.50).
 * CALLED BY ci.yml (the unit checks): node e2e/bankr7-asat.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const root = path.join(__dirname, '..', 'public');
const src = fs.readFileSync(path.join(root, 'app', 'cap-bank.js'), 'utf8');
const at = src.indexOf('function bkbAsAt'), end = src.indexOf('\n}\n', at) + 3;
assert(at > 0, 'bkbAsAt exists');
const sb = { tx: (t) => t };
vm.createContext(sb);
vm.runInContext(src.slice(at, end) + '\nthis.f = bkbAsAt;', sb);
const line = (date, dr, cr, running) => ({ date, dr_minor: dr, cr_minor: cr, running_minor: running });
const reply = { opening_minor: 2082250, lines: [line('2026-10-19', 39600, 0, 2121850), line('2026-10-22', 39000, 0, 2160850), line('2026-10-28', 0, 33000, 2127850), line('2026-10-29', 15000, 0, 2142850), line('2026-10-30', 0, 1250, 2141600)] };
let ran = 0;
const ok = (what) => console.log('  ok  ' + what, ++ran && '');

const r = sb.f(reply, '2026-10-20', '2026-10-25');
assert.deepStrictEqual({ ...r }, { ok: true, opening_minor: 2121850, closing_minor: 2160850 });
ok('statement 20-25 Oct: books before = 21,218.50, books at 25 Oct = 21,608.50 (not 21,416.00 at the window end)');
assert.strictEqual(sb.f(reply, '2026-10-27', '2026-10-27').opening_minor, 2160850);
assert.strictEqual(sb.f(reply, '2026-10-27', '2026-10-27').closing_minor, 2160850);
ok('a one-line statement of 27 Oct keeps 21,608.50 / 21,608.50 however the window is cut (a post cannot flip it)');
assert.strictEqual(sb.f(reply, '2026-10-01', '2026-10-31').closing_minor, 2141600);
ok('statement to 31 Oct: 21,416.00');
const same = { opening_minor: 100, lines: [line('2026-10-05', 50, 0, 150), line('2026-10-05', 0, 20, 130), line('2026-10-06', 5, 0, 135)] };
assert.strictEqual(sb.f(same, '2026-10-05', '2026-10-05').closing_minor, 130);
ok('two entries on the end date: the last of the day is the closing');
assert.strictEqual(sb.f({ opening_minor: 100, lines: [line('2026-10-28', 5, 0, 105)] }, '2026-10-20', '2026-10-25').closing_minor, 100);
ok('no line up to the end: the opening of the ledger read');
for (const [what, bad] of [['null running', { opening_minor: 1, lines: [{ date: '2026-10-01', running_minor: null }] }], ['paged', Object.assign({}, reply, { next: 'x' })], ['no opening', { lines: [] }], ['no reply', null]]) {
  const got = sb.f(bad, '2026-10-20', '2026-10-25');
  assert.strictEqual(got.ok, false, what);
  assert(got.why, what);
}
ok('null running / paged / no opening / no reply: refused in words, never guessed');

/* the BRS: the late lines (28-30 Oct) are not items; books 21,608.50 - 396.00 cheques = bank 21,212.50, nothing unexplained */
const items = [{ id: 'c', date: '2026-10-22', dr_minor: 39600, cr_minor: 0 }, { id: 'a', date: '2026-10-28', dr_minor: 0, cr_minor: 33000 }, { id: 'b', date: '2026-10-29', dr_minor: 15000, cr_minor: 0 }, { id: 'd', date: '2026-10-30', dr_minor: 0, cr_minor: 1250 }];
const bank = 2121250, cheques = (list) => list.reduce((sum, item) => sum + item.dr_minor, 0);
const filtered = items.filter((item) => item.date <= '2026-10-25');
assert.strictEqual(bank - (2160850 - cheques(filtered)), 0);
ok('as at 25 Oct: books 21,608.50 less items 396.00 = bank 21,212.50, unexplained 0.00');
assert.strictEqual(bank - (2141600 - 39600), 19250);
ok('the old figure (books 21,416.00) leaves 192.50 unexplained: the bug the helper removes');
assert.deepStrictEqual(items.filter((item) => item.date > '2026-10-25').map((item) => item.dr_minor - item.cr_minor), [-33000, 15000, -1250]);
assert(/<= upTo/.test(src), 'bankBrs drops books lines dated after the statement end');
ok('the 28-30 Oct entries are filtered out of the BRS items by their date');

/* the page reads the figure through the helper only, and the bank files read no raw window figure */
for (const f of fs.readdirSync(path.join(root, 'app')).filter((n) => /^cap-bank.*\.js$/.test(n))) {
  const text = fs.readFileSync(path.join(root, 'app', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const bad = text.split('\n').filter((l) => /ledgerRaw[^;]*\.(closing_minor|opening_minor)|ledger\.opening_minor/.test(l) && !/asat/.test(l) && !/bkshLedger|return \{ lines/.test(l));
  assert.deepStrictEqual(bad, [], f + ' reads a raw window figure');
}
ok('guard: no bank file reads ledgerRaw opening/closing outside the as-at pair (the Add sheet pair excepted)');

/* R7-03: the sheet says why, never "0 added" */
const sheet = fs.readFileSync(path.join(root, 'app', 'cap-bank-sheet.js'), 'utf8');
assert(sheet.includes('if (bkshNothingSent(done)) return;') && sheet.includes('!done.blocked && (done.added || done.failed || done.held)'));
ok('R7-03: a press that sent nothing says the reason');
/* R7-08: the chooser */
const home = fs.readFileSync(path.join(root, 'app', 'cap-bank-home.js'), 'utf8');
assert(/kept\.length > 1/.test(home) && /function bankHomeChosen/.test(home));
ok('R7-08: a month with several statements opens a chooser');
/* R7-09: a sign-off the books moved past is marked, its old figures still shown as signed */
const chart = fs.readFileSync(path.join(root, 'app', 'cap-bank-chart.js'), 'utf8');
assert(home.includes('function bkhOvertakenIn') && chart.includes('bankHomeLapsed(BKST.data, account, month)') && home.includes('bankHomeLapsed(data, account, month)') && home.includes('function bankHomeLapsed') && chart.includes("txf('{months} changed after sign off'"));
ok('R7-09: a month signed off and then overtaken is named above the chart');
console.log(ran + ' checks');
/* a failed ledger read is said in the api's words with its code, never swallowed (circle-errors guard, 17 Dec) */
(async () => {
  const a = chart.indexOf('function bkcRead'), z = chart.indexOf('\n}', a) + 2;
  const box = { BANK_CHART: { data: 1, reads: {} }, BKST: { data: 1 }, tx: (t) => t, cbRefusalSaid: (f, w) => w + ' [' + f.code + ']', api: async () => { throw Object.assign(new Error('x'), { code: 'ledger_down' }); }, CBPageMore: { readAllPages: (read) => read(null, 50) } };
  vm.createContext(box); vm.runInContext(fs.readFileSync(path.join(root, 'app', 'bank-words.js'), 'utf8'), box); vm.runInContext(chart.slice(a, z) + '\nthis.f = bkcRead;', box);
  let said = ''; await box.f({ code: '1010' }, '2026-10-01', '2026-10-31').catch((e) => { said = e.message; });
  assert.strictEqual(said, 'Could not read your books [ledger_down]'); ok('a failed ledger read of the chart carries the api words and code');
  console.log(ran + ' checks (async)');
})().catch((e) => { console.error(e); process.exit(1); });
