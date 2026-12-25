'use strict';
// @type: unit
/**
 * bank-suspense.test.cjs - FW6-09 (walk 23 Dec 2026): a line parked in Suspense is shown ONE way everywhere, the sign-off refusal is painted, a park is never an answer.
 *
 * OWNS      the proof that (1) the count and the total are of what is LEFT on the open items, summed (never the api's credit-minus-debit net: one in 330.00 and one out 330.00 is 660.00 parked, not 0),
 *           (2) a parked line is asked BEFORE Sign off in the card's one order and never offered Sign off, (3) a refused sign-off (BANK_SIGNOFF_SUSPENSE) leaves an alert with the register code in the
 *           page's slot, on whatever tab the press was made, (4) a learned rule whose answer is a contra into Suspense is a park rule and is refused, a real contra is not, (5) the bank chart stands its figures upright.
 * HAND FIGURES  a 110.00 park (money out, Nov) and a 330.00 park (money in, Oct); a cleared park of 50.00 is not counted. Open total = 110.00 + 330.00 = 440.00 = 44,000 minor units.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-suspense.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), fs = require('fs'), assert = require('assert');
const app = (file) => path.join(__dirname, '..', 'public', 'app', file);
global.CBMoney = require(path.join(__dirname, '..', 'public', 'engine', 'money.js'));
global.window = { addEventListener() {} };
global.location = { hash: '#bank' };
const S = require(app('bank-suspense.js')), N = require(app('bank-hub-next.js')), W = require(app('bank-signoff-why.js'));
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

const reply = { currency: 'AUD', parked: [
  { entry_no: 'MJ/1', date: '2026-10-03', side: 'cr', amount_minor: 33000, open_minor: 33000, state: 'open', days_open: 81, line: 'bank:aa-1' },
  { entry_no: 'MJ/2', date: '2026-11-19', side: 'dr', amount_minor: 11000, open_minor: 11000, state: 'open', days_open: 34, line: 'bank:aa-2' },
  { entry_no: 'MJ/3', date: '2026-09-01', side: 'dr', amount_minor: 5000, open_minor: 0, state: 'cleared', days_open: 0, line: 'bank:aa-3' }
] };
const shaped = S.bsuShape(reply);
assert.deepStrictEqual([shaped.count, shaped.total_minor, shaped.oldest, shaped.mixed], [2, 44000, '2026-10-03', true]);
ok('the count and total are over the OPEN items summed (440.00), a cleared one is out, in and out do not cancel');
/* 25 Dec: a parked line prints the note written on it, never the bank reference the server carries in `line` (bank:<file>-<n>) */
{
  Object.assign(global, { bkstE: String, tx: (text) => text, txf: (text) => text, shopDay: String, bkstMonth: String, bkMoney: String });
  const row = S.bsuRowHtml({ entry_no: 'MJ/1', date: '2026-10-03', side: 'dr', amount_minor: 100, open_minor: 100, days_open: 1, line: 'bank:aa-1', narration: 'Bank statement 3 Oct 2026: UNKNOWN PAYMENT' }, 'AUD');
  assert.ok(row.includes('UNKNOWN PAYMENT') && !row.includes('bank:aa-1'), row);
  assert.ok(S.bsuRowHtml({ entry_no: 'MJ/9', date: '2026-10-03', side: 'dr', days_open: 1, line: 'bank:aa-9' }, 'AUD').includes('MJ/9'), 'no note: the entry number');
  for (const name of ['bkstE', 'tx', 'txf', 'shopDay', 'bkstMonth', 'bkMoney']) delete global[name];
}

const rows = [{ month: '2026-11', state: 'open', lapsed: false }];
const next = (parked) => N.bhnNext({ rows, files: 1, toAnswer: 0, parked, mayAdd: true, monthName: String });
assert.strictEqual(next(1).tab, 'suspense');
assert.strictEqual(next(1).words, '1 line is parked: say what it is');
assert.strictEqual(next(2).words, '2 lines are parked: say what they are');
assert.strictEqual(next(0).words, 'Sign off 2026-11');
ok('a parked line is asked before Sign off; with none parked the sign-off is offered as before');

let painted = null;
global.document = { getElementById: (id) => (id === 'bks_out' ? { set innerHTML(html) { painted = html; } } : null) };
global.esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
global.tx = (text) => text;
global.bsuStale = () => {};
W.bswFailed('1100', '2026-11-30', { code: 'OTHER', message: 'x' });
assert.strictEqual(painted, null, 'another refusal is left to the press itself');
W.bswFailed('1100', '2026-11-30', { code: 'BANK_SIGNOFF_SUSPENSE', message: '1 line is parked in Suspense for this month (A$110.00, oldest 2026-11-19), so it cannot be signed off.' });
assert.ok(/role="alert"/.test(painted) && /data-cb-error-code="BANK_SIGNOFF_SUSPENSE"/.test(painted) && /A\$110\.00, oldest 2026-11-19/.test(painted) && /bsuOpen\(\)/.test(painted), painted);
assert.ok(/parked in Suspense/.test(W.bswWhy('1100', '2026-11')));
ok('a refused sign-off paints an alert with the register code and the api words, and a way to the list');

const park = { id: 'out:brightgrid', event: { type: 'contra', from: 'bank', to: '2900' } };
assert.strictEqual(S.bsuParkRule(park, ['2900']), true);
assert.strictEqual(S.bsuParkRule({ event: { type: 'contra', from: 'bank', to: 'suspense' } }, []), true);
assert.strictEqual(S.bsuParkRule({ event: { type: 'contra', from: 'bank', to: '1200' } }, ['2900']), false);
assert.strictEqual(S.bsuParkRule({ event: { type: 'expense', class: 'power' } }, ['2900']), false);
ok('a rule that is a park (contra into the suspense code or role) is refused; a real contra or an expense is kept');

const src = (file) => fs.readFileSync(app(file), 'utf8');
assert.ok(/bsuParkRule\(one, \(BANK_PAGE/.test(src('cap-bank.js')) && /const bkbRules = /.test(src('cap-bank.js')), 'the park guard sits in the ONE read of the rules');
assert.ok(!/valueLabels: 'ends'/.test(src('cap-bank-chart.js')));
assert.ok(/bsuStripHtml/.test(src('cap-bank-statements.js')) && /bsuStripHtml/.test(src('bank-hub-tabs.js')) && /bsuCount\(account\)/.test(src('bank-hub-card.js')), 'strip and card read the one helper');
assert.ok(/\.bht-tab\.on\{background:/.test(src('bank-hub.css')));
assert.ok(src('cap-bank-store.js').trimEnd().split('\n').length <= 500 && src('bank-preview-ui-asks.js').trimEnd().split('\n').length <= 500, 'file limits');
ok('wiring: park guard on the one rules read, strip and card on one helper, chart upright, open tab filled, file limits kept');
console.log(ran + ' checks passed');
