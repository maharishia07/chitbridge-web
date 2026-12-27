'use strict';
// COV-LOAD-9: bank-preview-line.js loaded under its REAL absolute path (the run recorder credits only that); answers worked by hand.
// Map cell: area 16 web_module bank-preview-line.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const same = (a, b, why) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), why);

const box = { console };
box.window = box;
box.globalThis = box;
box.CBBankWords = { say: (k) => 'W:' + k };
box.CBMoney = {
  addMinor: (a, b) => a + b,
  diffMinor: (a, b) => a - b,
  compareMinor: (a, b) => (a > b ? 1 : a < b ? -1 : 0),
  sumMinor: (list, cur, pick) => list.reduce((t, one) => t + pick(one), 0)
};
box.CBUiMoney = { groupedText: (minor, code) => 'G' + minor + (code || '') };
box.CBShopTime = { day: (ym) => 'M' + ym.slice(5) };
vm.createContext(box);
const full = path.join(ROOT, 'public', 'app', 'bank-preview-line.js');
vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
const K = box.CBBankPreviewLine;
assert.ok(K, 'the kit is on the root');

// words and money
assert.strictEqual(K.NEEDS_WORDS.which_account, 'W:whichAccount');
assert.strictEqual(K.NEEDS_WORDS.which_invoice, 'W:whichInvoice');
assert.strictEqual(K.STATE_WORDS.in_books, 'In your books');
assert.strictEqual(K.minorOf({ amount_minor: '250' }), 250);
assert.strictEqual(K.minorOf('75'), 75);
assert.strictEqual(K.minorOf(null), 0);
assert.strictEqual(K.minorOf({ amount_minor: 'x' }), 0);
assert.strictEqual(K.moneyText({ amount_minor: 1234, currency: 'AUD' }), 'AUD G1234AUD');
assert.strictEqual(K.moneyText(500, 'INR'), 'INR G500INR', 'a plain number takes the account currency');
assert.strictEqual(K.moneyText(500), 'G500', 'no currency: no prefix');
box.shopDay = (day, form) => form + ':' + day; /* UX-294: the day is written by the house helper, in the form the place asks for */
assert.strictEqual(K.dateText('2026-04-07'), 'full:2026-04-07', 'a sentence takes the full form');
assert.strictEqual(K.dateText('2026-04-07', 'short'), 'short:2026-04-07', 'a list takes the short form');
assert.strictEqual(K.dateText('2026-04-07', 12), 'full:2026-04-07', 'String.replace hands a number: still the sentence form');
assert.strictEqual(K.dateText('nope'), '');
assert.strictEqual(K.dateText(''), '');
assert.strictEqual(K.sentenceOf('x'), '', 'no project words loaded: empty');
box.CBBankProject = { BLOCKER_WORDS: { tax_kind: 'Pick the tax' } };
assert.strictEqual(K.sentenceOf('tax_kind'), 'Pick the tax');
assert.strictEqual(K.sentenceOf('other'), '');

// plainWhy
assert.strictEqual(K.plainWhy('see 2026-04-07 for P-00003 now', 'Asha', 'P-00003'), 'See full:2026-04-07 for Asha now', 'a day inside a sentence is written by the house helper, in the sentence form');
assert.strictEqual(K.plainWhy('id 123e4567-e89b-12d3-a456-426614174000 paid', '', ''), 'Id this party paid', 'a uuid with no name reads this party');
assert.strictEqual(K.plainWhy('ab here', 'N', 'ab'), 'Ab here', 'a 2-char id is left alone');
assert.strictEqual(K.plainWhy(null, '', ''), '');

// lockHold
const line = { date: '2026-03-10' };
const prop = { needs: null, amount_minor: 10 };
assert.strictEqual(K.lockHold(prop, line, {}, {}), prop, 'no lock check: unchanged');
assert.strictEqual(K.lockHold(prop, line, { lockedMonth: () => null }, {}), prop, 'open month: unchanged');
assert.strictEqual(K.lockHold(prop, line, { lockedMonth: () => ({ key: 'k', next: true }) }, { moved: { k: true } }), prop, 'a moved month is kept');
same(K.lockHold(prop, line, { lockedMonth: () => ({ key: 'k', next: true }) }, { moved: {} }), { needs: 'closed_month', amount_minor: 10 }, 'not moved: closed');
same(K.lockHold(prop, line, { lockedMonth: () => ({ key: 'k' }) }, { moved: { k: true } }), { needs: 'closed_month', amount_minor: 10 }, 'no next month: closed');
assert.strictEqual(K.lockHold(null, line, { lockedMonth: () => ({ key: 'k' }) }, {}), null, 'no proposal: nothing to hold');

