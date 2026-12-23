/**
 * tests/ops-walk-1202-accounts-steps.test.cjs — walk 2/3 Dec (W-05, W-10, AW-08): Accounts, a new shop whose country setup is still to do.
 *  W-05  the not-switched-on page shows "Before your books start" UP FRONT: Country setup (to do, each question with its state, one action) and
 *        Switch on (disabled, with its reason) — read from the server BEFORE the card is drawn; the owner is never offered a confirm that then refuses.
 *  AW-08 the To do list's "Switch on" goes through the same up-front read (offCardChecked), never straight to the bare button.
 *  W-10  after a successful Switch on, start() asks the server (the avatar's cached ledger_on still said off).
 *  Dot   a registered shop with no number yet reads "Registered", with no stray "·" after it.
 * Runs the real offCard()/stepsHTML()/offCardChecked() from accounts.html in a small fake page; each MUTATION goes red. Run: node tests/ops-walk-1202-accounts-steps.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { pageText } = require('../e2e/lib/page-text.cjs');
const html = pageText('accounts.html');
const taxSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-country-tax.js'), 'utf8');
const fn = (src, head) => { const i = src.indexOf(head); assert.ok(i >= 0, head + ' not found'); let d = 0; const j = src.indexOf('{', i); for (let k = j; k < src.length; k++) { if (src[k] === '{') d++; if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); } };
const SETUP_AU = { done: false, tax: { registered: null }, asks: [{ key: 'period', label: 'BAS period' }, { key: 'basis', label: 'How GST is reported' }], asked: {} };
const HEADS = ['function countryRead(', 'function setupItems(', 'function itemsFromMissing(', 'function switchButtonHTML(', 'function setupItemHTML(', 'function stepsHTML(', 'function offCard(', 'function setupPendingNow(', 'function offCardChecked(', 'function switchOnRun(', 'function switchFailed('];
function page(src, answer) {
  const painted = { html: '' }, toasts = [], seen = { run: null, starts: 0, asked: 0 }, node = {};
  const ctx = vm.createContext({
    ON: true, FRESH_LEDGER: false, navPaint() {}, $: (id) => (id === 'nav' ? { innerHTML: '' } : id === 'switchOn' && /id="switchOn"/.test(painted.html) ? node : null),
    isOwner: () => true, window: {}, tx: (s) => s, esc: (s) => String(s), card: (h) => { painted.html = h; },
    CBLedger: { run: (on, io) => { seen.run = io; }, call() {} }, confirmAsk() { seen.asked++; }, toast: (m) => toasts.push(m), friendlyErr: () => 'x', start: () => { seen.starts++; },
    api: async (name) => { if (name === 'countrySetup') { if (answer instanceof Error) throw answer; return answer; } }
  });
  vm.runInContext(HEADS.map((h) => (src.includes('async ' + h) ? 'async ' : '') + fn(src, h)).join('\n'), ctx);
  return { ctx, painted, toasts, seen, node };
}
let bad = 0; const checks = [];
const ok = async (n, f) => { checks.push(n); try { await f(); console.log('  ok  ', n); } catch (e) { bad++; console.log('  FAIL', n, e.message); } };
const steps = (p) => /data-testid="acc-steps"/.test(p.painted.html);
(async () => {
  await ok('AW-08 setup not done: the checklist is up front, Switch on disabled with its reason, no confirm asked', async () => {
    const p = page(html, SETUP_AU); await vm.runInContext('offCardChecked()', p.ctx);
    assert.ok(steps(p)); assert.ok(/Before your books start/.test(p.painted.html));
    assert.ok(/Tax registration/.test(p.painted.html) && /BAS period/.test(p.painted.html) && /How GST is reported/.test(p.painted.html), p.painted.html);
    assert.ok(/id="switchOn" disabled/.test(p.painted.html) && /data-testid="acc-switch-why"/.test(p.painted.html) && /Finish Country setup first/.test(p.painted.html));
    assert.ok(/href="\/settings\.html#\/country"/.test(p.painted.html) && /Open Country setup/.test(p.painted.html));
    assert.strictEqual(p.seen.asked, 0); assert.strictEqual(p.seen.run, null);
    assert.ok(!/Answer these before the books switch on/.test(p.painted.html));
  });
  await ok('each question carries its state: a tick and "Done" for an answered one, "To do" for the rest', async () => {
    const p = page(html, Object.assign({}, SETUP_AU, { tax: { registered: true }, asked: { period: 'quarterly' } })); await vm.runInContext('offCardChecked()', p.ctx);
    assert.ok(/acc-item-tax" data-done="1"/.test(p.painted.html) && /acc-item-ask_period" data-done="1"/.test(p.painted.html) && /acc-item-ask_basis" data-done="0"/.test(p.painted.html));
    assert.ok(/data-done="1"[^]*?Done/.test(p.painted.html) && /data-done="0"[^]*?To do/.test(p.painted.html));
  });
  await ok('setup done: the plain card with the live Switch on button (no checklist)', async () => {
    const p = page(html, { done: true }); await vm.runInContext('offCardChecked()', p.ctx);
    assert.ok(!steps(p)); assert.ok(/id="switchOn"/.test(p.painted.html) && !/disabled/.test(p.painted.html));
  });
  await ok('a failed read stays quiet: the plain card, the switch decides', async () => {
    const p = page(html, new Error('x')); await vm.runInContext('offCardChecked()', p.ctx);
    assert.ok(!steps(p)); assert.ok(/id="switchOn"/.test(p.painted.html));
  });
  await ok('the To do list Switch on goes through the up-front read (offCardChecked), not the bare button', () => {
    assert.ok(/if \(switchOn\) switchOn\.onclick = \(\) => offCardChecked\(undefined, true\)/.test(html));
  });
  await ok('the switch 422 COUNTRY_SETUP_PENDING (setup changed after the page read it) paints the checklist, no toast, labels capitalised', async () => {
    const p = page(html, new Error('x')); vm.runInContext('offCard({})', p.ctx); p.node.onclick();
    await p.seen.run.failed({ status: 422, data: { code: 'COUNTRY_SETUP_PENDING', message: 'm', missing: [{ label: 'tax registration' }, { label: 'bas period' }] } });
    assert.ok(steps(p)); assert.ok(/Tax registration/.test(p.painted.html) && /Bas period/.test(p.painted.html)); assert.strictEqual(p.toasts.length, 0);
  });
  /* SWITCH-ON-SILENT-1 (14 Dec 2026): sign-up stamps Country setup DONE (SET-38) while tax registration is still unanswered, so the page read done:true, drew the live button, and the switch's
     422 COUNTRY_SETUP_PENDING (with its list) was answered with the SAME plain card again: nothing said. The refusal outranks the done mark; with no list its sentence and the Country setup button show. */
  const SIGNED_UP = { done: true, tax: { registered: null }, asks: SETUP_AU.asks, asked: {} };
  const SAID = 'Answer these before the books switch on: tax registration, bas period, how gst is reported. Open Country setup.';
  await ok('SWITCH-ON-SILENT-1 a new shop (setup stamped done, tax unanswered): Switch on is refused WITH its list: the checklist is drawn, not the plain card again', async () => {
    const p = page(html, SIGNED_UP); await vm.runInContext('offCardChecked()', p.ctx); assert.ok(!steps(p), 'the page offers the switch first'); p.node.onclick();
    await p.seen.run.failed({ status: 422, message: SAID, data: { code: 'COUNTRY_SETUP_PENDING', message: SAID, missing: [{ label: 'tax registration' }, { label: 'bas period' }, { label: 'how gst is reported' }] } });
    assert.ok(steps(p), 'silent: the plain card came back'); assert.ok(/Tax registration/.test(p.painted.html) && /Bas period/.test(p.painted.html) && /How gst is reported/.test(p.painted.html));
    assert.ok(/Open Country setup/.test(p.painted.html) && /id="switchOn" disabled/.test(p.painted.html)); assert.strictEqual(p.toasts.length, 0);
  });
  await ok('SWITCH-ON-SILENT-1 the refusal carries NO list: the server\'s own sentence and the Country setup button are shown, never silence', async () => {
    const p = page(html, SIGNED_UP); await vm.runInContext('offCardChecked()', p.ctx); p.node.onclick();
    await p.seen.run.failed({ status: 422, message: SAID, data: { code: 'COUNTRY_SETUP_PENDING', message: SAID } });
    assert.ok(steps(p), 'silent: the plain card came back'); assert.ok(p.painted.html.includes(SAID), 'the server sentence is shown'); assert.ok(/data-testid="acc-country-setup"/.test(p.painted.html));
  });
  await ok('SWITCH-ON-SILENT-1 a read that failed AND a refusal with no list: still the sentence and the button', async () => {
    const p = page(html, new Error('x')); vm.runInContext('offCard({})', p.ctx); p.node.onclick();
    await p.seen.run.failed({ status: 422, data: { code: 'COUNTRY_SETUP_PENDING' } }); assert.ok(steps(p)); assert.ok(/data-testid="acc-country-setup"/.test(p.painted.html));
  });
  await ok('any other failure is still the toast', async () => {
    const p = page(html, {}); vm.runInContext('offCard({})', p.ctx); p.node.onclick();
    await p.seen.run.failed({ status: 500, data: {} }); assert.strictEqual(p.toasts.length, 1); assert.ok(!steps(p));
  });
  await ok('W-10 done of the switch marks FRESH_LEDGER and starts again', () => {
    const p = page(html, {}); vm.runInContext('offCard({})', p.ctx); p.node.onclick(); p.seen.run.done(true);
    assert.strictEqual(p.ctx.FRESH_LEDGER, true); assert.strictEqual(p.seen.starts, 1);
  });
  await ok('W-10 start() skips the avatar memory when FRESH_LEDGER', () => assert.ok(/known = acting \|\| fresh \? null : knownLedgerOn\(\)/.test(html)));
  await ok('Dot: "Registered" with no number has no trailing "·"', () => {
    const ctx = vm.createContext({ tx: (s) => s, esc: (s) => String(s), txf: (s) => s, csuSchemeInfo: () => '', csuTaxIdShown: (c, n) => String(n || ''), csuDayShown: (d) => d });
    vm.runInContext(fn(taxSrc, 'function csuTaxSummary('), ctx);
    assert.strictEqual(vm.runInContext("csuTaxSummary({ registered: true, number: '', country: 'AU' }, false)", ctx), 'Registered');
    assert.strictEqual(vm.runInContext("csuTaxSummary({ registered: true, number: '12 345 679 016', country: 'AU' }, false)", ctx), 'Registered · 12 345 679 016');
  });
  await ok('MUTATION: the To do list straight to offCard() is caught by the source check', () => {
    assert.ok(!/if \(switchOn\) switchOn\.onclick = \(\) => offCardChecked\(undefined, true\)/.test(html.replace('offCardChecked(undefined, true); /* ask', 'offCard(); /* ask')));
  });
  await ok('MUTATION: no up-front read (the answer ignored) → no checklist, so the checks above go red', async () => {
    const p = page(html.replace('return !!answer && answer.done === false;', 'return false;'), SETUP_AU); await vm.runInContext('offCardChecked()', p.ctx); assert.ok(!steps(p));
  });
  console.log(checks.length + ' checks, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
})();
