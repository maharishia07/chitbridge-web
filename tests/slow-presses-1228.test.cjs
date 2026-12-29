/* tests/slow-presses-1228.test.cjs — the waits taken out of two slow presses: a client's Bank and an account on it.
 * OWNS      the proof of: the Bank view waits for the bank files only; books health leaves early and is used only for the same store and seat;
 *           the client list leaves early for the same sign-in only; the kept marks and the rules are asked together; the page waits for the reading's last paint
 * CALLED BY ci.yml
 * FLOW      the named functions of the real files, each run in a stand-in page
 * CARD      23-speed/first-open
 * ID        LIB002
 * OWNER     cb-speed
 * RISK      plain
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const source = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8').replace(/\r\n/g, '\n');
/** the text of one function, from its head to the brace that closes it at the same indent */
function fn(text, name) {
  const head = new RegExp('^( *)(?:async )?function ' + name + '\\(', 'm').exec(text);
  assert.ok(head, name + ' is in the file');
  const end = text.indexOf('\n' + head[1] + '}\n', head.index);
  return text.slice(head.index, end + head[1].length + 3);
}
const world = (more) => { const ctx = Object.assign({ console, Promise, setTimeout, JSON }, more); ctx.window = ctx; vm.createContext(ctx); return ctx; };
const later = () => new Promise((done) => setImmediate(done));

async function bankWaitsForBankOnly() {
  const views = source('accounts-page-views.js'), from = views.indexOf("['overview', 'risk'"), to = views.indexOf('/** the one api call of the grant screens', from);
  const asked = [], painted = [];
  const ctx = world({ BK: { tab: 'bank', views: {} }, CBLate: { isReady: () => false, ready: (group) => { asked.push(group); return Promise.resolve(); } }, scrErr: () => '', viewTitle: (name) => name, location: {} });
  ['overview', 'risk', 'closingstock', 'assets', 'accruals', 'gstclose', 'yearclose', 'bank', 'bankrules', 'movein', 'compare', 'rates', 'delegate'].forEach((name) => { ctx.BK.views[name] = () => painted.push(name); });
  vm.runInContext(views.slice(from, to), ctx);
  await ctx.BK.views.bank({ isConnected: true });
  await ctx.BK.views.bankrules({ isConnected: true });
  await ctx.BK.views.compare({ isConnected: true });
  assert.deepStrictEqual(asked, ['bank', 'bank', undefined]);
  assert.deepStrictEqual(painted, ['bank'], 'a view the person has left is not painted over');
}

async function healthEarlyForTheSameSeatOnly() {
  const start = source('accounts-page-start.js');
  const calls = [];
  let seat = { 'X-Books-For': 'one', 'X-Books-Role': 'adviser' }, fail = false;
  const ctx = world({ ACCOUNTS_PAGE: {}, CBBooksActing: { current: () => ({ seatNamed: true }), headers: () => Object.assign({}, seat) },
    api: () => { calls.push(seat['X-Books-For']); return fail && calls.length === 1 ? Promise.reject(new Error('busy')) : Promise.resolve({ of: seat['X-Books-For'], n: calls.length }); } });
  vm.runInContext(fn(start, 'startHealthEarly') + fn(start, 'booksHealthRead'), ctx);
  ctx.startHealthEarly();
  assert.strictEqual((await ctx.booksHealthRead()).n, 1, 'the early answer is used');
  assert.strictEqual(calls.length, 1);
  calls.length = 0;
  ctx.startHealthEarly();
  seat = { 'X-Books-For': 'two', 'X-Books-Role': 'adviser' };
  assert.strictEqual((await ctx.booksHealthRead()).of, 'two', 'another client is asked afresh');
  calls.length = 0; fail = true;
  ctx.startHealthEarly();
  assert.strictEqual((await ctx.booksHealthRead()).n, 2, 'a failed early read is read again');
}

async function clientListEarlyForTheSameSignInOnly() {
  const practice = source('books-practice.js');
  const calls = [];
  let tok = 'first', failOnce = false;
  const ctx = world({ token: () => tok, restOf: (answer) => answer,
    read: (left, query, asked) => { calls.push(asked); if (failOnce) { failOnce = false; return Promise.resolve({ failed: true }); } return Promise.resolve({ for: asked }); } });
  const earlyPart = source('books-practice-early.js');
  vm.runInContext('var early = null;\n' + fn(earlyPart, 'askEarly') + fn(earlyPart, 'firstRead') + fn(practice, 'readAll'), ctx);
  ctx.askEarly();
  assert.strictEqual((await ctx.readAll('first')).for, 'first');
  assert.strictEqual(calls.length, 1);
  ctx.askEarly();
  assert.strictEqual((await ctx.readAll('second')).for, 'second', 'another sign-in never gets the early answer');
  calls.length = 0; failOnce = true;
  ctx.askEarly();
  assert.strictEqual((await ctx.readAll('first')).for, 'first', 'a failed early read is read again');
  assert.strictEqual(calls.length, 2);
}

async function marksAndRulesTogetherAndTheLastPaintKept() {
  const bank = source('cap-bank.js');
  const asked = [], painted = [];
  let marks, prime;
  const ctx = world({ BANK_PAGE: {}, bkbBound: () => true, bkbEl: () => null, bankLedger: async () => [], bankRail: async () => ({}), bankLoansAndLodged: async () => ({ loans: [], lodged: [] }),
    bankStoreLoad: () => { asked.push('marks'); return new Promise((done) => { marks = done; }); }, bkrLoad: async () => { asked.push('rules'); return null; },
    bankExplain: () => {}, bankBrs: () => {}, bankPaint: () => painted.push('paint'), bkshPrime: () => new Promise((done) => { prime = done; }), bkQuiet: () => {} });
  vm.runInContext(fn(bank, 'bankRun'), ctx);
  const run = ctx.bankRun();
  await later();
  assert.deepStrictEqual(asked, ['marks', 'rules'], 'the rules are asked before the marks answer');
  marks({ kept: true });
  await run;
  assert.deepStrictEqual([ctx.BANK_PAGE.rec.kept, ctx.BANK_PAGE.rules], [true, null]);
  const wait = world({ BANK_PAGE: ctx.BANK_PAGE, bghPrimed: () => true });
  vm.runInContext(fn(source('bank-guess-tabs.js'), 'bghReadSettled'), wait);
  let settled = false;
  const reading = wait.bghReadSettled({}).then(() => { settled = true; });
  await later();
  assert.strictEqual(settled, false, 'not before the reading has painted');
  prime();
  await reading;
  assert.strictEqual(painted.length, 2);
  let waitedMs = 0;
  const hung = world({ BANK_PAGE: { primed: new Promise(() => {}) }, bghPrimed: () => true, setTimeout: (run, ms) => { waitedMs += ms; setImmediate(run); } });
  vm.runInContext(fn(source('bank-guess-tabs.js'), 'bghReadSettled'), hung);
  await hung.bghReadSettled({});
  assert.strictEqual(waitedMs, 8400, 'a read that never answers is given up on, no later than before');
}

(async () => {
  await bankWaitsForBankOnly();
  await healthEarlyForTheSameSeatOnly();
  await clientListEarlyForTheSameSignInOnly();
  await marksAndRulesTogetherAndTheLastPaintKept();
  console.log('slow-presses-1228: ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
