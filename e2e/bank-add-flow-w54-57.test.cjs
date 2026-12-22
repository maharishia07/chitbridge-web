'use strict';
// @type: unit
/**
 * bank-add-flow-w54-57.test.cjs - the walk of 3 Dec (AU shop, two bank lines added): W-54 one confirm, W-55 a sheet never stays over another view, W-57 one "Added", one "recorded", no false line number.
 *
 * OWNS      the proof, both directions, that (1) the Add press posts without a second "Add n entries?" popup; (2) the Accounts page closes its sheet on a view change and on every way the dialog closes,
 *           and does NOT close it when the same view repaints; (3) a posted line's result adds no second "Added" tag (a held line still says so, a refusal still says why); (4) a posted entry's "From bank line N"
 *           names a number only when the api sent the statement row (place) - the ref's ordinal ("-1") is not a row; an accepted link keeps its real row; (5) "recorded" is printed once on a row.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-add-flow-w54-57.test.cjs
 * FLOW      read the real files, cut the functions out and run them with stand-ins (no browser) -> each fix asserted, and the old behaviour asserted absent
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const { pageText } = require('./lib/page-text.cjs');
const pub = (rel) => fs.readFileSync(path.join(__dirname, '..', 'public', rel), 'utf8');
let ran = 0;
const ok = (name, fn) => { fn(); ran++; console.log('ok  ' + name); };

/* 1 · W-54 */
const sheet = pub('app/cap-bank-sheet.js');
const add = /async function bkshAdd\(btn\) \{[\s\S]*?\n\}\r?\n/.exec(sheet)[0];
ok('W-54: the Add press asks nothing a second time (no CBAction.ask in bkshAdd) and still refuses an empty press', () => {
  assert(!/CBAction\.ask/.test(add), 'a second confirm came back');
  assert(/noFigures/.test(add) && /BKSH\.posting/.test(add) && /[pP]ostReady/.test(add));
});

/* 2 · W-55 */
const acc = pageText('accounts.html');
const chromeCut = /let chromeView = null;[\s\S]*?\nfunction chrome\(view\) \{[\s\S]*?\n\}\r?\n/.exec(acc);
ok('W-55: chrome() closes the sheet when the view CHANGES, not when the same view repaints', () => {
  assert(chromeCut, 'chrome() carries the view memory');
  let closed = 0;
  const ctx = { MENU_VIEWS: [['bank', 'Bank'], ['daybook', 'Day book']], window: {}, document: { body: { classList: { toggle() {}, remove() {} } } }, $: () => ({}), navPaint() {}, TITLES: {}, KURAL_OF: {}, chromeAddress() {}, seatTabsPaint() {}, closeModal: () => closed++ };
  vm.createContext(ctx);
  vm.runInContext(chromeCut[0] + ';this.chrome=chrome;', ctx);
  ctx.chrome('bank'); ctx.chrome('bank'); assert.strictEqual(closed, 0, 'a repaint of the same view must keep the sheet');
  ctx.chrome('daybook'); assert.strictEqual(closed, 1, 'a move to another view closes it');
});
ok('W-55: however the dialog closes it holds nothing (close event clears it)', () => {
  assert(/getElementById\('acc_sheet'\)\.addEventListener\('close'/.test(acc));
});

/* 3 · W-57 one Added */
const parts = pub('app/bank-preview-ui-parts.js');
const note = /function resultNote\(ctx, item, result\) \{[\s\S]*?\n  \}\r?\n/.exec(parts)[0];
const run = vm.runInNewContext('(' + note.replace('function resultNote', 'function') + ')', {});
const ctx3 = { tag: (kind, words) => kind + ':' + words, cfg: { addedWords: 'Added to your books' }, whichBillBox: () => 'bill', whichAccountBox: () => 'acct' };
ok('W-57: a posted line adds no second "Added" (its state tag says it); held and refused still speak', () => {
  assert.strictEqual(run(ctx3, {}, { ok: true }), '');
  assert.strictEqual(run(ctx3, {}, { ok: true, held: 1 }), 'ok:Sent to the owner to approve');
  assert.strictEqual(run(ctx3, {}, { ok: false, why: 'closed month' }), 'bad:Not added: closed month');
});

/* 4 · W-57 line number, 5 · recorded once */
const root = { document: { getElementById() { return null; } }, sessionStorage: { setItem() {} }, tx: (t) => t };
root.window = root;
vm.runInNewContext(pub('app/books-acting.js'), root);
ok('W-57: a posted entry names a bank line number only when the api sent the statement row', () => {
  const words = (line) => root.CBBooksActing.bankLineWords(line, (d) => d);
  assert.strictEqual(words({ via: 'posted', line_no: 1 }), 'From a bank line', 'the ref ordinal (-1) is not a row: two lines both said line 1');
  assert.strictEqual(words({ via: 'posted', line_no: 1, place: 2 }), 'From bank line 2');
  assert(/line 7/.test(words({ via: 'accepted', line_no: 7, file_name: 'a.csv' })), 'an accepted link keeps its real row');
});
const books = pub('app/cap-books.js');
const line = /function bkBankLineRecorded\(e\) \{[\s\S]*?\n\}\r?\n/.exec(books)[0] + /function bkBankLineHTML\(e\) \{[\s\S]*?\n\}\r?\n/.exec(books)[0];
ok('W-57: "recorded" is printed once: the bank-line part drops it when the Bill cell already printed it', () => {
  const mk = (printed) => {
    const c = { esc: String, txf: (t, o) => t.replace(/\{(\w+)\}/g, (m, k) => o[k]), bkTime: () => '12:30 pm', bkQuiet() {}, CBLocale: { date: () => '03 Dec' }, tx: (t) => t, bkDate: (d) => d, CBBooksActing: { bankLineWords: () => 'From a bank line' }, bkRecordedHTML: () => (printed ? ' recorded 03 Dec' : '') };
    vm.createContext(c); vm.runInContext(line + ';this.f=bkBankLineHTML;', c); return c.f({ entry_no: 'X', posting_date: '2026-12-03', recorded_at: '2026-12-03T07:00:00Z', bank_line: { via: 'posted' } });
  };
  assert(!/recorded/.test(mk(true)), 'printed twice');
  assert(/recorded 03 Dec/.test(mk(false)), 'an entry the Bill cell did not date keeps the bank line time');
});
console.log('\n  ' + ran + ' passed');
