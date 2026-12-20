'use strict';
// @type: unit
/**
 * bank-offer-words-fw201d-1220.test.cjs - FW2-01 (d): a bank line's offer reads in words, never "Dr ... Cr ...".
 * OWNS      the proof that (1) the entry sentence of a line (entryNote) says "paid from" / "paid into" the account and names the other account, with no Dr and no Cr, for money out
 *           (rent 330.00), money in, and an account with no role in the chart (the "Business bank account" preview of web #1359), (2) the one helper CBBankWords.legWords puts the bank's side last,
 *           (3) GUARD: no offer file (bank-preview-ui-parts.js, bank-demo-ask.js) types 'Dr' or 'Cr' as text again (mutation: put the old line back and this fails).
 * HAND FIGURES  made-up rent of 330.00 paid from the bank: Rent 330.00 first, then "paid from Business bank account 330.00".
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), assert = require('assert'), fs = require('fs');
const app = (f) => path.join(__dirname, '..', 'public', 'app', f);
globalThis.CBBankEntry = { whatIsThis: () => ({ items: [] }) };
globalThis.CBBankWords = require(app('bank-words.js'));
const Parts = require(app('bank-preview-ui-parts.js'));
const money = (m) => 'A$' + (m / 100).toFixed(2);
const ctx = { cfg: { country: 'AU', accountName: (raw) => ({ rent: 'Rent', bank: 'Business bank account', sales: 'Sales' }[raw] || '') }, escapeHtml: (s) => s, amountText: money };
Parts.build(ctx);
let ran = 0;
const ok = (n) => console.log('ok  ' + n) || ran++;
const out = { line: { debit_minor: 33000 }, tax: null, entry: { lines: [{ account: 'rent', dr_minor: 33000 }, { account: 'bank', cr_minor: 33000 }] } };
const outText = ctx.entryNote(out);
assert.ok(/Rent A\$330\.00 · paid from Business bank account A\$330\.00/.test(outText), outText);
assert.ok(!/\b(Dr|Cr)\b/.test(outText), 'no Dr or Cr: ' + outText);
ok('money out: "Rent A$330.00 · paid from Business bank account A$330.00"');
const inn = { line: { credit_minor: 11000 }, tax: null, entry: { lines: [{ account: 'bank', dr_minor: 11000 }, { account: 'sales', cr_minor: 11000 }] } };
const inText = ctx.entryNote(inn);
assert.ok(/Sales A\$110\.00 · paid into Business bank account A\$110\.00/.test(inText) && !/\b(Dr|Cr)\b/.test(inText), inText);
ok('money in: "Sales A$110.00 · paid into Business bank account A$110.00"');
const noRole = { line: { debit_minor: 500 }, entry: { lines: [{ account: 'fees', dr_minor: 500 }, { account: 'unknown_bank', cr_minor: 500 }] } };
assert.ok(!/\b(Dr|Cr)\b/.test(ctx.entryNote(noRole)), 'an account with no role in the chart is named in words too');
ok('an account with no role in the chart reads in words, not "Cr ..."');
const acronyms = { line: { debit_minor: 146200 }, entry: { lines: [{ account: 'gst_collected', dr_minor: 146200 }, { account: 'payg_withheld', dr_minor: 100 }, { account: 'bas_clearing', dr_minor: 100 }, { account: 'bank', cr_minor: 146400 }] } };
const acrText = ctx.entryNote(acronyms);
assert.ok(/GST collected A\$1,462\.00/.test(acrText) && /PAYG withheld/.test(acrText) && /BAS clearing/.test(acrText) && !/Gst|Payg|Bas /.test(acrText), 'an acronym in an account name keeps its capitals: ' + acrText);
ok('GST, PAYG and BAS in an account name keep their capitals');
assert.strictEqual(CBBankWords.keyWords('gst_collected'), 'GST collected');
assert.strictEqual(CBBankWords.keyWords('rent'), 'Rent');
const chartCtx = { cfg: { country: 'AU', accountName: () => 'Output tax (GST)' }, escapeHtml: (s) => s, amountText: money };
Parts.build(chartCtx);
const chartText = chartCtx.entryNote(acronyms);
assert.ok(/Output tax \(GST\) A\$1,462\.00/.test(chartText), 'the chart own display name wins over the key: ' + chartText);
ok('the key as words keeps tax names in capitals, and only when the chart has no name');
const legs = CBBankWords.legWords(out.entry.lines, false, (leg) => leg.account);
assert.deepStrictEqual(legs.map((l) => l.lead + l.name), ['rent', 'paid from bank']);
ok('the helper puts the bank side last');
for (const f of ['bank-preview-ui-parts.js', 'bank-demo-ask.js']) {
  const code = fs.readFileSync(app(f), 'utf8').split('\n').filter((l) => !/^\s*(\/\*|\*|\/\/)/.test(l)).join('\n').replace(/\/\*.*?\*\//g, '');
  assert.ok(!/['"](Dr|Cr)[ '"]|\? 'Dr'|: 'Cr'/.test(code), f + ' types Dr/Cr as offer text');
}
ok('guard: no offer file types Dr or Cr as text');
console.log(ran + ' passed');
