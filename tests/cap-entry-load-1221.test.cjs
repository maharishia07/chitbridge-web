/* cap-entry-load-1221.test.cjs — T1: the ＋ Entry sheet (public/app/cap-entry.js, 1028 lines) LOADED and its main paths CALLED (21 Dec 2026, cov-guardonly-1221)
 * OWNS      one vm load of the script under its real file name and hand-worked answers for: the server's events normalised for the page, the steps and which field sits on which, when a step is ready,
 *           the item lines of a debit note and how they are sent, the Save gate, the preview's lines and verdict, the pick lists, the denial reading, the reverse question.
 * CALLED BY the web CI run (node tests/cap-entry-load-1221.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network, no clock: every expected value is a literal worked by hand, never what the script printed.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
assert.deepStrictEqual = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));
const ROOT = path.resolve(__dirname, '..');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (minor, cur) => (cur ? cur + ' ' : '') + (minor / 100).toFixed(2);
function load(extra) {
  const file = path.join(ROOT, 'public', 'app', 'cap-entry.js');
  const box = { console, esc, tx: (s) => s, txf: (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v && v[k] != null ? v[k] : '')) };
  box.window = box; box.globalThis = box; Object.assign(box, extra || {});
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(file, 'utf8'), box, { filename: file });
  return box;
}

(async () => {
  await say('cap-entry: the server\'s events become the sheet\'s, only those the sheet can preview, and an opener\'s kind is known or not', () => {
    const b = load();
    const e = b.enNorm({ kind: 'paid_bill', band: 'paid', words: 'Paid a bill', icon: 'receipt' });
    assert.deepStrictEqual([e.id, e.label, e.group, e.icon, e.fields], ['paid_bill', 'Paid a bill', 'Paid', '🧾', []]);
    const f = b.enNorm({ kind: 'x', label: 'L', group: 'G', icon: 'zz' });
    assert.deepStrictEqual([f.label, f.group, f.icon], ['L', 'G', 'zz']);
    assert.strictEqual(b.enNorm({ kind: 'y' }).icon, '＋');
    assert.strictEqual(b.enNorm({ kind: 'y' }).label, 'y');
    assert.deepStrictEqual(b.enOfferedEvents({ events: [{ kind: 'a' }, { kind: 'b', preview: false }, { kind: 'c', route: '/x' }] }).map((x) => x.id), ['a']);
    assert.deepStrictEqual(b.enOfferedEvents(null), []);
    b.EN.events = [{ id: 'a' }];
    assert.strictEqual(b.enPresetKnown({ kind: 'a' }), true);
    assert.strictEqual(b.enPresetKnown({ kind: 'z' }), false);
    assert.strictEqual(b.enPresetKnown(null), false);
    const fn = () => 1;
    assert.strictEqual(b.enAfterOf({ after: fn }), fn);
    assert.strictEqual(b.enAfterOf({ after: 'x' }), null);
    assert.strictEqual(b.enKind({ kind: 'pick', pick: 'ledger' }), 'ledger');
    assert.strictEqual(b.enKind({ kind: 'pick', pick: 'mode' }), 'pick');
    assert.strictEqual(b.enKind({ kind: 'amount' }), 'amount');
  });
  await say('cap-entry: who may not post is said in the server\'s words; a failed read is a denial for a 403 and words for anything else', () => {
    const b = load({ bkWhy: (e, d) => d });
    b.enReadDenial({ may: { post: { ok: false, why: 'View only' } } });
    assert.deepStrictEqual([b.EN.deniedWhy, b.EN.denied], ['View only', true]);
    b.EN.denied = false;
    b.enReadDenial({ may: { post: { ok: true } } });
    assert.deepStrictEqual([b.EN.deniedWhy, b.EN.denied], [null, false]);
    b.enReadDenial(null);
    assert.strictEqual(b.EN.deniedWhy, null);
    /* an acting adviser posts through the actions door: not stopped here */
    const adv = load({ CBBooksActing: { isAdviser: () => true } });
    adv.enReadDenial({ may: { post: { ok: false, why: 'x' } } });
    assert.deepStrictEqual([adv.EN.deniedWhy, adv.EN.denied], [null, false]);
    b.enOpenFailed({ status: 403 });
    assert.strictEqual(b.EN.denied, true);
    const c = load({ bkWhy: (e, d) => d });
    c.enOpenFailed({ message: 'Not allowed here' });
    assert.strictEqual(c.EN.denied, true);
    const d = load({ bkWhy: (e, d2) => d2 });
    d.enOpenFailed({ status: 500, message: 'boom' });
    assert.deepStrictEqual([d.EN.denied, d.EN.err], [false, 'Could not be read']);
  });
  await say('cap-entry: fields sit on step 2 (who / what) or 3 (how much, when) unless a field names its own; the dots light up to the current step', () => {
    const b = load();
    assert.deepStrictEqual(b.enFields(2), []);
    assert.deepStrictEqual(b.enSteps(), [1, 2, 3, 4]);
    b.EN.ev = { kind: 'paid', fields: ['party', 'amount', { key: 'm', kind: 'pick', pick: 'mode' }, { key: 'lp', kind: 'pick', pick: 'ledger' }, { key: 'd', kind: 'date' }, { key: 's', kind: 'text', step: 2 }] };
    assert.deepStrictEqual(b.enFields(2).map((x) => x.key), ['party', 'lp', 's']);
    assert.deepStrictEqual(b.enFields(3).map((x) => x.key), ['amount', 'm', 'd']);
    assert.deepStrictEqual(b.enSteps(), [1, 2, 3, 4]);
    b.EN.ev = { kind: 'paid', fields: ['amount'] };
    assert.deepStrictEqual(b.enSteps(), [1, 3, 4]);
    assert.strictEqual(b.enStepWord(3), 'How much, when, on what paper?');
    assert.strictEqual(b.enStepWord(2), 'With whom / what?');
    b.EN.ev = { kind: 'journal', fields: [] };
    assert.strictEqual(b.enStepWord(2), 'Which lines?');
    assert.strictEqual(b.enStepWord(3), 'When, on what paper?');
    assert.strictEqual(b.enStepWord(4), 'Check and save');
    assert.strictEqual(b.enIsJournal(), true);
    b.EN.step = 2;
    /* a journal has no step 2: steps are 1 · 3 · 4, so at step 2 only the first is lit */
    assert.strictEqual(b.enDotsHTML(), '<i class="on"></i><i class=""></i><i class=""></i>');
    b.EN.saved = { id: 1 };
    assert.strictEqual(b.enDotsHTML(), '');
    b.EN.saved = null; b.EN.denied = true;
    assert.strictEqual(b.enDotsHTML(), '');
  });
  await say('cap-entry: a step is ready only when each field has what it needs (date not refused, amount typed, cheque number for a cheque, a required document number)', () => {
    const b = load();
    assert.strictEqual(b.enFieldReady({ kind: 'date', key: 'date' }), false);
    b.EN.v.date = '2026-12-01';
    assert.strictEqual(b.enFieldReady({ kind: 'date', key: 'date' }), true);
    b.EN.dateRef = [{ code: 'PERIOD_LOCKED' }];
    assert.strictEqual(b.enFieldReady({ kind: 'date', key: 'date' }), false);
    b.EN.dateRef = null;
    b.EN.v.amount = '  ';
    assert.strictEqual(b.enFieldReady({ kind: 'amount', key: 'amount' }), false);
    b.EN.v.amount = '12.50';
    assert.strictEqual(b.enFieldReady({ kind: 'amount', key: 'amount' }), true);
    assert.strictEqual(b.enFieldReady({ kind: 'paid_by', key: 'paid_by' }), false);
    b.EN.v.paid_by = 'cheque';
    assert.strictEqual(b.enFieldReady({ kind: 'paid_by', key: 'paid_by' }), false);
    b.EN.v.cheque_no = '000123';
    assert.strictEqual(b.enFieldReady({ kind: 'paid_by', key: 'paid_by' }), true);
    b.EN.v.paid_by = 'cash';
    delete b.EN.v.cheque_no;
    assert.strictEqual(b.enFieldReady({ kind: 'paid_by', key: 'paid_by' }), true);
    assert.strictEqual(b.enFieldReady({ kind: 'doc_no', key: 'doc_no', required: true }), false);
    assert.strictEqual(b.enFieldReady({ kind: 'doc_no', key: 'doc_no' }), true);
    assert.strictEqual(b.enFieldReady({ kind: 'photo', key: 'photo' }), true);
    assert.strictEqual(b.enFieldReady({ kind: 'text', key: 'who', required: false }), true);
    assert.strictEqual(b.enFieldReady({ kind: 'text', key: 'who' }), false);
    b.EN.v.who = 'Sri';
    assert.strictEqual(b.enFieldReady({ kind: 'text', key: 'who' }), true);
    b.EN.ev = { kind: 'paid', fields: [{ key: 'amount', kind: 'amount' }, { key: 'date', kind: 'date' }] };
    assert.strictEqual(b.enStepReady(3), true);
    b.EN.v.amount = '';
    assert.strictEqual(b.enStepReady(3), false);
    assert.strictEqual(b.enStepReady(2), true);
  });
  await say('cap-entry: a journal needs two lines with amounts; a debit note needs named, counted, rated item lines, sent as numbers', () => {
    const b = load({ document: { getElementById: (id) => (id === 'en_next' ? node : null) } });
    var node = { disabled: false };
    b.EN.ev = { kind: 'journal', fields: [] };
    b.EN.lines = [{ code: '1100', amt: '5' }];
    assert.strictEqual(b.enLinesReady(), false);
    b.EN.lines = [{ code: '1100', amt: '5' }, { code: '4000', amt: '5' }];
    assert.strictEqual(b.enLinesReady(), true);
    b.EN.lines = [{ code: '1100', amt: '5' }, { code: '4000', amt: ' ' }];
    assert.strictEqual(b.enLinesReady(), false);
    b.EN.lines = [{ code: '', amt: '5' }, { code: '4000', amt: '5' }];
    assert.strictEqual(b.enLinesReady(), false);
    b.EN.ev = { kind: 'debit_note', fields: [] };
    b.EN.items = [];
    assert.strictEqual(b.enLinesReady(), false);
    assert.deepStrictEqual(b.enItemNew(), { name: '', qty: '', unit_price: '', gst_rate: '' });
    assert.strictEqual(b.enItemFilled({ name: 'Tea', qty: '2', unit_price: '1.5' }), true);
    assert.strictEqual(b.enItemFilled({ name: ' ', qty: '2', unit_price: '1.5' }), false);
    assert.strictEqual(b.enItemFilled({ name: 'Tea', qty: '', unit_price: '1.5' }), false);
    assert.strictEqual(b.enItemFilled({ name: 'Tea', qty: 'x', unit_price: '1.5' }), false);
    assert.strictEqual(b.enItemFilled({ name: 'Tea', qty: '2', unit_price: '' }), false);
    b.EN.items = [{ name: ' Tea ', qty: '2', unit_price: '1.5', gst_rate: '' }, { name: 'Rice', qty: '1', unit_price: '3', gst_rate: '10' }];
    assert.strictEqual(b.enLinesReady(), true);
    assert.deepStrictEqual(b.enItemsBody(), [{ name: 'Tea', qty: 2, unit_price: 1.5, gst_rate: 0 }, { name: 'Rice', qty: 1, unit_price: 3, gst_rate: 10 }]);
    /* typing into a line forgets the preview and enables Next only when the step is ready */
    b.EN.pv = { balanced: true };
    b.EN.step = 4;
    b.enItem(0, 'qty', '3');
    assert.deepStrictEqual([b.EN.items[0].qty, b.EN.pv, node.disabled], ['3', null, false]);
  });
  await say('cap-entry: Save is open only on a balanced preview with no refusal; the verdict and each preview line say what the server said', () => {
    const b = load({ CBList: { nextRow: (cells) => '[' + cells.join('|') + ']' }, bkMoney: money });
    assert.strictEqual(b.enCanSave(), false);
    b.EN.pv = { balanced: true, refusals: [] };
    assert.strictEqual(b.enCanSave(), true);
    b.EN.pvBusy = true;
    assert.strictEqual(b.enCanSave(), false);
    b.EN.pvBusy = false; b.EN.saving = true;
    assert.strictEqual(b.enCanSave(), false);
    b.EN.saving = false;
    b.EN.pv = { balanced: true, refusals: [{ code: 'X' }] };
    assert.strictEqual(b.enCanSave(), false);
    b.EN.pv = { balanced: false, refusals: [] };
    assert.strictEqual(b.enCanSave(), false);
    assert.ok(b.enBalanceHTML({ balanced: true }).includes('data-testid="en-balanced">✓ Both sides match'));
    assert.strictEqual(b.enBalanceHTML({ balanced: false, refusals: [{ code: 'D' }], lines: [] }), '');
    assert.ok(b.enBalanceHTML({ balanced: false, refusals: [], lines: [{}] }).includes('en-unbalanced') && b.enBalanceHTML({ balanced: false }).includes('The two sides do not match'));
    const line = b.enLineHTML({ code: '4000', name: 'Sales', rate: 10, cr_minor: 11000, type: 'tax', rule: 'GST 10%', party_name: 'Acme' }, 'AUD');
    assert.ok(line.includes('<span class="mono">4000</span> Sales 10% · Acme|') && line.includes('|AUD 110.00]') && line.includes('en-ptype-4000">tax') && line.includes('GST 10%'));
    const plain = b.enLineHTML({ code: '1100', name: 'Bank', dr_minor: 5050, type: '' }, 'AUD');
    assert.ok(plain.includes('Bank|AUD 50.50|]') && !plain.includes('%'));
  });
  await say('cap-entry: the pick lists the sheet asks (a pick set, payment modes in words, a debit note\'s reasons, the one dues list by side, the supplier\'s open bills)', () => {
    const BK = { dues: { a: { party_id: 'p1', side: 'supplier', name: 'Sri' }, b: { party_id: 'p2', side: 'customer', name: 'Acme' } } };
    const b = load({ BK, bkPartyLabel: (id, name) => name, bkBillNo: (no, ref) => no || ref, bkCur: () => 'AUD', bkMoney: money, payHasUpi: () => true });
    b.EN.picks = { mode: [{ role: 'cash', name: 'Cash' }, { code: '1500', name: 'Bank' }] };
    assert.deepStrictEqual(b.enOptions({ kind: 'pick', pick: 'mode' }), [{ v: 'cash', l: 'Cash' }, { v: '1500', l: 'Bank' }]);
    assert.deepStrictEqual(b.enOptions({ kind: 'pick', key: 'mode', options: ['cash', 'eft'] }), [{ v: 'cash', l: 'Cash' }, { v: 'eft', l: 'EFT' }]);
    assert.deepStrictEqual(b.enOptions({ kind: 'pick', key: 'reason', options: ['rate', 'weird'] }), [{ v: 'rate', l: 'Rate difference' }, { v: 'weird', l: 'weird' }]);
    assert.deepStrictEqual(b.enOptions({ key: 'l', kind: 'pick', pick: 'ledger', options: [{ code: '4000', label: 'Sales' }] }), [{ v: '4000', l: 'Sales' }]);
    assert.deepStrictEqual(b.enOptions({ kind: 'pick', pick: 'supplier' }), [{ v: 'p1', l: 'Sri' }]);
    assert.deepStrictEqual(b.enOptions({ kind: 'party' }).map((x) => x.v), ['p1', 'p2']);
    assert.deepStrictEqual(b.enOptions({ kind: 'amount' }), []);
    b.EN.accounts = [{ code: '1100' }, { code: '2000', role: 'ap' }];
    assert.deepStrictEqual([b.enShopLedger('1100'), b.enShopLedger(2000), b.enShopLedger('9')], [true, false, false]);
    b.EN.bills = { p1: [{ against_ref: 'A1', bill_no: 'B-1', due_date: '2026-12-01', open_minor: 5000 }, { bill_no: 'no ref' }], p2: [] };
    assert.deepStrictEqual(b.enBillOptions('p1'), [{ v: 'A1', l: 'B-1 · AUD 50.00 open' }]);
    assert.strictEqual(b.enBillOptions('p2'), null);
    assert.strictEqual(b.enBillOptions('nobody'), null);
    assert.deepStrictEqual(b.enPaidByFallback().map((x) => x.v), ['cash', 'bank', 'upi', 'cheque']);
    const noUpi = load({ payHasUpi: () => false });
    assert.deepStrictEqual(noUpi.enPaidByFallback().map((x) => x.v), ['cash', 'bank', 'cheque']);
  });
  await say('cap-entry: the title, the reverse question and a held entry\'s to-do refresh', async () => {
    const title = { textContent: '' }; let refreshed = 0;
    const b = load({ document: { querySelector: () => title }, bkHealthLoad: () => { refreshed++; return Promise.resolve(); } });
    b.enPaintTitle();
    assert.strictEqual(title.textContent, 'New entry');
    b.EN.ev = { label: 'Paid a bill' };
    b.enPaintTitle();
    assert.strictEqual(title.textContent, 'Paid a bill');
    b.EN.saved = { id: 1 };
    b.enPaintTitle();
    assert.strictEqual(title.textContent, 'Saved');
    const body = b.enReverseBody('JV-7');
    assert.ok(body.includes('JV-7 stays as it is. A new entry that cancels it is added, on the same date or, if that month is locked, on the next open day.') && body.includes('id="en_reason"') && body.includes('maxlength="120"'));
    assert.ok(b.enReverseBody('').includes(' stays as it is.'));
    const saved = {};
    b.enSavedHeld(saved);
    assert.deepStrictEqual([saved.held, refreshed], [true, 1]);
  });

  console.log(failed ? failed + ' FAILED' : 'all ok');
  process.exit(failed ? 1 : 0);
})();
