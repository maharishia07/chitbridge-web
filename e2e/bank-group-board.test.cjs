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
/* the order shown and the At least / Under limits (25 Dec). HAND FIGURES: k1 3 Jul 500.00 · k2 1 Jul 1,200.00 · k3 2 Jul 500.00 · k4 4 Jul 80.00 · k5 5 Jul 2,000.00 */
global.CBMoney = require(path.join(__dirname, '..', 'public', 'engine', 'money.js'));
global.bulkAmountIn = require(app('bank-bulk.js')).bulkAmountIn;
/* the boxes and words over the list are bank-bulk-filters.js (the page loads it; drawn here as nothing) */
Object.assign(global, { bulkAmountBoxHtml: () => '', bulkAmountWords: () => [], bulkLimitMinor: require(app('bank-bulk.js')).bulkLimitMinor });
const four = [['k1', '03', 50000], ['k2', '01', 120000], ['k3', '02', 50000], ['k4', '04', 8000]].map(([key, day, minor]) => ({ key, line: { date: '2026-07-' + day, debit_minor: minor } }));
const five = four.concat({ key: 'k5', line: { date: '2026-07-05', debit_minor: 200000 } });
const keys = (items) => items.map((item) => item.key).join();
let calendar = false;
Object.assign(global, { bkshGuessItem: (key) => ({ item: four.find((item) => item.key === key) || null }), bankStmtPaint: () => {}, bgcPicking: () => calendar });
assert.strictEqual(keys(B.bgbOrdered(five)), 'k2,k3,k1,k4,k5');
B.bgbSortBy('amount');
assert.strictEqual(keys(B.bgbOrdered(five)), 'k5,k2,k3,k1,k4');
assert.strictEqual(keys(five), 'k1,k2,k3,k4,k5', 'the group itself is never reordered');
assert.strictEqual(keys(B.bgbSets({ items: four }).rest), 'k1,k2,k3,k4', 'the order shown is not what is posted');
ok('sort: by date, or by amount largest first with equal amounts in date order; the posted set is unchanged');

