'use strict';
// @type: unit
/**
 * bank-suspense.test.cjs - FW6-09 (walk 23 Dec 2026): a line parked in Suspense is shown one way, the sign-off refusal is painted, a park is never an answer.
 * Decided 28 Dec 2026: parked lines left the Bank page; the Suspense ledger answers them. The list is books-suspense-list.js, and its total is the server's.
 *
 * OWNS      the proof that (1) a parked row prints the note written on it, never the bank reference, (2) a parked line no longer holds Sign off back, (3) a refused sign-off (BANK_SIGNOFF_SUSPENSE) leaves an
 *           alert with the register code in the page's slot, on whatever tab the press was made, (4) a learned rule whose answer is a contra into Suspense is a park rule and is refused, a real contra is not,
 *           (5) the Bank shows no parked strip or count, the park guard sits in the one read of the rules, the chart stands its figures upright.
 * Gone by decision (28 Dec 2026): the count and total worked out on the page (bsuShape), the "1 line is parked" step before Sign off, the parked strip and the count on the account card.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-suspense.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), fs = require('fs'), assert = require('assert');
const app = (file) => path.join(__dirname, '..', 'public', 'app', file);
global.CBMoney = require(path.join(__dirname, '..', 'public', 'engine', 'money.js'));
global.window = { addEventListener() {} };
global.location = { hash: '#bank' };
require(app('books-suspense-list.js'));
global.CBBankWords = require(app('bank-words.js'));
const N = require(app('bank-hub-next.js')), W = require(app('bank-signoff-why.js'));
const { CBSuspenseList, bsuParkRule } = global.window;
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

/* 25 Dec: a parked line prints the note written on it, never the bank reference the server carries in `line` (bank:<file>-<n>) */
{
  const options = { tx: (text) => text, money: String, day: String };
  const row = CBSuspenseList.rowsHtml([{ entry_no: 'MJ/1', date: '2026-10-03', side: 'dr', amount_minor: 100, open_minor: 100, days_open: 1, line: 'bank:aa-1', narration: 'Bank statement 3 Oct 2026: UNKNOWN PAYMENT' }], 'AUD', options);
  assert.ok(row.includes('UNKNOWN PAYMENT') && !row.includes('bank:aa-1'), row);
  assert.ok(CBSuspenseList.rowsHtml([{ entry_no: 'MJ/9', date: '2026-10-03', side: 'dr', days_open: 1, line: 'bank:aa-9' }], 'AUD', options).includes('MJ/9'), 'no note: the entry number');
  ok('a parked row prints its note, else the entry number, never the bank reference');
}

const rows = [{ month: '2026-11', state: 'open', lapsed: false }];
const next = (parked) => N.bhnNext({ rows, files: 1, toAnswer: 0, parked, mayAdd: true, monthName: String });
for (const parked of [0, 1, 2]) assert.strictEqual(next(parked).words, 'Sign off 2026-11', parked + ' parked');
ok('a parked line does not hold Sign off back (28 Dec 2026)');

let painted = null;
global.document = { getElementById: (id) => (id === 'bks_out' ? { set innerHTML(html) { painted = html; } } : null) };
global.esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
global.tx = (text) => text;
W.bswFailed('1100', '2026-11-30', { code: 'OTHER', message: 'x' });
assert.strictEqual(painted, null, 'another refusal is left to the press itself');
W.bswFailed('1100', '2026-11-30', { code: 'BANK_SIGNOFF_SUSPENSE', message: '1 line is parked in Suspense for this month (A$110.00, oldest 2026-11-19), so it cannot be signed off.' });
assert.ok(/role="alert"/.test(painted) && /data-cb-error-code="BANK_SIGNOFF_SUSPENSE"/.test(painted) && /A\$110\.00, oldest 2026-11-19/.test(painted), painted);
assert.ok(/parked in Suspense/.test(W.bswWhy('1100', '2026-11')));
ok('a refused sign-off paints an alert with the register code and the api words');

const park = { id: 'out:brightgrid', event: { type: 'contra', from: 'bank', to: '2900' } };
assert.strictEqual(bsuParkRule(park, ['2900']), true);
assert.strictEqual(bsuParkRule({ event: { type: 'contra', from: 'bank', to: 'suspense' } }, []), true);
assert.strictEqual(bsuParkRule({ event: { type: 'contra', from: 'bank', to: '1200' } }, ['2900']), false);
assert.strictEqual(bsuParkRule({ event: { type: 'expense', class: 'power' } }, ['2900']), false);
ok('a rule that is a park (contra into the suspense code or role) is refused; a real contra or an expense is kept');

const src = (file) => fs.readFileSync(app(file), 'utf8');
assert.ok(/bsuParkRule\(one, \(BANK_PAGE/.test(src('cap-bank.js')) && /const bkbRules = /.test(src('cap-bank.js')), 'the park guard sits in the ONE read of the rules');
assert.ok(!/valueLabels: 'ends'/.test(src('cap-bank-chart.js')));
assert.ok(!['cap-bank-statements.js', 'bank-hub-tabs.js', 'bank-hub-card.js'].some((file) => /bsuStripHtml|bsuCount|booksSuspenseItems/.test(src(file))), 'the Bank reads no parked line');
assert.ok(/\.bht-tab\.on\{background:/.test(src('bank-hub.css')));
assert.ok(src('cap-bank-store.js').trimEnd().split('\n').length <= 500 && src('bank-preview-ui-asks.js').trimEnd().split('\n').length <= 500, 'file limits');
ok('wiring: park guard on the one rules read, no parked line on the Bank, chart upright, open tab filled, file limits kept');
console.log(ran + ' checks passed');
