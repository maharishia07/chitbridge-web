'use strict';
/* The open line of a registered shop on the Bank's one screen has the tax tick beside the ledger, ticking it draws the split 121.00 = 110.00 + 11.00, and no cell of the box says "undefined".
   Run: node tests/bank-one-tax-tick-1229.test.cjs */
const assert = require('node:assert');
const { stand, line } = require('./support/bank-one-stand.cjs');

const whole = [{ role: 'repairs', dr_minor: 12100 }, { code: '1010', role: 'bank', cr_minor: 12100 }];
const split = [{ role: 'repairs', dr_minor: 11000 }, { role: 'tax_paid', dr_minor: 1100 }, { code: '1010', role: 'bank', cr_minor: 12100 }];
const rows = [line('a', 'HARBOUR REPAIRS', 12100, { event: { class: 'repairs' }, entry: { lines: whole } })];
const page = stand({ rows });
const box = page.context;
box.BKSH.taxRegistered = true;
box.BKSH.ctl.resolveLine = (key, said) => { const item = rows[0].item; item.event = { class: said.account, tax_kind: said.tax_kind }; item.tax = { tax_minor: said.tax_kind === 'gst' ? 1100 : 0 }; item.entry = { lines: said.tax_kind === 'gst' ? split : whole }; return { ok: true }; };
Object.assign(box, {
  bnoChart: () => ({ expense: [], income: [], taxKinds: [{ id: 'gst', rate: 10 }, { id: 'gst_free', rate: 0 }] }),
  bnoGroups: () => [], bnoSettles: () => '', bnoMoreHtml: () => '', bnoSelect: () => '',
  bkbFig: (minor) => (minor / 100).toFixed(2), bflNamed: (role, name) => String(name), bkshAccountName: (role) => String(role),
  bkbNoCountryWords: () => true
});
const drawn = () => page.run('bnoLineHtml(bkbLineRows()[0])');
const ticked = (html) => /data-testid="bno-tax"[^>]* checked/.test(html);

assert.ok(drawn().indexOf('data-testid="bno-tax"') >= 0, 'the tick is there');
assert.ok(!ticked(drawn()), 'and not ticked');
page.run("BANK_ONE.open = 'a'; bnoLineChanged({ target: { checked: true, id: '', value: '', hasAttribute: () => false, getAttribute: (name) => (name === 'data-bno-pick' ? 'tax' : null) } })");
const html = drawn();
assert.ok(ticked(html), 'ticked after the press');
['121.00', '110.00', '11.00'].forEach((figure) => assert.ok(html.indexOf('>' + figure + '<') >= 0, 'the split shows ' + figure));
assert.ok(html.indexOf('undefined') < 0, 'no cell says undefined');
console.log('bank-one-tax-tick-1229: ok');
