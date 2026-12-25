'use strict';
// @type: unit
/**
 * bank-hub-next.test.cjs - bank flow slice 1 (16 Dec 2026), items C and D: the hub card's ONE next action, its month strip, and which account a dropped file is for.
 *
 * OWNS      the proof that (1) the next action follows ONE order (nothing kept, a month with no statement, lines that need you, a lapsed sign-off, a month to sign off, all done), (2) the strip says a word only for a month that has a state,
 *           (3) a seat that may not add is told it is waiting, never offered Add, (4) the account of a file is found from its number (the ENGINE's check, last four), else the books' balance, else ONE question, and two accounts that both fit ask.
 * HAND FIGURES  made-up months Jul to Oct 2026 (Jul and Aug signed, Sep no statement, Oct kept); 5 lines to answer; two accounts: Everyday last four 1234, Savings last four 9876; file opening 2,500.00 = 250000 minor; books Everyday 250000, Savings 100000.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-hub-next.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert');
const N = require(path.join(__dirname, '..', 'public', 'app', 'bank-hub-next.js'));
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const name = (month) => 'M ' + month;
const row = (month, state, lapsed) => ({ month, state, lapsed: !!lapsed });
const base = [row('2026-07', 'signed'), row('2026-08', 'signed'), row('2026-09', 'missing'), row('2026-10', 'open')];
const next = (rows, extra) => N.bhnNext(Object.assign({ rows, files: 2, toAnswer: 0, mayAdd: true, monthName: name }, extra || {}));

let got = next(base);
assert.deepStrictEqual([got.tab, got.words, got.month, got.done], ['add', 'Add the M 2026-09 statement', '2026-09', false]);
ok('a month with no statement comes first: Add the statement of that month');
got = next(base, { mayAdd: false });
assert.deepStrictEqual([got.tab, got.words], ['statements', 'Waiting for the M 2026-09 statement']);
ok('a seat that may not add is told it is waiting, with no Add');
const noGap = base.filter((one) => one.state !== 'missing');
/* FIN-245: a login that may only look (a firm with read, the shop's Auditor) reads the state of EVERY step and is offered nothing to press */
for (const extra of [{}, { toAnswer: 5 }, { guessed: 2 }, { parked: 1 }, { unread: true }]) {
  const may = next(noGap, extra), look = next(noGap, Object.assign({ mayAdd: false }, extra));
  assert.ok(may.go || may.done, 'owner or a firm with write keeps its button: ' + JSON.stringify(may));
  assert.strictEqual(look.go, '', 'no button for a login that may only look: ' + JSON.stringify(look));
  assert.ok(!/^(Sign off|Check the lines|Answer|Add)\b/.test(look.words), 'it reads a state, not an order: ' + look.words);
}
assert.strictEqual(next(noGap, { seatNo: 'Only the owner or the shop bookkeeper can do this.' }).go, '', 'a seat the server refuses gets no button either');
ok('a login that may only look is given no button on any step');
got = next(noGap, { toAnswer: 5 });
assert.deepStrictEqual([got.tab, got.words, got.once], ['needs', '5 lines need you', true]);
assert.strictEqual(next(noGap, { toAnswer: 1 }).words, '1 line needs you');
/* lines not read yet: the server's count holds guesses and questions together, so neither is claimed */
assert.deepStrictEqual([next(noGap, { toAnswer: 93, unsorted: true }).words, next(noGap, { toAnswer: 1, unsorted: true }).words, next(noGap, { toAnswer: 93, unsorted: true }).tab], ['93 lines to answer', '1 line to answer', 'needs']);
ok('counted lines come before a sign-off, said in the singular for one');
got = next([row('2026-07', 'signed', true), row('2026-10', 'open')]);
assert.deepStrictEqual([got.tab, got.month], ['months', '2026-07']);
assert.ok(/^Check M 2026-07/.test(got.words));
ok('a sign-off the books moved under is checked before a new month is signed');
got = next(noGap);
assert.deepStrictEqual([got.tab, got.words, got.month], ['months', 'Sign off M 2026-10', '2026-10']);
ok('a kept month not signed: Sign off that month, in Months');
got = next([row('2026-07', 'signed'), row('2026-08', 'unfiled'), row('2026-11', 'future'), row('2026-06', 'before')]);
assert.deepStrictEqual([got.done, got.tab, got.words], [true, 'statements', 'All up to date']);
ok('every month signed (a signed month with no file counts): all up to date, no button');
got = next(noGap, { guessed: 4 });
assert.deepStrictEqual([got.tab, got.words, got.go], ['guessed', '4 guesses to check', 'Check the guesses']);
assert.strictEqual(next(noGap, { guessed: 0 }).tab, 'months');
ok('guesses waiting: Check the guesses, in the Guessed tab (and none waiting leaves the rule out)');
got = next([row('2026-07', 'missing')], { files: 0 });
assert.strictEqual(got.words, 'No statement yet');
assert.strictEqual(next([row('2026-07', 'missing')], { files: 0, mayAdd: false }).tab, 'statements');
ok('nothing kept: waiting for the first statement');

