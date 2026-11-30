/**
 * bas-claim-warning.test.cjs — W15-91 / api #1460: the BAS page warns when input tax is claimed on purchases without a tax invoice. The server carries { count, tax_minor } (the claim on those purchases, netted by their own returns; it can exceed box 1B); the page words it, names no box and adds nothing up.
 * Proves: the sentence carries the server's figure and count (never added up here) · one / many · the box named by the server, else the plain "the tax you claim" · nothing claimed, nothing said (zero count, zero tax, absent) ·
 * the amount is the page's own formatter's (so the currency rides with it). Run: node tests/bas-claim-warning.test.cjs
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
let pass = 0, fail = 0;
const ok = (n, c, w) => { if (c) { pass++; console.log('   ok   ' + n); } else { fail++; console.log('   FAIL ' + n + (w ? '\n          ' + w : '')); } };
const sandbox = { globalThis: null };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-evidence.js'), 'utf8'), sandbox);
const W = sandbox.CBEvidence.claimWarning;
const money = (m) => 'A$' + (m / 100).toLocaleString('en-AU', { minimumFractionDigits: 2 });

const TAIL = ' You need the tax invoice to claim it.';
const two = W({ count: 2, tax_minor: 242520, box: '1B', currency: 'AUD' }, money);
ok('2 purchases: "A$X input tax claimed on N purchases without a tax invoice", word for word', two && two.text === 'A$2,425.20 input tax claimed on 2 purchases without a tax invoice.' + TAIL, two && two.text);
ok('the link says See them', two && two.see === 'See them');
const one = W({ count: 1, tax_minor: 5000 }, money);
ok('1 purchase: singular', one && one.text === 'A$50.00 input tax claimed on 1 purchase without a tax invoice.' + TAIL, one && one.text);
/* api #1460 (walk R5 P1-3): the figure is the claim on the flagged purchases, netted only by returns linked to them, so it can be MORE than box 1B / Box 13: no box is named */
const over = W({ count: 2, tax_minor: 7500, box: '1B', gross_minor: 7500, returned_minor: 0 }, money);
ok('a figure above the box reads the same and names no box', over && over.text === 'A$75.00 input tax claimed on 2 purchases without a tax invoice.' + TAIL && !/1B|Box|of the tax in/.test(over.text), over && over.text);
const ae = W({ count: 2, tax_minor: 3500, box: '13', currency: 'AED' }, money);
ok('AE: the same neutral sentence, no "Box 13"', ae && ae.text === 'A$35.00 input tax claimed on 2 purchases without a tax invoice.' + TAIL && !/Box|13/.test(ae.text), ae && ae.text);
/* AU R8 (R5 #3) Banksia, the real shape: PY/2026-27/000001 GST 15.00 + PV/2026-27/000001 GST 60.00 = 75.00 (what See them lists), a 30.00 return against PV, 1B 45.00. The three figures are the server's, worded side by side, none added here. */
const bank = W({ count: 2, tax_minor: 4500, gross_minor: 7500, returned_minor: 3000, returned_items: [{ entry_id: 'e-mj3', entry_no: 'MJ/2026-27/000003', against_entry_id: 'e-pv1', against_no: 'PV/2026-27/000001', tax_minor: 3000 }], box: '1B' }, money, 'BAS');
ok('Banksia: the banner says 75.00 claimed, 30.00 handed back, 45.00 at risk', bank && bank.text.indexOf('A$75.00 input tax claimed on 2 purchases') === 0 && bank.text.includes('less A$30.00 handed back') && bank.text.includes('A$45.00 claimed on the BAS'), bank && bank.text);
const tie = sandbox.CBEvidence.claimTie({ count: 2, tax_minor: 4500, gross_minor: 7500, returned_minor: 3000, returned_items: [{ entry_no: 'MJ/2026-27/000003', against_no: 'PV/2026-27/000001', tax_minor: 3000 }] }, money, 'BAS');
ok('See them tie line: claimed 75.00 less 30.00 handed back (MJ/…003 against PV/…001) = 45.00 on the BAS', tie === 'Claimed A$75.00 less A$30.00 handed back (MJ/2026-27/000003 against PV/2026-27/000001) = A$45.00 claimed on the BAS', tie);
ok('one purchase says purchase, not purchases', W({ count: 1, tax_minor: 3000, gross_minor: 6000, returned_minor: 3000 }, money).text.indexOf('on 1 purchase without') > 0);
ok('no return, no tie line', sandbox.CBEvidence.claimTie({ count: 1, tax_minor: 5000, gross_minor: 5000, returned_minor: 0, returned_items: [] }, money) === '');
ok('no return: the plain claim words, unchanged', W({ count: 2, tax_minor: 7500, gross_minor: 7500, returned_minor: 0 }, money).text.indexOf('A$75.00 input tax claimed on 2 purchases without a tax invoice.') === 0);
ok('nothing without its invoice: no warning (count 0)', W({ count: 0, tax_minor: 0, box: '1B' }, money) === null);
ok('a count with no tax claimed: no warning', W({ count: 2, tax_minor: 0, box: '1B' }, money) === null);
ok('an older server (no field): no warning, no error', W(undefined, money) === null && W(null, money) === null);
ok('the amount is exactly what the formatter gave for the servers minor (carried, not recomputed)', two.text.indexOf(money(242520)) === 0);
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-evidence.js'), 'utf8');
const claimFns = src.slice(src.indexOf('function claimWarning'), src.indexOf('root.CBEvidence ='));
ok('the claim words do arithmetic on no server figure (no + - * / next to a claim field; only Math.abs for the sign word)', !/(tax_minor|gross_minor|returned_minor|net_if_unclaimed_minor|netMinor)[ ]*[-+*/]|[-+*/][ ]*(claim|u)[.](tax_minor|gross_minor|returned_minor|net_if_unclaimed_minor)/.test(claimFns));
ok('the old box wording is gone from the words', !/of the tax in|claimBox/.test(src));
/* ACC-357 / W15-103: the money at risk on the To pay line - both figures the server's; the page words them */
const R = sandbox.CBEvidence.claimRisk;
const risk = R({ count: 2, tax_minor: 242520, net_if_unclaimed_minor: 600000 }, 357480, money);
ok('To pay A$3,574.80 -> "A$6,000.00 if they are not claimed" (the figure the server carried)', risk === 'A$6,000.00 if they are not claimed', risk);
ok('one purchase: singular', R({ count: 1, tax_minor: 5000, net_if_unclaimed_minor: 9000 }, 4000, money) === 'A$90.00 if it is not claimed');
ok('a refund that turns into a payment says so', R({ count: 1, tax_minor: 5000, net_if_unclaimed_minor: 3000 }, -2000, money) === 'A$30.00 to pay if it is not claimed');
ok('a payment that turns into a refund says so', /^A\$10\.00 refund if/.test(R({ count: 1, tax_minor: 5000, net_if_unclaimed_minor: -1000 }, 4000, money)));
ok('nothing without an invoice, or an older server: nothing said', R({ count: 0, net_if_unclaimed_minor: null }, 100, money) === null && R(null, 1, money) === null && R({ count: 2 }, 1, money) === null);
console.log('\n   ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

/* law 3: the name of the return is the server's (reply.short), never typed in the page; with none given it says "return" */
ok('the form name is the one given, else "return"', W({ count: 1, tax_minor: 3000, gross_minor: 6000, returned_minor: 3000 }, money, 'VAT201').text.includes('claimed on the VAT201') && W({ count: 1, tax_minor: 3000, gross_minor: 6000, returned_minor: 3000 }, money).text.includes('claimed on the return'));
ok('no country word in the evidence page code', !/BAS/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'public/app/cap-evidence.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')));