// withBillPick
const pick = { against_ref: 'r1', bill_no: 'B1', amount_minor: 400 };
assert.strictEqual(K.withBillPick({ event: { type: 'x' } }, pick, 'AUD').event.type, 'x');
assert.strictEqual(K.withBillPick(prop, null, 'AUD'), prop, 'no pick: unchanged');
same(K.withBillPick({ event: { type: 'payment_made' }, amount_minor: 10 }, pick, 'AUD').against, [pick], 'a payment made takes the pick whole');
const rec = K.withBillPick({ event: { type: 'payment_received' }, amount_minor: 1000 }, pick, 'AUD');
same(rec.against, [{ against_ref: 'r1', bill_no: 'B1', amount_minor: 400 }], 'a receipt settles up to the open amount');
assert.strictEqual(rec.on_account_minor, 600, '1000 - 400 stays on account');
const small = K.withBillPick({ event: { type: 'payment_received' }, amount_minor: 300 }, pick, 'AUD');
assert.strictEqual(small.against[0].amount_minor, 300, 'the receipt is smaller than the bill');
assert.strictEqual(small.on_account_minor, 0);

// withRuleInvoice
const recon = { suggest: (l, o) => ({ again: o.tax_invoice }) };
const needing = { needs: 'tax_invoice', learned_id: 'L1' };
const so = { learned: [{ id: 'L1', tax_invoice: 'yes' }, { id: 'L2' }] };
same(K.withRuleInvoice(needing, recon, line, so, false), { again: 'yes' }, 'the rule carries the answer: ask again');
assert.strictEqual(K.withRuleInvoice(needing, recon, line, so, true), needing, 'already said: kept');
assert.strictEqual(K.withRuleInvoice({ needs: 'other', learned_id: 'L1' }, recon, line, so, false).needs, 'other');
assert.strictEqual(K.withRuleInvoice({ needs: 'tax_invoice' }, recon, line, so, false).needs, 'tax_invoice', 'no learned id: kept');
assert.strictEqual(K.withRuleInvoice(needing, recon, line, { learned: [{ id: 'L1' }] }, false), needing, 'a rule without an answer: kept');
assert.strictEqual(K.withRuleInvoice(null, recon, line, so, false), null);

// invoiceHold
const bills = [{ ref: 'a' }];
assert.strictEqual(K.invoiceHold({ open_bills: bills }, 'payment_received', {}, 'k'), 'which_invoice');
assert.strictEqual(K.invoiceHold({ open_bills: bills }, 'payment_received', { keep: { k: true } }, 'k'), null, 'kept on account: not asked');
assert.strictEqual(K.invoiceHold({ open_bills: bills, against: [1] }, 'payment_received', {}, 'k'), null, 'already against a bill');
assert.strictEqual(K.invoiceHold({ open_bills: bills }, 'payment_made', {}, 'k'), null);
assert.strictEqual(K.invoiceHold({ open_bills: [] }, 'payment_received', {}, 'k'), null, 'no open bills');

// billNo and pickBill
const pv = { results: { a: 1, b: 1 }, notBill: {}, billPick: {}, items: [{ key: 'a', openBills: [{ ref: 'r1', bill_no: 'N1', open_minor: 90 }, { ref: 'r2', open_minor: 5 }] }] };
K.billNo(pv, 'a', { via: 'event' });
same([pv.notBill.a, 'a' in pv.results], [true, false], 'a new expense: marked, result dropped');
K.billNo(pv, 'b', { via: 'other' });
same(pv.results.b, { ok: false, why: 'W:whichAccount', needs: 'which_account', bill: null });
same(K.pickBill(pv, 'a', 'r1'), { ok: true });
same(pv.billPick.a, { against_ref: 'r1', bill_no: 'N1', amount_minor: 90 });
K.pickBill(pv, 'a', 'r2');
assert.strictEqual(pv.billPick.a.bill_no, null, 'no bill number: null');
same(K.pickBill(pv, 'a', 'zz'), { ok: false, line: true, why: 'W:pickInvoice' });
same(K.pickBill(pv, 'q', 'r1'), { ok: false, line: true, why: 'W:pickInvoice' }, 'a line not on the statement');

// billsUsed
const rcv = (amount, ref) => ({ event: { type: 'payment_received' }, against: [{ against_ref: ref, amount_minor: amount }], open_bills: [{ ref: 'r1', open_minor: 100 }, { ref: 'r2', open_minor: 40 }], on_account_minor: 5 });
const opts = { currency: 'AUD', suggestOpts: { open_items: [{ ref: 'r1', open_minor: 100 }, { ref: 'r2', open_minor: 40 }] } };
const used = {};
const first = K.billsUsed(used, opts, rcv(60, 'r1'));
same([used.billUsed.r1, first.open_bills.map((b) => b.open_minor)], [60, [40, 40]], 'the bill is drawn down by what an earlier line used');
const second = K.billsUsed(used, opts, rcv(60, 'r1'));
same([second.against, second.on_account_minor], [null, 0], 'a second line over the open amount loses its match');
const third = K.billsUsed(used, opts, rcv(40, 'r2'));
same(third.open_bills.map((b) => b.ref), ['r1'], 'a fully used bill drops from the list');
assert.strictEqual(K.billsUsed({}, opts, { event: { type: 'payment_made' } }).event.type, 'payment_made');
assert.strictEqual(K.billsUsed({}, opts, null), null);
same(K.billsUsed({}, {}, { event: { type: 'payment_received' }, against: [{ against_ref: 'zz', amount_minor: 3 }] }).against, [{ against_ref: 'zz', amount_minor: 3 }], 'an unknown bill is not checked');