const strip = N.bhnStrip(base.concat([row('2026-11', 'future'), row('2026-06', 'before'), row('2026-05', 'not_asked'), row('2026-04', 'signed', true)]));
assert.deepStrictEqual(strip.map((one) => one.kind), ['signed', 'signed', 'none', 'statement', '', '', '', 'check']);
assert.strictEqual(strip.filter((one) => one.kind === 'signed').length, 2);
assert.deepStrictEqual(strip.filter((one) => !one.kind).map((one) => one.words), ['', '', '']);
ok('the strip names signed, statement, no statement, check; a month before the books, not begun or not asked says nothing');

const accounts = [{ code: '1100', name: 'Everyday', held: '1234' }, { code: '1200', name: 'Savings', held: '9876' }];
const engineCheck = (number, list) => {
  const E = require(path.join(__dirname, '..', 'public', 'engine', 'bank-statement-check.js'));
  globalThis.CBMoney = require(path.join(__dirname, '..', 'public', 'engine', 'money.js'));
  const out = E.check({ currency: '', statement: { account: number }, lines: [], accounts: list.map((one) => ({ id: one.code, name: one.name, number: '****' + one.held })) });
  return out && out.ok ? out.account : null;
};
(async () => {
  let where = await N.bhnWhere({ number: '062-000 1234', opening: null, accounts, checkAccount: engineCheck });
  assert.deepStrictEqual([where.how, where.code], ['number', '1100']);
  where = await N.bhnWhere({ number: '****9876', opening: null, accounts, checkAccount: engineCheck });
  assert.deepStrictEqual([where.how, where.code], ['number', '1200']);
  ok('the file\'s number meets the last four an account holds, through the engine\'s own check');
  const books = { 1100: 250000, 1200: 100000 };
  where = await N.bhnWhere({ number: '', opening: 250000, accounts, checkAccount: engineCheck, booksAt: async (code) => books[code] });
  assert.deepStrictEqual([where.how, where.code], ['books', '1100']);
  where = await N.bhnWhere({ number: '555 0000', opening: 250000, accounts, checkAccount: engineCheck, booksAt: async (code) => books[code] });
  assert.strictEqual(where.how, 'ask', 'a number that no numbered account holds is asked, never settled by the balance');
  ok('no number: the file\'s opening 250000 equals one account\'s books (250000 against 100000); a number nobody holds asks');
  where = await N.bhnWhere({ number: '', opening: 250000, accounts, checkAccount: engineCheck, booksAt: async () => 250000 });
  assert.deepStrictEqual([where.how, where.code], ['ask', '']);
  where = await N.bhnWhere({ number: '', opening: 77, accounts, checkAccount: engineCheck, booksAt: async (code) => books[code] });
  assert.strictEqual(where.how, 'ask');
  where = await N.bhnWhere({ number: '', opening: null, accounts, checkAccount: engineCheck });
  assert.strictEqual(where.how, 'ask');
  assert.strictEqual(where.options.length, 2);
  ok('two accounts that both fit, none that fit, or nothing to compare: ONE question listing the bank accounts');
  where = await N.bhnWhere({ number: '', opening: null, accounts: [accounts[0]], checkAccount: engineCheck });
  assert.deepStrictEqual([where.how, where.code], ['only', '1100']);
  assert.strictEqual((await N.bhnWhere({ number: '', accounts: [], checkAccount: engineCheck })).how, 'ask');
  ok('one bank account is the account; none is a question with nothing to pick');
  console.log(ran + ' checks passed');
})().catch((failure) => { console.error(failure); process.exit(1); });
