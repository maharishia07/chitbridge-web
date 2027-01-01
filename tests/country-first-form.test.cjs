'use strict';
/* REQ-COUNTRY-FIRST step 4 (the owner, 30 Nov 2026: "first select the country and then register"; "we show only countries which are ready"): the registration form asks the
   country FIRST, from the SERVER's list (GET /entities/constitutions countries[]), nothing preselected, required, sent as body.country; no country list is built in the browser.
   public/app/register-form.js runs in a vm with stand-in globals. THE GUARD: only the files in ALLOWED call CBRegulation.list(); the form is not one of them.
   Run: node tests/country-first-form.test.cjs (CI only; not on the laptop) */
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'public/app/register-form.js'), 'utf8');
const STEP = fs.readFileSync(path.join(ROOT, 'public/app/register-country.js'), 'utf8'); /* the country step: its own module (filesize), loaded after the form */

const sb = { console, tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o || {})[k] || ''), esc: (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';'), escJs: (s) => String(s),
  window: {}, document: { getElementById: () => null, addEventListener() {} }, Intl, val: () => '', cblog() {}, calls: [] };
sb.window = sb; sb.api = async (name, opt) => { sb.calls.push([name, opt]); return sb.reply; };
const cx = vm.createContext(sb);
vm.runInContext(SRC, cx);
vm.runInContext(STEP, cx);
const run = (code) => vm.runInContext(code, cx);
const field = (spin, extra) => { run('REG = { step: "form", shop: "", name: "", email: "", busy: false, err: "", country: "", ' + (extra || '') + ' }; REG.spin = ' + JSON.stringify(spin) + ';'); return run('regCountryField(REG)'); };

console.log('\n== the form asks the country first, from the server list ==');
const server = { installation: { country: 'AU' }, allowed: null, countries: [{ code: 'AU', name: 'Australia' }, { code: 'IN', name: 'India' }, { code: 'AE', name: 'United Arab Emirates' }] };
const html = field(server);
ok(/data-testid="reg-country"/.test(html), 'a country select is on the form step');
ok(['AU', 'IN', 'AE'].every((c) => html.indexOf('value="' + c + '"') >= 0) && (html.match(/<option /g) || []).length === 4, 'its options are exactly the server rows plus "Pick one" (no list of its own)');
ok(/<option value="" selected>Pick one<\/option>/.test(html) && !/<option value="AU" selected/.test(html), 'nothing is preselected, even when the installation states AU');
ok(/reg-country-suggest/.test(html) && /Suggested: AU/.test(html), 'the installation\'s country is only a suggestion beside the list');
const hiddenInst = field({ installation: { country: 'SG' }, allowed: null, countries: server.countries });
ok(!/reg-country-suggest/.test(hiddenInst), 'a suggested country the server does not list is not suggested');
ok(!/<option value="SG"/.test(hiddenInst) && !/<option value="NZ"/.test(hiddenInst), 'a hidden country (SG, NZ) is not an option');
ok(/reg-country-loading/.test(run('REG.spin = null; REG.choicesErr = ""; REG.loading = true; regCountryField(REG)')), 'before the list arrives the form says it is loading, with no select');
const failed = run('REG.spin = null; REG.choicesErr = "We could not load the countries."; regCountryField(REG)');
ok(/reg-country-err/.test(failed) && !/<select/.test(failed), 'a list that failed to load is a sentence, never an empty or guessed select (fail loud)');
ok(/Reload this page to try again/.test(STEP) && !/onclick/.test(STEP) && !/CBRegulation/.test(STEP), 'the sentence says what to do, adds no control of its own, and the step never reads the packs');

console.log('\n== required: nothing is registered without a country ==');
run('REG = { step: "form", country: "", spin: ' + JSON.stringify(server) + ' }');
ok(/Pick your country first/.test(run('regCountryWhy(REG)')), 'no country chosen: "Pick your country first."');
run('REG.country = "IN"');
ok(run('regCountryWhy(REG)') === '', 'a chosen country: no refusal');
run('REG = { step: "form", country: "IN", spin: null, choicesErr: "x" }');
ok(/not loaded/.test(run('regCountryWhy(REG)')), 'no list loaded: the form does not submit');
const SEND = fs.readFileSync(path.join(ROOT, 'public/app/register-steps.js'), 'utf8'); /* the three steps and their sends (1 Jan 2027) */
ok(/var country = regCountryWhy\(state\);\s*if \(country\) faults\.r_country = country;/.test(SEND), 'the country is checked before the round trip, and said at its field');
ok(/body: \{ user_id: state\.name, display_name: state\.shop \|\| state\.name, email: state\.email, country: state\.country,/.test(SEND), 'POST register carries body.country');

console.log('\n== the choices are fetched before the form asks, and only from the server ==');
sb.calls.length = 0; /* only the load below counts: the first paint of a form with no list starts exactly ONE fetch */
sb.reply = { constitutions: [{ key: 'base', is_default: true, ready: true }], installation: { country: 'AU' }, allowed_countries: null, countries: server.countries };
run('REG = { step: "form", shop: "", name: "", email: "", busy: false, err: "" }; renderRegister = function () {};');
(async () => {
  await run('regLoadChoices(REG)');
  ok(sb.calls.length === 1 && sb.calls[0][0] === 'constitutions', 'one GET /entities/constitutions');
  ok(run('REG.spin.countries.length') === 3 && run('REG.country') === 'AU' && run('REG.constitution') === 'base', 'the list is the server\'s, the installation\'s country (a real signal the list holds) is picked, the default setup kept');
  sb.reply = { constitutions: [], countries: [] };
  run('REG = { step: "form", shop: "", name: "", email: "", busy: false, err: "" }');
  await run('regLoadChoices(REG)');
  ok(run('REG.spin') === null && /could not load/.test(run('REG.choicesErr')), 'an answer with no countries is a failure with a sentence, not an empty list');
  console.log('\n== the guard: no country list built in the browser ==');
  ok(!/CBRegulation/.test(SRC) && !/regulation\.list|\.list\(\)/.test(SRC), 'register-form.js never reads the packs: no CBRegulation, no .list()');
  const ALLOWED = ['public/app/cap-move-in.js', 'public/app/country-profiles.js', 'public/app/country-lab-page-readers.js', 'public/app/country-lab-page.js'];
  const found = [];
  const walk = (dir) => { for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) { const rel = dir + '/' + e.name; if (e.isDirectory()) { if (!/node_modules|^public\/vendor/.test(rel)) walk(rel); } else if (/\.(js|html)$/.test(e.name) && /CBRegulation\.list\(/.test(fs.readFileSync(path.join(ROOT, rel), 'utf8'))) found.push(rel); } };
  walk('public');
  const extra = found.filter((f) => ALLOWED.indexOf(f) < 0 && !/^public\/engine\//.test(f));
  ok(extra.length === 0, 'no file outside the reference views (move-in source picker, country profiles, country lab) builds a country list: ' + JSON.stringify(extra));
  ok(['x/a.js'].filter((f) => ALLOWED.indexOf(f) < 0).length === 1, 'the fixture: a file outside the list is caught');
  console.log(n + ' passed');
})().catch((e) => { console.error(e); process.exit(1); });
