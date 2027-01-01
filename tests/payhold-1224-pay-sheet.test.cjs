/* tests/payhold-1224-pay-sheet.test.cjs: payhold-1224 (rehearse2-1224 P1; the owner, 24 Dec 2026: "a dispute holds the bill from payment"). The Pay sheet opens with what is
 * payable NOW, in the server's own figure (the preview's apply_minor for the dues total), says the held part in the server's own sentence, and never works either out itself.
 * HAND CASES (Harbourline Cafe, AUD, demo5 seed rb24):
 *   Quillfield Studio: one bill S-C12 880.00, in dispute. Dues row: balance -880.00, disputed 880.00. Opens with NO amount, "A$880.00 is held by a dispute on S-C12 and is not offered", the bill greyed, no question.
 *   Tallowood Wholesale: W-C11 1,100.00 + W-C12 1,100.00 (in dispute). Dues row: balance -2,200.00. Opens at 1,100.00 (a second read for 1,100.00), "A$1,100.00 settles 1 bill · A$1,100.00 is held … on W-C12 and is not offered".
 *   Resolved (nothing held): Quillfield opens at 880.00 at once, one read, no held sentence.
 *   A door whose row carries no disputed figure (the CRM record): the box is corrected by the first answer all the same.
 *   Record with every bill on screen held sends the payment as meant for bills (the server asks, W1 names the dispute); a Receive sheet is not touched by this rule.
 *   A typed amount is the person's: the opening answer never overwrites it. An older answer (no apply_minor: a reader who may not see costs) keeps the dues figure.
 * Red first: on develop the box opens at 880.00 / 2,200.00 and the line says "stays with … as an advance". CI / a booked box only. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books.js'), 'utf8');
const moved = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-pay-into.js'), 'utf8'); /* the band's question (payBandAsk) stands here */
function part(name) { const from = src.indexOf('function ' + name + '(') >= 0 ? src : moved, at = from.indexOf('function ' + name + '('); assert.ok(at >= 0, 'found ' + name); return from.slice(at, from.indexOf('\n}\n', at) + 3); }
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + String(e.message).split('\n')[0]); } };
const text = (minor) => (minor / 100).toFixed(2);
const PARTS = ['payOpenTotal', 'payOpenFill', 'payPrefill', 'payPreBills', 'payPreviewLanded', 'payOpeningAnswered', 'payOpeningIsAsked', 'payOpeningFill', 'payNothingPayable', 'payAmountAsked', 'payPreviewSoon', 'payBandAsk', 'payOpenWarnings', 'payIntent', 'payAdvanceMeant',
  'payBillsCurrency', 'payAllocSums', 'payLeftOf', 'payAllocWords', 'payLeftSaid', 'payLeftNote', 'payLeftWithHeld', 'payLeftPaint'];

