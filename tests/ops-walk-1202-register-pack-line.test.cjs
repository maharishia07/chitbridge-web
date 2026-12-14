'use strict';
/* walk 2 Dec W-02 + W-04: the register form's country step says what the picked country's pack sets (one line from GET /entities/constitutions countries[]) and that
   it cannot be changed later; the Format sample shows the pack money's decimals (AUD 2), not one. register-form.js + register-country.js in a vm.
   MUTATION: the line removed → red. Run: node tests/ops-walk-1202-register-pack-line.test.cjs (CI only; not on the laptop) */
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const ROOT = path.join(__dirname, '..');
const FORM = fs.readFileSync(path.join(ROOT, 'public/app/register-form.js'), 'utf8');
const STEP = fs.readFileSync(path.join(ROOT, 'public/app/register-country.js'), 'utf8');
const HELPERS = fs.readFileSync(path.join(ROOT, 'public/app/helpers.js'), 'utf8');
const SAMPLE = HELPERS.slice(HELPERS.indexOf('var FORMAT_SAMPLE_AMOUNT'), HELPERS.indexOf('/* ⭐ T3-P1-MONEY: THE ONE GSTR DOWNLOAD')); /* the one sample formatter, alone */
/* the country's NAME is csuCountryName (cap-country.js, the one name reader; regCountryName calls it when the page carries it): lifted, not copied */
const CSU = fs.readFileSync(path.join(ROOT, 'public/app/cap-country.js'), 'utf8');
const CSU_NAME = CSU.slice(CSU.indexOf('function csuCountryName('), CSU.indexOf('\n}\n', CSU.indexOf('function csuCountryName(')) + 3);
let bad = 0; const ok = (n, f) => { try { f(); console.log('  ok  ', n); } catch (e) { bad++; console.log('  FAIL', n, e.message); } };
function world(step) {
  const sb = { console, tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o || {})[k] || ''), esc: (s) => String(s == null ? '' : s), escJs: (s) => String(s),
    window: {}, document: { getElementById: () => null, addEventListener() {} }, Intl, val: () => '', cblog() {},
    monthNames: () => ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    CBMoney: { decimals: (c) => (c === 'JPY' ? 0 : 2) }, CBShopTime: { sample: () => '01/07/2026', sampleDay: () => '01 Jul 2026' },
    CBLocale: { money: (n, c) => (c === 'JPY' ? '¥1,234,567,891' : 'A$1,234,567,890.89') } };
  sb.window = sb; const cx = vm.createContext(sb);
  vm.runInContext(CSU_NAME, cx); vm.runInContext(FORM, cx); vm.runInContext(step, cx); vm.runInContext(SAMPLE, cx);
  return (code) => vm.runInContext(code, cx);
}
const au = { code: 'AU', name: 'Australia', currency: 'AUD', fy_start_month: 7, tax: { name: 'GST', id: 'ABN' }, locale: 'en-AU' };
const spin = JSON.stringify({ installation: null, allowed: null, countries: [au, { code: 'IN', name: 'India', currency: 'INR', fy_start_month: 4, tax: { name: 'GST', id: 'GSTIN' } }] });
const field = (run, country) => { run('REG = { step: "form", shop: "", name: "", email: "", busy: false, err: "", country: ' + JSON.stringify(country) + ' }; REG.spin = ' + spin + ';'); return run('regCountryField(REG)'); };
ok('W-02 AU picked: "Australia pack · AUD · FY July–June · GST (ABN)" under the select', () => { const h = field(world(STEP), 'AU'); assert.ok(h.includes('data-testid="reg-pack-line"') && h.includes('Australia pack · AUD · FY July–June · GST (ABN)'), h); });
ok('W-02 IN picked: its own pack line (FY April–March)', () => assert.ok(field(world(STEP), 'IN').includes('India pack · INR · FY April–March · GST (GSTIN)')));
ok('W-02 the "cannot be changed later" note is there with a country, not before', () => { const run = world(STEP); assert.ok(field(run, 'AU').includes('The country cannot be changed later.')); const none = field(run, ''); assert.ok(!none.includes('reg-pack-line') && !none.includes('cannot be changed')); });
ok('MUTATION: the pack line removed from the step → red', () => assert.ok(!field(world(STEP.replace("esc(regPackLine(form))", "''")), 'AU').includes('Australia pack')));
ok('W-04 the money sample has the pack money decimals: AUD two (…890.89), JPY none', () => { const run = world(STEP); assert.ok(run('regFormatSample("en-AU", "AUD").money').includes('1,234,567,890.89')); assert.ok(!run('regFormatSample("en-AU", "JPY").money').includes('.89')); });
ok('W-04 an AUD sample never ends on one decimal', () => { const run = world(STEP); assert.ok(!/890.8</.test(run('regFormatSample("en-AU", "AUD").money'))); });
console.log('6 checks, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
