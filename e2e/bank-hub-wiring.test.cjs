'use strict';
// @type: unit
/**
 * bank-hub-wiring.test.cjs - bank flow slice 1 (16 Dec 2026), items C, D and E: the hub card and the account tabs are drawn from the months the page already holds, and the three old files carry only their one-line calls.
 *
 * OWNS      the proof that (1) a card shows the account's name, the chart's OWN figure block (not a second balance), ONE next sentence with its button, and a strip chip for each month that has a state (4 months: 2 signed, 1 no statement, 1 kept = 4 chips),
 *           (2) the Statements tab lists the kept files newest first with Read and Download, and an amber row (with Add it) for the month with no statement, and an Undo on each file (slice 3), (3) the Months tab says what each month owes and opens the reader to sign off only where a statement is kept,
 *           (4) cap-bank-statements.js draws the cards and the page through the new files, the Add box is the new one, a 409 ALREADY_IN_BOX says "Already in your books", and accounts.html loads the four new files.
 * HAND FIGURES  made-up account Everyday (code 1100): months Jul and Aug signed, Sep no statement, Oct kept; two kept files (Jul to Aug, Oct).
 * CALLED BY ci.yml (the unit checks): node e2e/bank-hub-wiring.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { pageText } = require('./lib/page-text.cjs');
const app = (name) => path.join(__dirname, '..', 'public', 'app', name);
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const account = { account_id: 'a1', code: '1100', name: 'Everyday' };
const files = [
  { id: 'f-oct', account_id: 'a1', name: 'oct.csv', period_from: '2026-10-01', period_to: '2026-10-31', by_name: 'Anna', overlaps: false },
  { id: 'f-jul', account_id: 'a1', name: 'jul-aug.csv', period_from: '2026-07-01', period_to: '2026-08-31', by_name: 'Anna', overlaps: false }
];
const states = { '2026-07': 'signed', '2026-08': 'signed', '2026-09': 'missing', '2026-10': 'open' };
const data = { accounts: [account], files, months: Object.keys(states), older: 0 };
const painted = [];
const pushed = [];
const fyPicked = [], reads = [], replaced = [], shown = [];
const ctx = vm.createContext({
  console, String, Number, Object, Array, Math, RegExp, JSON,
  tx: (text) => text, txf: (text, bits) => text.replace(/\{(\w+)\}/g, (_, key) => bits[key]),
  bkhE: String, bkstE: String, bkDate: String, bkhStatementName: (from, to) => from + ' – ' + to, bkQuiet() {}, bkstFileBy: (file) => file.by_name,
  bkhMonthLong: (month) => 'Month ' + month, bkstMonth: (month) => month.slice(5), bkstAccountName: (one) => one.name,
  bankHomeStateOf: (d, one, month) => states[month], bankHomeLapsed: () => false, bkcToAnswer: () => 0, bankHomeMayAdd: () => true, bkhThisMonth: () => '', /* cap-bank-home.js; no month here counts as past */
  bkcHeroHtml: (d) => '<HERO ' + d.accounts[0].account_id + '>', bkhReopenHtml: () => '',
  bkhAccountByCode: (code) => (code === '1100' ? account : null), bkhCellOf: (one, month) => ({ missing: states[month] === 'missing' }),
  BKST: { data, open: false, fy: 2026, cur: 2026 }, bankHubQuiet: () => {}, BANK_HOME: { signed: { a1: [{ seq: 1, period_to: '2026-08-31' }] } }, bankHomePickFy: (fy) => fyPicked.push(fy), bankStmtPaint: () => painted.push(1), bankStmtReadFile: async (id) => reads.push(id), bankHomeShow: () => shown.push(1),
  setTimeout, history: { pushState: (s, t, hash) => pushed.push(hash), replaceState: (s, t, hash) => replaced.push(hash) }, location: { hash: '' }, window: { addEventListener() {} }
});
['bank-hub-next.js', 'bank-hub-card.js', 'bank-guess-tiers.js', 'bank-guess-yes.js', 'bank-guess-tabs.js', 'bank-guess-row.js', 'bank-hub-tabs.js'].forEach((file) => vm.runInContext(fs.readFileSync(app(file), 'utf8'), ctx, { filename: file }));
const run = (code) => vm.runInContext(code, ctx);
/* the one reader of the Bank's address moved to its own file; with no window of its own it reads this page's location */
vm.runInContext('(function (window) {' + fs.readFileSync(app('bank-address.js'), 'utf8') + '\n})(undefined)', ctx, { filename: 'bank-address.js' });

