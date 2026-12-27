'use strict';
// @type: unit
/**
 * bank-hub-add-find.test.cjs - bank walk fix 1217, F1: "Add a statement" finds the account from the file, and lists only bank accounts.
 *
 * OWNS      the proof that (1) the books' balance the day before a file starts is read from a ledger read that BEGINS on the file's first day (the api's own opening), never from the day the books start,
 *           so a file that opens at the books' figure finds its account even when the books start on the file's first day, (2) the clearing ledger (card settlements, role 'card') nobody asked a statement for is not offered and
 *           not counted, so a shop with one bank and one clearing ledger has ONE bank account ("your only bank account") and a question lists only bank accounts,
 *           (3) a clearing ledger that already has a kept statement stays on the list.
 * HAND FIGURES  made-up shop: Business bank (code 1100) books 1,706,960 minor (A$17,069.60) the day before 2026-07-01; Card settlements (code 1520, role card) 0; the file opens at 1,706,960; the books start 2026-07-01.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-hub-add-find.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
/** one source line of a file, from its start text (the page's one-line consts, read as the page has them) */
const lineOf = (file, start) => app(file).split('\n').filter((row) => row.startsWith(start))[0];
/** a function's source from `function name(` to its closing brace at column 0 */
const fnOf = (file, name) => { const text = app(file), from = text.indexOf('function ' + name + '('); return text.slice(from, text.indexOf('\n}\n', from) + 3); };
const reads = [];
const CODES = { 1100: 1706960, 1520: 0 };
const accts = [{ code: '1100', name: 'Business bank', role: 'bank' }, { code: '1520', name: 'Card settlements', role: 'card' }];
const state = { data: { accounts: [{ account_id: 'a1', code: '1100' }, { account_id: 'a2', code: '1520' }], cells: [] }, signed: {} };
const ctx = vm.createContext({
  console, String, Number, Object, Array, Math, Date, JSON, Promise,
  tx: (text) => text, txf: (text) => text, bkstE: String, bkQuiet() {},
  BANK_PAGE: { accts, preset: '' }, BKST: { banks: accts, get data() { return state.data; } }, BANK_HOME: state,
  bkstNow() { return this.BKST; }, bankPageNow() { return this.BANK_PAGE; },
  bkstPeriod: (parsed) =>({ from: parsed.from, to: parsed.to }),
  /* the api's ledger read: its opening is the balance before the window's first day; a read that begins before the books start days has no figure for them */
  bkcRead: async (account, from, to) => { reads.push([account.code, from, to]); return { opening_minor: CODES[account.code], lines: [], next: null }; }
});
vm.runInContext([lineOf('cap-bank.js', 'const bkbIsBank'), fnOf('cap-bank.js', 'bkbAsAt')].join('\n'), ctx);
vm.runInContext(['const bkstBanks', 'const bkhClearingLedger', 'const bkhNotAsked', 'const bkhAccountByCode'].map((start) => lineOf(start === 'const bkstBanks' ? 'cap-bank-statements.js' : 'cap-bank-home.js', start)).filter(Boolean).concat(['const bkcBalanceAt = (reply, from, day) => { const at = bkbAsAt(reply, from, day); return at.ok ? at.closing_minor : null; };']).join('\n'), ctx);
vm.runInContext(app('bank-hub-next.js'), ctx);
vm.runInContext(app('bank-hub-add.js'), ctx);
vm.runInContext('globalThis.bkbLoad = () => ({}); globalThis.bkhBooksStartDay = () => "2026-07-01"; globalThis.CBBankStatementCheck = { check: () => null };', ctx);
const run = (code) => vm.runInContext(code, ctx);
const parsed = { account: '000-000 000000', from: '2026-07-01', to: '2026-11-28', opening_minor: 1706960, lines: [] };

(async () => {
  let found = await run('bhdFind')(parsed);
  assert.deepStrictEqual([found.how, found.code], ['confirm', '1100'], 'one bank account and one clearing ledger: the only bank account, asked once by name because the file\'s number is new');
  assert.strictEqual((await run('bhdFind')(Object.assign({}, parsed, { account: '' }))).how, 'only', 'a file with no number is taken for the only bank account');
  assert.deepStrictEqual(found.options.map((one) => one.code), ['1100'], 'the clearing ledger is not on the list');
  ok('a clearing ledger nobody asked a statement for is not a bank account: the file is for the only bank account');

  state.data.cells = [{ account_id: 'a2', month: '2026-06', missing: false }];
  found = await run('bhdFind')(Object.assign({}, parsed, { opening_minor: 1706960 }));
  assert.deepStrictEqual(found.options.map((one) => one.code), ['1100', '1520'], 'a clearing ledger with a kept statement stays on the list');
  assert.deepStrictEqual([found.how, found.code, found.likely], ['ask', '', '1100'], 'two accounts and a new number: asked, with the one whose books meet the opening offered');
  const unnumbered = await run('bhdFind')(Object.assign({}, parsed, { account: '', opening_minor: 1706960 }));
  assert.deepStrictEqual([unnumbered.how, unnumbered.code], ['books', '1100'], 'two accounts, no number: the file opening meets the books of the bank, not the clearing ledger');
  ok('a clearing ledger that already has a kept statement is offered; the opening decides between the two');

  assert.deepStrictEqual(reads[reads.length - 1].slice(1), ['2026-07-01', '2026-07-01'], 'the ledger is read from the file\'s first day, not from the day the books start');
  assert.strictEqual(await run('bhdBooksAt')('1100', '2026-07-01'), 1706960);
  ok('the books balance the day before the file is the api\'s opening of a read that begins on the file\'s first day (books start the same day, still found)');

  console.log(ran + ' checks passed');
})().catch((failure) => { console.error(failure); process.exit(1); });
