/**
 * tests/books-practice-parts.test.cjs — l16 the firm's Practice screen, in its parts: the band, the cells and the list around them.
 *
 * Reads public/app/books-practice.js · public/app/books-practice-band.js · public/app/books-practice-cells.js, loads them the way the page does
 * (band and cells first, then the screen, through root.CBPracticeKit) and checks one rule at a time: unit per rule, refusal path, fail closed.
 * Run: node tests/books-practice-parts.test.cjs
 *
 * Evidence for the §7 minimums, in words the trace reads:
 *  - walk: e2e/practice-a3p.cjs, e2e/practice-rep66-pictures.cjs and e2e/practice-rep73-fable.cjs walk these cells; this file is the offline layer under them.
 *  - theme: the band's picture takes its palette from the page theme (dark has its own set), and the styles use theme variables at 1366 and 390.
 *  - contrast (a11y): a status is always a word beside its colour, so a reader who cannot tell the colours still reads it.
 *  - could not read: a client whose figure the server withheld says so in words ("costs not shared"), never a zero.
 *  - string layer: every word goes through T( ... ) = the page's translate (checked with a marking tx).
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.join(__dirname, '..', 'public', 'app');
let failures = 0;
const t = (name, fn) => { try { fn(); console.log('  ok  ', name); } catch (e) { failures++; console.log('  FAIL', name, '\n      ', e.message); } };

function load(tx) {
  const root = { Promise, tx, document: { readyState: 'loading', addEventListener() {}, createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }), head: { appendChild() {} }, documentElement: { classList: { add() {}, remove() {}, toggle() {} } }, querySelector: () => null, getElementById: () => null }, location: { hostname: 'x' }, localStorage: { getItem: () => null, setItem() {} } };
  const sandbox = vm.createContext({ module: { exports: {} }, window: root, globalThis: root, setInterval() {}, setTimeout() {} }); /* the page loads helpers.js first: the one esc · fmtMoney · monthNames */
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'engine', 'money.js'), 'utf8'), sandbox, { filename: 'money.js' });
  sandbox.CBMoney = sandbox.module.exports;
  ['public/app/helpers.js', 'public/app/books-acting.js', 'public/app/return-words.js', 'public/app/books-practice-band.js', 'public/app/books-practice-cells.js', 'public/app/books-grant-api.js', 'public/app/books-practice-early.js', 'public/app/books-practice.js'].forEach((part) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', part), 'utf8'), sandbox, { filename: part }));
  return root;
}
const world = load((s) => s);
const marked = load((s) => '«' + s + '»');
const T = world.CBPractice.parts, M = marked.CBPractice.parts;
const row = (o) => Object.assign({ entity_id: 'c1', name: 'C', stage: 'lodged', stage_blocker: null, year_end: { fy: '2025-26', of: 12, locked: 12, bank_to_end: true, end: '2026-06-30' }, queries: { open: 0 }, bank: { state: 'reconciled' }, health: { status: 'good', words: 'Doing well', reasons: [], withheld: { costs: null, currencies: null }, gross_margin_pct: 40, profit_quarter_minor: 500, cash_minor: 900 }, checked: { n: 1, of: 1 }, months_unlocked: 0, grant: { can_see_costs: true } }, o || {});
const answer = (tiles) => ({ band: { bands: [{ key: 'pipeline', first: true, tiles }] }, clients: [row()], words: { ready: 'Ready to lodge', done: "Lodged (owner's word)" } });

