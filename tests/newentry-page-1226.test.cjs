/* tests/newentry-page-1226.test.cjs — New entry (word newentry): a caller with values keeps today's sheet; a served caller sees one screen and the sheet's own preview once all is answered.
 * OWNS      the proof of app/place-newentry.js
 * SEEN      what a browser must show is proven by e2e/walk-newentry.cjs, which opens the page and not this file (12 of 12 on 26 Dec): it shows these minimums for this module
 * MIN walk
 * MIN cream-and-dark-1366-390
 * MIN aa-contrast
 * MIN could-not-read-words
 * MIN string-layer
 * CALLED BY ci.yml
 * FLOW      the real file over a stand-in entry sheet
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 * ID        BKS001
 * OWNER     cb-accounting
 * RISK      ui
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'place-newentry.js'), 'utf8'); /* /app/place-newentry.js */

/** the file over a stand-in sheet; calls says which of the sheet's own painters ran */
function sheet() {
  const calls = [], heard = [], nodes = { en_body: { addEventListener: (type) => heard.push(type) }, en_dots: {}, enx_answer: {} }; /* the sheet's body is a real element on a page */
  const ctx = {
    document: { getElementById: (id) => nodes[id] || null }, esc: String, tx: (words) => words, ENTRY_SHEET: { ev: null, events: null, step: 1, pv: null }, ready: false,
    enOpen: (preset) => calls.push('open ' + Object.keys(preset || {}).join(',')), enPaint: () => calls.push('paint'), enPaint2: () => calls.push('paint2'), enBack: () => calls.push('back'),
    enPaintTitle: () => {}, enFields: (step) => (step === 2 ? [{ key: 'class' }] : step === 3 ? [{ key: 'amount' }] : []), enFieldHTML: (field) => '[' + field.key + ']',
    enStepReady: () => ctx.ready, enPreview: () => calls.push('preview'), enPreviewHTML: () => 'LINES', enActs: () => calls.push('acts')
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(source, ctx);
  /** the sheet as it stands once a kind is picked */
  const picked = () => { ctx.ENTRY_SHEET.ev = { kind: 'expense' }; ctx.ENTRY_SHEET.events = [{}]; calls.length = 0; ctx.enPaint(); };
  return { ctx, calls, heard, nodes, picked };
}
/* a preset with values or a reference (Bank "Add missing", a note) stays on today's steps */
const old = sheet();
old.ctx.enOpen({ kind: 'expense', v: { amount: '1' }, ref: 'r' });
old.picked();
assert.deepStrictEqual(old.calls, ['paint']);
/* served: no preset, or only kind and after */
const page = sheet();
page.ctx.enOpen({ kind: 'expense', after: () => {} });
page.ctx.enPaint();
assert.strictEqual(page.calls.at(-1), 'paint', 'the kind grid is the sheet\'s own');
page.picked();
assert.ok(/\[class\]\[amount\]/.test(page.nodes.en_body.innerHTML), 'all questions on one screen');
assert.ok(/enx-wait/.test(page.nodes.enx_answer.innerHTML) && page.ctx.ENTRY_SHEET.step === 4);
assert.deepStrictEqual(page.calls, ['acts'], 'no preview asked before the answers are there');
assert.deepStrictEqual(page.heard, ['input', 'focusout'], 'typing and leaving a box are listened to, once');
page.ctx.ready = true;
page.nodes.en_body.onchange();
assert.strictEqual(page.calls.at(-1), 'preview');
page.ctx.ENTRY_SHEET.pv = { lines: [] };
page.ctx.enPaint2();
assert.strictEqual(page.nodes.enx_answer.innerHTML, 'LINES');
/* Back goes to "What happened?" */
page.ctx.enBack();
assert.deepStrictEqual([page.ctx.ENTRY_SHEET.ev, page.ctx.ENTRY_SHEET.step, page.calls.at(-1)], [null, 1, 'paint']);
/* the sheet's own screens (saved, refused) are never redrawn by this file */
page.picked();
page.ctx.ENTRY_SHEET.saved = {};
page.calls.length = 0;
page.ctx.enPaint();
page.ctx.enPaint2();
assert.deepStrictEqual(page.calls, ['paint', 'paint2']);
/* W2-113: a journal says what it really still lacks: equal sums without a note were told "must be equal", so nobody knew why Save stayed grey */
const linesSource = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-entry-lines.js'), 'utf8');
const totals = linesSource.match(/function enSideMinor\([\s\S]*?\n}/)[0] + '\n' + linesSource.match(/function enSidesDiffer\([\s\S]*?\n}/)[0];
const said = (note, debit, credit) => {
  const journal = sheet();
  Object.assign(journal.ctx, { bkCur: () => 'AUD', bkMoneyMinor: (words) => Number(words) * 100, CBUiMoney: { sumMinor: (values) => values.reduce((all, value) => all + value, 0) } });
  vm.runInContext(totals, journal.ctx);
  journal.ctx.enOpen({ kind: 'journal', after: () => {} });
  Object.assign(journal.ctx.ENTRY_SHEET, { ev: { kind: 'journal' }, events: [{}], v: { narration: note }, lines: [{ code: '1500', side: 'dr', amt: debit }, { code: '2010', side: 'cr', amt: credit }] });
  journal.ctx.enPaint();
  return journal.nodes.enx_answer.innerHTML;
};
assert.ok(said('', '5000', '4000').includes('Debit and credit must be equal.'), 'unequal: said');
assert.ok(said('', '5000', '5000').includes('Write what this journal is for.'), 'equal, no note: the note is asked for');
assert.ok(!said('Loan', '5000', '5000').includes('must be equal'), 'equal, with a note: nothing is lacking');
console.log('newentry-page: ok');