/** a Pay sheet for one supplier with the server's answers by amount asked; the reads are run by hand (no timers, no network) */
function sheet(name, answers) {
  const nodes = { pay_amt: { value: '' }, pay_mode: { value: 'cash' }, pay_left: { textContent: '', style: {} }, pay_why: { textContent: '' } };
  const page = { nodes, asked: [], paints: 0, timers: 0 };
  const sb = { PAY_FORM: { kind: 'supplier', name, ack: [], preview: null }, payTimer: null,
    document: { getElementById: (id) => nodes[id] || null }, clearTimeout() {}, setTimeout() { page.timers++; return 1; },
    tx: (words) => words, txf: (words, values) => String(words).replace(/\{(\w+)\}/g, (m, key) => values[key]), txn: (one, many, n, values) => String(n === 1 ? one : many).replace(/\{(\w+)\}/g, (m, key) => (key === 'count' ? n : values[key])),
    bkMoney: (minor) => 'A$' + text(minor).replace(/\B(?=(\d{3})+(?!\d))/g, ','), bkMinorText: text, bkMoneyRead: (id) => { const typed = parseFloat(String(nodes[id].value).replace(/,/g, '')); return typed > 0 ? Math.round(typed * 100) : NaN; },
    payNameAdopt() {}, payModePaint() {}, payMode: () => nodes.pay_mode.value, payTitleFromReply() {}, payPaint() { page.paints++; sb.payLeftPaint(); },
    payAllocs: () => ((sb.PAY_FORM.preview && sb.PAY_FORM.preview.proposal) || []).map((row) => ({ against_ref: row.against_ref, amount_minor: row.apply_minor || 0, open_minor: row.open_minor, disputed: !!row.disputed })),
    payPreview() { const amount = sb.payAmountAsked(); if (!(amount > 0)) return; page.asked.push(amount); const reply = answers[amount]; assert.ok(reply, 'the stand-in has an answer for ' + amount); sb.payPreviewLanded(reply, amount); } };
  sb.window = sb; sb.ui = { words: (english) => english, escape: (words) => words, style() {} }; sb.CBLocale = { number: () => '1' };
  sb.CBMoney = require(path.join(__dirname, '..', 'public', 'engine', 'money.js'));
  vm.createContext(sb);
  for (const file of ['ui-field.js', 'ui-money.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8'), sb);
  const kindSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'day-book-kind.js'), 'utf8');
  vm.runInContext(kindSrc.slice(kindSrc.indexOf('function docWordOfSide('), kindSrc.indexOf('\n}\n', kindSrc.indexOf('function docWordOfSide(')) + 3), sb);
  vm.runInContext(PARTS.map(part).join('\n'), sb);
  /** open as the doors do: the dues row's total handed to payOpenFill, then the queued read run */
  page.open = (due, viaCrmDoor) => { sb.payOpenFill('supplier', due, viaCrmDoor ? sb.payOpenTotal('supplier', due) : null, null); page.atOnce = nodes.pay_amt.value; sb.payPreview(); return page; };
  page.sb = sb;
  return page;
}
const bill = (no, open, apply, disputed) => ({ against_ref: 'ref-' + no, bill_no: no, due_date: '2026-12-28', open_minor: open, due_minor: open, apply_minor: apply, disputed });
const answer = (proposal, apply, onAccount, held, words) => ({ currency: 'AUD', bills_currency: 'AUD', party: { name: 'x' }, open_minor: proposal.reduce((sum, row) => sum + row.open_minor, 0), proposal, apply_minor: apply, on_account_minor: onAccount, held: held || null, warnings: [], words: words || '' });
const HELD_880 = { minor: 88000, bills: [{ against_ref: 'ref-S-C12', bill_no: 'S-C12', open_minor: 88000 }], said: 'A$880.00 is held by a dispute on S-C12', words: 'A$880.00 is held by a dispute on S-C12 and is not offered' };
const HELD_1100 = { minor: 110000, bills: [{ against_ref: 'ref-W-C12', bill_no: 'W-C12', open_minor: 110000 }], said: 'A$1,100.00 is held by a dispute on W-C12', words: 'A$1,100.00 is held by a dispute on W-C12 and is not offered' };
const QUILL = { 88000: answer([bill('S-C12', 88000, 0, true)], 0, 88000, HELD_880, 'A$880.00 stays with Quillfield Studio as an advance') };
QUILL[88000].warnings = [{ code: 'nothing_owed', over_minor: 88000, words: 'Nothing is payable to Quillfield Studio now: A$880.00 is held by a dispute on S-C12.' }];
const TALLOW = { 220000: answer([bill('W-C11', 110000, 110000, false), bill('W-C12', 110000, 0, true)], 110000, 110000, HELD_1100), 110000: answer([bill('W-C11', 110000, 110000, false), bill('W-C12', 110000, 0, true)], 110000, 0, HELD_1100, 'A$1,100.00 settles 1 bill') };

