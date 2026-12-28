/* bank-flow-done.test.cjs - "done" on the Bank list only when nothing at all waits: no line open, no month with a warning, the bank's balance known and the difference, once read, nil.
 * Seen 28 Dec 2026: "done" beside "Bank says -" and above "1 signed month no longer agrees: sign it again".
 * The real public/app/bank-flow.js runs with plain stand-ins for the page around it.
 * CARD  16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: logic
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

const read = (name) => fs.readFileSync(path.join(__dirname, '../public/app', name), 'utf8').replace(/\r\n/g, '\n');
const account = { code: '1500', account_id: 'a1', name: 'Business bank' };
const other = { code: '1510', account_id: 'b2', name: 'Savings' };

/** a page with one account (or two): `warn` the months signed that no longer agree, `bank` its closing balance (null = the statement carries none) */
function page(options) {
  const set = Object.assign({ warn: [], bank: 100000, open: 0, unread: '', accounts: [account] }, options);
  const cells = {}, cell = (testid) => (cells[testid] = cells[testid] || { textContent: '', innerHTML: '' });
  const box = {
    console, tx: (words) => words, txf: (words, with_) => words.replace(/\{(\w+)\}/g, (_, key) => with_[key]), txn: (one, many, count) => (count === 1 ? one : many).replace('{count}', count),
    bkstE: String, bkMoney: (minor) => 'M' + minor, bkstAccountName: (one) => one.name, bkhMonthLong: String, bkDate: String,
    bkhNotAsked: () => false, bkhNewestSignOff: () => null, bkhCellOf: () => null, bkhFileSigned: () => false,
    bankHomeLapsed: (data, one, month) => one.account_id === 'a1' && set.warn.includes(month),
    bhcServerOpen: (data, one) => ({ open: one.account_id === 'a1' ? set.open : 0, unknown: false }),
    bkcToAnswer: () => 0, bkcSigned: () => true,
    BANK_HOME: { said: set.unread, blind: false },
    document: { querySelector: (selector) => cell(selector.replace(/^\[data-testid="|"\]$/g, '')) }
  };
  box.window = box;
  vm.createContext(box);
  vm.runInContext(read('bank-flow.js'), box, { filename: 'bank-flow.js' });
  box.bflEnds = (data, one) => (set.bank === null ? {} : { '2026-11': { minor: set.bank, day: '2026-11-30', currency: 'AUD' } });
  const data = { accounts: set.accounts, months: ['2026-10', '2026-11'], currency: 'AUD', unexplained: null, files: set.accounts.map((one) => ({ account_id: one.account_id, period_from: '2026-11-01', period_to: '2026-11-30' })) };
  /** the last cell of the account's row: as first painted, then as settled by the difference once the books are read */
  const todo = (apart) => {
    const slot = cell('bank-flow-todo-a1');
    slot.innerHTML = box.bflTodoCell(data, account);
    if (apart !== undefined) box.bflSayToLook(data, account, apart);
    return slot.innerHTML;
  };
  return { box, data, todo, cell };
}
const done = /done/;

test('a month that no longer agrees says "sign again" and goes to that month, never "done"', () => {
  const { todo } = page({ warn: ['2026-10'] });
  for (const html of [todo(), todo(0)]) {
    assert.doesNotMatch(html, done);
    assert.match(html, /data-month="2026-10"[^>]*>sign again</);
  }
});

test('a statement with no closing balance is not "done"', () => {
  const html = page({ bank: null }).todo();
  assert.doesNotMatch(html, done);
  assert.match(html, /not known/);
});

test('"done" only once the books are read and the difference is nil', () => {
  const { todo } = page({});
  assert.doesNotMatch(todo(), done);
  assert.match(todo(0), done);
  assert.match(todo(500), /look at the difference/);
  assert.doesNotMatch(todo(null), done);
});

test('sign-offs that could not be read are never taken for no warning', () => {
  assert.doesNotMatch(page({ unread: 'Could not read the sign-offs' }).todo(0), done);
});

test('the total row does not say "0 to answer" beside an account that still waits, and that account comes first', () => {
  const { box, data } = page({ warn: ['2026-10'], accounts: [other, account] });
  assert.strictEqual(box.bflLeftWords(data), '1 account to look at');
  assert.strictEqual(box.bflInOrder(data)[0].account_id, 'a1');
});

test('two differences that cancel do not make the total say "agrees"', async () => {
  const { box, data, cell } = page({ accounts: [account, other] });
  box.bflReadAll = async () => [{ bank: { minor: 100, currency: 'AUD' }, books: { minor: 50, currency: 'AUD' } }, { bank: { minor: 100, currency: 'AUD' }, books: { minor: 150, currency: 'AUD' } }];
  box.bflFill(data);
  await new Promise((settled) => setTimeout(settled, 5));
  assert.strictEqual(cell('bank-flow-total-diff').textContent, 'look at the difference');
});

test('books that cannot be compared are said in words, never as a nil amount unexplained', () => {
  const file = read('cap-bank-home.js'), at = file.indexOf('\nfunction bkhStatusSentence(');
  const sentence = new Function('txf', 'tx', 'bkMoney', 'CBBankTbLine', file.slice(at, file.indexOf('\n}\n', at) + 3) + '\nreturn bkhStatusSentence;')(
    (words, with_) => words.replace('{a}', with_.a), (words) => words, (minor) => 'M' + minor, { notComparableWords: () => 'cannot be compared', laterWords: () => 'later' });
  assert.strictEqual(sentence({ status: 'not_comparable', why: null, apart_minor: 0 }), 'cannot be compared');
  assert.strictEqual(sentence({ status: 'not_reconciled', why: 'unexplained', apart_minor: 35432 }), 'M35432 unexplained');
});
