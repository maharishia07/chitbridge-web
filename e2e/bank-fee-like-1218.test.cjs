'use strict';
// @type: unit
/**
 * bank-fee-like-1218.test.cjs - bank redesign 1218, §4.8 (mock 06, fee proposal): "Add this and the N like it", with "Only this one" as the plain add.
 *
 * OWNS      the proof that (1) N comes from the Guessed tab's own groups (bgtGroupsOf: the engine's phrase of the words, the same side and ledger), never from a count on the screen, (2) a guess with 1 like line says N=1
 *           and a guess nobody else matches says nothing (N=0: no card, the plain Add), (3) a line that still needs an answer has no card, (4) the card text, the note and the hidden "Only this one" follow N,
 *           (5) the press is the Guessed tab's one Yes (bghYesGroups) with this line first, then the page repaints.
 * HAND FIGURES  the made-up fee lines: ACCOUNT FEE on 3 dates (out, ledger 6200) = 2 like it; SHELL FUEL once = 0; UNKNOWN 9 needs an answer = no card; ACCOUNT FEE received (in) is another side = not counted.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (name) => path.join(__dirname, '..', 'public', 'app', name);
const src = (name) => fs.readFileSync(app(name), 'utf8');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const mk = (key, state, blockers, event, narration, side) => ({ key, ref: key, i: ran, state, blockers, entry: state === 'proposed' ? {} : null, event, why: 'the words match', line: side === 'out' ? { date: '2026-10-02', narration, debit_minor: 1000, credit_minor: 0 } : { date: '2026-10-02', narration, debit_minor: 0, credit_minor: 1000 } });
const items = [
  mk('f1', 'proposed', ['needs_tick'], { type: 'expense', class: '6200' }, 'ACCOUNT FEE 28 NOV', 'out'),
  mk('f2', 'proposed', ['needs_tick'], { type: 'expense', class: '6200' }, 'ACCOUNT FEE 28 OCT', 'out'),
  mk('f3', 'proposed', ['needs_tick'], { type: 'expense', class: '6200' }, 'ACCOUNT FEE 28 SEP', 'out'),
  mk('fi', 'proposed', ['needs_tick'], { type: 'expense', class: '6200' }, 'ACCOUNT FEE REFUND', 'in'),
  mk('s1', 'proposed', ['needs_tick'], { type: 'expense', class: '6100' }, 'SHELL FUEL 11', 'out'),
  mk('n1', 'needs_you', ['needs_answer'], null, 'UNKNOWN 9', 'out')
];
const asked = [];
const ctx = vm.createContext({
  console, String, Number, Object, Array, Math, RegExp, JSON, Set, document: { querySelectorAll: () => [] }, window: { localStorage: { getItem: () => null, setItem() {} } },
  tx: (t) => t, txf: (t, b) => t.replace(/\{(\w+)\}/g, (_, k) => b[k]), txn: (one, many, n) => (n === 1 ? one : many).replace('{count}', n),
  bkstE: String, bkbE: String, bkDate: String, bkbFig: String, packWord: () => 'GST', bkQuiet() {}, bankStmtPaint() {}, bkshPaint() {},
  BANK_PAGE: { accts: [], lineKey: 'f1' }, BKST: { data: { files: [] } },
  BKSH: { ctl: { view: () => ({ items, results: {} }) }, key: 'k', posting: false }, bkshKey: () => 'k', bkshStatementAccount: () => ({ code: '1100' }),
  confirmAsk: (title, html, yes, go) => asked.push({ title, html, yes, go }), toast() {},
  CBBankPreviewUIAsks: { sureOf: () => null }, CBBankRecon: { phrase: (w) => String(w || '').toUpperCase().split(/[^A-Z&]+/).filter(Boolean).join(' ').replace(/ (NOV|OCT|SEP)\b/g, '') }
});
['bank-guess-tiers.js', 'bank-guess-yes.js', 'bank-guess-tabs.js'].forEach((file) => vm.runInContext(src(file), ctx, { filename: file }));
const run = (code) => vm.runInContext(code, ctx);
const group = (key) => run('bghLikeGroup(' + JSON.stringify(key) + ')');

assert.deepStrictEqual(Array.from(group('f1').keys), ['f1', 'f2', 'f3'], 'this line first, then the 2 others of its group');
assert.strictEqual(group('f1').label, 'ACCOUNT FEE');
assert.deepStrictEqual(Array.from(group('f2').keys), ['f2', 'f1', 'f3'], 'from another line of the group, this line is first');
ok('N is the Guessed tab group: the 3 fees (out) give 2 like it, this line first; the refund (in) is another side');
assert.deepStrictEqual(Array.from(group('s1').keys), [], 'a guess nobody else matches: N=0');
assert.deepStrictEqual(Array.from(group('fi').keys), [], 'a lone receipt: N=0');
assert.deepStrictEqual(Array.from(group('n1').keys), [], 'a line that needs an answer has no group');
ok('N=0 (alone, other side, still needs an answer): no card');

/* the card: bankLikeSync from cap-bank-opening.js, run on two stand-in buttons */
const text = src('cap-bank-opening.js'), found = /function bankLikeSync\(add, closed\) \{[\s\S]*?\n\}\n/.exec(text);
assert.ok(found, 'bankLikeSync is in cap-bank-opening.js');
const el = () => ({ hidden: true, disabled: true, textContent: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } });
const els = { bkt_add: el(), bkt_like: el(), bkt_only: el() };
ctx.bkbEl = (id) => els[id];
vm.runInContext(found[0], ctx);
ctx.BANK_PAGE.lineKey = 'f1';
run('bankLikeSync(bkbEl("bkt_add"), "")');
assert.strictEqual(els.bkt_add.textContent, 'Add this and the 2 like it');
assert.strictEqual(els.bkt_add.attrs['data-like'], '1');
assert.strictEqual(els.bkt_add.disabled, false);
assert.strictEqual(els.bkt_like.textContent, '2 more lines in this file say the same.');
assert.strictEqual(els.bkt_only.hidden, false);
ok('N=2: the primary says "Add this and the 2 like it", the note names the count, "Only this one" shows');
ctx.BANK_PAGE.lineKey = 's1'; els.bkt_add.textContent = 'Add this line';
run('bankLikeSync(bkbEl("bkt_add"), "")');
assert.strictEqual(els.bkt_add.textContent, 'Add this line');
assert.strictEqual(els.bkt_add.attrs['data-like'], '');
assert.ok(els.bkt_only.hidden && els.bkt_like.hidden && els.bkt_like.textContent === '');
ok('N=0: the plain "Add this line", no note, no "Only this one"');
ctx.BANK_PAGE.lineKey = 'f1';
run('bankLikeSync(bkbEl("bkt_add"), "This month is locked.")');
assert.ok(els.bkt_only.hidden, 'a locked month offers no group');
ok('a locked month offers no group add');

/* the press: the Guessed tab's one Yes, asked first with the count, this line first */
run('bghLikePress("f1", () => {})');
assert.strictEqual(asked.length, 1);
assert.ok(/Adds 3 lines to your books/.test(asked[0].html) && /ACCOUNT FEE/.test(asked[0].html), asked[0].html);
assert.ok(/bankLikeSync|bghLikePress\(BANK_PAGE\.lineKey, bankPaint\)/.test(text), 'the Add press hands the group to bghLikePress and repaints');
assert.ok(!/postReady|api\(/.test(found[0]) && !/length\s*[-+]/.test(text.slice(text.indexOf('function bankLikeSync'), text.indexOf('function bankLikeSync') + 900).replace(/group\.keys\.length - 1/, '')), 'nothing is counted or posted on the screen');
ok('the press asks with the count (3 lines), then runs the one Yes; the card counts nothing itself');
console.log(ran + ' passed');