t('Quillfield (its only bill held): opens with NO amount, the held sentence, the bill on screen and no question', () => {
  const page = sheet('Quillfield Studio', QUILL).open({ balance_minor: -88000, disputed_minor: -88000 });
  assert.strictEqual(page.atOnce, '', 'the row says part is in dispute: the box waits for the server, 880.00 is never shown');
  assert.strictEqual(page.nodes.pay_amt.value, '', 'nothing payable: no amount');
  assert.strictEqual(page.nodes.pay_left.textContent, 'A$880.00 is held by a dispute on S-C12 and is not offered');
  assert.ok(!/advance/.test(page.nodes.pay_left.textContent), 'the held money is not offered as an advance');
  assert.deepStrictEqual(page.asked, [88000], 'ONE read: the dues figure asked of the server');
  assert.strictEqual(page.sb.PAY_FORM.preview.proposal.length, 1, 'the held bill stays on screen (greyed by its disputed flag)');
  assert.deepStrictEqual(Array.from(page.sb.PAY_FORM.preview.warnings), [], 'no amount typed: no question in the band yet');
});
t('Tallowood (one of two held): opens at 1,100.00, read again for that amount; "settles 1 bill" and the held sentence, no advance', () => {
  const page = sheet('Tallowood Wholesale', TALLOW).open({ balance_minor: -220000, disputed_minor: -110000 });
  assert.strictEqual(page.atOnce, '', '2,200.00 is never shown');
  assert.strictEqual(page.nodes.pay_amt.value, '1100.00');
  assert.deepStrictEqual(page.asked, [220000, 110000], 'the dues figure, then the payable amount');
  assert.strictEqual(page.nodes.pay_left.textContent, 'A$1,100.00 settles 1 bill · A$1,100.00 is held by a dispute on W-C12 and is not offered');
});
t('a door whose row carries no disputed figure (the CRM record) is corrected by the first answer all the same', () => {
  const quill = sheet('Quillfield Studio', QUILL).open({ balance_minor: -88000 }, true);
  assert.strictEqual(quill.nodes.pay_amt.value, '');
  assert.strictEqual(quill.nodes.pay_left.textContent, 'A$880.00 is held by a dispute on S-C12 and is not offered');
  const tallow = sheet('Tallowood Wholesale', TALLOW).open({ balance_minor: -220000 }, true);
  assert.strictEqual(tallow.nodes.pay_amt.value, '1100.00');
});
t('resolved (nothing held): opens at 880.00 AT ONCE, one read, "settles 1 bill", no held sentence', () => {
  const freed = { 88000: answer([bill('S-C12', 88000, 88000, false)], 88000, 0, null, 'A$880.00 settles 1 bill') };
  const page = sheet('Quillfield Studio', freed).open({ balance_minor: -88000, disputed_minor: 0 });
  assert.strictEqual(page.atOnce, '880.00', 'filled before the server answers, as before');
  assert.strictEqual(page.nodes.pay_amt.value, '880.00');
  assert.deepStrictEqual(page.asked, [88000]);
  assert.strictEqual(page.nodes.pay_left.textContent, 'A$880.00 settles 1 bill');
});
t('a typed amount is the person\'s: 880.00 typed against the held bill keeps the box, and the server\'s question stands with the held sentence', () => {
  const page = sheet('Quillfield Studio', QUILL).open({ balance_minor: -88000, disputed_minor: -88000 });
  page.nodes.pay_amt.value = '880.00';
  page.sb.payPreviewSoon(); /* the Amount box's own call */
  page.sb.payPreview();
  assert.strictEqual(page.nodes.pay_amt.value, '880.00', 'not overwritten');
  assert.strictEqual(page.sb.PAY_FORM.preview.warnings[0].code, 'nothing_owed', 'the server asks, the dispute named: the band is up and Record waits');
  assert.strictEqual(page.nodes.pay_left.textContent, 'A$880.00 is held by a dispute on S-C12 and is not offered', 'while the server asks, the line says what is held and never states the advance as a fact');
  assert.strictEqual(page.sb.payBandAsk(page.sb.PAY_FORM),'Pay {amt} anyway?', 'the band asks "anyway", never "again"');
});
t('Record can never turn held money into a silent advance: with every bill on screen held, the payment is sent as meant for bills, so the SERVER asks', () => {
  const page = sheet('Quillfield Studio', QUILL).open({ balance_minor: -88000, disputed_minor: -88000 });
  page.nodes.pay_amt.value = '880.00'; /* typed, Record pressed before the next read lands: the opening state is still on screen (no warnings, every Apply box 0) */
  assert.deepStrictEqual(Array.from(page.sb.PAY_FORM.preview.warnings), []);
  assert.strictEqual(page.sb.payIntent(true).allocate, 'oldest_first', 'not "none": the server raises W1 with the dispute named, nothing posts unasked');
  const tallow = sheet('Tallowood Wholesale', TALLOW).open({ balance_minor: -220000, disputed_minor: -110000 });
  tallow.sb.PAY_FORM.preview.proposal.forEach((row) => { row.apply_minor = 0; }); /* the person cleared the one free bill: an advance on purpose, as before */
  assert.strictEqual(tallow.sb.payIntent(true).allocate, 'none');
  page.sb.PAY_FORM.heldByDispute = null; /* a Receive sheet: the server answers held null, so every invoice disputed and every box 0 is an advance on purpose, as before */
  assert.strictEqual(page.sb.payIntent(true).allocate, 'none', 'the Receive side is not touched by this rule');
});
t('payables only: a Receive sheet opens with the dues figure as before, even when the answer marks an invoice disputed', () => {
  const page = sheet('Corner Cafe', { 33000: answer([bill('INV-9', 33000, 0, true)], 0, 33000, null) });
  page.sb.PAY_FORM.kind = 'customer';
  page.sb.payOpenFill('customer', { balance_minor: 33000, disputed_minor: 33000 }, null, null);
  assert.strictEqual(page.nodes.pay_amt.value, '330.00', 'filled at once: the row\'s disputed figure does not make a receipt wait');
  page.sb.payPreview();
  assert.strictEqual(page.nodes.pay_amt.value, '330.00', 'and the answer does not lower it');
});
t('an answer that does not say the figure (a reader who may not see costs) keeps the dues figure; so does a customer whose disputed invoice still takes its receipt', () => {
  const blind = { 88000: Object.assign(answer([bill('S-C12', null, null, true)], null, null, null), { cost_hidden: true }) };
  assert.strictEqual(sheet('Quillfield Studio', blind).open({ balance_minor: -88000, disputed_minor: -88000 }).nodes.pay_amt.value, '880.00');
  const unmarked = { 88000: answer([bill('S-C12', 88000, 88000, false)], 88000, 0, null) };
  assert.strictEqual(sheet('Quillfield Studio', unmarked).open({ balance_minor: -88000, disputed_minor: -88000 }).nodes.pay_amt.value, '880.00');
});
t('nothing is worked out in the browser: the opening functions hold no subtraction and no sum, the figure is the answer\'s apply_minor', () => {
  for (const name of ['payOpeningAnswered', 'payOpeningIsAsked', 'payOpeningFill', 'payNothingPayable', 'payAmountAsked']) assert.ok(!/[^=!<>]\s-\s|\.reduce\(|sumMinor|diffWhole/.test(part(name).replace(/\/\*[\s\S]*?\*\//g, '')), name + ' does no money arithmetic');
  assert.ok(/reply\.apply_minor/.test(part('payOpeningFill')));
  assert.ok(/PAY_FORM\.heldByDispute\.words/.test(part('payLeftWithHeld')), 'the held sentence is the server\'s own words');
});
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
