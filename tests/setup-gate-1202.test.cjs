'use strict';
/* Walk 2 Dec 2026 (lane setup-gate-1202), twin of the api's w28-switch-on-answers:
   W-29  an unset tax registration on Country setup is the QUESTION (the select), not "Not set yet" + pencil, even after the step was saved; an answered one keeps value + pencil
   W-06  the pack's setup asks (AU: BAS period, GST basis) are rows; a choice marked `coming` is shown, disabled, never selected
   W-27  one zone name (CBShopTime.zoneName): Asia/Kolkata reads Kolkata everywhere
   W-31  one day sample (CBShopTime.sampleDay): "2 Dec 2026" words in the pack's order, not 2026/12/02
   W-03  Register step 2: a several-zone country asks the city (a select of the pack's zones), never "not known"; the pick goes with verify as `timezone`
   Runs public/app/*.js in a vm with stubs (no browser). Run on CI. */
const fs = require('fs'), vm = require('vm'), assert = require('assert');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const read = (f) => fs.readFileSync(__dirname + '/../public/' + f, 'utf8');
const src = ['cap-country-tax.js', 'cap-country.js'].map((f) => read('app/' + f)).join('\n');
const AU_ASKS = [
  { key: 'period', label: 'BAS period', kind: 'choice', required: true, options: [{ value: 'quarterly', label: 'Every three months (quarterly)' }, { value: 'monthly', label: 'Every month' }], why: 'w' },
  { key: 'basis', label: 'How GST is reported', kind: 'choice', required: true, options: [{ value: 'cash', label: 'Cash: tax is reported when paid', coming: true }, { value: 'accrual', label: 'Accrual (non-cash): tax is reported when invoiced' }], why: 'w' }
];
function setup(p) {
  const nodes = {};
  const sb = {
    console, setTimeout, SESSION: { token: 't' }, window: {}, location: {}, navigator: { language: 'en-AU' },
    tx: (s) => s, txf: (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]), esc: (s) => String(s == null ? '' : s),
    SHOP_SUPPLIES: [{ v: 'goods', t: 'Goods' }], CBUnsaved: { form() {} }, toast() {}, go() {}, govCtx() { return null; }, modeRibbon: () => '', logo: () => '',
    CBAction: { run(btn, fn) { return fn(); } }, api: () => Promise.resolve({}),
    document: { getElementById: (id) => nodes[id] || null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {} }), addEventListener() {} },
  };
  sb.window = sb; const cx = vm.createContext(sb);
  for (const f of ['engine/money.js', 'engine/tax.js', 'engine/locale.js', 'app/shop-time.js', 'app/helpers.js']) vm.runInContext(read(f), cx);
  vm.runInContext(src, cx);
  const host = { innerHTML: '' };
  sb.CSU.host = host; sb.CSU.loading = false; sb.CSU.readErr = true; sb.CSU.flags = {};
  sb.CSU.p = Object.assign({ done: true, country: { code: 'AU' }, currency: 'AUD', fy_start_month: 7, countries: [], zones: ['Australia/Sydney'], timezone: 'Australia/Sydney', asks: AU_ASKS, asked: {} }, p);
  sb.csuPrefill(); sb.renderCountrySetup();
  return { sb, host };
}
const row = (h, key) => (h.innerHTML.match(new RegExp('data-testid="cs-row-' + key + '"[\\s\\S]*?</div>')) || [''])[0];

/* W-29 */
let t = setup({ tax: { registered: null, number: null, scheme: null } });
ok(/id="cs-tax-reg"/.test(row(t.host, 'tax')) && !/cs-change-tax/.test(row(t.host, 'tax')) && !/Not set yet/.test(row(t.host, 'tax')), 'W-29: a saved step with tax registration unanswered shows the select, not "Not set yet" + pencil');
t = setup({ tax: { registered: false, number: null, scheme: null } });
ok(/cs-change-tax/.test(row(t.host, 'tax')) && /Not registered/.test(row(t.host, 'tax')) && !/id="cs-tax-reg"/.test(row(t.host, 'tax')), 'W-29: an answered "Not registered" keeps its value + pencil');
t = setup({ tax: { registered: null } });
t.sb.csuSet('registered', 'no');
ok(/cs-change-tax/.test(row(t.host, 'tax')), 'W-29: after the person answers, the row closes to value + pencil');

