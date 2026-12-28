/* bank-flow-done.test.cjs - "done" on the Bank list only when nothing at all waits: no line open, no month with a warning, nothing parked in Suspense, the bank's balance known and the difference, once read, nil.
 * Seen 28 Dec 2026: "done" beside "Bank says -" and above "1 signed month no longer agrees: sign it again"; and "done" right after A$10.00 was parked.
 * The real public/app/bank-flow.js runs with plain stand-ins for the page around it.
 * CARD  16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: logic
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

const read = (name) => fs.readFileSync(path.join(__dirname, '../public/app', name), 'utf8').replace(/\r\n/g, '\n');
const account = { code: '1500', account_id: 'a1', name: 'Business bank' };
const other = { code: '1510', account_id: 'b2', name: 'Savings' };

/** a page with one account (or two): `warn` the months signed that no longer agree, `bank` its closing balance (null = the statement carries none), `parked` the lines in Suspense (null = not known) */
function page(options) {
  const set = Object.assign({ warn: [], bank: 100000, open: 0, unread: '', parked: 0, accounts: [account] }, options);
  const cells = {}, cell = (testid) => (cells[testid] = cells[testid] || { textContent: '', innerHTML: '' });
  const box = {
    console, tx: (words) => words, txf: (words, with_) => words.replace(/\{(\w+)\}/g, (_, key) => with_[key]), txn: (one, many, count) => (count === 1 ? one : many).replace('{count}', count),
    bkstE: String, bkMoney: (minor) => 'M' + minor, bkstAccountName: (one) => one.name, bkhMonthLong: String, bkDate: String,
    bkhNotAsked: () => false, bkhNewestSignOff: () => null, bkhCellOf: () => null, bkhFileSigned: () => false,
    bankHomeLapsed: (data, one, month) => one.account_id === 'a1' && set.warn.includes(month),
    bhcServerOpen: (data, one) => ({ open: one.account_id === 'a1' ? set.open : 0, unknown: false }),
    bkcToAnswer: () => 0, bkcSigned: () => true,
    bsuKnown: (one) => (set.parked === null ? null : one.account_id === 'a1' ? set.parked : 0),
    BANK_HOME: { said: set.unread, blind: false }, bankHomeSaid: () => set.unread,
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
  return { box, data, todo, cell, set };
}
const done = /done/;

/** the real public/app/bank-suspense.js with a books that holds `held` parked lines */
function suspense() {
  const books = { held: [] };
  const box = {
    console, tx: (words) => words, location: { hash: '#bank' }, addEventListener: () => {}, bankStmtPaint: () => {},
    CBMoney: require('../public/engine/money.js'),
    CBPageMore: { readAllByPage: async () => ({ currency: 'AUD', parked: books.held.slice() }) }
  };
  box.window = box;
  vm.createContext(box);
  vm.runInContext(read('bank-suspense.js'), box, { filename: 'bank-suspense.js' });
  return { books, run: (code) => vm.runInContext(code, box) };
}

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

test('a parked line says "1 parked" with the press to the parked list, never "done", and the total agrees with the row', () => {
  const { box, data, todo } = page({ parked: 1, accounts: [other, account] });
  for (const html of [todo(), todo(0)]) {
    assert.doesNotMatch(html, done);
    assert.match(html, /onclick="bsuOpen\(\)">1 parked</);
  }
  assert.strictEqual(box.bflLeftWords(data), '1 account to look at');
  assert.strictEqual(box.bflInOrder(data)[0].account_id, 'a1');
});

test('parked lines not read, or their read failed: "not known", never "done"', () => {
  const html = page({ parked: null }).todo(0);
  assert.doesNotMatch(html, done);
  assert.match(html, /not known/);
});

test('after the park is undone the row says "done" again', () => {
  const { todo, set } = page({ parked: 1 });
  assert.doesNotMatch(todo(0), done);
  set.parked = 0;
  assert.match(todo(0), done);
});

test('a save makes the parked picture old: not known until it is read again, then what the books hold', async () => {
  const { books, run } = suspense();
  const account_ = "{ account_id: 'a1' }";
  assert.strictEqual(run('bsuKnown(' + account_ + ')'), null);
  await run('bsuRead()');
  assert.strictEqual(run('bsuKnown(' + account_ + ')'), 0);
  books.held = [{ open_minor: 1000, date: '2026-11-05', side: 'dr', accounts: ['a1'] }];
  run('bsuStale()');
  assert.strictEqual(run('bsuKnown(' + account_ + ')'), null);
  await run('bsuRead()');
  assert.strictEqual(run('bsuKnown(' + account_ + ')'), 1);
});

test('the total row does not say "0 to answer" under a row that says "not known"', () => {
  for (const options of [{ bank: null }, { unread: 'Could not read the sign-offs' }]) {
    const { box, data } = page(options);
    assert.doesNotMatch(box.bflLeftWords(data), /to answer/);
  }
});

test('the kept count is never nil while a line is neither in the books nor before them', () => {
  const file = read('cap-bank-sheet.js');
  const piece = (name) => { const at = file.indexOf('\nfunction ' + name + '('); return file.slice(at, file.indexOf('\n}\n', at) + 3); };
  const kept = (rows, count) => {
    const posted = [];
    new Function('BANK_PAGE', 'bkbLineRow', 'BKSH', 'bankLineCounts', 'bkstKeepCount', 'bkshStatementAccount', 'bkshBook', 'bankStoreSignedNow', piece('bkshAllAnswered') + piece('bkshTodo') + '\nbkshTodo();')(
      { rows }, (row) => row, { ctl: {} }, () => count, (code, to, open) => posted.push(open), () => ({ code: '1500' }), () => ({ to: '2026-12-31' }), () => false);
    return posted;
  };
  assert.deepStrictEqual(kept([{ status: '' }, { status: '' }], { toAdd: 0, inBooks: 0, opening: 0 }), []);
  assert.deepStrictEqual(kept([], { toAdd: 0, inBooks: 0, opening: 0 }), []);
  assert.deepStrictEqual(kept([{ status: 'waiting' }], { toAdd: 0, inBooks: 0, opening: 0 }), []);
  assert.deepStrictEqual(kept([{ status: 'in' }, { status: 'opening' }], { toAdd: 0, inBooks: 1, opening: 1 }), [0]);
  assert.deepStrictEqual(kept([{ status: 'need' }], { toAdd: 5, inBooks: 0, opening: 0 }), [5]);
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
