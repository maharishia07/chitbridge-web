/* tests/gst-left-out-in5.test.cjs: IN-new-5 (web). When the server says entries typed into the books with tax are NOT in the GST return
 * (typed_not_in_return: top level of GET /api/tax/ledger, inside _cb of GET /api/tax/gstr), both GST screens show its `words` EXACTLY as sent, as a warning
 * ABOVE the figures and the downloads. Absent (an older api) = nothing drawn. checked false = the same warning, never "nothing missing". Nothing is computed here.
 * Screens: the workshop Tax band (cap-admin.js misTax) and CB Finance > Returns (cap-finance-returns.js frShow, frGet). Helpers: core-answers.js taxLeftOutOf, taxLeftOutHtml.
 * HAND CASES: (1) 4 entries with tax 180.00 + 180.00 = 360.00 left out · (2) 2 entries with tax 0.00 · (3) checked false (the server could not look) · (4) absent · (5) an AU shop.
 * CI / a booked box only. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const P = path.join(__dirname, '..', 'public', 'app') + '/';
const read = (name) => fs.readFileSync(P + name, 'utf8');
function part(src, name) {
  const found = new RegExp('^(?:async )?function ' + name + '\\(', 'm').exec(src);
  assert.ok(found, 'found ' + name);
  const rest = src.slice(found.index);
  return rest.slice(0, rest.search(/\n}\n/) + 3);
}
const helpers = read('core-answers.js'), admin = read('cap-admin.js'), returns = read('cap-finance-returns.js');
const WORDS4 = '4 entries typed into your books carry GST of 360.00 and are not in this return. Add them before you file.';
const NOTE = {
  four: { checked: true, entries: 4, credit_notes: 0, tax_minor: { cgst: 18000, sgst: 18000, igst: 0, cess: 0 }, taxable_minor: 400000, currency: 'INR', words: WORDS4 },
  zero: { checked: true, entries: 2, credit_notes: 0, tax_minor: { cgst: 0, sgst: 0, igst: 0, cess: 0 }, taxable_minor: 20000, currency: 'INR', words: '2 entries typed into your books carry no GST (0.00) and are not in this return.' },
  unchecked: { checked: false, entries: null, credit_notes: null, tax_minor: null, taxable_minor: null, currency: 'INR', words: 'We could not check the entries typed into your books against this return. Look at them before you file.' }
};
function page(extra) {
  const nodes = {};
  const ctx = Object.assign({ console, taxNumberShown: (country, number) => String(number || ''), tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => o[k]), nodes,
    esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    document: { getElementById: (id) => nodes[id] || null } }, extra || {});
  vm.createContext(ctx);
  vm.runInContext(part(helpers, 'taxLeftOutOf') + part(helpers, 'taxLeftOutHtml'), ctx);
  return ctx;
}
let pass = 0, fail = 0;
const queue = [];
const t = (name, fn) => queue.push([name, fn]);
const drawn = (html) => (html.match(/data-testid="tax-left-out"/g) || []).length;

t('helpers: the words go out exactly as sent (escaped, not reworded); 4 entries with tax, 2 entries with tax 0.00, checked false', () => {
  const ctx = page(), html = vm.runInContext('taxLeftOutHtml', ctx);
  const four = html(NOTE.four);
  assert.ok(four.includes(WORDS4) && drawn(four) === 1 && /data-checked="yes"/.test(four));
  const zero = html(NOTE.zero);
  assert.ok(zero.includes(NOTE.zero.words) && drawn(zero) === 1, 'entries with tax 0.00 are warned too: the server decides, the browser does not');
  const unchecked = html(NOTE.unchecked);
  assert.ok(unchecked.includes(NOTE.unchecked.words) && /data-checked="no"/.test(unchecked), 'checked false is the SAME warning');
  assert.ok(!/nothing (is )?missing|all entries|complete/i.test(unchecked), 'never "nothing missing"');
  assert.ok(html({ checked: true, words: '<b>x</b> & y' }).includes('&lt;b&gt;x&lt;/b&gt; &amp; y'), 'escaped');
});
t('helpers: absent = nothing drawn (an older api, null, an empty object, no words)', () => {
  const ctx = page(), draw = (x) => vm.runInContext('taxLeftOutHtml', ctx)(vm.runInContext('taxLeftOutOf', ctx)(x));
  for (const reply of [undefined, null, {}, { _cb: {} }, { _cb: { typed_not_in_return: null } }, { typed_not_in_return: { checked: true } }]) assert.strictEqual(draw(reply), '', JSON.stringify(reply));
  assert.strictEqual(vm.runInContext('taxLeftOutOf', ctx)({ typed_not_in_return: NOTE.four }), NOTE.four, 'the ledger carries it at the top level');
  assert.strictEqual(vm.runInContext('taxLeftOutOf', ctx)({ _cb: { typed_not_in_return: NOTE.zero } }), NOTE.zero, 'a GSTR file carries it inside _cb');
});

/* the workshop Tax band */
function band(country, note) {
  const ledger = { gstin: '27AAPFU0939F1ZV', registration: 'regular', provisional: true, count: 0, rows: [], output: { tax: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0 }, itc: { tax: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0 }, net: { total: 0, cgst: 0, sgst: 0, igst: 0 } };
  if (note) ledger.typed_not_in_return = note;
  const ctx = page({ SESSION: { country }, UI: { _taxLedger: ledger }, loadTaxLedger() {}, _misHead: (a, b) => '<h3>' + a + '</h3>' + b, misTaxMonth: () => '2026-11', inr: String, taxDroppedHTML: () => '', _misTaxHeads: () => '', _misTaxRows: () => '', 
    packRegForm: (code) => ({ railReturn: code === 'IN' }) });
  vm.runInContext(part(admin, 'misTax'), ctx);
  return vm.runInContext('misTax()', ctx);
}
t('Tax band (India): the warning is ABOVE the figures and the GSTR downloads; absent draws none', () => {
  for (const key of ['four', 'zero', 'unchecked']) {
    const html = band('IN', NOTE[key]);
    assert.ok(html.includes(NOTE[key].words) && drawn(html) === 1, key);
    assert.ok(html.indexOf('tax-left-out') < html.indexOf('mis-tax-output') && html.indexOf('tax-left-out') < html.indexOf('misTaxExport'), key + ': before the figures and the download');
  }
  assert.strictEqual(drawn(band('IN', null)), 0, 'absent: nothing drawn');
});
t('Tax band (AU shop): told where its return is; no GST warning, even if an answer carried one', () => {
  const html = band('AU', NOTE.four);
  assert.ok(html.includes('Your return is prepared in Accounts') && drawn(html) === 0);
});

