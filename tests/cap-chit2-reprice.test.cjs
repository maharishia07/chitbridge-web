/**
 * tests/cap-chit2-reprice.test.cjs — public/app/cap-chit2-reprice.js: the Price-from-catalogue overlay, run as the page runs it (the file evaluated with stubbed host globals).
 * CARD 06-orders/README
 * Run: node tests/cap-chit2-reprice.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const FILE = path.join(__dirname, '..', 'public', 'app', 'cap-chit2-reprice.js');
const source = fs.readFileSync(FILE, 'utf8');
let steps = 0;
const step = async (label, fn) => { await fn(); steps++; console.log('ok - ' + label); };

/** a fresh page: `reply` is what the api answers to c2Reprice (an Error = the call could not reach the api) */
function page(reply) {
  const shown = [], toasts = [], calls = [];
  const context = {
    C2: { id: 'chit-1' }, MSG: { fail: (what) => 'Could not ' + what }, esc: (value) => String(value), tx: (words) => words,
    txf: (words, parts) => words.replace('{cat}', parts.cat), c2Money: (minor) => String(minor),
    modal: (html) => shown.push(html), closeModal() {}, toast: (words) => toasts.push(words), loadChit2: async () => {},
    api: async (key, request) => { calls.push({ key, request }); if (reply instanceof Error) throw reply; return reply; }
  };
  vm.createContext(context);
  context.window = context; /* role-names.js hangs CBRoles on the page's global (root) */
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'role-names.js'), 'utf8'), context, { filename: 'role-names.js' }); /* the page's one refusal map (CBRoles), as app.html loads it */
  vm.runInContext(source, context, { filename: FILE });
  return { context, shown, toasts, calls };
}

