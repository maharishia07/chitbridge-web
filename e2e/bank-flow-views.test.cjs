/* bank-flow-views.test.cjs - the choice above step 2: Answered draws the booked lines, the counts tie with the statement, a reader sees no Undo.
 * HAND  a December statement of six lines: two to answer, one put off, two in the books, one from before the books (2 + 1 + 2 + 1 = 6).
 * CARD  16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: logic
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

const item = (at, debit_minor) => ({ key: 'k' + at, ref: 'r' + at, line: { date: '2026-12-0' + at, narration: 'PAYEE ' + at, debit_minor, credit_minor: 0 } });
const open = [item(1, 6000), item(2, 8000), item(3, 9000)], done = [item(4, 1000), item(5, 2000)];

function page(readOnly, signed) {
  const box = {
    bkcSigned: () => signed === true, bflPress: (step, account, month, words, testid) => '<button data-testid="' + testid + '">' + words + '</button>',
    console, bankRowNow: () => ({ key: '' }), bghGroups: () => ({ sure: [], likely: [], needs: [{ items: open }], done: [{ items: done }] }),
    bulkSheet: () => ({ ctl: {} }), bulkWillPost: () => true, bulkCurrency: () => 'AUD', bkMoney: (minor) => (minor / 100).toFixed(2), bkDate: (day) => day, bkstE: (value) => String(value),
    tx: (words) => words, txf: (words, with_) => words.replace(/\{(\w+)\}/g, (_, key) => with_[key]), txn: (one, many, count, with_) => (count === 1 ? one : many).replace('{count}', count).replace('{date}', with_.date),
    bhtAccount: () => ({ code: '1500' }), bghLater: () => new Set(['r3']), bflRuleParts: () => ({ said: '', button: '' }), bankFigures: () => null,
    /* the statement: the three open, the two booked and one from before the books' first day */
    bankPageNow: () => ({ rows: [1, 2, 3, 4, 5, 6].map((at) => ({ date: '2026-12-0' + at, status: 'x' })) }), bkbLineRow: (row) => row,
    bankLineCounts: () => ({ opening: 1, waiting: 0, inBooks: 2 }), booksStartOf: () => '2026-12-01',
    bghPageRows: () => new Map(done.map((one) => [one, { status: 'accepted', books: [] }])), bankMayUndo: () => true, bkbReadOnly: () => readOnly,
    bankLineEntries: () => [], bankEntryMadeHere: () => null, bankLedgerRowOf: () => null
  };
  box.window = box;
  vm.createContext(box);
  for (const file of ['bank-flow-pick.js', 'bank-flow-views.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/app', file), 'utf8'), box, { filename: file });
  return (show) => vm.runInContext("Object.assign(BFL_PICK, { key: '1500|2026-12', show: '" + show + "' }); bflPickHtml({ code: '1500' }, '2026-12')", box);
}
const count = (html, testid) => (html.match(new RegExp('data-testid="' + testid + '"', 'g')) || []).length;

test('Answered with two booked lines draws the two, each with Undo, and no tick list', () => {
  const html = page(false)('answered');
  assert.strictEqual(count(html, 'bank-flow-done'), 2);
  assert.strictEqual(count(html, 'bank-line-undo'), 2);
  assert.strictEqual(count(html, 'bank-flow-line'), 0);
});

test('the three counts and the named line add up to the statement: 2 + 1 + 2 + 1 = 6', () => {
  const html = page(false)('answered');
  assert.match(html, /To answer \(2\)/);
  assert.match(html, /For later \(1\)/);
  assert.match(html, /Answered \(2\)/);
  assert.match(html, /1 line is from before your books start \(2026-12-01\)\./);
  assert.doesNotMatch(html, /includes the lines put off/);
});

test('a signed month has no Undo, the words, and the way to step 4', () => {
  const html = page(false, true)('answered');
  assert.strictEqual(count(html, 'bank-line-undo'), 0);
  assert.match(html, /Re-open the sign-off first, then undo a line\./);
  assert.strictEqual(count(html, 'bank-flow-go-signoff'), 1);
});

test('a person who only reads sees the booked lines and no Undo', () => {
  const html = page(true)('answered');
  assert.strictEqual(count(html, 'bank-flow-done'), 2);
  assert.strictEqual(count(html, 'bank-line-undo'), 0);
});
