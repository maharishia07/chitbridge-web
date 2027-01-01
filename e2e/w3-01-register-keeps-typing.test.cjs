'use strict';
// @type: unit
/**
 * w3-01-register-keeps-typing.test.cjs - W3-01 (walk 3 Dec 2026): a refused Register must keep what was typed.
 *
 * OWNS      the proof that after a form refusal (short User ID, bad email) the User ID and Email boxes are repainted with the typed values, not emptied.
 * CALLED BY ci.yml (QA gate, beside startfix-signup-shopname); by hand: node e2e/w3-01-register-keeps-typing.test.cjs
 * FLOW      same vm harness as startfix-signup-shopname: paint the form, press Register with typed values, read the HTML painted after the refusal
 * CARD      28-platform-and-operations/register-form
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8');
let failures = 0;
const check = (ok, message) => { console.log((ok ? '  ok ' : '  FAIL ') + message); if (!ok) failures++; };
const painted = [];
const host = { set innerHTML(html) { painted.push(html); }, get innerHTML() { return painted[painted.length - 1] || ''; } };
const typed = {};
const calls = [];
const sandbox = {
  console,
  tx: (text) => text,
  failWords: (e, fallback) => fallback || 'something went wrong',
  txf: (text, values) => String(text).replace(/\{(\w+)\}/g, (whole, name) => (values && name in values ? values[name] : whole)),
  esc: (text) => String(text).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch])),
  val: (id) => typed[id] || '',
  api: (name, options) => { calls.push({ name, body: options && options.body }); return Promise.reject(new Error('stop here')); },
  CBAction: { run: () => Promise.resolve() },
  CBGov: { read: () => ({}), rows: () => [], payload: () => ({}) },
  cblog() {},
  document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: (id) => (id in typed ? { value: typed[id], dataset: { regStep: sandbox.REG.step } } : null) }, /* the typed boxes, as the step reads them */
  setTimeout, clearTimeout
};
vm.createContext(sandbox);
sandbox.window = sandbox;
vm.runInContext(read('app/ui.js'), sandbox);
vm.runInContext(read('app/ui-field.js'), sandbox);
vm.runInContext(read('app/register-form.js'), sandbox);
vm.runInContext(read('app/register-steps.js'), sandbox); /* the three steps and their sends (1 Jan 2027) */
vm.runInContext(read('app/register-look.js'), sandbox);
vm.runInContext(read('app/register-country.js'), sandbox);
const valueOf = (html, id) => { const tag = (html.match(new RegExp('<input[^>]* id="' + id + '"[^>]*>')) || [''])[0]; const m = /value="([^"]*)"/.exec(tag); return m ? m[1] : ''; };
(async () => {
  sandbox.CBRegistration.mount(host, () => {});
  sandbox.REG = { step: 'form', shop: 'W3 Reed Audit Partners', name: '', email: '', busy: false, err: '', spin: { installation: null, allowed: null, countries: [{ code: 'AU', name: 'Australia' }] }, country: 'AU' };
  sandbox.renderRegister(); calls.length = 0;
  /* the walk's own data: User ID "ab" (too short), a valid email */
  typed.r_shop = 'W3 Reed Audit Partners'; typed.r_name = 'ab'; typed.r_email = 'reed@example.com';
  await sandbox.doRegister();
  let html = host.innerHTML;
  check(calls.length === 0 && /at least 8 characters/.test(sandbox.REG.faults.r_name), /* the words sit at their own field (1 Jan 2027) */'a 2-letter User ID is refused in words, no call is made');
  check(valueOf(html, 'r_name') === 'ab', 'the User ID box still holds "ab" after the refusal');
  check(valueOf(html, 'r_email') === 'reed@example.com', 'the Email box still holds the typed address after the refusal');
  check(valueOf(html, 'r_shop') === 'W3 Reed Audit Partners', 'the Business name is kept');
  /* second try: a bad email keeps both boxes too, and does not turn into "required" */
  typed.r_name = 'reedaudit'; typed.r_email = 'not-an-email';
  await sandbox.doRegister();
  html = host.innerHTML;
  check(/not an email/.test(sandbox.REG.faults.r_email) && !/required/.test(sandbox.REG.faults.r_email) &&valueOf(html, 'r_name') === 'reedaudit' && valueOf(html, 'r_email') === 'not-an-email', 'a bad email keeps both boxes and names the email, not "required"');
  /* W2-09 (walk 1 Jan 2027): on the code step, choosing the city or the tick repaints the step; the code typed before must stay, and an empty box is named in words */
  const codeBox = { value: '246810', dataset: { regStep: 'otp' } };
  sandbox.document.getElementById = (id) => (id === 'r_otp' ? codeBox : null);
  Object.assign(sandbox.REG, { step: 'otp', err: '', code: '' });
  sandbox.regZoneChanged('Australia/Sydney');
  check(valueOf(host.innerHTML, 'r_otp') === '246810', 'choosing the city keeps the code already typed');
  sandbox.regAgreeChanged(true);
  check(valueOf(host.innerHTML, 'r_otp') === '246810', 'the tick keeps the code already typed');
  codeBox.value = ''; typed.r_otp = ''; calls.length = 0;
  await sandbox.doRegister();
  check(calls.length === 0 && /Type the code/.test(sandbox.REG.faults.r_otp),'an empty code box is refused in words, no call is made');
  sandbox.regBack();
  check(!sandbox.REG.code, 'going back to the form forgets the old code');
  sandbox.document.getElementById = () => null;
  /* THE SHAPE, swept over every app file (W3-01 pattern): a function that reads boxes with val() and then sets an error and repaints is a "refusal repaint".
     Only the Register form does today; a new one fails here until it is named in KNOWN with its own keep-what-was-typed proof. */
  const KNOWN = ['register-form.js', 'register-country.js', 'books-journals-all.js']; /* the second-contact step (regSecondGo) is the same screen: its proof is the source pin below; so is the journal's send-back reason */
  const journals = read('app/books-journals-all.js'), sendBack = journals.slice(journals.indexOf('function sendBack'));
  check(sendBack.indexOf('view.reason = reason') > -1 && sendBack.indexOf('view.reason = reason') < sendBack.indexOf('view.why = failure.message') && journals.includes("value=\"' + root.esc(view.reason || '')"), 'a refused send-back keeps the typed reason in its box');
  const appDir = path.join(__dirname, '..', 'public', 'app');
  const ERR = /\.(err|error|msg|why|warn|problem)\s*=\s*(?!null|''|""|false)[^;=]+;/, REPAINT = /(render|paint|draw|redraw|refresh|show|open)\w*\(/i;
  const flagged = new Set();
  for (const file of fs.readdirSync(appDir).filter((name) => name.endsWith('.js'))) {
    const lines = fs.readFileSync(path.join(appDir, file), 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (!ERR.test(line)) return;
      const after = line.slice(line.search(ERR));
      if (!REPAINT.test(after) && !REPAINT.test(lines[i + 1] || '')) return;
      if (/\bval\(|getElementById\([^)]*\)\.value|\.value\b/.test(lines.slice(Math.max(0, i - 30), i).join('\n'))) flagged.add(file);
    });
  }
  check([...flagged].every((file) => KNOWN.includes(file)), 'no other app file repaints a form after a refusal without being named here (found: ' + [...flagged].join(', ') + ')');
  /* inside doRegister the typed boxes are read into the state BEFORE the step that may refuse and repaint (regKeepTyped, 1 Jan 2027) */
  const registerSource = read('app/register-form.js');
  const doRegisterSource = registerSource.slice(registerSource.indexOf('async function doRegister'));
  check(doRegisterSource.indexOf('regKeepTyped(regState)') > -1 && doRegisterSource.indexOf('regKeepTyped(regState)') < doRegisterSource.indexOf('regSendDetails(regState)') && /r_name: 'name', r_email: 'email'/.test(registerSource), 'doRegister saves the typed User ID and Email before the refusal repaint');
  const countrySource = read('app/register-country.js'), secondGo = countrySource.slice(countrySource.indexOf('async function regSecondGo'));
  check(secondGo.indexOf('state.mobile = typed') > -1 && secondGo.indexOf('state.mobile = typed') < secondGo.indexOf('state.err = saved.words') && /value: state.mobile/.test(countrySource), 'regSecondGo keeps the typed mobile number across a refusal repaint');
  process.exit(failures ? 1 : 0);
})();
