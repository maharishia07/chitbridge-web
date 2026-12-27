/* tests/ad-f02-bank-add-ready.test.cjs — Walk AD AD-F-02 (21 Nov): the page's Add button counts the lines READY, not the lines still to go; with none ready it is greyed with a sentence.
 * HAND-COMPUTED  4 lines to go, 0 ready -> greyed "Add to your books" + the sentence (never "Add 4 lines"); 4 to go, 2 ready -> "Add 2 lines to your books", live; 1 ready -> "Add 1 line to your books".
 * OWNS the offline guard of bankPrimaryHtml in public/app/cap-bank.js.   CARD 16-finance/bank-reconciliation */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const text = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank.js'), 'utf8').split('\r\n').join('\n');
/* the Add button's readiness half lives in cap-bank-opening.js since ACC-518 (#1128: bankAddReadyHtml, bankAddBlocker, bankCanOpenSheet, bankSeatRefusal); bankPrimaryHtml stays in cap-bank.js */
const opening = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-opening.js'), 'utf8').split('\r\n').join('\n');
const fn = (name) => { const src = text.indexOf('function ' + name + '(') >= 0 ? text : opening; const at = src.indexOf('function ' + name + '('); return src.slice(at, src.indexOf('\n}\n', at) + 2); };
const line = (name) => { const at = text.indexOf('const ' + name + ' ='); return text.slice(at, text.indexOf('\n', at) + 1); };
let ready = 0;
const ctx = {
  tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]), txn: (one, many, n) => (n === 1 ? one : many).replace('{count}', n),
  bkbE: (s) => s, BANK_PAGE: { text: 'csv' }, bkbReadOnly: () => false, bkbMayAct: () => true, bkbSeatNoPrimary: () => '', bankOpeningFacts: () => null, bankSheetOpen: () => {},
  bkbCount: () => 4, bankLineCounts: () => ({ toAdd: 4, held: true }), bkbReadyCount: () => ready, bankStoreGreySign: () => '', bkbToAnswer: () => 0
};
vm.createContext(ctx);
vm.runInContext(line('bankSignNext') + fn('bankPrimaryHtml') +fn('bankPrimaryGreyed') + fn('bankAddButton') + fn('bankCanOpenSheet') + fn('bankSeatRefusal') + fn('bankCheckBlocker') + fn('bankAddBlocker') + fn('bankAnswerButton') + fn('bankAnswerNextHtml') + fn('bankAddReadyHtml') + ';this.primary=bankPrimaryHtml;', ctx);
let pass = 0;
const ok = (name, f) => { f(); pass++; console.log('  ok   ' + name); };
ok('4 to go, 0 ready: greyed, with the sentence, no "Add 4"', () => {
  ready = 0;
  const html = ctx.primary({ nil: false });
  assert.ok(/disabled/.test(html) && /No line is ready to add yet/.test(html) && !/Add 4/.test(html), html);
});
ok('4 to go, 2 ready: live, "Add 2 lines to your books"', () => {
  ready = 2;
  const html = ctx.primary({ nil: false });
  assert.ok(/Add 2 lines to your books/.test(html) && /onclick="bankAdd\(\)"/.test(html) && !/disabled/.test(html), html);
});
ok('1 ready: "Add 1 line to your books"', () => { ready = 1; assert.ok(/Add 1 line to your books/.test(ctx.primary({ nil: false }))); });
ok('bkbReadyCount reads the controller\'s count when it is there, else the lines to go', () => {
  const c2 = { bankLineCounts: () => ({ toAdd: 4, held: !!c2.BKSH.ctl, ready: c2.BKSH.ctl ? c2.BKSH.ctl.readyCount(true) : 0 }), BKSH: { ctl: { readyCount: () => 0 }, key: 'k' }, bkshKey: () => 'k' };
  vm.createContext(c2);
  vm.runInContext(line('bkbReadyCount') + ';this.r=bkbReadyCount;', c2);
  assert.strictEqual(c2.r(), 0);
  c2.BKSH.ctl = null;
  assert.strictEqual(c2.r(), 4);
});
/* FIN-155 (walk BB-P2-2): no line ready and lines need an answer: the one primary is "Answer the N lines" (the summary's own press), never a greyed Add; a seat that may not post, or a held Add, keeps the greyed one */
Object.assign(ctx, { bkbToAnswer: () => 2, bkbSeatNoPost: () => '', bankTraverseKeys: () => ['a', 'b'] });
vm.runInContext(fn('bankSummaryNextWords'), ctx);
ok('0 ready, 2 need an answer: the primary is "Answer the 2 lines"', () => {
  ready = 0;
  const html = ctx.primary({ nil: false });
  assert.ok(/Answer the 2 lines/.test(html) && /onclick="bankTraverseAnswer\(\)"/.test(html) && /class="pri bk-primary"/.test(html) && !/disabled|No line is ready/.test(html), html);
});
ok('a seat that may not post, and a held Add, keep the greyed button', () => {
  ready = 0;
  ctx.bkbSeatNoPost = () => 'no';
  assert.ok(/No line is ready to add yet/.test(ctx.primary({ nil: false })));
  ctx.bkbSeatNoPost = () => '';
  ctx.bankOpeningFacts = () => ({ offer: { figure: 'A$1.00', start: '1 Dec' } });
  assert.ok(!/Answer the/.test(ctx.primary({ nil: false })));
});
console.log('\n' + pass + ' passed');
