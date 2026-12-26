'use strict';
// @type: unit
/**
 * bank-guess-tabs.test.cjs - bank flow slice 2 (17 Dec 2026), items 1, 2 and 4: what the Guessed, Needs you and All lines tabs draw from the controller, and that the Yes goes only through the one post.
 *
 * OWNS      the proof that (1) with no controller for the account a tab offers "Read the lines" and shows NO count, (2) with one, Guessed lists Sure then Likely groups, each with its reason and a Yes, the Sure tier has one Yes over ticked groups,
 *           (3) Needs you lists the 2 waiting lines with Answer and Ask me later, a line asked later folds into "1 line for later", (4) All lines names the tier of every line and "Already in your books" for the one the books hold,
 *           (5) the tab counts are guessed 3, needs 2, all 6, (6) bank-guess-yes.js posts only through bkshPostLine (no postReady, no api call of its own)
 * HAND FIGURES  the same six made-up lines as bank-guess-tiers.test.cjs: 1 sure, 2 likely, 2 needs, 1 in the books.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-guess-tabs.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (name) => path.join(__dirname, '..', 'public', 'app', name);
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const mk = (key, state, blockers, event, narration, side, extra) => Object.assign({ key, ref: key, i: ran, state, blockers, entry: state === 'proposed' ? {} : null, event, why: 'the words match', line: side === 'out' ? { date: '2026-10-02', narration, debit_minor: 1250 } : { date: '2026-10-02', narration, credit_minor: 5000 } }, extra || {});
const items = [
  mk('s1', 'proposed', [], { type: 'payment_received', party: 'c1' }, 'ACME PTY 123', 'in'),
  mk('l1', 'proposed', ['needs_tick'], { type: 'expense', class: '6100' }, 'SHELL FUEL 11', 'out', { source: { narration: 'your books: 4 of 5 entries with these words are in Fuel' } }),
  mk('l2', 'proposed', ['needs_tick'], { type: 'expense', class: '6100' }, 'SHELL FUEL 12', 'out'),
  mk('l3', 'proposed', ['needs_tick', 'tax_invoice'], { type: 'expense', class: '6100' }, 'SHELL FUEL 13', 'out'),
  mk('n1', 'needs_you', ['needs_answer'], null, 'UNKNOWN 9', 'out'),
  mk('d1', 'in_books', [], null, 'OLD LINE', 'out')
];
const store = { m: {}, getItem(k) { return this.m[k] || null; }, setItem(k, v) { this.m[k] = v; } };
const account = { code: '1100' };
const ctx = vm.createContext({
  console, String, Number, Object, Array, Math, RegExp, JSON, Set, document: { querySelectorAll: () => [] }, window: { localStorage: store },
  tx: (t) => t, txf: (t, b) => t.replace(/\{(\w+)\}/g, (_, k) => b[k]), txn: (one, many, n) => (n === 1 ? one : many).replace('{count}', n),
  bkstE: String, bkbE: String, bkDate: String, bkbFig: String, packWord: () => 'GST', bkQuiet() {}, bankStmtPaint() {}, bkshParties: () => [], partyNameOf: (p) => p.name,
  BANK_PAGE: { accts: [{ code: '6100', name: 'Fuel & oils' }] }, BKST: { data: { files: [] } },
  BKSH: { ctl: { view: () => ({ items, results: {} }) }, key: 'k', posting: false }, bkshKey: () => 'k', bkshStatementAccount: () => account,
  CBBankPreviewUIAsks: { sureOf: (item) => (item.key === 's1' ? {} : null) }, CBBankRecon: { phrase: (w) => String(w || '').toUpperCase().split(/[^A-Z0-9&]+/).filter((x) => x && !/[0-9]/.test(x)).join(' ') }
});
['bank-guess-tiers.js', 'bank-guess-yes.js', 'bank-guess-tabs.js', 'bank-guess-row.js'].forEach((file) => vm.runInContext(fs.readFileSync(app(file), 'utf8'), ctx, { filename: file }));
const run = (code) => vm.runInContext(code, ctx);
const file = { id: 'f1' };

assert.strictEqual(run('bghCountOf(' + JSON.stringify(account) + ', "guessed")'), 3);
assert.strictEqual(run('bghCountOf(' + JSON.stringify(account) + ', "needs")'), 2);
assert.strictEqual(run('bghCountOf(' + JSON.stringify(account) + ', "all")'), 6);
ok('the tab counts are guessed 3, needs 2, all 6');
ctx.BKSH.ctl = null;
assert.strictEqual(run('bghCountOf(' + JSON.stringify(account) + ', "guessed")'), '');
assert.ok(run('bghTabHtml(' + JSON.stringify(account) + ', ' + JSON.stringify(file) + ', "guessed")').includes('bank-hub-lines-say'));
ok('with no controller a tab shows no count and offers Read the lines');
ctx.BKSH.ctl = { view: () => ({ items, results: {} }) };

const guessed = run('bghTabHtml(' + JSON.stringify(account) + ', ' + JSON.stringify(file) + ', "guessed")');
assert.ok(guessed.includes('<h4>Sure</h4>') && guessed.indexOf('<h4>Sure</h4>') < guessed.indexOf('<h4>Likely</h4>'));
assert.ok(guessed.includes('data-testid="bank-sure-yes"') && guessed.includes('type="checkbox"'));
assert.strictEqual(guessed.split('data-testid="bank-group-yes"').length - 1, 2);
assert.ok(guessed.includes('your books: 4 of 5 entries with these words are in Fuel') && guessed.includes('→ Fuel & oils') && guessed.includes('2 lines'));
assert.ok(!guessed.includes('SHELL FUEL 13') && !guessed.includes('OLD LINE'));
ok('Guessed: Sure then Likely, 2 groups each with a Yes, one Yes for the sure tier, the books reason shown, the tax-invoice line and the booked line absent');

const needs = run('bghTabHtml(' + JSON.stringify(account) + ', ' + JSON.stringify(file) + ', "needs")');
assert.strictEqual(needs.split('data-testid="bank-line-answer"').length - 1, 2);
assert.ok(needs.includes('SHELL FUEL 13') && needs.includes('UNKNOWN 9') && !needs.includes('data-testid="bank-later"'));
run('bgtLaterToggle(window.localStorage, "1100", "n1")');
const later = run('bghTabHtml(' + JSON.stringify(account) + ', ' + JSON.stringify(file) + ', "needs")');
assert.ok(later.includes('1 line for later') && later.includes('Put back on the list') && later.split('data-testid="bank-line-answer"').length - 1 === 2);
ok('Needs you: 2 lines with Answer; a line asked later folds into "1 line for later" and can be asked now');

const all = run('bghTabHtml(' + JSON.stringify(account) + ', ' + JSON.stringify(file) + ', "all")');
assert.ok(all.includes('Already in your books') && all.split('data-testid="bank-line-tier"').length - 1 === 6);
ok('All lines: 6 lines, the booked one says Already in your books');

/* walk 24 Dec (bankfix2-1224): every All lines row offers the action it already has elsewhere. Hand count: 5 lines wait or are guessed (s1, l1, l2, l3, n1) = 5 Answer buttons; d1 is in the books by MJ/2026-27/000004 */
assert.strictEqual(all.split('data-testid="bank-line-answer"').length - 1, 5);
assert.ok(!all.includes('data-testid="bank-line-undo"') && !all.includes('data-testid="bank-line-entry"'));
ok('All lines: the 5 lines not in the books each offer Answer; a booked line the page has no row for offers nothing it cannot do');
/* the row's REAL rule (cap-bank-line-undo.js bankMayUndo) decides: the page's row of d1 stands for MJ/2026-27/000004, live in the ledger and in the record of bank-line posts */
Object.assign(ctx, { bkshItemOf: (row) => items[row.i], bkbReadOnly: () => false, bankStoreState: { posted: [{ ref: 'bank:d1', entry_no: 'MJ/2026-27/000004' }] }, bkshBook: () => ({}) });
vm.runInContext(fs.readFileSync(app('cap-bank-line-undo.js'), 'utf8'), ctx, { filename: 'cap-bank-line-undo.js' });
const ledgerRow = { entry_id: 'u-4', ref: 'MJ/2026-27/000004', evidence: { bank_line: { via: 'posted' } } }; /* FIN-239: the entry's own row says the Bank page made it */
Object.assign(ctx.BANK_PAGE, { rows: [{ id: 's5', i: 5, key: 'k5', status: 'matched', books: [{ entry_no: 'MJ/2026-27/000004' }] }], ledgerRaw: { lines: [ledgerRow] } });
const allNow = () => run('bghTabHtml(' + JSON.stringify(account) + ', ' + JSON.stringify(file) + ', "all")');
const acted = allNow();
assert.ok(acted.includes('data-testid="bank-line-entry">MJ/2026-27/000004<') && acted.split('data-testid="bank-line-undo"').length - 1 === 1);
assert.ok(acted.includes('data-key="d1" onclick="bkbLineAct(this.getAttribute(\'data-key\'), \'undo\')"'), 'the press runs the row\'s own action (cap-bank-store.js bkbLineAct -> the Undo of the reconciliation row)');
ok('All lines: a line in the books names its entry; a never-accepted line the Bank page added offers the reconciliation row\'s own Undo');
ledgerRow.event_type = 'payment_received';
assert.ok(!allNow().includes('data-testid="bank-line-undo"'), 'a receipt keeps its own page');
delete ledgerRow.event_type;
ctx.bankStoreState.posted = [];
ledgerRow.evidence = { bank_line: null }; /* made elsewhere: no bank line made it */
assert.ok(allNow().includes('data-testid="bank-line-entry"') && !allNow().includes('data-testid="bank-line-undo"'), 'an entry made elsewhere is named, never undone here');
ctx.BANK_PAGE.rows[0].status = 'accepted';
assert.ok(allNow().includes('data-testid="bank-line-undo"'), 'an accepted line offers Undo as its row does');
ctx.bkbReadOnly = () => true;
assert.ok(!allNow().includes('data-testid="bank-line-undo"'));
ok('All lines: no Undo for a receipt, for an entry made elsewhere or for a read-only seat; an accepted line keeps it');
ctx.bkbReadOnly = () => false;
ctx.BANK_PAGE.rows[0].status = 'matched';
delete ledgerRow.evidence; /* not known who made it */
const asked = [];
ctx.enReverse = (entryId, entryNo) => asked.push(entryNo);
assert.ok(allNow().includes('data-testid="bank-line-undo"'), 'not known is not "made elsewhere": Undo is offered');
ctx.bankUndo(ctx.BANK_PAGE.rows[0]);
assert.deepStrictEqual(asked, ['MJ/2026-27/000004'], 'and the press asks the Reverse question of that entry');
ok('All lines: with no evidence on the row Undo is offered and asks');
delete ctx.BANK_PAGE.rows; delete ctx.BANK_PAGE.ledgerRaw;

const yes = fs.readFileSync(app('bank-guess-yes.js'), 'utf8');
assert.ok(yes.includes('post: bkshPostLine') && !/postReady|api\(/.test(yes.replace(/\/\*[\s\S]*?\*\//g, '')));
const lock = fs.readFileSync(app('cap-bank-sheet-lock.js'), 'utf8');
assert.strictEqual((lock.match(/postReady\(/g) || []).length, 1);
ok('the Yes posts only through bkshPostLine, the one place that calls postReady for a single line');
console.log(ran + ' checks');
