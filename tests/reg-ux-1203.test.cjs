'use strict';
/* walk 3 Dec W-46 · W-45 · W-47 (Register). W-46: step 2 has TWO rows — "Money format" (the symbol, the pack's decimals) and "Date format" — from the ONE
   sample formatter (helpers.js formatSample) that Country setup also calls; W-47: step 2 has "‹ Back" to step 1 with the typed fields and the country kept and the code
   dropped, and opening the form (New shop) starts fresh; W-45: the public New shop page is not framed as "Settings". W-03/W-27/W-31 stay covered by setup-gate-1202.
   MUTATION: each fix undone → red. Run: node tests/reg-ux-1203.test.cjs (CI only; not on the laptop) */
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const { pageText } = require('../e2e/lib/page-text.cjs');
const ROOT = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(ROOT, 'public', f), 'utf8');
let bad = 0; const ok = (n, f) => { try { f(); console.log('  ok  ', n); } catch (e) { bad++; console.log('  FAIL', n, e.message); } };
const HP = read('app/helpers.js'), SAMPLE = HP.slice(HP.indexOf('var FORMAT_SAMPLE_AMOUNT'), HP.indexOf('/* ⭐ T3-P1-MONEY: THE ONE GSTR DOWNLOAD'));
function register() {
  const sb = { console, setTimeout, window: {}, location: {}, navigator: { language: 'en-NZ' }, tx: (s) => s, txf: (s) => s, esc: (s) => String(s == null ? '' : s),
    escJs: (s) => String(s), monthNames: () => [], CBUnsaved: { form() {} }, cblog() {}, val: () => '',
    ui: { field: (o) => '<input id="' + o.id + '">', select: () => '' }, STAGES: {}, CFG: {}, EP: {}, modeRibbon: () => '', logo: () => '',
    document: { getElementById: () => null, querySelector: () => null, addEventListener() {} } };
  sb.window = sb; const cx = vm.createContext(sb);
  for (const f of ['engine/locale.js', 'app/shop-time.js']) vm.runInContext(read(f), cx);
  vm.runInContext(read('app/register-form.js'), cx); vm.runInContext(read('app/register-country.js'), cx); /* regReset asks regTicketOfTab, which moved here with the provider part (#1120) */ vm.runInContext(SAMPLE, cx);
  vm.runInContext('renderRegister = function () {};', cx);
  return (code) => vm.runInContext(code, cx);
}
const NZ = { code: 'NZ', name: 'New Zealand', currency: 'NZD', fy_start_month: 4, tax: { scheme: 'GST' }, locale: 'en-NZ', languages: ['en'], zones: ['Pacific/Auckland'], offer: { timezone: 'Pacific/Auckland' } };
const run = register();
run("REG = { step: 'otp', spin: { installation: null, countries: [" + JSON.stringify(NZ) + "] }, country: 'NZ' };");
const row = (k) => run("regSpinRows().filter(function (x) { return x.key === '" + k + "'; })[0]");
ok('W-46 two rows: "Money format" carries the symbol, "Date format" the day alone', () => {
  const money = row('moneylooks'), dates = row('dates');
  assert.ok(money && money.what === 'Money format' && /\$/.test(money.value) && /1,234,567,890\.89/.test(money.value) && !/Dec|Jan|Nov/.test(money.value), JSON.stringify(money));
  assert.ok(dates && dates.what === 'Date format' && /\d{2} [A-Z][a-z]{2} \d{4}/.test(dates.value) && !/1,234/.test(dates.value), JSON.stringify(dates));
  assert.ok(!run("regSpinRows().some(function (x) { return x.what === 'Format'; })"));
});
ok('W-46 one formatter: register-form and cap-country both call formatSample, neither writes its own Intl number sample', () => {
  assert.ok(read('app/register-form.js').includes('formatSample(') && read('app/cap-country.js').includes('formatSample('));
  assert.ok(!/new Intl\.NumberFormat\(locale, \{ minimumFractionDigits/.test(read('app/register-form.js')));
  assert.ok(/var CSU_SAMPLE = FORMAT_SAMPLE_AMOUNT/.test(read('app/cap-country.js')));
});
ok('W-47 Back from the code step shows step 1 with the fields and the country kept, the tick and the error dropped', () => {
  run("REG = { step: 'otp', shop: 'Kiwi Traders', name: 'kiwitraders', email: 'a@example.com', country: 'NZ', zone: 'Pacific/Auckland', agreed: true, err: 'x', busy: false, spin: { countries: [] } };");
  run('regBack()');
  assert.strictEqual(run('REG.step'), 'form'); assert.strictEqual(run('REG.country'), 'NZ'); assert.strictEqual(run('REG.shop'), 'Kiwi Traders');
  assert.strictEqual(run('REG.email'), 'a@example.com'); assert.strictEqual(run('!!REG.agreed'), false); assert.strictEqual(run('REG.err'), '');
  assert.ok(run('!!REG.spin'), 'the country list is kept, so the country is selectable');
});
ok('W-47 step 2 paints the Back control', () => {
  assert.ok(/data-testid="reg-back"[^>]*onclick="regBack\(\)"/.test(read('app/register-steps.js'))); /* the code step moved to register-steps.js (1 Jan 2027) */
});
ok('W-47 opening the form (New shop) starts fresh: a pending step 2 is not carried over', () => {
  run("REG = { step: 'otp', shop: 'Old', name: 'old', email: 'o@example.com', country: 'NZ', spin: {} };");
  run('CBRegistration.mount(null, null)');
  assert.strictEqual(run('REG.step'), 'form'); assert.strictEqual(run('REG.shop'), ''); assert.ok(!run('REG.country'));
});
ok('W-45 the public New shop page is named "Register", not "Settings" (page title, bar name, side name)', () => {
  const s = pageText('settings.html');
  assert.ok(/document\.title = window\.tx \? tx\('Register your business'\)/.test(s));
  assert.ok(/title: isNew \? \{ icon: '[^']*', name: 'Register' \} : undefined/.test(s) && /manifest: isNew \? \{ entries: \[\] \} : undefined/.test(s));
  assert.ok(/name: isNew \? 'Register' : 'Settings'/.test(s));
});
ok('W-03 AU (several zones, none offered): step 2 shows the city question, or says Country setup asks next, never "not known"', () => {
  const AU = { code: 'AU', name: 'Australia', currency: 'AUD', fy_start_month: 7, tax: { scheme: 'GST' }, locale: 'en-AU', languages: ['en'], zones: ['Australia/Sydney', 'Australia/Perth'], offer: { timezone: '' } };
  const r2 = register();
  r2("REG = { step: 'otp', spin: { installation: null, countries: [" + JSON.stringify(AU) + "] }, country: 'AU' }; ui.select = undefined;");
  const z = r2("regSpinRows().filter(function (x) { return x.key === 'timezone'; })[0]");
  assert.ok(z.known === true && z.value === 'set in Country setup, next', JSON.stringify(z));
});
ok('W-03 the New shop page loads ui-select.js (the walk path had no ui.select, so the city question was empty)', () => {
  const s = pageText('settings.html');
  assert.ok(/<script src="\/app\/ui-select\.js"><\/script>/.test(s) && s.indexOf('ui-select.js') < s.indexOf('register-form.js'));
});
console.log('8 checks, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
