'use strict';
/* CTRY-149 follow-up (walk 17, screen C02): a warn-only answer item on the country Save (200, asks[basis_ground].warnings) must NOT look like a failure.
   The error card's stamp (data-cb-error-code) is for refusals only; a warning is a notice line (data-cb-warning-code) with ONE inline way to pick the
   ground (the same ask control, field ask:basis_ground), and it goes quiet once a ground is picked. A refused Save (an error answer) still draws the
   error line (cs-err) and no warning. Same vm harness as ctry-149-cash-warnings.test.cjs; no browser. Run: node tests/ctry-149-warning-card.test.cjs */
const fs = require('fs'), vm = require('vm'), assert = require('assert');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const src = ['cap-country-tax.js', 'cap-country.js'].map((f) => fs.readFileSync(__dirname + '/../public/app/' + f, 'utf8')).join('\n');
const WORDS = 'No cash-basis ground is on file, or it is not one this pack knows. Pick the ground you rely on and ask your accountant.';
const reply = (warnings) => ({ done: true, country: { code: 'AU' }, currency: 'AUD', fy_start_month: 7, tax: { registered: true, number: '98765432122' }, countries: [],
  asks: [{ key: 'basis_ground', label: 'Why the cash basis may be used', kind: 'choice', options: [{ value: 'small_business_entity', label: 'Small business' }], why: 'Say which rule.', warnings }] });
function load(saveAnswer, refuse) {
  const nodes = { 'cs-save': {} };
  const sb = {
    console, setTimeout, SESSION: { token: 't' }, window: {}, location: {}, navigator: { language: 'en-AU' },
    tx: (s) => s, txf: (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]), esc: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
    SHOP_SUPPLIES: [{ v: 'goods', t: 'Goods' }], CBUnsaved: { form() {} }, toast() {}, go() {}, govCtx() { return null; }, modeRibbon: () => '', logo: () => '',
    CBAction: { run(btn, fn, o) { return fn().then((p) => o.outcome(p), (err) => o.onFail(err.message, err)); } },
    api: (name) => (name === 'countrySetupSave' ? (refuse ? Promise.reject(Object.assign(new Error('Country and money never change.'), { status: 409, code: 'COUNTRY_CHANGE_IS_NEW_ENTITY' })) : Promise.resolve(saveAnswer)) : Promise.resolve({})),
    document: { getElementById: (id) => nodes[id] || null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {} }), addEventListener() {} },
  };
  sb.window = sb; const cx = vm.createContext(sb);
  for (const f of ['engine/money.js', 'engine/tax.js', 'engine/locale.js', 'app/shop-time.js', 'app/helpers.js']) vm.runInContext(fs.readFileSync(__dirname + '/../public/' + f, 'utf8'), cx);
  vm.runInContext(src, cx);
  const host = { innerHTML: '' };
  sb.CSU.host = host; sb.CSU.loading = false; sb.CSU.readErr = true; sb.CSU.flags = {};
  sb.CSU.p = { done: true, country: { code: 'AU' }, currency: 'AUD', fy_start_month: 7, tax: { registered: true, number: '98765432122' }, countries: [] };
  sb.csuPrefill(); sb.renderCountrySetup();
  return { sb, host };
}
const wait = () => new Promise((r) => setTimeout(r, 20));
(async () => {
  let t = load(reply([{ code: 'cash_basis_ground_missing', words: WORDS }]));
  t.sb.csuSave(); await wait();
  let html = t.host.innerHTML;
  ok(/data-testid="cs-warning"[^>]*data-cb-warning-code="cash_basis_ground_missing"/.test(html) && html.includes('No cash-basis ground is on file'), 'a warn-only item is drawn as a notice line with its code');
  ok(!/data-cb-error-code/.test(html), 'a warning never carries the error card stamp (data-cb-error-code)');
  ok(!/data-testid="cs-err"/.test(html) && /data-testid="cs-saved"/.test(html), 'a warning is no error: no cs-err, Saved is said');
  ok(!/cs-warn-pick/.test(html) && (html.match(/ask:basis_ground/g) || []).length === 1, 'the ground is asked ONCE: the question row picks it, the warning box has no second picker (SET-REG-26)');
  t.sb.csuSet('ask:basis_ground', 'small_business_entity');
  ok(!/cs-warning/.test(t.host.innerHTML), 'once a ground is picked the missing-ground warning goes quiet');
  t = load(null, true);
  t.sb.csuSave(); await wait();
  html = t.host.innerHTML;
  ok(/data-testid="cs-err"/.test(html) && !/cs-warning/.test(html), 'a refused Save still draws the error line and no warning');
  console.log(n + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