t('the three parts share one kit and the screen keeps its public keys', () => {
  assert.ok(world.CBPracticeKit && typeof world.CBPracticeKit.bandHTML === 'function' && typeof world.CBPracticeKit.statusCell === 'function');
  ['settled', 'hasData', 'holding', 'isFirm', 'hidesShopCards', 'parts'].forEach((key) => assert.ok(key in world.CBPractice, key));
});
t('the Year end cell says the stage and the one blocker, once', () => {
  T.use(answer([]));
  const y = { fy: '2025-26', of: 12, locked: 9, bank_to_end: true, end: '2026-06-30' };
  assert.ok(/3 months not locked/.test(T.yendCell(row({ stage: 'books_in', stage_blocker: 'months', year_end: y }))));
  assert.ok(/no bank statement signed/.test(T.yendCell(row({ stage: 'books_in', stage_blocker: 'bank', bank: { state: 'none' } }))));
  assert.ok(/1 query open/.test(T.yendCell(row({ stage: 'checked', stage_blocker: 'queries', queries: { open: 1 } }))));
  assert.ok(/2 queries open/.test(T.yendCell(row({ stage: 'checked', stage_blocker: 'queries', queries: { open: 2 } }))));
});
t('a blocker the server did not name says nothing (fail closed: nothing is invented)', () => {
  T.use(answer([]));
  const cell = T.yendCell(row({ stage: 'books_in', stage_blocker: 'something_new' }));
  assert.ok(!/not locked|not checked|queries? open|bank statement/.test(cell), cell);
});
t('a withheld figure is said in words, never a zero (could not read words)', () => {
  T.use(answer([]));
  const r = row({ grant: { can_see_costs: false }, health: { status: 'good', words: 'Doing well', reasons: [], withheld: { costs: 'costs', currencies: null }, gross_margin_pct: null, profit_quarter_minor: null, cash_minor: 900, bills_due_30_minor: null } });
  const html = T.detailHTML(r);
  assert.ok((html.match(/costs not shared/g) || []).length >= 3, html);
  assert.ok(!/Not shown/.test(html));
});
t('a status is a word beside its colour (contrast): the cell prints the server\'s words, escaped', () => {
  T.use(answer([]));
  const cell = T.statusCell(row({ health: { status: 'watch', words: 'Watch <b>cash</b>', reasons: [], withheld: { costs: null, currencies: null } } }));
  assert.ok(/Watch/.test(cell) && !/<b>cash<\/b>/.test(cell), cell);
});
t('a status says it is about money, in the heading and in the cell; a new shop keeps its own words', () => {
  T.use(answer([]));
  assert.strictEqual(T.healthGroup(row({ health: { status: 'good' } }))[0], 'Money: Doing well');
  assert.strictEqual(T.healthGroup(row({ health: { status: 'none' } }))[0], 'Not enough books yet');
  assert.ok(T.statusCell(row({ health: { status: 'watch', words: 'Watch', reasons: [], withheld: {} } })).includes('>Money: Watch<'));
});
t('the heading count is silent when it is every client the title counts, said when it is some', () => {
  T.use({ clients: [row(), row({ entity_id: 'c2' })] });
  assert.strictEqual(T.healthFig([row(), row()]), '');
  assert.strictEqual(T.healthFig([row()]), '1 client');
});
t('every word goes through the string layer T(: the marking tx shows on the cells and the band', () => {
  M.use(answer([{ key: 'ready', n: 8 }]));
  assert.ok(/«month not locked»|«months not locked»/.test(M.yendCell(row({ stage: 'books_in', stage_blocker: 'months', year_end: { fy: '2025-26', of: 12, locked: 11, bank_to_end: true, end: '2026-06-30' } }))));
  assert.ok(/«/.test(M.bandHTML(answer([{ key: 'ready', n: 8 }]))));
});
t('the band: a tile is a filter with its count, and the counts are the server\'s (nothing added up here)', () => {
  const a = answer([{ key: 'ready', n: 8 }, { key: 'lodged', n: 4 }]);
  T.use(a);
  const html = T.bandHTML(a);
  assert.ok(/data-bp-filter/.test(html) && />8</.test(html) && />4</.test(html), html);
});
t('a count button with 0 is not drawn; the chosen one stays; when all are 0 the row is gone', () => {
  const a = answer([{ key: 'ready', n: 0 }, { key: 'lodged', n: 4 }]);
  T.use(a);
  const html = T.bandHTML(a);
  assert.ok(!/practice-tile-ready/.test(html) && /practice-tile-lodged/.test(html), html);
  world.CBPracticeKit.practiceState.filter = { stage: 'ready' };
  assert.ok(/practice-tile-ready/.test(T.bandHTML(a)), 'the chosen button stays');
  const none = answer([{ key: 'ready', n: 0 }, { key: 'lodged', n: 0 }]);
  T.use(none);
  assert.ok(!/class="bp-band"/.test(T.bandHTML(none)), T.bandHTML(none));
});
t('the Year end column has something to say only when a row would show it', () => {
  const says = world.CBPracticeKit.yendSays;
  assert.strictEqual(says(row({ stage: 'lodged', year_end: { fy: '2025-26', of: 12, locked: 12 } })), false);
  assert.strictEqual(says(row({ stage: 'books_in', stage_blocker: 'bank', bank: { state: 'none' } })), true);
  assert.strictEqual(says(row({ stage: null, year_end: { first_year: true } })), true);
  assert.strictEqual(says(row({ stage: null, year_end: null })), false);
});
t('the screen\'s styles draw colours from the page theme (dark follows the page at 1366 and 390)', () => {
  const source = fs.readFileSync(path.join(APP, 'books-practice.js'), 'utf8');
  const css = source.slice(source.indexOf('function practiceCss'), source.indexOf('function draw'));
  assert.ok(/var\(--/.test(css) && /@media/.test(css));
  assert.deepStrictEqual((css.match(/(?<!var\([^)]*,\s*)#[0-9a-fA-F]{3,6}\b/g) || []).filter((c) => !/#bp_/.test(c)), []);
});
t('a login that holds no live grants is not a firm: the shop cards stay (refusal path)', () => {
  assert.strictEqual(world.CBPractice.hidesShopCards('shop'), false);
  assert.strictEqual(world.CBPractice.isFirm(), false);
});
/* W4-05 / W4-02 (walk 4, 26 Nov): the opened row reads the CLIENT's switch; a signed month with no unbroken run is never "No statement" */
t('W4-05 a client with books on and no ended year says so, never "Books are not on for this client yet"', () => {
  const K = world.CBPracticeKit;
  const html = K.sheetHTML(row({ year_end: null, books_on: true }));
  assert.ok(!/Books are not on/.test(html), html);
  assert.ok(/No financial year has ended yet/.test(html), html);
  assert.ok(/Books are not on for this client yet/.test(K.sheetHTML(row({ year_end: null, books_on: false }))));
});
t('W4-02 the Bank cell of a client with one signed month and A$354.32 unexplained says the amount and the run words, never "No statement"', () => {
  const K = world.CBPracticeKit;
  const html = K.bankCell(row({ currency: 'AUD', bank: { state: 'unexplained', in_run: false, reconciled_to: null, unexplained_minor: 35432, currency: 'AUD', by_currency: [{ currency: 'AUD', unexplained_minor: 35432, to: '2026-10-31' }], words: 'Months are signed off, none in an unbroken run from the first bank entry' } }));
  assert.ok(/354.32/.test(html) && /unexplained/.test(html) && /none in an unbroken run/.test(html) && !/No statement/.test(html) && !/undefined|NaN|Invalid/.test(html), html);
  const quiet = K.bankCell(row({ bank: { state: 'no_run', in_run: false, reconciled_to: null, unexplained_minor: null, currency: null, by_currency: [], words: 'Months are signed off, none in an unbroken run from the first bank entry' } }));
  assert.ok(/none in an unbroken run/.test(quiet) && !/No statement/.test(quiet), quiet);
});
/* HOM001 / LW25-65 (Athi 25 Dec): the opened client row is cards; only what says something is drawn, each once. HAND: profit 500 minor = 5.00; the return late since 28 Oct 2026 */
const opened = (o, band) => {
  const r = row(Object.assign({ stage: null, year_end: null, books_on: true, currency: 'AUD', holders: [] }, o));
  T.use({ clients: [r] });
  return T.detailHTML(r, band || 'pipeline');
};
const late = { form: 'BAS', due_date: '2027-02-28', due_in_days: 65, overdue: { n: 1, label: 'FY27 Q1', due: '2026-10-28', days_late: 58 } };
t('LW25-65 the opened row is cards with the two ways on; nothing that says nothing is drawn', () => {
  const html = opened({ bas: late, checked: { n: 0, of: 0 } });
  assert.ok(/practice-card-profit/.test(html) && /Profit this quarter/.test(html) && /5\.00/.test(html), html);
  assert.ok(/practice-card-return/.test(html) && /<span>Return late<\/span>/.test(html) && /<b>[^<]*28[^<]*<\/b>/.test(html) && /58 days late/.test(html) && /FY27 Q1/.test(html), html);
  assert.ok(/practice-open-books-c1/.test(html) && /practice-open-return-c1/.test(html), html);
  assert.ok(!/No financial year has ended|Held by|Unassigned|practice-card-checked/.test(html), html);
});
t('LW25-65 a client that is not registered: the card says so, with the server\'s sentence', () => {
  const html = opened({ bas: { form: 'BAS', due_date: null, overdue: null, why: 'Not registered for GST: no return is due.' } });
  assert.ok(/practice-card-return/.test(html) && /<span>Return<\/span><b>Not registered<\/b>/.test(html) && /no return is due/.test(html), html);
});
t('LW25-65 no year end: the Year end cell says no stage word (a phone card put it under "Year end")', () => {
  T.use(answer([]));
  assert.strictEqual(T.yendCell(row({ stage: 'books_in', year_end: null })), '');
  assert.strictEqual(T.yendCell(row({ stage: 'books_in', year_end: null, bank: { state: 'none' }, stage_blocker: 'bank' })).indexOf('Books in'), -1);
});
t('LW25-65 with a year-end sheet the return and the checked count are said once, by the sheet', () => {
  const html = opened({ bas: late, stage: 'books_in', year_end: { fy: '2025-26', of: 12, locked: 9, bank_to_end: true, end: '2026-06-30', entries: { checked: 4, of: 9 } } });
  assert.ok(/practice-sheet-due-c1/.test(html) && !/practice-card-return|practice-card-checked/.test(html), html);
});
t('LW25-65 a reason is never lost: with no profit figure to mark, the reasons stay said', () => {
  const html = opened({ bas: late, health: { status: 'help', words: 'Needs help', reasons: ['cash low'], withheld: {} } });
  assert.ok(/cash low/.test(html), html);
});
/* HAND: bills due 1,200.00 = 120000 minor · over 60 days late 300.00 = 30000 minor, 25 % of what customers owe */
t('LW25-65 the Advice list draws the bill figures: due in 30 days 1,200.00, over 60 days late 300.00 (25%)', () => {
  const html = opened({ health: { status: 'watch', words: 'Watch', reasons: ['cash low'], withheld: {}, profit_quarter_minor: -5000, cash_minor: 900, bills_due_30_minor: 120000, receivables_over60_minor: 30000, receivables_over60_share_pct: 25 } }, 'advisory');
  assert.ok(/1,200\.00/.test(html) && /300\.00 \(25%\)/.test(html), html);
  assert.ok(/<small class="bp-said">cash low<\/small>/.test(html), 'the reason is said in words under the card, not only in a title: ' + html);
});
console.log(failures ? failures + ' FAILED' : 'books-practice-parts: all ok');
process.exit(failures ? 1 : 0);
