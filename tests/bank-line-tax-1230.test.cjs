'use strict';
/* tests/bank-line-tax-1230.test.cjs — the one-screen Bank page on a pack with several tax rates: no kind is chosen by its place in the list, nothing posts until one is said.
   Hand case: 1,180.00 paid out at 18 % = 1,000.00 + 90.00 + 90.00. At the first rated kind (0.25 %) it would have claimed 2.94. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { stand, line } = require('./support/bank-one-stand.cjs');
const PUBLIC = path.join(__dirname, '..', 'public');
const { pageText } = require('../e2e/lib/page-text.cjs');

const INDIA = [{ id: 'nil', rate: 0 }, { id: 'exempt', rate: 0 }, { id: 'non_gst', rate: 0 }, { id: 'gst_0.25', rate: 0.25 }, { id: 'gst_18', rate: 18 }];
const AUSTRALIA = [{ id: 'taxable', rate: 10 }, { id: 'gst_free', rate: 0 }, { id: 'input_taxed', rate: 0 }];

/** a page with these kinds and one money-out line; `more` widens the line */
function page(kinds, more) {
  const row = line('a', 'STATIONERY MART', 118000, Object.assign({ event: { class: 'fees', type: 'expense' } }, more));
  const made = stand({ rows: [row] });
  made.context.bnoChart = () => ({ expense: [], income: [], taxKinds: kinds });
  made.context.BKSH.taxRegistered = true;
  made.context.line = row.item;
  return made;
}

test('several rates: the tick has no kind to turn on', () => {
  const made = page(INDIA);
  assert.equal(made.run('bnoKinds().on'), '');
  assert.equal(made.run('bnoKinds().off'), '');
});

test('several rates, no kind said: the line cannot go on any press', () => {
  const made = page(INDIA);
  assert.equal(made.run('bnoRateAsked(line)'), true);
  assert.equal(made.run('bnoCanPost(line)'), false);
});

test('several rates, the kind of the rule: the line can post; a kind that bears none can too', () => {
  assert.equal(page(INDIA, { tax: { kind: 'gst_18', rate: 18, tax_minor: 18000, door: 'bill' } }).run('bnoRateAsked(line)'), false);
  assert.equal(page(INDIA, { tax: { kind: 'non_gst', rate: 0, tax_minor: 0 } }).run('bnoCanPost(line)'), true);
});

/* What stands on screen is what posts, or nothing posts. The line holds one supplier's number; the box is then changed. */
const HELD = '33ABCDE1234F1Z5';
const NUMBERED = { get tax() { return { kind: 'gst_18', rate: 18, tax_minor: 18000, door: 'bill', supplier_answer: 'gstin', supplier_gstin: HELD }; } }; /* a fresh row each time: a check changes it */
/** the page with that line open and the box as `typed` */
function typedOver(typed) {
  const made = page(INDIA, NUMBERED);
  made.context.typed = typed;
  made.run('BANK_ONE.open = "a"; bnoSupplierSend = () => {}; csuGstinWhy = () => "not a number"; bnoSupplierTyped(typed)');
  return made;
}

for (const [name, typed] of [['half typed', '33ABC'], ['invalid', '33ABCDE1234F1Z9'], ['emptied', '']]) {
  test('the number in the box is ' + name + ': no press posts the line', async () => {
    const made = typedOver(typed);
    assert.equal(made.run('bnoCanPost(line)'), false);
    assert.equal(made.run('bnoCanJoin(line)'), false);
    await made.run('bnoPost("a")');
    assert.equal(made.sent.length, 0);
  });
}

test('another valid number, not yet on the line: nothing posts until the books have answered', async () => {
  const made = page(INDIA, NUMBERED);
  made.run('BANK_ONE.open = "a"; bnoSupplierSend = () => {}; csuGstinWhy = () => ""; bnoSupplierTyped("29ABCDE1234F1Z5")');
  await made.run('bnoPost("a")');
  assert.equal(made.sent.length, 0);
  made.run('line.tax.supplier_gstin = "29ABCDE1234F1Z5"'); /* the books answered */
  assert.equal(made.run('bnoCanPost(line)'), true);
});

test('the box holds the number of the line: it posts', () => {
  assert.equal(typedOver(HELD).run('bnoUnheld(line)'), '');
});

/* A new rate voids the number in the books. The person does not type it again: it is given again with the new rate. */
function ratedAway(typed) {
  const made = page(INDIA, NUMBERED);
  const given = [];
  made.context.given = given;
  made.context.BKSH.ctl.resolveLine = (key, answer) => {
    const rate = INDIA.find((one) => one.id === answer.tax_kind).rate;
    made.context.line.tax = { kind: answer.tax_kind, rate, door: 'bill' }; /* the books drop the number */
    return { ok: true };
  };
  made.run('BANK_ONE.open = "a"; csuGstinWhy = () => ""; bnoSupplierSend = (key, answer) => given.push(answer.gstin || "none")');
  if (typed) made.run('bnoSupplierTyped("' + typed + '"); given.length = 0');
  return { made, given };
}