(async () => {
  await step('the preview asks the server for the plan and lists what will change, with the old price struck through', async () => {
    const view = page({ has_catalogue: true, will_price: [{ particulars: 'Rice', matched: 'Rice 1kg', price: 90, to: 100 }], needs_price: [] });
    await view.context.c2RepricePreview();
    assert.deepStrictEqual(JSON.parse(JSON.stringify(view.calls[0].request.body)), { preview: true, only_unpriced: false });
    const sheet = view.shown[view.shown.length - 1];
    assert.match(sheet, /Rice 1kg/);
    assert.match(sheet, /<s style="color:var\(--grey\)">90<\/s>/);
    assert.match(sheet, /Apply 1/);
  });
  await step('CUR-1: nothing can be priced and a line still needs a price: the sheet never says that every line matches; with no line left over it does', async () => {
    const reason = 'The catalogue price is in USD, this order is in INR. Type the price yourself.';
    const left = page({ has_catalogue: true, will_price: [], needs_price: [{ particulars: 'Oil', price: 100, reason }] });
    await left.context.c2RepricePreview();
    const sheet = left.shown[left.shown.length - 1];
    assert.doesNotMatch(sheet, /every line already matches/);
    assert.match(sheet, /No price can be taken from the catalogue\./);
    assert.ok(sheet.includes(reason) && !/c2RepriceApply/.test(sheet), 'the reason is shown and there is nothing to apply');
    const right = page({ has_catalogue: true, will_price: [], needs_price: [] });
    await right.context.c2RepricePreview();
    assert.match(right.shown[right.shown.length - 1], /every line already matches the catalogue/);
  });
  await step('could not read the catalogue (the api is not reachable): the overlay says so in words with a Close button, never a blank', async () => {
    const view = page(new Error('offline'));
    await view.context.c2RepricePreview();
    const sheet = view.shown[view.shown.length - 1];
    assert.match(sheet, /offline/);
    assert.match(sheet, /onclick="closeModal\(\)"/);
  });
  await step('no plan message: the fallback sentence says Could not read the catalogue in words', async () => {
    const view = page(Object.assign(new Error(''), { message: '' }));
    await view.context.c2RepricePreview();
    assert.match(view.shown[view.shown.length - 1], /Could not read the catalogue/);
  });
  await step('a failed apply is told in words (the old prices stay) and nothing is claimed as priced', async () => {
    const view = page(new Error('x'));
    await view.context.c2RepriceApply();
    assert.strictEqual(view.toasts.length, 1);
    assert.match(view.toasts[0], /Could not apply the prices/);
  });
  await step('theme: every colour is a theme token, so dark and light at 1366 and 390 follow the theme; the chosen chip pairs the accent with its own on-accent text (AA contrast by token)', async () => {
    const body = source.split('\n').filter((line) => !/^\s*(\/\*|\*|\/\/)/.test(line)).join('\n');
    assert.ok(!/#[0-9a-fA-F]{3,6}\b/.test(body), 'no hex colour');
    assert.ok(/background:var\(--blue\);color:var\(--on-accent\)/.test(body), 'accent background carries the on-accent text colour');
  });
  await step('ACC-323 · the control: absent or ok true says nothing (the button stays; so for an order with no prices); ok false gives the server sentence and code, nothing to press', async () => {
    const view = page({});
    const chit = (actions) => ({ live_set: [{ particulars: 'Rice', price: null }], actions });
    for (const actions of [undefined, {}, { reprice: { ok: true } }]) assert.strictEqual(view.context.c2RepriceRefusedHtml(chit(actions)), '', 'no refusal: ' + JSON.stringify(actions));
    const locked = view.context.c2RepriceRefusedHtml(chit({ reprice: { ok: false, why: 'invoice_issued', code: 'INVOICE_MONEY_LOCKED', say: 'An invoice was issued, so the prices are fixed.' } }));
    assert.doesNotMatch(locked, /c2RepricePreview|<button/, 'no press is offered');
    assert.match(locked, /An invoice was issued, so the prices are fixed\./);
    assert.match(locked, /data-cb-error-code="INVOICE_MONEY_LOCKED"/);
  });
  await step('ACC-323 · a refusal with no `say` is said in the registered words of its code, never the machine word: COST_BLIND (no say) reads the cost-blind sentence, an unknown code the general one, `say` still wins', async () => {
    const view = page({});
    const chit = (reprice) => ({ live_set: [{ particulars: 'Rice', price: null }], actions: { reprice } });
    const blind = view.context.c2RepriceRefusedHtml(chit({ ok: false, why: 'cost_blind', code: 'COST_BLIND' }));
    assert.match(blind, /Your seat cannot see costs\. Ask the owner\./);
    assert.doesNotMatch(blind, /cost_blind/);
    assert.match(blind, /data-cb-error-code="COST_BLIND"/);
    const unknown = view.context.c2RepriceRefusedHtml(chit({ ok: false, why: 'some_machine_word', code: 'SOMETHING_NEW' }));
    assert.match(unknown, /Your seat cannot open this\. Ask the owner\./);
    assert.doesNotMatch(unknown, /some_machine_word/);
    const noCode = view.context.c2RepriceRefusedHtml(chit({ ok: false, why: 'x' }));
    assert.match(noCode, />Your seat cannot open this\. Ask the owner\.</);
    const said = view.context.c2RepriceRefusedHtml(chit({ ok: false, why: 'cost_blind', code: 'COST_BLIND', say: 'Prices are for the owner.' }));
    assert.match(said, /Prices are for the owner\./);
    assert.doesNotMatch(said, /Your seat cannot see costs/);
  });
  await step('ACC-323 · the Order tab draws the refusal in the button\'s place, or the button', async () => {
    const page2 = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-chit2.js'), 'utf8');
    assert.ok(/out \+= c2RepriceBarHtml\(d\);/.test(page2) && /\(c2RepriceRefusedHtml\(d\) \|\| '<button data-cbsid="DTL006-B01" class="btn" onclick="c2RepricePreview\(\)">/.test(page2), 'the Order tab draws the bar; the refusal first, else the button');
  });
  await step('ACC-323 · a 409 from the preview is painted in the overlay with the server words and its code', async () => {
    const refused = Object.assign(new Error('An invoice was issued, so the prices are fixed.'), { code: 'INVOICE_MONEY_LOCKED', status: 409 });
    const view = page(refused);
    await view.context.c2RepricePreview();
    const sheet = view.shown[view.shown.length - 1];
    assert.match(sheet, /An invoice was issued, so the prices are fixed\./);
    assert.match(sheet, /data-cb-error-code="INVOICE_MONEY_LOCKED"/);
    assert.match(sheet, /Close/);
  });
  /* ACC-640: the open order's amounts, by the real c2Money, c2Currency and c2PaneSummary of cap-chit2.js and the real chitMoney of app.html; the reader's shop is Australian. Put inr() back on that page and these fail */
  const { liftFns } = require('../e2e/lib/lift-fn.cjs');
  const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8');
  const orderPage = (reply) => {
    const context = vm.createContext({ C2: { id: 'chit-1', data: reply }, esc: (value) => String(value), tx: (words) => words, txf: (words, parts) => words.replace('{n}', parts.n).replace('{m}', parts.m), myCur: () => 'AUD', fmtMoney: (amount, code) => code + ' ' + Number(amount).toFixed(2) });
    vm.runInContext(read('app.html').match(/^const chitMoney = .*$/m)[0] + '\n' + liftFns('public/app/cap-chit2.js', ['c2Currency', 'c2Money', 'c2PaneSummary']), context);
    return context;
  };
  const order = (extra) => Object.assign({ live_set: [{ line_id: 'l1', live: { particulars: 'Oil change' } }, { line_id: 'l2', live: { particulars: 'Filter' } }], line_delivery: { l1: { charged: 500, added: [{ amount: 200, quantity: 1, reference: 'R1' }, { amount: 300, quantity: 2, reference: 'R2' }] } } }, extra);
  await step('ACC-640 · an order in rupees read by an Australian shop: every amount of "Everything recorded" is INR, none AUD', async () => {
    const reply = order({ bill_total: { currency_code: 'INR' } }), html = orderPage(reply).c2PaneSummary(reply);
    assert.strictEqual((html.match(/INR 500\.00/g) || []).length, 3, 'the line, its two parts together, the total');
    assert.match(html, /INR 200\.00/);
    assert.match(html, /INR 300\.00/);
    assert.doesNotMatch(html, /AUD/);
  });
  await step('ACC-640 · the currency: bill_total first, else the header summary, else the shop\'s own; a missing amount is a dash, nought is written', async () => {
    assert.strictEqual(orderPage({ bill_total: { currency_code: 'INR' }, header: { summary_json: { currency_code: 'USD' } } }).c2Money(5), 'INR 5.00');
    assert.strictEqual(orderPage({ header: { summary_json: { currency_code: 'USD' } } }).c2Money(5), 'USD 5.00');
    assert.strictEqual(orderPage({}).c2Money(5), 'AUD 5.00');
    assert.strictEqual(orderPage(null).c2Money(5), 'AUD 5.00');
    assert.strictEqual(orderPage({}).c2Money(null), '—');
    assert.strictEqual(orderPage({}).c2Money(0), 'AUD 0.00');
  });
  await step('ACC-640 · cap-chit2.js never writes an amount in the reader\'s currency: no inr() call on the order page', async () => {
    assert.ok(!/\binr\(/.test(read('app/cap-chit2.js')), 'inr() is the reader\'s currency: use c2Money');
    assert.ok((read('app/cap-chit2.js').match(/c2Money\(/g) || []).length >= 9, 'the eight amounts go through c2Money');
  });
  console.log('cap-chit2-reprice: ' + steps + ' steps passed');
})().catch((failure) => { console.error(failure); process.exit(1); });
