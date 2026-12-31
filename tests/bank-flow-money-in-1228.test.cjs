'use strict';
// @type: unit
/**
 * bank-flow-money-in-1228.test.cjs - several ticked money-in lines take one account, one entry per line; money an open invoice or a card settlement explains stays out (28 Dec 2026).
 * OWNS      (1) what stands apart and why; (2) the common pick is laid on each of the other lines, never on a line that stands apart; (3) hand figures: 110.00, 220.00, 330.00 with 10% GST = income 600.00, GST 60.00.
 * CALLED BY node tests/bank-flow-money-in-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert');
globalThis.window = { addEventListener() {} };
globalThis.tx = (text) => text;
globalThis.txn = (one, many, count) => String(count === 1 ? one : many).replace('{count}', count);
globalThis.bkstE = (text) => String(text);
const file = path.join(__dirname, '..', 'public', 'app', 'bank-flow-pick.js');
vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file });
const get = (name) => vm.runInThisContext(name);

const item = (key, minor, narration, more) => Object.assign({ key, line: { date: '2027-01-05', narration, debit_minor: 0, credit_minor: minor } }, more);
globalThis.bkbOpenItems = () => [{ side: 'customer', party: 'p1', open_minor: 55000 }, { side: 'supplier', party: 'p2', open_minor: 11000 }];
globalThis.BANK_PAGE = { rail: { books: { parties: [{ id: 'p1', name: 'Harbour Cafe' }, { id: 'p2', name: 'Grain Supply' }] } } };
const apart = get('bflInApart');
assert.strictEqual(apart(item('a', 11000, 'DEPOSIT ONE')), '', 'a supplier owed the same figure does not hold money in');
assert.strictEqual(apart(item('b', 55000, 'DEPOSIT TWO')), 'invoice', 'the figure of an open invoice');
assert.strictEqual(apart(item('c', 999, 'PAYMENT HARBOUR 12')), 'invoice', 'the name of a customer who owes');
assert.strictEqual(apart(item('d', 999, 'X', { open_bills: [{ ref: 'i' }] })), 'invoice');
assert.strictEqual(apart(item('e', 999, 'EFTPOS', { what: { kind: 'card_settlement' } })), 'card');
assert.strictEqual(apart(item('f', 999, 'X', { near: [{ entry_no: 'R1' }] })), 'books', 'an entry of the same amount is in the bank ledger already: a receipt for an invoice marked paid');
assert.strictEqual(apart({ line:{ debit_minor: 55000, credit_minor: 0, narration: 'HARBOUR' } }), '', 'money out is not asked');
console.log('ok  money in that stands apart, and why');

const rows = [['a', 11000], ['b', 22000], ['c', 33000], ['d', 55000]].map(([key, minor]) => {
  const one = item(key, minor, 'DEPOSIT ' + key);
  return { item: one, ready: false, apart: apart(one) };
});
assert.deepStrictEqual(rows.map((row) => row.apart), ['', '', '', 'invoice']);
assert.deepStrictEqual(rows.map((row) => !!get('bflTakesPick')(row)), [true, true, true, false]);
assert.ok(get('bflApartHtml')(rows).includes('1 line fits an open invoice: answer it on its own'));

const laid = [];
globalThis.bulkSheet = () => ({ ctl: { resolveMany: (keys, given) => laid.push([keys, given]) } });
globalThis.bankStmtPaint = () => {};
globalThis.bankHubNow = () => ({ month: '2027-01' });
globalThis.bflViewRows = () => rows;
globalThis.bulkChart = () => ({ expense: [], taxKinds: [] });
globalThis.bgbUsualKind = () => '';
rows.forEach((row) => (get('BFL_PICK').on[row.item.key] = true));
get('bflCommonIn')('account', 'other_income');
assert.strictEqual(laid.length, 0, 'nothing until the tax kind is said');
get('bflCommonIn')('tax_kind', 'taxable');
assert.deepStrictEqual(laid, [[['a', 'b', 'c'], { account: 'other_income', tax_kind: 'taxable' }]]);
console.log('ok  one account on each of the three, not on the one an invoice explains');

/* the engine composes each line's own entry from that answer: GST 10.00, 20.00, 30.00, so income 600.00 and GST 60.00 */
const sandbox = { console };
sandbox.window = sandbox;
vm.createContext(sandbox);
/* the engines in the order the page loads them */
for (const name of ['money.js', 'locale.js', 'tax.js', 'chart.js', 'accounts-packs.js', 'posting-voucher.js', 'posting-bad-debt.js', 'posting-rcm-base.js', 'posting-depreciation.js', 'posting.js', 'bank-entry.js', 'bank-recon-match.js', 'bank-recon.js'])vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'engine', name), 'utf8'), sandbox, { filename: name });
const Entry = sandbox.CBBankEntry;
const pack = sandbox.CBRegulation.resolve({ country: 'AU' });
const income = Entry.whatIsThis({ pack }).items.filter((one) => one.id === 'other_income')[0].accounts[0];
const kind = Entry.taxKinds(pack, '2027-01-05').filter((one) => one.rate > 0)[0].id;
const made = [11000, 22000, 33000].map((minor, at) => Entry.resolve(item('k' + at, minor, 'DEPOSIT ' + at).line, { account: income.role || income.code, tax_kind: kind }, { country: 'AU', currency: 'AUD' }));
const gst = made.map((one) => one.tax.tax_minor);
assert.deepStrictEqual(gst, [1000, 2000, 3000]);
const total = gst.reduce((sum, minor) => sum + minor, 0);
assert.strictEqual(66000 - total, 60000);
assert.strictEqual(total, 6000);
console.log('ok  by hand: income 600.00, GST 60.00');
