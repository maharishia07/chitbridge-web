'use strict';
// @type: unit
/**
 * bank-hash-route.test.cjs - R7-13 (cells AU-C1-S3, AU-C1-S4): '#/bank/<account>/<month>' and '#bank/<account>/<month>' are one address; the adviser has the Bank way.
 *
 * OWNS      the proof that (1) bankHomeRoute opens the month for the address the firm and auditor doors write ('#/bank/1500/2026-10', auditAddressOf) exactly as for '#bank/1500/2026-10',
 *           and still ignores any other page; (2) the client view (books-grant-view.js) draws its Bank button for the adviser as well as the auditor.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-hash-route.test.cjs
 * FLOW      lift bankHomeRoute from cap-bank-home.js with stand-ins -> set the address -> see which month it opens; read books-grant-view.js for the button
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (rel) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', rel), 'utf8');
const home = read('cap-bank-home.js');
const a = home.indexOf('function bankHomeRoute()'), b = home.indexOf('/** once, when the first list', a);
assert(a >= 0 && b > a, 'bankHomeRoute found');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const opened = [];
const sandbox = {
  location: { hash: '' }, BANK_PAGE: { view: 'home' }, BANK_HOME: {}, bkbEl: () => ({}), bkhShowing: () => false, bkhAccountByCode: (code) => (code === '1500' ? { code } : null),
  bkhCellOf: () => ({ missing: false }), bankHomeOpen: (account, month) => opened.push(account.code + '/' + month), bankHomeShow: () => opened.push('home')
};
vm.createContext(sandbox);
vm.runInContext(read('bank-address.js'), sandbox); /* the one reader of the address moved to its own file */
vm.runInContext(home.slice(a, b) + '\nthis.route = bankHomeRoute;', sandbox);
const go = (hash) => { opened.length = 0; sandbox.location.hash = hash; sandbox.route(); return opened.join(); };

assert.strictEqual(go('#bank/1500/2026-10'), '1500/2026-10');
assert.strictEqual(go('#/bank/1500/2026-10'), '1500/2026-10', "the firm's and auditor's address opens the month, not the overview");
ok("'#/bank/1500/2026-10' opens the month like '#bank/1500/2026-10'");
assert.strictEqual(go('#/books/1500/2026-10'), '', 'another page is left alone');
assert.strictEqual(go('#/bank'), '', 'the home is already showing: nothing to open');
ok('another page is ignored; the bare bank address does not open a month');

const view = read('books-grant-view.js');
const button = view.slice(view.indexOf('function bankButton()'), view.indexOf('function bankButton()') + 400);
assert.ok(!/isAdviser/.test(button), 'the Bank button is not hidden from the adviser');
assert.ok(!/else options\.push\(\{ value: '_bank'/.test(view), "the phone's pick offers Bank to the adviser too");
ok('the client view has a Bank button for the adviser and the auditor');
console.log('\n  ' + ran + ' passed · ' + ran + ' checks');