// cardUsed and cardSalesLeft
const cp = {};
const settle = { event: { type: 'contra', to: 'bank' }, amount_minor: 70, what: { kind: 'card_settlement' } };
assert.strictEqual(K.cardUsed(cp, settle, 'AUD'), settle);
K.cardUsed(cp, settle, 'AUD');
assert.strictEqual(cp.cardUsed, 140, 'settlements add up');
K.cardUsed(cp, { event: { type: 'contra', to: 'cash' }, amount_minor: 1, what: { kind: 'card_settlement' } }, 'AUD');
K.cardUsed(cp, null, 'AUD');
assert.strictEqual(cp.cardUsed, 140, 'other lines are not counted');
same(K.cardSalesLeft([{ code: 'c1', open_minor: 100 }, { open_minor: 50 }], 120, 'AUD'), [{ code: 'c1', open_minor: 30 }], '150 - 120');
same(K.cardSalesLeft([{ code: 'c1', open_minor: 100 }], 500, 'AUD'), [{ code: 'c1', open_minor: 0 }], 'never below zero');
same(K.cardSalesLeft([], 5, 'AUD'), [{ code: null, open_minor: 0 }]);
assert.strictEqual(K.cardSalesLeft('x', 5, 'AUD'), 'x');
assert.strictEqual(K.cardSalesLeft([1], 0, 'AUD').length, 1, 'nothing used: as shown');

// placeFor, learnedWith, partyNameOf
assert.strictEqual(K.placeFor({}, { place: {} }, 'r'), undefined);
assert.strictEqual(K.placeFor({ place: (v) => 'P' + v }, { place: { r: 7 } }, 'r'), 'P7');
same(K.learnedWith({ suggestOpts: { learned: [1] } }, { a: 2, b: null, c: 3 }, 'c'), [1, 2], 'the line being taught is left out');
same(K.learnedWith({ suggestOpts: { learned: [1] } }, {}, 'c'), [1]);
same(K.learnedWith({}, { a: 2 }, 'c'), [2]);
const plist = { suggestOpts: { parties: [{ id: 7, name: 'Asha' }, { name: 'Bo' }] } };
assert.strictEqual(K.partyNameOf(plist, { event: { party: 7 } }), 'Asha');
assert.strictEqual(K.partyNameOf(plist, { event: { party: 'Bo' } }), 'Bo', 'a name stands in for a missing id');
assert.strictEqual(K.partyNameOf(plist, { event: { party: 9 } }), '');
assert.strictEqual(K.partyNameOf(plist, { event: {} }), '');
assert.strictEqual(K.partyNameOf(null, null), '');

// lineOf
const projected = { ref: 'r9', i: 3, state: 'proposed', why: 'w', ready: true, blockers: ['gst_basis', 'tax_kind', 'x'], tax: { rate: 10 }, party: { id: 1 }, entry: { e: 1 } };
const stLine = { date: '2026-03-10' };
const made = K.lineOf(projected, stLine, { against: [1], on_account_minor: '9', sure: true, currency: 'AUD' }, null, [{ lines: [3], did_you_mean: ['Zed'] }], {}, { r9: true });
same([made.key, made.i, made.needs, made.state, made.ready, made.on_account === undefined], ['r9', 3, 'tax_kind', 'proposed', true, true]);
same([made.didYouMean, made.kept, made.sure, made.onAccount, made.currency, made.tax, made.near], [['Zed'], true, true, 9, 'AUD', { rate: 10 }, []], 'proposal and carried fields');
assert.strictEqual(made.closed, null);
const shut = K.lineOf(projected, stLine, null, () => ({ key: 'k', words: 'Month closed.' }), [], {}, null);
same([shut.state, shut.why, shut.ready, shut.closed.key, shut.moveTo, shut.kept, shut.didYouMean], ['closed', 'Month closed.', false, 'k', null, false, []], 'a closed month stands over the state');
const moved = K.lineOf(projected, stLine, null, () => ({ key: 'k', next: true }), [], { k: true }, null);
same([moved.moveTo.key, moved.closed, moved.state], ['k', null, 'proposed'], 'a moved month moves the line');
const booked = K.lineOf({ ref: 'r1', i: 0, state: 'in_books' }, stLine, null, () => ({ key: 'k' }), [], {}, null);
assert.strictEqual(booked.closed, null, 'a line already in the books is not held by a lock');