test('number then rate: the number is given again, and twice too', () => {
  const { made, given } = ratedAway('');
  made.run('bnoRatePicked("gst_0.25")');
  assert.deepEqual(given, [HELD]);
  made.run('bnoRatePicked("gst_18")');
  assert.deepEqual(given, [HELD, HELD]);
});

test('through a rate with no tax and back: the number is still there', () => {
  const { made, given } = ratedAway('');
  made.run('bnoRatePicked("non_gst")');
  assert.deepEqual(given, []);
  made.run('bnoRatePicked("gst_18")');
  assert.deepEqual(given, [HELD]);
});

test('through a ledger with no tax and back: the number in the box is given again', () => {
  const { made, given } = ratedAway('');
  made.run('BANK_ONE.gstin = { key: "a", value: "' + HELD + '", why: "" }');
  made.context.line.tax = undefined; /* the ledger chosen last carries no tax */
  made.run('bnoRatePicked("gst_18")');
  assert.deepEqual(given, [HELD]);
});

test('a half typed number stays in the box through a rate change and still holds the line', () => {
  const { made, given } = ratedAway('33ABC');
  made.run('bnoRatePicked("gst_0.25")');
  assert.deepEqual(given, []);
  assert.equal(made.run('bnoCanPost(line)'), false);
});

test('"no number" stays said through a rate change', () => {
  const { made, given } = ratedAway('');
  made.context.line.tax = { kind: 'gst_18', rate: 18, door: 'bill', supplier_answer: 'none' };
  made.run('bnoRatePicked("gst_0.25")');
  assert.deepEqual(given, ['none']);
});

test('a refused rate does not stay in the menu', () => {
  const made = page(INDIA, NUMBERED);
  made.context.BKSH.ctl.resolveLine = () => ({ ok: false, why: 'not this rate' });
  made.run('BANK_ONE.open = "a"; bnoPlain = (words) => words; bnoRatePicked("gst_0.25")');
  assert.equal(made.run('BANK_ONE.pick.tax'), '');
  assert.equal(made.run('BANK_ONE.refused'), 'not this rate');
});

/* Without the engine the check answers '' and a wrong number looks fine until the server refuses it. */
test('the Bank page loads the number check and the engine it asks', () => {
  const bank = (pageText('accounts.html').match(/data-late-group="bank" src="[^"]+"/g) || []).join(' ');
  for (const src of ['/engine/profilemap.js', '/app/cap-tax-number.js', '/app/bank-one-tax.js']) assert.ok(bank.includes('"' + src + '"'), src);
});

test('a wrong number is refused in words that name the tax number of the shop', () => {
  const context = { taxIdWord: () => 'GSTIN', txf: (words, parts) => words.replace('{id}', parts.id) };
  context.window = context;
  context.self = context;
  vm.createContext(context);
  for (const file of ['engine/profilemap.js', 'app/cap-tax-number.js']) vm.runInContext(fs.readFileSync(path.join(PUBLIC, file), 'utf8'), context);
  assert.match(context.csuGstinWhy('29ABC'), /GSTIN/);
});

/* A nil, free or exempt kind carries no tax. A row that says both is not posted by any press; the same row with no tax goes, in India and in Australia. */
for (const [name, kinds, kind] of [['India', INDIA, 'exempt'], ['Australia', AUSTRALIA, 'gst_free']]) {
  test(name + ': a kind that bears no tax goes with tax 0 and is held with tax on it', async () => {
    assert.equal(page(kinds, { tax: { kind, rate: 0, tax_minor: 0 } }).run('bnoCanPost(line)'), true);
    const made = page(kinds, { tax: { kind, rate: 0, tax_minor: 5 } });
    assert.equal(made.run('bnoRateAsked(line)'), true);
    assert.equal(made.run('bnoCanJoin(line)'), false);
    await made.run('bnoPost("a")');
    assert.equal(made.sent.length, 0);
  });
}

test('one rate: the tick as before, no rate menu and no supplier row', () => {
  const made = page(AUSTRALIA);
  assert.equal(made.run('bnoKinds().on'), 'taxable');
  assert.equal(made.run('bnoKinds().off'), 'gst_free');
  assert.equal(made.run('bnoSeveralRates()'), false);
  assert.equal(made.run('bnoRateAsked(line)'), false);
  assert.equal(made.run('bnoSupplierHtml(line)'), '');
});
