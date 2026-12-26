'use strict';
// @type: unit
/**
 * bank-refund-sales-return.test.cjs - FIN-new-2 web half (laneRefund, 5 Dec 2026; the owner 4 Dec: a refund paid to a customer from a bank line posts as a SALES RETURN). circle4c rows P-05, P-06, P-07, D-C1.
 * OWNS      the proof, on the real vendored engines and the web's own statement controller (no browser, no network), that an outgoing line answered "Money paid back to a customer" becomes READY with the books' own split
 *           and posts as the api kind bank_sales_return: AU 550.00 = Dr sales returns 500.00 + Dr GST 50.00, Cr bank 550.00 · NZ 575.00 = 500.00 + 75.00; a named PAID sale sends only its ref (no rate: the api reads the sale's own);
 *           no customer is refused in words; and the post path does no tax arithmetic. Fails on the old web (no answer, no `return` post).
 * CALLED BY ci.yml (the unit checks)
 * FLOW      load engines as a page does -> controller with a stub post -> load a one-line statement -> answer gst basis + refund -> read the item -> post -> read the captured body
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
if (typeof globalThis.module !== 'undefined') throw new Error('run from a file, never node -e');
const WEB = path.join(__dirname, '..', 'public');
const req = (p) => require(path.join(WEB, p));
globalThis.window = globalThis; globalThis.self = globalThis;
const load = (f) => vm.runInThisContext(fs.readFileSync(path.join(WEB, 'engine', f + '.js'), 'utf8'), { filename: f });
req('app/shop-time.js');
['money', 'locale', 'govcontext', 'tax', 'jurisdiction', 'chart', 'accounts-packs', 'posting-voucher', 'posting-bad-debt', 'posting-rcm-base', 'posting', 'bank-files', 'bank-json', 'bank-recon-match', 'bank-brs', 'bank-recon', 'bank-project', 'bank-entry'].forEach(load);
try { load('bank-statement-check'); } catch (e) { /* optional */ }
globalThis.CBBankPreviewCheck = req('app/bank-preview-check.js');
const Preview = req('app/bank-preview.js'), Post = req('app/cap-bank-post.js');
const CUST = '11111111-1111-4111-8111-111111111111', SALE = '22222222-2222-4222-8222-222222222222';
let ran = 0;
const ok = (name) => console.log('  ok  ' + name) || ran++;

async function refundOf(country, currency, grossText, saleRef, rowOver) {
  const sent = [];
  const ctl = Preview.create({
    engine: { recon: globalThis.CBBankRecon, project: globalThis.CBBankProject, entry: globalThis.CBBankEntry, statementCheck: globalThis.CBBankStatementCheck },
    currency, account: '1500', ledger: () => ({ lines: [], opening_minor: 100000, posted_refs: [] }),
    post: async (item) => { sent.push(item); return { ok: true, entry_no: 'T/1' }; },
    paidSales: async () => [Object.assign({ ref: SALE, bill_no: 'INV 2003', amount_minor: 99999, refundable_minor: 99999, kind: 'taxable', supply: null, gross_minor: 99999, day: '2026-10-01' }, rowOver)], /* BANK-REFUND-1: the books' refundable=1 row (api #1820, FIELDS.md) */
    lockedMonth: () => null, statementCurrency: () => currency, amountText: (v) => String(Preview.minorOf(v)),
    postable: Post.POSTABLE, typeOf: Post.typeOf, taxRegistered: true,
    suggestOpts: { country, learned: [], parties: [{ id: CUST, name: 'Priya Retail', kind: 'customer' }], open_items: [], own_accounts: [], card_sales: [] },
    parseOpts: { country, currency }
  });
  ctl.answer('gst_basis', 'cash');
  const text = ['Date,Description,Debit,Credit,Balance', '24/10/2026,REFUND TO CUSTOMER INV 2003,' + grossText + ',,' + (1000 - Number(grossText)).toFixed(2)].join('\n');
  await ctl.load(text, 'refund-' + country + '.csv');
  const key = ctl.view().items[0].key;
  assert.ok(ctl.customers().some((one) => one.id === CUST), 'the customer list is the shop\'s customers');
  if (saleRef) { await ctl.loadSales(CUST); assert.strictEqual(ctl.salesOf(CUST)[0].ref, SALE, 'the paid sale is listed'); }
  const said = ctl.refund(key, CUST, saleRef || '');
  if (saleRef) ctl.tick(key); /* the engine's refund is a low-confidence proposal: the owner ticks it (needs_tick) */
  return { ctl, key, said, item: ctl.view().items[0], sent };
}

