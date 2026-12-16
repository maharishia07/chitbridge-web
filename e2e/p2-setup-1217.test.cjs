'use strict';
// @type: unit
/**
 * p2-setup-1217.test.cjs - walk 14 Dec 2026 P2 rows of registration and first setup (2, 4, 7, 11, 12, 17, 30 web half).
 *
 * OWNS      one red-when-undone case per row: tax row states no ABN/returns fact (2) · typed code kept over a repaint and an empty code refused in words (4) ·
 *           step one kept for a refresh (7) · browser Back answers the confirm No (11) · open answers counted so "Saved" is not said (12) ·
 *           the cash-basis To do row opens Country setup (17) · the api's detail sentence on a refused PIN (30; the refresh flag was not built: signin-ui.js is at its size baseline)
 * CALLED BY ci.yml (QA gate); by hand: node e2e/p2-setup-1217.test.cjs
 * FLOW      lifted functions of public/app/*.js and public/accounts.html run in a vm sandbox, no browser
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { liftFns } = require('./lib/lift-fn.cjs');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8');
let failures = 0;
const check = (ok, message) => { console.log((ok ? '  ok ' : '  FAIL ') + message); if (!ok) failures++; };
const esc = (text) => String(text).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const txf = (text, values) => String(text).replace(/\{(\w+)\}/g, (whole, name) => (values && name in values ? values[name] : whole));
const box = (extra) => { const sb = Object.assign({ console, tx: (t) => t, txf, esc, setTimeout, clearTimeout }, extra || {}); sb.window = sb; vm.createContext(sb); return sb; };

(async () => {
  /* row 2: the tax row names the scheme only; the person's own answers are said to come next */
  {
    const sb = box();
    vm.runInContext(liftFns('public/app/register-country.js', ['taxNameOf', 'regPackFacts', 'regTaxAskedNext']) + '\nthis.monthNames=()=>["Jan","Feb","Mar","Apr","May","Jun","Jul"];', sb);
    const rows = sb.regPackFacts({ currency: 'AUD', fy_start_month: 7, tax: { name: 'GST', id: 'ABN', return: 'Business activity statement' } });
    const tax = rows.filter((r) => r.key === 'tax')[0];
    check(tax.value === 'GST', 'row 2: the tax row value is the scheme only, no ABN or return stated as right (value: ' + tax.value + ')');
    check(/registered/.test(tax.from) && /ABN/.test(tax.from) && /cash or accrual/.test(tax.from) && /next/.test(tax.from), 'row 2: the unknowns are said to be asked next');
  }
  /* rows 4 and 7: the register form */
  {
    const typed = {}, painted = [], calls = [], store = {};
    const host = { set innerHTML(html) { painted.push(html); }, get innerHTML() { return painted[painted.length - 1] || ''; } };
    const sb = box({
      failWords: (e, f) => f, cblog() {}, cbQuiet() {}, val: (id) => typed[id] || '', api: (name) => { calls.push(name); return Promise.reject(new Error('stop')); },
      CBAction: { run: () => Promise.resolve() }, CBGov: { read: () => ({}), rows: () => [], payload: () => ({}) },
      document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: (id) => (id === 'r_otp' ? {} : null) },
      sessionStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } }
    });
    vm.runInContext(read('app/ui.js'), sb); vm.runInContext(read('app/ui-field.js'), sb);
    vm.runInContext(read('app/register-form.js'), sb); vm.runInContext(read('app/register-country.js'), sb);
    sb.CBRegistration.mount(host, () => {});
    sb.REG = { step: 'otp', shop: 'Fable Cafe', name: 'fablecafe1', email: 'f@example.com', busy: false, err: '', country: 'AU', otp: '' };
    typed.r_otp = '123456';
    sb.renderRegister();
    check(sb.REG.otp === '123456' && /value="123456"/.test(host.innerHTML), 'row 4: the typed code is kept over a repaint (city pick) and painted back');
    typed.r_otp = '  '; calls.length = 0; sb.REG.otp = '';
    await sb.doRegister();
    check(calls.length === 0 && /Type the 6-digit code/.test(sb.REG.err), 'row 4: an empty code is refused in plain words and no call is made');
    sb.regRememberStepTwo(sb.REG);
    check(/fablecafe1/.test(store.cb_reg_step2 || '') && !/otp|123456/.test(store.cb_reg_step2), 'row 7: step one is kept in this tab, never the code');
    const fresh = { step: 'form', shop: '', name: '', email: '' };
    sb.regResumeStepTwo(fresh);
    check(fresh.name === 'fablecafe1' && fresh.shop === 'Fable Cafe' && fresh.email === 'f@example.com' && /Fable Cafe/.test(sb.regResumedLine(fresh)), 'row 7: a refresh opens step one filled, with the line saying who was being registered');
    sb.regForgetStepTwo();
    const none = { step: 'form' }; sb.regResumeStepTwo(none);
    check(!none.name, 'row 7: once registered (or left) nothing is kept');
  }
  /* row 12: open answers */
  {
    const sb = box({ CSU: { p: { asks: [{ key: 'period', required: true }, { key: 'basis', required: true }, { key: 'zone', required: false }] } } });
    vm.runInContext(liftFns('public/app/cap-country-tax.js', ['csuOpenAnswers', 'csuOpenWords']), sb);
    check(sb.csuOpenAnswers({ registered: null, asked: {} }) === 3, 'row 12: tax unknown and two required asks unanswered count 3');
    check(sb.csuOpenAnswers({ registered: true, asked: { period: 'q', basis: 'cash' } }) === 0, 'row 12: all answered counts 0');
    check(/3 answers still open/.test(sb.csuOpenWords(3)), 'row 12: the words name the count');
    const country = read('app/cap-country.js');
    check(/csuOpenAnswers\(edit\)/.test(country) && /first && !CSU\.openNote/.test(country), 'row 12: the save does not move on or say Saved while answers are open');
  }
  /* row 17: the To do row opens Country setup */
  {
    const html = read('accounts.html'), door = (html.match(/const TODO_KIND_DOOR = [^\n]*/) || [''])[0];
    let went = '';
    const sb = box({ ACCOUNTS_PAGE: { todo: [{ kind: 'cash_basis_ground', action: { screen: 'gst' } }] }, MENU_VIEWS: [['gstclose']], show: () => { went = 'tab'; }, navTo() {}, toast() {} });
    sb.window.location = { assign: (u) => { went = u; } };
    vm.runInContext('const TODO_SCREEN={gst:"gstclose"};const TODO_HOME={};const TODO_KIND_SCREEN={};' + door + '\nfunction todoTab(s){return TODO_SCREEN[s]||null}\n' + liftFns('public/accounts.html', ['todoGo']) + '\ntodoGo(0)', sb);
    check(went === '/settings.html#/country', 'row 17: "Say why cash basis" opens Country setup, not the BAS tab (went: ' + went + ')');
  }
  /* row 30: the api's own sentence */
  {
    const sb = box({ E: { refusal: (x) => String(x.message) } });
    vm.runInContext(liftFns('public/app/signin-ui.js', ['refusalWords'], '  '), sb);
    const words = sb.refusalWords({}, { status: 400, body: { code: 'INVALID_INPUT', error: 'Validation failed', detail: 'Choose a PIN that is not easy to guess.' } });
    check(words === 'Choose a PIN that is not easy to guess.', 'row 30: a refused PIN says the api sentence, not "Validation failed" (' + words + ')');
  }
  /* row 11: the browser Back answers the confirm */
  {
    const listeners = {}, stack = [{}]; let backs = 0, answered = '';
    const win = { location: { href: 'x' }, addEventListener: (n, f) => { listeners[n] = f; }, removeEventListener: (n) => { delete listeners[n]; },
      history: { pushState: (s) => stack.push(s), back: () => { backs++; }, get state() { return stack[stack.length - 1]; } } };
    const sb = box({ cbQuiet() {} }); sb.window = win;
    vm.runInContext(liftFns('public/app/cb-words.js', ['cbConfirmHoldBack']), sb);
    sb.cbConfirmHoldBack(() => { answered = 'no'; });
    listeners.popstate();
    check(answered === 'no' && backs === 0, 'row 11: browser Back answers the confirm No and leaves the page where it is');
    const again = sb.cbConfirmHoldBack(() => {}); again.release(false);
    check(backs === 1, 'row 11: a Cancel takes the extra history entry away');
    const yes = sb.cbConfirmHoldBack(() => {}); yes.release(true);
    check(backs === 1, 'row 11: a Yes leaves the entry (the action may navigate)');
    check(/backed\.release\(yes\)/.test(read('app/cb-words.js')) && /cbConfirmHoldBack\(function/.test(read('app/cb-words.js')), 'row 11: CBConfirm holds the browser Back while it is open');
  }
  if (failures) { console.log(failures + ' FAILED'); process.exit(1); }
  console.log('p2-setup-1217: all ok');
})();