const card = run('bankHubCardsHtml(BKST.data)');
assert.ok(card.includes('data-testid="bank-hub-card-a1"') && card.includes('Everyday'));
assert.ok(card.includes('<HERO a1>'), 'the figure is the chart\'s own block, no second balance');
assert.ok(card.includes('>Add the Month 2026-09 statement<'), 'ONE next sentence: the month with no statement');
assert.strictEqual((card.match(/data-testid="bank-hub-go-/g) || []).length, 1, 'ONE next button, worded for what it does');
assert.ok(card.includes('>Add Month 2026-09<'), 'the card button names the month, not Open');
/* 25 Dec: signed months side by side are one chip (July and August here), so four months stand as three chips */
assert.strictEqual((card.match(/data-testid="bank-hub-chip-/g) || []).length, 3, 'one chip for the signed run and one for each other month with a state');
assert.ok(card.includes('<b>07\u201308</b>') && card.includes('data-testid="bank-hub-chip-a1-2026-07"'), 'the joined chip names July to August and opens July');
assert.ok(card.includes('<small>No statement</small>') && card.includes('<small>Signed</small>') && card.includes('<small>Statement</small>'));
ok('the card: name, the chart\'s own figure, one next action, a strip of 4 months in words');

run("bankHubShow('1100', 'statements', '')");
assert.deepStrictEqual(pushed, ['#bank/acct/1100/statements']);
assert.strictEqual(painted.length, 1);
const stmts = run('bankHubPageHtml()');
assert.ok(stmts.indexOf('bank-hub-file-f-oct') > 0 && stmts.indexOf('bank-hub-file-f-oct') < stmts.indexOf('bank-hub-file-f-jul'), 'newest file first');
assert.ok(stmts.indexOf('bank-hub-gap-2026-09') > stmts.indexOf('bank-hub-file-f-oct') && stmts.indexOf('bank-hub-gap-2026-09') < stmts.indexOf('bank-hub-file-f-jul'), 'the gap sits between the two files by its month');
assert.ok(stmts.includes('class="bht-row gap"') && stmts.includes('No statement for Month 2026-09') && stmts.includes('>Add it<'));
assert.strictEqual((stmts.match(/>Download</g) || []).length, 2);
assert.strictEqual((stmts.match(/>Undo</g) || []).length, 2, 'an Undo button on each kept file (slice 3)');
assert.ok(stmts.includes('data-testid="bank-hub-tab-months"') && stmts.includes('data-testid="bank-hub-tab-needs"') && stmts.includes('id="bks_out"'));
ok('the Statements tab: two files newest first with Read and Download, an amber row for September, an Undo on each file');

/* FW-03: opening the account page reads the newest file once by itself (no second "Read"), and not again on the next tab */
assert.deepStrictEqual(Array.from(reads), ['f-oct'], 'the newest kept file is read on opening');
/* a statement kept for a month before the ones shown is said, with the press that steps back (the "Kept." file that seemed to vanish, sit-in 18 Dec) */
data.older = 1;
run("bankHubShow('1100', 'statements', '')");
const older = run('bankHubPageHtml()');
assert.ok(older.includes('data-testid="bank-hub-older"') && older.includes('1 statement is kept outside the months shown') && older.includes('>Show older<'), 'older kept statements are said');
run('bankHubOlder()');
assert.deepStrictEqual(Array.from(fyPicked), [2025], 'Show older steps the shown year back one');
vm.runInContext('BKST.fy = 2025', ctx);
assert.ok(run('bankHubPageHtml()').includes('>Show newer<'), 'an older year shown offers the way forward');
run('bankHubOlder()');
assert.deepStrictEqual(Array.from(fyPicked), [2025, 2026], 'Show newer steps the year forward');
vm.runInContext('BKST.fy = 2026', ctx);
data.older = 0;
assert.ok(!run('bankHubPageHtml()').includes('bank-hub-older'), 'nothing older: nothing said');
run("bankHubShow('1100', 'months', '2026-10')");
assert.deepStrictEqual(Array.from(reads), ['f-oct'], 'the next tab does not read it again');
ok('the account page reads the newest file once by itself');
/* once the lines are read the count is known: "Answer 8 lines" comes before any "Sign off" (the one order), on the card and on the title button */
states['2026-09'] = 'signed';
const counted = ctx.bkcToAnswer;
run('bkcToAnswer = (acct, month) => (month === "2026-10" ? 8 : 0)');
const owed = run('bankHubCardsHtml(BKST.data)');
assert.ok(owed.includes('>Answer 8 lines<') && !owed.includes('>Sign off'), 'the card names the lines first: ' + owed.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|').slice(0, 300));
states['2026-09'] = 'missing';
ctx.bkcToAnswer = counted;
ok('with 8 lines to answer the card says "Answer 8 lines", not "Sign off"');
const months = run('bankHubPageHtml()');
assert.strictEqual((months.match(/data-testid="bank-hub-month-2026/g) || []).length, 4);
assert.ok(months.includes('data-testid="bank-hub-recon-download"'), 'the account has a sign-off: the download is offered');
assert.ok(months.includes('>Open and sign off<') && !months.includes('bank-hub-month-open-2026-09'), 'a month with no statement offers no Open');
assert.strictEqual((months.match(/>Open</g) || []).length, 2, 'the two signed months say Open');
ok('the Months tab: four months, sign off only where a statement is kept');

run("bankHubShow('1100', 'needs', '')");
assert.ok(run('bankHubPageHtml()').includes('bank-hub-lines-say'));
assert.ok(!run('bankHubPageHtml()').includes('(0)'), 'no count is shown that was not counted');
ok('the line tabs open the newest kept statement in the existing reader, with no invented count');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const home = read('public/app/cap-bank-statements.js'), add = read('public/app/cap-bank-statements-add.js'), html = pageText('accounts.html');
assert.ok(home.includes('bankHubCardsHtml(BKST.data)') && home.includes('bankHubDrawn(host)'));
assert.ok(home.split('\n').length < 500, 'the 500-line file stays under its line');
const page = read('public/app/bank-add-page.js');
assert.ok(page.includes('bankAddOpen()') && page.includes('bkstKeep(') && read('public/app/bank-hub-tabs.js').includes('bankAddDrawn(host)'), 'Add a statement is its own page, drawn by bankStmtPaint');
assert.ok(add.includes("'ALREADY_IN_BOX'") && add.includes('Already in your books'));
['bank-hub-next', 'bank-hub-card', 'bank-hub-add', 'bank-add-page', 'bank-hub-tabs', 'bank-guess-tiers', 'bank-guess-yes', 'bank-guess-tabs'].forEach((name) => assert.ok(html.includes('/app/' + name + '.js'), name + ' is loaded by accounts.html'));
assert.ok(html.includes('/app/bank-hub.css'));
ok('the three old files carry only their one-line calls; accounts.html loads the four new files and the css');
/* FW-03: the self-read comes back to the account page and puts its address back (the path that reads the page's place: it ran unseen before a name it used was not declared) */
(async () => {
  ctx.bghPrimed = () => true; /* the reader has the lines: the settle does not wait for it */
  run("bankHubShow('1100', 'guessed', '')"); /* a new tab of the same account: nothing new to read, so ask the read directly */
  await run("bghReadFile(bhtNewestFile(bkhAccountByCode('1100')), bkhAccountByCode('1100'))");
  assert.ok(shown.length >= 1, 'the page comes back to the account page once the lines are read');
  assert.strictEqual(replaced[replaced.length - 1], '#bank/acct/1100/guessed', 'and its address is the account page\'s again');
  ok('after the read the account page is shown again at its own address');
  /* the parked list is opened while the account's file is still being read: the read that ends afterwards leaves the address and the list alone */
  /* the parked list moved from the Bank to the Suspense ledger (books-suspense-list.js) */
  vm.runInContext('(function (window) {' + fs.readFileSync(app('books-suspense-list.js'), 'utf8') + '\n})(undefined)', ctx, { filename: 'books-suspense-list.js' });
  const ledgers = [];
  ctx.api = async () => ({ accounts: [{ code: '2900', role: 'suspense' }] });
  ctx.bkOpenLedger = (code) => ledgers.push(code);
  let finish;
  ctx.bankStmtReadFile = () => new Promise((done) => { finish = done; });
  const late = run("bghReadFile(bhtNewestFile(bkhAccountByCode('1100')), bkhAccountByCode('1100'))");
  await run('bkSuspenseOpen()');
  const before = { pushed: pushed.length, replaced: replaced.length, shown: shown.length };
  assert.deepStrictEqual(ledgers, ['2900'], 'the parked list is the Suspense ledger\'s');
  finish();
  await late;
  assert.deepStrictEqual({ pushed: pushed.length, replaced: replaced.length, shown: shown.length }, before, 'the late read neither writes the account\'s address back nor draws the account again');
  ok('a read that ends after the press leaves the parked list');
  console.log(ran + ' checks passed');
})().catch((failure) => { console.error(failure); process.exit(1); });
