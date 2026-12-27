'use strict';
// @type: unit
/**
 * bank-handler-data-1218.test.cjs - no account code, month or file id inside an inline on*= handler of the Bank hub (AV-F-02, the inline-handler guard's rule).
 *
 * OWNS      the proof that an account whose code is hostile text (a quote and a script call) is written ONLY into data-* attributes by the hub card, its chips and the account page's
 *           tabs, buttons and next-step button; every handler is a constant that reads this.dataset.*, so the text can never close the handler's string and run.
 * HAND FIGURES  made-up account "Everyday" with the code  ');alert(1);//  ; one kept file; one open month.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (name) => path.join(__dirname, '..', 'public', 'app', name);
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const PAYLOAD = "');alert(1);//";
/* the page's own esc: a quote becomes &#39;, which the parser turns back into ' before the handler runs */
const escapeHtml = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const account = { account_id: 'a1', code: PAYLOAD, name: 'Everyday' };
const files = [{ id: 'f-oct', account_id: 'a1', name: 'oct.csv', period_from: '2026-10-01', period_to: '2026-10-31', by_name: 'Anna', overlaps: false }];
const states = { '2026-09': 'missing', '2026-10': 'open' };
const data = { accounts: [account], files, months: Object.keys(states), older: 0 };
const ctx = vm.createContext({
  console, String, Number, Object, Array, Math, RegExp, JSON,
  tx: (text) => text, txf: (text, bits) => text.replace(/\{(\w+)\}/g, (_, key) => bits[key]),
  bkhE: escapeHtml, bkstE: escapeHtml, bhcE: escapeHtml, bkDate: String, bkhStatementName: (from, to) => from + ' – ' + to, bkQuiet() {}, bkstFileBy: (file) => file.by_name,
  bkhMonthLong: (month) => 'Month ' + month, bkstMonth: (month) => month.slice(5), bkstAccountName: (one) => one.name,
  bankHomeStateOf: (d, one, month) => states[month], bankHomeLapsed: () => false, bkcToAnswer: () => 0, bankHomeMayAdd: () => true, bkhThisMonth: () => '',
  bkcHeroHtml: () => '', bkhReopenHtml: () => '', bkhAccountByCode: () => account, bkhCellOf: (one, month) => ({ missing: states[month] === 'missing' }),
  BKST: { data, open: false }, BANK_HOME: { signed: {} }, bankStmtPaint() {}, bankStmtReadFile: async () => {}, bankHomeShow() {},
  history: { pushState() {}, replaceState() {} }, location: { hash: '' }, window: { addEventListener() {} }
});
['bank-hub-next.js', 'bank-hub-card.js', 'bank-guess-tiers.js', 'bank-guess-yes.js', 'bank-guess-tabs.js', 'bank-guess-row.js', 'bank-hub-tabs.js', 'bank-hub-links.js'].forEach((file) => vm.runInContext(fs.readFileSync(app(file), 'utf8'), ctx, { filename: file }));
const run = (code) => vm.runInContext(code, ctx);
/** every on*= attribute value in the html */
const handlersOf = (html) => html.match(/\son[a-z]+="[^"]*"/g) || [];
const noPayloadInHandlers = (name, html) => {
  assert.ok(handlersOf(html).length > 0, name + ': it has handlers to look at');
  assert.ok(!handlersOf(html).some((one) => one.includes('alert(1)')), name + ': the payload is not inside any handler');
};

const card = run('bankHubCardsHtml(BKST.data)');
noPayloadInHandlers('the card', card);
assert.ok(card.includes('data-code="' + escapeHtml(PAYLOAD) + '"'), 'the card: the code is in data-code, escaped');
ok('the hub card and its month chips keep a hostile account code out of every handler');

['statements', 'months', 'needs'].forEach((tab) => {
  run('bankHubShow(' + JSON.stringify(PAYLOAD) + ", '" + tab + "', '')");
  const html = run('bankHubPageHtml()');
  assert.ok(!handlersOf(html).some((one) => one.includes('alert(1)')), tab + ' tab: the payload is not inside any handler');
  assert.ok(html.includes('data-code="' + escapeHtml(PAYLOAD) + '"') || tab === 'needs', tab + ' tab: the code is in data-code when the tab has a button for it');
});
ok('the account page (statements, months, needs) keeps it out of every handler too');

const links = run('bhlLinksHtml()');
assert.ok(handlersOf(links).length > 0 && handlersOf(links).every((one) => /this\.dataset\.kind/.test(one)), 'the links menu reads its kind from data-kind');
ok('the links menu reads its kind from data-kind');
console.log(ran + ' passed');