/* W-06 */
t = setup({ tax: { registered: false } });
const basis = row(t.host, 'ask_basis'), period = row(t.host, 'ask_period');
ok(/id="cs-ask-period"/.test(period) && /BAS period/.test(period) && /Every month/.test(period), 'W-06: the BAS period is a setup row from the pack asks');
ok(/id="cs-ask-basis"/.test(basis) && /<option value="cash" disabled>Cash: tax is reported when paid \(coming\)/.test(basis) && !/value="cash"[^>]*selected/.test(basis), 'W-06: cash basis is shown "coming", disabled, never selected');
t.sb.csuSet('ask:period', 'monthly'); t.sb.csuSet('ask:basis', 'accrual');
ok(JSON.stringify(t.sb.csuParticulars(t.sb.CSU.edit)) === JSON.stringify({ period: 'monthly', basis: 'accrual' }), 'W-06: the save carries both answers in particulars');

/* W-27 / W-31 */
const w = t.sb.CBShopTime;
ok(w.zoneName('Asia/Kolkata') === 'Kolkata' && w.zoneName('Australia/Perth') === 'Perth (WA)' && w.zoneName('Australia/Eucla') === 'Eucla', 'W-27: one zone name: city, or the common AU name');
const day = w.sampleDay('ar-AE', Date.UTC(2026, 11, 2, 12));
ok(/^\d{2} Dec 2026$/.test(day) || /Dec/.test(day) && !/^2026/.test(day), 'W-31: the AE sample reads "' + day + '", never 2026/12/02');
ok(w.sampleDay('en-AU', Date.UTC(2026, 11, 2, 12)) === '02 Dec 2026', 'W-31: AU sample is 02 Dec 2026' /* the owner, 26 Dec: the day in two digits everywhere */);

/* W-03: the register panel */
function register(pk) {
  const sb = {
    console, setTimeout, window: {}, location: {}, navigator: { language: 'en-AU' },
    tx: (s) => s, txf: (s) => s, esc: (s) => String(s == null ? '' : s), monthNames: () => [], CBUnsaved: { form() {} },
    ui: { field: () => '', select: (o) => '<select data-testid="' + o.testid + '" data-value="' + (o.value || '') + '">' + o.options.map((x) => '<option value="' + x.value + '">' + x.label + '</option>').join('') + '</select>' },
    document: { getElementById: () => null, querySelector: () => null, addEventListener() {} },
  };
  sb.window = sb; const cx = vm.createContext(sb);
  for (const f of ['engine/locale.js', 'app/shop-time.js']) vm.runInContext(read(f), cx);
  vm.runInContext(read('app/register-form.js'), cx);
  const hp = read('app/helpers.js'); vm.runInContext(hp.slice(hp.indexOf('var FORMAT_SAMPLE_AMOUNT'), hp.indexOf('/* ⭐ T3-P1-MONEY: THE ONE GSTR DOWNLOAD')), cx);
  vm.runInContext("REG = { step: 'otp', spin: { installation: { country: 'AU' }, countries: [" + JSON.stringify(pk) + "] }, country: '" + (pk.code || 'AU') + "' }; renderRegister = function () {};", cx);
  return (code) => vm.runInContext(code, cx);
}
const AU = { code: 'AU', currency: 'AUD', fy_start_month: 7, tax: { scheme: 'GST', id: 'ABN' }, locale: 'en-AU', languages: ['en'], zones: ['Australia/Sydney', 'Australia/Perth', 'Australia/Eucla'], offer: { timezone: '' } };
let run = register(AU);
let zoneRow = run("regSpinRows().filter(function (x) { return x.key === 'timezone'; })[0]");
ok(zoneRow.known === true && /data-testid="reg-zone"/.test(zoneRow.value) && /Perth \(WA\)/.test(zoneRow.value) && /Eucla/.test(zoneRow.value), 'W-03: AU (eleven zones, none offered) asks the city, not "not known"');
run("regZoneChanged('Australia/Perth')");
ok(run('REG.zone') === 'Australia/Perth', 'W-03: the picked city is kept');
/* AW-05 (walk 3 Dec, sit-au): the server OFFERED Sydney and the row was fixed text, no way to pick Perth; a several-zone country always offers the pick, the offer preselected */
run = register(Object.assign({}, AU, { offer: { timezone: 'Australia/Sydney', from: 'This ChitBridge runs in Australia' } }));
zoneRow = run("regSpinRows().filter(function (x) { return x.key === 'timezone'; })[0]");
ok(/data-testid="reg-zone"/.test(zoneRow.value) && /Perth \(WA\)/.test(zoneRow.value), 'AW-05: AU with Sydney offered still offers Perth (a pick, not fixed text)');
ok(/data-value="Australia\/Sydney"/.test(zoneRow.value), 'AW-05: the offered Sydney is the one shown picked (untouched, the server keeps its offer)');
const IN = { code: 'IN', currency: 'INR', fy_start_month: 4, tax: { scheme: 'GST' }, locale: 'en-IN', languages: ['en'], zones: ['Asia/Kolkata'], offer: { timezone: 'Asia/Kolkata' } };
run = register(IN);
zoneRow = run("regSpinRows().filter(function (x) { return x.key === 'timezone'; })[0]");
ok(zoneRow.known === true && zoneRow.value === 'Kolkata', 'W-27: IN shows "Kolkata", never the IANA id');
const fmt = run("regSpinRows().filter(function (x) { return x.key === 'dates'; })[0].value");
ok(/Dec|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov/.test(fmt), 'W-31: the Dates row writes a month word (' + fmt.replace(/<[^>]+>/g, '') + ')');

