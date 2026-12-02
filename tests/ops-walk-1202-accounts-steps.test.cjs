/**
 * tests/ops-walk-1202-accounts-steps.test.cjs — walk 2 Dec (W-05, W-10): Accounts, a new shop whose country setup is still to do.
 *  W-05 the off card shows BOTH steps (Country setup: not done → Do it now · Switch on greyed) when the server says setup is not done, and the
 *       switch's own 422 COUNTRY_SETUP_PENDING paints that same card, never a toast.
 *  W-10 after a successful Switch on, start() asks the server (the avatar's cached ledger_on still said off, so the page stayed "not switched on").
 * Runs the real offCard()/stepsHTML() from accounts.html in a small fake page; each MUTATION goes red. Run: node tests/ops-walk-1202-accounts-steps.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'accounts.html'), 'utf8');
const fn = (src, head) => { const i = src.indexOf(head); assert.ok(i >= 0, head + ' not found'); let d = 0; const j = src.indexOf('{', i); for (let k = j; k < src.length; k++) { if (src[k] === '{') d++; if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); } };
function page(src) {
  const painted = { html: '' }, toasts = [], seen = { run: null, starts: 0 }, node = {};
  const ctx = vm.createContext({
    ON: true, FRESH_LEDGER: false, navPaint() {}, $: (id) => (id === 'nav' ? { innerHTML: '' } : id === 'switchOn' && /id="switchOn"/.test(painted.html) ? node : null),
    isOwner: () => true, window: {}, tx: (s) => s, esc: (s) => String(s), card: (h) => { painted.html = h; },
    CBLedger: { run: (on, io) => { seen.run = io; }, call() {} }, confirmAsk() {}, api() {}, toast: (m) => toasts.push(m), friendlyErr: () => 'x', start: () => { seen.starts++; }
  });
  vm.runInContext([fn(src, 'function missingWords('), fn(src, 'function switchButtonHTML('), fn(src, 'function stepsHTML('), fn(src, 'function offCard('), fn(src, 'function switchOnRun('), fn(src, 'function switchFailed(')].join('\n'), ctx);
  return { ctx, painted, toasts, seen, node };
}
let bad = 0; const ok = (n, f) => { try { f(); console.log('  ok  ', n); } catch (e) { bad++; console.log('  FAIL', n, e.message); } };
const steps = (p) => /data-testid="acc-steps"/.test(p.painted.html);
ok('W-05 setup pending: both steps, step 1 "Do it now", step 2 switch greyed', () => {
  const p = page(html); vm.runInContext('offCard({ setupPending: true })', p.ctx);
  assert.ok(steps(p)); assert.ok(/Step 1 · Country setup/.test(p.painted.html) && /Do it now/.test(p.painted.html) && /Step 2 · Switch on/.test(p.painted.html));
  assert.ok(/id="switchOn" disabled/.test(p.painted.html)); assert.ok(/href="\/settings\.html#\/country"/.test(p.painted.html));
});
ok('W-05 setup done: the plain card with the live Switch on button (no steps)', () => {
  const p = page(html); vm.runInContext('offCard({ setupPending: false })', p.ctx);
  assert.ok(!steps(p)); assert.ok(/id="switchOn"/.test(p.painted.html) && !/disabled/.test(p.painted.html));
});
ok('W-05 the switch 422 COUNTRY_SETUP_PENDING paints the steps card with the server sentence, no toast', () => {
  const p = page(html); vm.runInContext('offCard({})', p.ctx); p.node.onclick();
  p.seen.run.failed({ status: 422, data: { code: 'COUNTRY_SETUP_PENDING', message: 'Finish the country setup first.' } });
  assert.ok(steps(p)); assert.ok(/Finish the country setup first/.test(p.painted.html)); assert.strictEqual(p.toasts.length, 0);
});
ok('W-05 the 422 `missing` labels are listed in step 1; absent (older api) the plain step stays', () => {
  const p = page(html); vm.runInContext('offCard({})', p.ctx); p.node.onclick();
  p.seen.run.failed({ status: 422, data: { code: 'COUNTRY_SETUP_PENDING', message: 'm', missing: [{ field: 'timezone', label: 'time zone' }, { field: 'tax_registration', label: 'GST registration' }, { field: 'period', label: 'BAS period' }] } });
  assert.ok(/not done: time zone, GST registration, BAS period/.test(p.painted.html));
  p.seen.run.failed({ status: 422, data: { code: 'COUNTRY_SETUP_PENDING', message: 'm' } });
  assert.ok(/not done <a/.test(p.painted.html));
});
ok('W-05 any other failure is still the toast', () => {
  const p = page(html); vm.runInContext('offCard({})', p.ctx); p.node.onclick();
  p.seen.run.failed({ status: 500, data: {} }); assert.strictEqual(p.toasts.length, 1); assert.ok(!steps(p));
});
ok('W-10 done of the switch marks FRESH_LEDGER and starts again', () => {
  const p = page(html); vm.runInContext('offCard({})', p.ctx); p.node.onclick(); p.seen.run.done(true);
  assert.strictEqual(p.ctx.FRESH_LEDGER, true); assert.strictEqual(p.seen.starts, 1);
});
ok('W-10 start() skips the avatar memory when FRESH_LEDGER', () => assert.ok(/known = acting \|\| fresh \? null : knownLedgerOn\(\)/.test(html)));
ok('MUTATION: no steps card on the 422 → red', () => { const p = page(html.replace('return offCard({ setupPending: true, why: e.data.message });', 'return;')); vm.runInContext('offCard({})', p.ctx); p.node.onclick(); p.seen.run.failed({ status: 422, data: { code: 'COUNTRY_SETUP_PENDING', message: 'm' } }); assert.ok(!steps(p)); });
ok('MUTATION: done without FRESH_LEDGER → red', () => { const p = page(html.replace('FRESH_LEDGER = true;', '')); vm.runInContext('offCard({})', p.ctx); p.node.onclick(); p.seen.run.done(true); assert.strictEqual(p.ctx.FRESH_LEDGER, false); });
console.log('8 checks, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