/* calendar view: all four picked, then At least 500.00 hides 80.00 */
calendar = true;
Object.assign(B.GROUP_BOARD, { sel: { k1: true, k2: true, k3: true, k4: true }, over: '', limit: '' });
B.bgbLimit('over', '500.00');
assert.strictEqual(Object.keys(B.GROUP_BOARD.sel).join(), 'k1,k2,k3', '500.00 is at least 500.00; 80.00 is unpicked');
assert.strictEqual(B.GROUP_BOARD.dropped, 1);
B.GROUP_BOARD.sel.k4 = true;
assert.strictEqual(keys(B.bgbSets({ items: four }).rest), 'k1,k2,k3', 'a hidden line is never posted, picked or not');
delete B.GROUP_BOARD.sel.k4;
B.bgbLimit('over', '');
assert.strictEqual(keys(B.bgbSets({ items: four }).rest), 'k1,k2,k3', 'the limit cleared: the line it unpicked stays unpicked');
/* the other direction: Under 500.00 keeps 80.00 only */
B.bgbLimit('limit', '500');
assert.strictEqual(Object.keys(B.GROUP_BOARD.sel).join() + '|' + B.GROUP_BOARD.dropped, '|3');
/* Lines view: every shown line is in the answer; a hidden one is in neither set, unticked or not */
calendar = false;
Object.assign(B.GROUP_BOARD, { odd: { k2: true }, over: '', limit: '500' });
assert.strictEqual(keys(B.bgbSets({ items: four }).rest) + '|' + keys(B.bgbSets({ items: four }).odd), 'k4|');
B.bgbLimit('limit', '');
assert.strictEqual(keys(B.bgbSets({ items: four }).rest) + '|' + keys(B.bgbSets({ items: four }).odd), 'k1,k3,k4|k2');
B.bgbLimit('over', '1,000');
assert.strictEqual(keys(B.bgbSets({ items: four }).rest), 'k1,k3,k4', 'a box that is not a plain amount hides nothing');
Object.assign(B.GROUP_BOARD, { odd: {}, over: '', limit: '', sel: {}, sort: 'date', dropped: 0 });
ok('limits: a hidden line is never posted and is unpicked; cleared, everything is shown again');
/* while a run adds lines, a limit changes nothing (those lines keep their picks, nothing says they were unpicked); a later pick clears the sentence */
global.BKSH = { posting: true };
global.bulkSheet = () => global.BKSH; /* bank-bulk.js's reader of the sheet (the page loads it) */
B.GROUP_BOARD.sel = { k1: true, k4: true };
B.bgbLimit('over', '500.00');
assert.strictEqual([Object.keys(B.GROUP_BOARD.sel).join(), B.GROUP_BOARD.over, B.GROUP_BOARD.dropped].join('|'), 'k1,k4||0');
global.BKSH = { posting: false };
B.bgbLimit('over', '500.00');
assert.strictEqual(B.GROUP_BOARD.dropped, 1);
B.bgbPick('k1', false);
assert.strictEqual(B.GROUP_BOARD.dropped, 0);
delete global.BKSH;
delete global.bulkSheet;
Object.assign(B.GROUP_BOARD, { over: '', limit: '', sel: {} });
ok('limits during a run are ignored; a pick clears the unpicked sentence');
assert.ok(/controller\.forget\(/.test(src('bank-group-board.js')) && /forget: function/.test(src('bank-preview.js')), 'the moved lines teach no rule');
assert.ok(/confirmAsk\(own\.title, '<p data-testid="bank-group-confirm">' \+ bgbEsc\(ask\.review\)/.test(src('bank-group-board.js')) && /bgbAsk\(key, \{[^}]*review: review\.words/.test(src('bank-group-board.js')), 'the review line is the confirm body');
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
/* the drawn button of the window says HOW MANY lines it adds (25 Dec: it once read "Accept [object Object]" with every test green). HAND FIGURE: three unticked-free lines */
B.GROUP_BOARD.win = 'k';
Object.assign(global, { bgwAcceptWords: (count) => 'Accept ' + count, bkstE: String, bulkSheet: () => ({ posting: false }) });
assert.ok(B.bgbAcceptButton({ key: 'k' }, { odd: [], rest: [1, 2, 3] }, true).indexOf('>Accept 3</button>') > 0);
B.GROUP_BOARD.win = '';
ok('the window button reads Accept 3 for three lines');
/* input credit not known: the sheet's own sentence stands beside Accept and in the question; claimed, or a shop that said it is not registered: nothing */
global.bkshCreditWords = () => 'WHY WHOLE';
global.bulkSheet = () => ({ posting: false, taxRegistered: true });
assert.ok(B.bgbCreditHtml('bank-group-credit').indexOf('data-testid="bank-group-credit">WHY WHOLE</p>') > 0);
global.bulkSheet = () => ({ posting: false, taxRegistered: false });
assert.strictEqual(B.bgbCreditHtml('bank-group-credit'), '');
ok('input credit not known is said on the group, as on the line');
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

/* Accept with lines the engine holds for a tax invoice (calshow-1224, found on a box: 18 of 72 fuel lines over A$82.50 were counted in the confirm, then left without a word):
 * HAND FIGURES  3 lines 15.00 + 15.00 + 99.00; the 99.00 line waits for a tax invoice. The confirm says 2 to Motor, A$30.00, tax A$2.72 (1.36 a line), and that 1 line stays. All three waiting: nothing is asked. */
{
  const mk = (name, minor) => ({ key: name, state: 'open', ready: false, blockers: ['no_entry'], event: { class: 'motor', tax_kind: 'taxable' }, tax: { tax_minor: 0 }, line: { date: '2026-11-03', narration: 'FUEL STOP', debit_minor: minor } });
  let items = [mk('f1', 1500), mk('f2', 1500), mk('f3', 9900)], asked = null; const said = [];
  const lay = (keys) => keys.forEach((one) => { const item = items.filter((each) => each.key === one)[0], waits = item.line.debit_minor > 8250; Object.assign(item, { ready: !waits, needs: waits ? 'tax_invoice' : null, blockers: waits ? ['tax_invoice'] : [], tax: { tax_minor: Math.round(item.line.debit_minor / 11) } }); });
  Object.assign(global, { bulkWillPost: require(app('bank-bulk.js')).bulkWillPost, bulkNeedItems: () => items, bkshGuessItem: (one) => ({ item: items.filter((each) => each.key === one)[0] }), bulkSheet: () => ({ posting: false, ctl: { checkpoint: () => () => {}, resolveMany: lay, forget: () => {} } }), confirmAsk: (title, body, yes, run) => { asked = { body, run }; }, bkshSay: (words) => said.push(words), BULK: {} });
  const groupKey = require(app('bank-groups.js')).bgpWordsOf({ line: { narration: 'FUEL STOP' } });
  Object.assign(B.GROUP_BOARD, { open: '', tab: 'needs', view: 'payee' }); B.bgbToggle(groupKey); Object.assign(B.GROUP_BOARD, { account: 'motor', kind: 'taxable', odd: {}, move: 'none' });
  B.bgbAccept(groupKey);
  assert.ok(asked && /2 to Motor, A\$30\.00, tax A\$2\.72\./.test(asked.body), 'the confirm counts and totals only the lines that are added: ' + (asked && asked.body));
  assert.ok(/data-testid="bank-group-confirm-waits">1 line needs a tax invoice and stays here\./.test(asked.body), 'the line that waits is said');
  assert.ok(!/Answer many lines at once/.test(asked.body), 'one line stays: the bar is not drawn for one line, so it is not pointed at: ' + asked.body);
  ok('Accept: a line held for a tax invoice is not in the confirm\'s count, total or tax, and is said to stay');
  items = [mk('g1', 9900), mk('g2', 12100)]; asked = null;
  Object.assign(B.GROUP_BOARD, { open: '', tab: 'needs', view: 'payee' }); B.bgbToggle(groupKey); Object.assign(B.GROUP_BOARD, { account: 'motor', kind: 'taxable', odd: {}, move: 'none' });
  B.bgbAccept(groupKey);
  assert.strictEqual(asked, null, 'nothing to add: nothing is asked');
  assert.ok(/^2 lines need a tax invoice and stay here\./.test(said[said.length - 1]), 'the owner is told why: ' + said[said.length - 1]);
  assert.ok(/Say you hold them under "Answer many lines at once"\.$/.test(said[said.length - 1]), 'two lines stay on Needs you: the bar is there and is pointed at');
  B.GROUP_BOARD.tab = 'guessed'; B.GROUP_BOARD.guessedKeys = ['g1', 'g2']; B.bgbAccept(groupKey);
  assert.strictEqual(said[said.length - 1], '2 lines need a tax invoice and stay here.', 'the Guessed tab has no such bar: no pointer (calshow2-1224): ' + said[said.length - 1]);
  Object.assign(B.GROUP_BOARD, { tab: 'needs', guessedKeys: [] });
  assert.strictEqual(B.bgbGuessWords({ items: [], guess: '6080' }, { expense: [{ role: 'motor', code: '6080', name: 'Motor vehicle expenses' }], taxKinds: [] }), 'Motor vehicle expenses', 'a guess given as an account code is said by the account\'s name, never "guess 6080"');
  ok('Accept: every picked line waits for a tax invoice: no confirm, the reason is said; the bar is named only where it is drawn; a code guess is said by name');
  /* a line the engine holds for ANOTHER reason (the runner's own test, bulkWillPost, leaves it): not counted either, and the words do not call it a tax invoice (critic, 24 Dec) */
  items = [mk('h1', 1500), mk('h2', 1500), mk('h3', 2200)]; asked = null;
  const layOdd = (keys) => { lay(keys); Object.assign(items[2], { ready: true, needs: null, blockers: ['which_bill'] }); };
  global.bulkSheet = () => ({ posting: false, ctl: { checkpoint: () => () => {}, resolveMany: layOdd, forget: () => {} } });
  Object.assign(B.GROUP_BOARD, { open: '', tab: 'needs', view: 'payee' }); B.bgbToggle(groupKey); Object.assign(B.GROUP_BOARD, { account: 'motor', kind: 'taxable', odd: {}, move: 'none' });
  B.bgbAccept(groupKey);
  assert.ok(asked && /2 to Motor, A\$30\.00, tax A\$2\.72\./.test(asked.body) && /confirm-waits">1 line still has a question open and stays here\./.test(asked.body), 'a line with another blocker is not counted and is said to stay: ' + (asked && asked.body));
  assert.ok(/bgbStays[\s\S]{0,200}bulkWillPost/.test(fs.readFileSync(app('bank-group-board.js'), 'utf8')) && (fs.readFileSync(app('bank-bulk.js'), 'utf8').match(/bulkWillPost\(/g) || []).length >= 2, 'ONE will-post test: the confirm, the checked picture and the runner');
  ok('Accept: the confirm counts by the runner\'s own test; a line held for another question stays and is said');
  const kept = items;
  /* FIN-194: the confirm names the account the lines were COMPOSED with (what is posted), not the picker's word. HAND FIGURES: 2 lines of 15.00 composed to Repairs while the box says motor. */
  items = [mk('r1', 1500), mk('r2', 1500)]; asked = null;
  const layRepairs = (keys) => { lay(keys); items.forEach((item) => { item.event = { class: 'Repairs', tax_kind: 'taxable' }; }); };
  global.bulkSheet = () => ({ posting: false, ctl: { checkpoint: () => () => {}, resolveMany: layRepairs, forget: () => {} } });
  Object.assign(B.GROUP_BOARD, { open: '', tab: 'needs', view: 'payee' }); B.bgbToggle(groupKey); Object.assign(B.GROUP_BOARD, { account: 'motor', kind: 'taxable', odd: {}, move: 'none' });
  B.bgbAccept(groupKey);
  assert.ok(asked && /2 to Repairs, A\$30\.00/.test(asked.body), 'the confirm says where the composed entries go: ' + (asked && asked.body));
  ok('FIN-194: the confirm takes the account from the composed lines');
  items = kept;
  /* what a run left is DRAWN with its reasons (calshow2-1224): the board's own block, the same words counted once */
  global.bulkLeft = () => ({ h2: 'Needs a tax invoice: say you hold it, or answer this line on its own.', h3: 'The period is locked.' });
  const drawn = B.bgbBoardHtml(items, 'needs');
  assert.ok(/data-testid="bank-group-left"/.test(drawn) && /1 line: Needs a tax invoice: say you hold it, or answer this line on its own\./.test(drawn) && /1 line: The period is locked\./.test(drawn), 'the left lines are on the board with their reasons: ' + drawn.slice(0, 400));
  delete global.bulkLeft;
  ok('after a run the lines left are drawn on the board, each reason in words');
  /* picks made while a run adds lines are kept; the run's own lines are unpicked */
  (async () => {
    Object.assign(global, { bgcPicking: () => true, bulkRun: async () => { B.GROUP_BOARD.sel.later = true; } });
    B.GROUP_BOARD.sel = { g1: true, g2: true };
    await B.bgbRun(['g1', 'g2']);
    assert.deepStrictEqual(B.GROUP_BOARD.sel, { later: true });
    delete global.bgcPicking;
    ok('a pick made while a run was adding lines is kept; the lines of the run are unpicked');
  })().catch((failure) => { console.error(failure); process.exit(1); });
}
