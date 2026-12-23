'use strict';
/* CTRY-149 (web twin of api #1783, head 3fdae372b): the country-setup Save draws the warnings the answer puts ON its basis_ground question (asks[].warnings: [{code, words}]; the PUT has no top-level warnings key) under the form, each line with its code
   (data-cb-warning-code; data-cb-error-code is for refusals only, see ctry-149-warning-card.test.cjs), never blocks the save, and a save with none draws none. The BAS notes (cap-period.js
   `pr-note-N`, in the fold "How it was read") already carry the same words from answer.notes: pinned here so the path is not lost.
   Same vm harness as startfix-country-save-once.test.cjs; no browser. Run: node tests/ctry-149-cash-warnings.test.cjs */
const fs = require('fs'), vm = require('vm'), assert = require('assert');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const src = ['cap-country-tax.js', 'cap-country.js'].map((f) => fs.readFileSync(__dirname + '/../public/app/' + f, 'utf8')).join('\n');
const reply = (warnings) => ({ done: true, country: { code: 'AU' }, currency: 'AUD', fy_start_month: 7, tax: { registered: true, number: '98765432122' }, countries: [],
  asks: [{ key: 'basis_ground', label: 'Why the cash basis may be used', kind: 'choice', options: [{ value: 'small_business_entity', label: 'Small business' }], why: 'Say which rule.', warnings }] });
function load(saveReply) {
  const outcomes = []; const nodes = { 'cs-save': {} };
  const sb = {
    console, setTimeout, SESSION: { token: 't' }, window: {}, location: {}, navigator: { language: 'en-AU' },
    tx: (s) => s, txf: (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]), esc: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
    SHOP_SUPPLIES: [{ v: 'goods', t: 'Goods' }], CBUnsaved: { form() {} }, toast() {}, go() {}, govCtx() { return null; }, modeRibbon: () => '', logo: () => '',
    CBAction: { run(btn, fn, o) { return fn().then((p) => o.outcome(p)); } },
    api: (name) => Promise.resolve(name === 'countrySetupSave' ? saveReply : {}),
    document: { getElementById: (id) => nodes[id] || null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {} }), addEventListener() {} },
  };
  sb.window = sb; const cx = vm.createContext(sb);
  for (const f of ['engine/money.js', 'engine/tax.js', 'engine/locale.js', 'app/shop-time.js', 'app/helpers.js']) vm.runInContext(fs.readFileSync(__dirname + '/../public/' + f, 'utf8'), cx);
  vm.runInContext(src, cx);
  const host = { innerHTML: '' };
  sb.CSU.host = host; sb.CSU.loading = false; sb.CSU.readErr = true; sb.CSU.flags = {};
  sb.CSU.p = { done: true, country: { code: 'AU' }, currency: 'AUD', fy_start_month: 7, tax: { registered: true, number: '98765432122' }, countries: [] };
  sb.csuPrefill(); sb.renderCountrySetup();
  return { sb, host, outcomes };
}
(async () => {
  const words = 'No cash-basis ground is on file, or it is not one this pack knows. Pick the ground you rely on and ask your accountant.';
  let t = load(reply([{ code: 'cash_basis_ground_missing', words }, { code: 'cash_basis_limit', words: 'Your recorded sales look over the limit for the ground you chose (small_business_entity), for both the previous year and this year. This is a warning, not a refusal: aggregated turnover includes connected entities we cannot see. Ask your accountant.' }]));
  ok(!/cs-warning/.test(t.host.innerHTML), 'before a save no warning is drawn');
  t.sb.csuSave(); await new Promise((r) => setTimeout(r, 20));
  const html = t.host.innerHTML;
  ok(/data-testid="cs-warning" data-cb-warning-code="cash_basis_ground_missing">No cash-basis ground is on file/.test(html), 'the missing-ground warning is drawn in the server words with its code');
  ok(/data-cb-warning-code="cash_basis_limit"/.test(html) && (html.match(/data-testid="cs-warning"/g) || []).length === 2, 'both warnings are drawn, one line each');
  ok(/data-testid="cs-saved"/.test(html), 'a warning does not stop the save: Saved is said as well');
  t = load(reply([]));
  t.sb.csuSave(); await new Promise((r) => setTimeout(r, 20));
  ok(!/cs-warning/.test(t.host.innerHTML) && /cs-saved/.test(t.host.innerHTML), 'a save with no warnings draws none');
  t = load({ done: true, country: { code: 'AU' }, currency: 'AUD', fy_start_month: 7, tax: { registered: true }, countries: [] });
  t.sb.csuSave(); await new Promise((r) => setTimeout(r, 20));
  ok(!/cs-warning/.test(t.host.innerHTML), 'an old server answer without the ask draws none');
  const period = fs.readFileSync(__dirname + '/../public/app/cap-period.js', 'utf8');
  ok(/(?:r\.notes|peFoldedNotes\(returnAnswer\))\.map\(\(item, index\) => '<div class="pe-note" data-testid="pr-note-'/.test(period), 'the BAS notes (the same words) are drawn line by line from answer.notes');
  console.log(n + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