(async () => {
  for (const [country, currency, gross, tax, net] of [['AU', 'AUD', '550.00', 5000, 50000], ['NZ', 'NZD', '575.00', 7500, 50000]]) {
    const run = await refundOf(country, currency, gross, SALE); /* 13 Dec: a refund names its sale in every country */
    assert.ok(run.said.ok !== false, country + ' refund answered: ' + JSON.stringify(run.said));
    assert.strictEqual(run.item.ready, true, country + ' the refund line is READY (circle4c P-05): ' + JSON.stringify({ state: run.item.state, needs: run.item.needs, why: run.item.why, blockers: run.item.blockers, resolveWhy: run.item.resolveWhy }));
    assert.strictEqual(run.item.tax.tax_minor, tax, country + ' tax split (P-06)');
    const by = {}; run.item.entry.lines.forEach((l) => { by[l.code] = (by[l.code] || 0) + l.dr_minor - l.cr_minor; });
    assert.strictEqual(by['4090'], net, country + ' Dr sales returns');
    assert.strictEqual(by['1500'], -(net + tax), country + ' Cr bank is the whole figure');
    await run.ctl.postReady();
    assert.strictEqual(run.sent.length, 1, country + ' one line posted (P-07)');
    const body = Post.bodyOf(run.sent[0], null, null);
    assert.deepStrictEqual({ kind: body.kind, party_id: body.party_id, amount: body.amount, tax_rate: body.tax_rate, against_ref: body.against_ref }, { kind: 'bank_sales_return', party_id: CUST, amount: Number(gross), tax_rate: undefined, against_ref: SALE }, country + ' body: the named sale rides, the api reads its rate');
    ok(country + ' ' + gross + ' paid back: ready, tax ' + tax + ', Dr sales returns ' + net + ', posts as bank_sales_return (P-05/06/07)');
  }
  const named = await refundOf('AU', 'AUD', '550.00', SALE);
  await named.ctl.postReady();
  const nb = Post.bodyOf(named.sent[0], null, null);
  assert.strictEqual(nb.against_ref, SALE);
  assert.ok(!('tax_rate' in nb), 'a named sale sends no rate: the api reads the sale\'s own');
  ok('a named paid sale sends only its ref, no tax_rate');
  for (const [account, modeOf] of [['bank', null], ['1501', (b) => Object.assign({}, b, { paid_from: '1501' })]]) { /* FIN-222: the refund names the statement's own account */
    const wire = [];
    await Post.adapter({ api: async (name, args) => (wire.push(args.body), { entry_no: 'T/2' }), who: { role: 'owner' }, modeOf })(named.sent[0]);
    assert.strictEqual(wire[0].paid_from, account, 'paid_from: ' + JSON.stringify(wire[0]));
  }
  ok('a refund names the account it left: the main bank, or the second account by its code (FIN-222)');
  const flat = await refundOf('AU', 'AUD', '550.00'); /* BANK-REFUND-1: with no sale named the line is NOT ready and says so */
  assert.ok(flat.said.ok === false && /sale/i.test(flat.said.why || '') && flat.item.ready !== true, 'no sale named: refused in words, never ready: ' + JSON.stringify(flat.said));
  ok('no sale named: the line is not ready and says to name the sale');
  const noted = await refundOf('AU', 'AUD', '550.00', SALE, { amount_minor: 59000, gross_minor: 40000, refundable_minor: 40000 }); /* a credit-noted sale: face 590.00, the engine caps on 400.00 */
  assert.ok(noted.said.ok === false && /more than the sale/i.test(noted.said.why || ''), 'a refund above the credit-noted gross is refused: ' + JSON.stringify(noted.said));
  ok('a credit-noted sale: the cap is its gross net of the credit note (400.00 against a 590.00 face), not the face');
  const unread = await refundOf('AU', 'AUD', '550.00', SALE, { kind: null });
  assert.ok(unread.said.ok === false && unread.item.ready !== true, 'a sale whose tax kind cannot be read is never ready: ' + JSON.stringify(unread.said));
  ok('a sale whose tax kind cannot be read is refused, never defaulted');
  const none = await refundOf('AU', 'AUD', '550.00', SALE);
  const refused = none.ctl.refund(none.key, '', '');
  assert.strictEqual(refused.ok, false);
  assert.ok(/which customer/i.test(refused.why));
  ok('no customer: refused in words (D-C1 both ways)');
  const src = fs.readFileSync(path.join(WEB, 'app', 'cap-bank-post.js'), 'utf8'), at = src.indexOf('function salesReturnBodyOf'), fn = src.slice(at, src.indexOf('\n  }\n', at));
  assert.ok(!/Math\.|[*\/%] ?\d|\d ?[*\/%]/.test(fn.replace(/\/\*.*?\*\//g, '')), 'salesReturnBodyOf does no arithmetic');
  ok('the post path works out no tax (the engine and the books do)');
  console.log(ran + ' passed');
})().catch((e) => { console.error('FAIL ' + (e && e.stack || e)); process.exit(1); });
