'use strict';
// @type: unit
/**
 * bank-group-board.test.cjs - the group board: the review line says each set (count, ledger, total, tax), Personal is offered only to a shop known to take drawings, the odd ones answer as drawings and teach nothing, and the wiring uses the one runner and the one post.
 *
 * OWNS      the proof of public/app/bank-group-board.js: the review line for the 63-line case, bgbPersonalOk (sole trader and partnership yes; company, unknown, empty no), bgbOddAnswer (drawings kind; another account needs both boxes; later answers nothing), and the wiring pins below.
 * HAND FIGURES  63 lines: 60 to Motor vehicle expenses A$3,190.00 incl GST A$290.00, 3 to Owner drawings A$222.00 no tax claimed. 59 lines + 1 left for later reads "1 line left for later".
 * CALLED BY ci.yml (the unit checks): node e2e/bank-group-board.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), fs = require('fs'), assert = require('assert');
const app = (file) => path.join(__dirname, '..', 'public', 'app', file);
const fill = (text, params) => String(text).replace(/\{(\w+)\}/g, (all, name) => (params && params[name] != null ? params[name] : all));
global.tx = (text) => text;
global.txf = (text, params) => fill(text, params);
global.txn = (one, many, count, params) => fill(count === 1 ? one : many, Object.assign({ count }, params));
global.bkMoney = (minor) => 'A$' + (minor / 100).toLocaleString('en-US', { minimumFractionDigits: 2 });
global.bkCur = () => 'AUD';
global.bkDate = (day) => String(day);
const B = require(app('bank-group-board.js'));
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

assert.strictEqual(B.bgbReviewWords([{ where: 'Motor vehicle expenses', figures: { count: 60, total: 319000, tax: 29000 }, noTax: false }, { where: 'Owner drawings', figures: { count: 3, total: 22200, tax: 0 }, noTax: true }]), '60 to Motor vehicle expenses, A$3,190.00, tax A$290.00; 3 to Owner drawings, A$222.00, no tax claimed');
assert.strictEqual(B.bgbReviewWords([{ where: 'Motor vehicle expenses', figures: { count: 59, total: 100000, tax: 9090 }, noTax: false }, { later: true, figures: { count: 1, total: 500, tax: 0 } }]), '59 to Motor vehicle expenses, A$1,000.00, tax A$90.90; 1 line left for later');
ok('the review line says each set with its count, ledger, total and tax (the 63-line case)');

assert.strictEqual(B.bgbPersonalOk(true), true);
[false, null, undefined, 'sole_trader'].forEach((takes) => assert.strictEqual(B.bgbPersonalOk(takes), false, String(takes)));
ok('Personal is offered only when the books say takes_drawings is true; a company (false), unset (null) and anything else never');

Object.assign(B.GROUP_BOARD, { move: 'personal', account: '', kind: '' });
assert.strictEqual(B.bgbOddAnswer(), null, 'unknown entity basis: Personal answers nothing');
B.GROUP_BOARD.takes = true;
assert.deepStrictEqual(B.bgbOddAnswer(), { kind: 'drawings', account: 'drawings' });
B.GROUP_BOARD.move = 'account';
assert.strictEqual(B.bgbOddAnswer(), null, 'another account needs both boxes');
Object.assign(B.GROUP_BOARD, { account: 'motor', kind: 'taxable' });
assert.deepStrictEqual(B.bgbOddAnswer(), { account: 'motor', tax_kind: 'taxable' });
B.GROUP_BOARD.move = 'later';
assert.strictEqual(B.bgbOddAnswer(), null);
ok('the odd set answers drawings, or the one account, or nothing (later)');

const K = require(app('bank-keys.js')), key = (name, extra) => Object.assign({ key: name, target: { tagName: 'DIV' } }, extra);
assert.strictEqual(K.bkyActionOf(key('Escape'), true), 'close');
assert.strictEqual(K.bkyActionOf(key('a'), true), 'accept');
assert.strictEqual(K.bkyActionOf(key('P'), true), 'personal');
assert.strictEqual(K.bkyActionOf(key('a'), false), '', 'nothing without an open group');
assert.strictEqual(K.bkyActionOf(key('a', { target: { tagName: 'INPUT' } }), true), '', 'never inside a box');
assert.strictEqual(K.bkyActionOf(key('a', { target: { tagName: 'SELECT' } }), true), '');
assert.strictEqual(K.bkyActionOf(key('a', { ctrlKey: true }), true), '', 'Ctrl+A is select all');
assert.strictEqual(K.bkyActionOf(key('a', { repeat: true }), true), '', 'a held key does nothing');
ok('keys: Esc, A and P act on an open group only, never in a box, with a modifier or held down');
const src = (file) => fs.readFileSync(app(file), 'utf8');
assert.ok(/controller\.forget\(/.test(src('bank-group-board.js')) && /forget: function/.test(src('bank-preview.js')), 'the moved lines teach no rule');
assert.ok(/confirmAsk\(tx\('Add these lines\?'\), '<p data-testid="bank-group-confirm">' \+ bgbEsc\(review\.words\)/.test(src('bank-group-board.js')), 'the review line is the confirm body');
assert.ok(/await bulkRun\(keys\)/.test(src('bank-group-board.js')) && !/postReady|api\('booksEntry|bkshPostLine/.test(src('bank-group-board.js')), 'one runner, no second post path');
assert.ok(src('bank-group-board.js').indexOf('resolveMany(oddKeys') > 0 && src('bank-group-board.js').indexOf('resolveMany(oddKeys') < src('bank-group-board.js').indexOf('resolveMany(restKeys'), 'the odd set is answered first');
assert.ok(/bgbBoardHtml\(now\)/.test(src('bank-guess-tabs.js')), 'the board is on the Needs you tab');
assert.ok(/bgbAccept\(bgbOpenKey\(\)\)/.test(src('bank-keys.js')) && !/bkshPostLine|bulkRun|resolveMany/.test(src('bank-keys.js')), 'a key presses Accept, never posts');
ok('wiring: forget, confirm body, one runner, odd set first, the board on Needs you');
/* ONE board on TWO tabs: the Guessed tab calls the same bgbBoardHtml with its likely lines; the pick set, review line and post are the board's own */
const tabs = src('bank-guess-tabs.js'), board = src('bank-group-board.js');
assert.strictEqual((tabs.match(/bgbBoardHtml\(/g) || []).length, 2, 'the board is called from exactly two places: Needs you and Guessed');
assert.ok(/bgbBoardHtml\(\[\]\.concat\(\.\.\.groups\.likely\.map\(\(one\) => one\.items\)\), 'guessed'\)/.test(tabs), 'the Guessed tab hands in its likely lines');
assert.strictEqual((board.match(/function bgbBoardHtml/g) || []).length, 1, 'one board function, not a copy for the other tab');
assert.ok(/GROUP_BOARD\.tab === 'guessed' \? GROUP_BOARD\.guessedKeys/.test(board) && /GROUP_BOARD\.tab !== shown\) Object\.assign\(GROUP_BOARD, \{ tab: shown, open: ''/.test(board), 'a group of the other tab is closed when the tab changes; accept reads the lines of the tab it is on');
ok('the one board is mounted on both tabs (Needs you and Guessed), with one function, one pick set and one post');
assert.strictEqual(B.bgbNoPersonalWords(null), 'Tell us your business type to move lines to Personal (Country setup).');
assert.strictEqual(B.bgbNoPersonalWords(false), "A company can't take drawings: ask the client.");
ok('Personal not offered says why: no business type set names the way out, a company says ask the client');
console.log(ran + ' checks passed');

/* "What was it?" starts from the group's OWN guess and never from the group before (bank fees had shown Motor vehicle after CAR WASH, walk of 24 Dec) */
{
  const lines = (words, ledger, kind) => [1, 2].map((at) => ({ key: words + at, state: 'open', event: { class: ledger, tax_kind: kind }, line: { date: '2026-11-0' + at, narration: words, debit_minor: 1500 } }));
  const items = lines('CAR WASH BAY', 'motor', 'taxable').concat(lines('BANK FEE', 'bank_charges', 'none'), lines('MIXED PAYEE', '', ''));
  Object.assign(global, require(app('bank-groups.js')), {
    bgpGroup: require(app('bank-groups.js')).bgpGroup, BGP_VIEWS: ['payee'], bulkEligible: () => true, bulkNeedItems: () => items, bkshGuessItem: (key) => ({ item: items.filter((one) => one.key === key)[0] }), bankStmtPaint: () => {},
    bulkChart: () => ({ expense: [{ role: 'motor', name: 'Motor' }, { role: 'bank_charges', name: 'Bank charges' }], taxKinds: [{ id: 'taxable', name: 'Taxable' }, { id: 'none', name: 'No tax' }] }), CBMoney: require(path.join(__dirname, '..', 'public', 'engine', 'money.js'))
  });
  const open = (words) => { Object.assign(B.GROUP_BOARD, { open: '', tab: 'needs', view: 'payee' }); B.bgbToggle(require(app('bank-groups.js')).bgpWordsOf({ line: { narration: words } })); return B.GROUP_BOARD.account + '/' + B.GROUP_BOARD.kind; };
  assert.strictEqual(open('CAR WASH BAY'), 'motor/taxable');
  assert.strictEqual(open('BANK FEE'), 'bank_charges/none', 'the group\'s own guess, not the one before');
  assert.strictEqual(open('MIXED PAYEE'), '/', 'no guess: nothing is carried over');
  Object.assign(global, { BANK_PAGE: { acct: 'a', file: { hash: '1' } }, left: {}, bulkLeft: () => global.left, bulkForgetLeft: () => { global.left = {}; }, BGP_VIEW_WORDS: require(app('bank-groups.js')).BGP_VIEW_WORDS, bkstE: (text) => text, api: async () => ({}) });
  B.bgbBoardHtml(items, 'needs'); open('CAR WASH BAY'); global.left = { 'BANK FEE1': 'why' };
  assert.ok(/1 line: why/.test(B.bgbBoardHtml(items, 'needs')) && B.GROUP_BOARD.account === 'motor');
  global.BANK_PAGE = { acct: 'a', file: { hash: '2' } };
  assert.ok(!/1 line: why/.test(B.bgbBoardHtml(items, 'needs')) && !B.GROUP_BOARD.open && !B.GROUP_BOARD.account);
  ok('another statement: no open group, no carried answer, no old reasons');
  ok('the answer starts from the group\'s own guess and is never carried from the group before');
}