/* CB Finance > Returns */
function returnsPage(replyFor) {
  const slot = { innerHTML: '' }, view = { innerHTML: '' }, out = { innerHTML: '' };
  const ctx = page({ RETURNS_TAB: { viewGen: 0 }, frViewHTML: () => '<p>figures</p>', fmtMoney: String, scrErr: () => 'ERR', frNotesHtml: () => '', frTotalsHtml: () => '',
    CBAction: { run: async (btn, fn, opts) => { const value = await fn(); opts.outcome(value); } },
    gstrDownload: async (month, form, onReply) => { onReply(replyFor(form)); return form + '-' + month + '.json'; },
    api: async (name, o) => replyFor(o.query.form) });
  ctx.nodes.fr_left = slot; ctx.nodes.fr_view = view; ctx.nodes.fr_out = out; ctx.nodes.fr_month = { value: '2026-11' };
  vm.runInContext(part(returns, 'frWarnWords') + part(returns, 'frWarningsHtml') + part(returns, 'frLeftOut') + part(returns, 'frShow') + part(returns, 'frGet'), ctx);
  return { ctx, slot, view, out };
}
const gstr = (note) => () => ({ sup_details: {}, _cb: Object.assign({ setoff: null }, note ? { typed_not_in_return: note } : {}) });
t('Returns: the month on screen shows the warning in its own slot, above the figures; absent clears it', async () => {
  for (const key of ['four', 'zero', 'unchecked']) {
    const screen = returnsPage(gstr(NOTE[key]));
    await vm.runInContext('frShow()', screen.ctx);
    assert.ok(screen.slot.innerHTML.includes(NOTE[key].words), key);
    assert.ok(/<p>figures<\/p>/.test(screen.view.innerHTML), 'the figures stay in their own place');
  }
  const none = returnsPage(gstr(null));
  none.slot.innerHTML = 'old';
  await vm.runInContext('frShow()', none.ctx);
  assert.strictEqual(none.slot.innerHTML, '', 'absent: nothing drawn, and an earlier month\'s warning is gone');
});
t('Returns: the slot sits above the month picker and both downloads in the card', () => {
  const at = (needle) => returns.indexOf(needle);
  assert.ok(at('id="fr_left"') > 0 && at('id="fr_left"') < at('id="fr_month"') && at('id="fr_month"') < at('data-testid="fr-gstr1"'));
});
t('Returns: a GSTR-1 file\'s own note replaces the slot; a file without one leaves it', async () => {
  const screen = returnsPage((form) => gstr(form === 'gstr1' ? NOTE.zero : NOTE.four)(form));
  await vm.runInContext('frShow()', screen.ctx);
  assert.ok(screen.slot.innerHTML.includes(WORDS4));
  await vm.runInContext("frGet('gstr1', null)", screen.ctx);
  assert.ok(screen.slot.innerHTML.includes(NOTE.zero.words), 'the file just built says its own');
  const quiet = returnsPage(gstr(null));
  quiet.slot.innerHTML = 'kept';
  await vm.runInContext("frGet('gstr1', null)", quiet.ctx);
  assert.strictEqual(quiet.slot.innerHTML, 'kept');
});
t('Returns: an AU shop is never asked for a GSTR read (the rail card is the rail return only)', () => {
  assert.ok(/if \(pack && packRegForm\(pack\.id\)\.railReturn\) \{\s*frPaintRail\(node\);/.test(returns), 'frShow is reached only from frPaintRail');
  assert.ok(!/frShow\(\)/.test(part(returns, 'frPaintOther')));
});
(async () => {
  for (const [name, fn] of queue) {
    try { await fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + String(e.stack || e.message).split('\n').slice(0, 4).join(' | ')); }
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