/* W-34: the tax number is checked as it is typed, from the pack's shape */
const AUROW = { code: 'AU', name: 'Australia', currency: 'AUD', zones: ['Australia/Sydney'], tax: { scheme: 'GST', id: 'ABN', id_shape: { length: 11, numeric: true } } };
t = setup({ done: false, tax: { registered: true, number: '', scheme: 'regular' }, countries: [AUROW] });
const sbw = t.sb;
ok(sbw.csuTaxShapeWhy('AU', '98765432122ep') === "Only digits. 'e', 'p' aren't allowed.", 'W-34: letters named');
ok(sbw.csuTaxShapeWhy('AU', '5300408') === '11 digits needed, 7 typed.', 'W-34: how many digits needed and typed');
ok(sbw.csuTaxShapeWhy('AU', '98 765 432 122') === '' && sbw.csuTaxShapeWhy('AU', '') === '', 'W-34: a right shape (spaces ignored) or nothing typed says nothing');
ok(sbw.csuTaxShapeWhy('IN', 'abc') === '', 'W-34: a pack with no shape (GSTIN) invents none');
/* NZ: an IRD number is 8 or 9 digits (found on sit-au 3 Dec: an 8-digit IRD was refused as "9 digits needed") */
const NZROW = { code: 'NZ', name: 'New Zealand', currency: 'NZD', zones: ['Pacific/Auckland'], tax: { scheme: 'GST', id: 'IRD number', id_shape: { length: 9, min: 8, numeric: true } } };
const tnz = setup({ done: false, tax: { registered: true, number: '', scheme: 'regular' }, countries: [NZROW] });
ok(tnz.sb.csuTaxShapeWhy('NZ', '49091850') === '' && tnz.sb.csuTaxShapeWhy('NZ', '136410132') === '' && tnz.sb.csuTaxShapeWhy('NZ', '49-091-850') === '', 'W-34 NZ: 8 or 9 digits pass');
ok(tnz.sb.csuTaxShapeWhy('NZ', '4909') === '8 or 9 digits needed, 4 typed.' && tnz.sb.csuTaxShapeWhy('NZ', '1364101321') === '8 or 9 digits needed, 10 typed.', 'W-34 NZ: the range is said, not just 9');
t.sb.CSU.edit.number = '';
t.sb.renderCountrySetup();
ok(/inputmode="numeric"/.test(t.host.innerHTML) && /oninput="csuTaxLive\(this\)"/.test(t.host.innerHTML), 'W-34: the number box has the digits keyboard and the live check');
t.sb.csuSet('number', '98765432122ep');
ok(/disabled aria-disabled="true"/.test((t.host.innerHTML.match(/<button[^>]*id="cs-save"[^>]*>/) || [''])[0]) && /Only digits/.test(t.host.innerHTML), 'W-34: an invalid number shows its reason on the row and Save waits');
console.log(n + ' passed');