// supplierAnswer
const item = { key: 'k', event: { class: 'c', date: 'd' }, tax: { gross_minor: 110, rate: 10, door: 'bill' } };
const pre = { items: [item], supplier: {}, heads: { k: 1 } };
const resolve = (o, p, key, fn) => { fn(); return { ok: true, key }; };
const calls = [];
const post = { taxHeads: (body) => { calls.push(body); return Promise.resolve({ ok: true, bill: 'BILL' }); } };
(async () => {
  same(await K.supplierAnswer({ post }, pre, 'zz', { gstin: 'a' }, resolve), { ok: false, line: true, why: 'That line is not on this statement.' });
  same(await K.supplierAnswer({ post }, pre, 'k', { gstin: ' ' }, resolve), { ok: false, line: true, why: "Type the supplier's tax number, or say there is none." });
  same(await K.supplierAnswer({ post }, pre, 'k', { none: true }, resolve), { ok: true, key: 'k' });
  same([pre.supplier.k, 'k' in pre.heads], [{ none: true }, false], 'none: noted, heads dropped');
  same(await K.supplierAnswer({ post: {} }, pre, 'k', { gstin: 'x' }, resolve), { ok: false, line: true, why: 'This line takes no supplier number.' });
  same(await K.supplierAnswer({ post }, pre, 'k', { gstin: ' 29abc ' }, resolve), { ok: true, key: 'k' });
  same(calls[0], { class: 'c', date: 'd', gross_minor: 110, rate: 10, gstin: '29ABC', ref: 'k' }, 'the number is trimmed and upper-cased');
  same([pre.supplier.k, pre.heads.k], [{ gstin: '29ABC' }, 'BILL']);
  const bad = await K.supplierAnswer({ post: { taxHeads: () => Promise.resolve({ ok: false, why: 'No.' }) } }, pre, 'k', { gstin: 'q' }, resolve);
  same(bad, { ok: false, line: true, why: 'No.' });
  const dumb = await K.supplierAnswer({ post: { taxHeads: () => Promise.resolve(null) } }, pre, 'k', { gstin: 'q' }, resolve);
  assert.strictEqual(dumb.why, 'The books could not take this number.');

  // refunds
  const parties = [{ id: 'c1', name: 'Cu', kind: 'customer' }, { id: 's1', name: 'Su', kind: 'supplier' }, { name: 'noid', kind: 'customer' }];
  const rp = { paidSales: {}, billPick: { k: 1 } };
  const loads = [];
  const ro = { suggestOpts: { parties }, paidSales: (id) => { loads.push(id); return Promise.resolve([{ ref: 'sale1', bill_no: 'S1', amount_minor: 55, kind: 'k', day: 'd' }]); } };
  const said = [];
  const rm = K.refundMethods(ro, rp, (o, p, key, answer) => { said.push(answer); return { ok: true }; });
  same(rm.customers().map((c) => c.id), ['c1'], 'only customers with an id');
  same(rm.salesOf('c1'), []);
  same((await rm.loadSales('c1')).map((r) => r.ref), ['sale1']);
  await rm.loadSales('c1');
  same(loads, ['c1'], 'loaded once');
  same(await K.refundMethods({ suggestOpts: { parties } }, { paidSales: {} }, resolve).loadSales('c1'), [], 'no loader: nothing');
  same(await K.refundMethods({ suggestOpts: { parties }, paidSales: () => Promise.reject(new Error('x')) }, { paidSales: {} }, resolve).loadSales('c1'), [], 'a failing loader: nothing');
  same(rm.refund('k', 's1', null), { ok: false, line: true, why: 'Choose which customer was paid back.' }, 'a supplier is not a customer');
  rm.refund('k', 'c1', 'sale1');
  same(said[0], { kind: 'sales_return', party: { status: 'existing', id: 'c1', name: 'Cu' }, sale: { ref: 'sale1', kind: 'k', supply: undefined, gross_minor: undefined, day: 'd' } });
  same(rp.billPick.k, { against_ref: 'sale1', bill_no: 'S1', amount_minor: 55 }, 'the sale is kept as the pick');
  rm.refund('k', 'c1', null);
  assert.ok(!('k' in rp.billPick), 'no sale: the pick is cleared');
  assert.strictEqual(said[1].sale, undefined);
  const refused = K.refundMethods(ro, rp, () => ({ ok: false, why: 'W' })).refund('k', 'c1', null);
  same(refused, { line: true, ok: false, why: 'W' });
  console.log('bank-preview-line-load-1222: ok');
})().catch((failure) => { console.error(failure); process.exitCode = 1; });
