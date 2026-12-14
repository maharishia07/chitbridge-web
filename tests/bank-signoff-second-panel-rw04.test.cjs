/* tests/bank-signoff-second-panel-rw04.test.cjs: RW-04 (re-walk 3 Dec): two statements cover one month; the SECOND panel (bank 10,080.50, books 9,657.50, difference 423.00, hand-computed 1,008,050 - 965,750 = 42,300)
 * must not offer a live "Sign off this reconciliation" beside "Bank and books differ by 423.00". Same page, the view switched from a clean first panel to the second: the button is disabled, and a press
 * that survives a repaint is refused with the same words and never reaches the api. Fails if the guard in bankStoreSignOff or the greying is removed. Runs the real cap-bank-store.js in a vm. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-store.js'), 'utf8');
const home = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-home.js'), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + e.message); } };
const calls = { run: 0, toasts: [] };
const ctx = { tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => (o && o[k] !== undefined ? o[k] : m)), bksE: (s) => String(s), bkDate: (d) => d, bkCur: () => 'AUD', bkMoney: (n) => String(n),
  bkbFig: (n) => (n / 100).toFixed(2), BANK_PAGE: { counts: { needs_you: 0 } }, bkbBound: () => true, bkQuiet() {}, crypto: require('crypto').webcrypto, TextEncoder, Uint8Array, toast: (m) => calls.toasts.push(m), CBAction: { run: () => { calls.run++; } }, api: () => {} };
ctx.window = {}; ctx.document = { addEventListener() {} };
vm.createContext(ctx);
vm.runInContext(home.match(/const bkhSignOffOrder = .*;/)[0], ctx);
vm.runInContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'cap-bank-signoff.js'), 'utf8'), ctx, { filename: 'cap-bank-signoff.js' }); /* BNK-new-4: the store's queue and body read this module */
vm.runInContext(src, ctx, { filename: 'cap-bank-store.js' });
  vm.runInContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'app', 'cap-bank-brs.js'), 'utf8'), ctx, { filename: 'cap-bank-brs.js' }); /* the page loads cap-bank-brs.js beside the store: bankStoreExceptions (MSC-030) lives there */
const panel = (bank, books, hash, from, to) => vm.runInContext("bankStoreState.view = { brs: { ok: true, bank_balance_minor: " + bank + ", book_balance_minor: " + books + ", computed_bank_minor: " + bank + ", difference_minor: " + (bank - books) + " }, ledgerRaw: { opening_minor: 0, currency: 'AUD' }, from: '" + from + "', to: '" + to + "', acct: '1500', file: { hash: '" + hash + "' }, tab: 'statement' }; bankStoreState.mode = 'server';", ctx);
panel(2149100, 2149100, 'h1', '2026-12-01', '2026-12-01'); /* first statement of the month: agrees */
t('first panel (difference nil): the button is live', () => assert.ok(!/disabled/.test(vm.runInContext('bankStoreSignButton()', ctx))));
panel(1008050, 965750, 'h2', '2026-12-01', '2026-12-02'); /* second statement, same month: differs by 423.00 */
t('second panel: the words name 423.00 and the button is disabled with them as its title', () => {
  const h = vm.runInContext('bankStoreSignButton()', ctx);
  assert.ok(/423.00 unexplained/.test(h) && /disabled aria-disabled="true" title="423.00 unexplained/.test(h), h);
});
t('second panel: a surviving press is refused in the same words and never reaches the api', () => {
  vm.runInContext('bankStoreSignOff({})', ctx);
  assert.strictEqual(calls.run, 0);
  assert.ok(/423.00 unexplained/.test(calls.toasts[calls.toasts.length - 1] || ''), String(calls.toasts));
});
panel(1008050, 1008050, 'h2', '2026-12-01', '2026-12-02');
vm.runInContext('bankStoreSignOff({})', ctx).then(() => { /* the press now waits for the mark queue first (BNK-new-4), so it reaches the api a moment later */
  t('second panel explained (difference 0): the press goes through to the api', () => assert.strictEqual(calls.run, 1));
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
});
